import test from 'node:test'
import assert from 'node:assert/strict'
import {forecastHazards,ringCue} from '../src/dodge.js'
import {Run} from '../server/run.js'
import {DT,IDLE,motor,moves} from '../shared/rules.js'
import {ground} from '../shared/maps.js'
// Start before the wind-up so the closest players can react before the wave
// spawns. Inputs are held through each run. A 20 Hz snapshot can arrive on
// any of the three fixed simulation ticks. Delay is in 60 Hz steps.
function trial({rtt=0,reaction=12,stride=IDLE,hard=false,enraged=false,offset=0,gap=13}){
  const r=new Run('ECHO',true,57),p=r.join('A',0)
  r.start(hard)
  const boss=r.map.points[4]
  p.x=boss.x;p.z=boss.z+gap;p.y=ground(r.map,p.x,p.z);p.inv=0
  r.group=4;r.wave(4);r.queue=[]
  const e=r.enemies[0]
  e.phase='wind';e.action='nova';e.duration=moves.nova.wind;e.victim=p.id;e.target=p.id
  if(enraged)r.bossStage=3
  const total=p.hp+p.sh
  let cue,press,hit,command
  for(let j=0;j<230;j++){
    const h=r.danger.find(h=>h.type==='wave')
    if(h?.crossed){hit=j;break}
    const plan=j<41?IDLE:stride
    if(j%3===offset&&!command){
      const q={...p}
      for(let k=0;k<rtt;k++)motor(q,plan,r.map)
      const result=ringCue(r.snapshot(),q,rtt*DT*1000,plan)
      if(result&&result.stage!=='soon'){
        cue=j;press=j+reaction+rtt;command=result.stage
      }
    }
    r.step(new Map([[p.id,{...plan,jump:command==='jump'&&j===press,dash:command==='dash'&&j===press}]]))
    r.events=[]
  }
  return {passed:!!hit&&p.hp+p.sh===total&&!!command,command,hit,cue,press}
}

for(const [name,stride] of [['still',IDLE],['sideways',{f:0,r:1}],['approaching',{f:1,r:0}],['retreating',{f:-1,r:0}]]){
  test('radial cue leaves room for a human reaction while '+name,()=>{
    for(const rtt of [1,5,9,12])for(const reaction of [9,12,15,18]){
      for(const hard of [false,true])for(const enraged of [false,true])for(const offset of [0,1,2]){
        const options={rtt,reaction,stride,hard,enraged,offset}
        const result=trial(options)
        assert.ok(result.passed,JSON.stringify({options,result}))
      }
    }
  })
}
test('cue covers the second front, cancels a staggered wind-up and respects immunity and downtime',()=>{
  const r=new Run('STAGE',true,44),p=r.join('甲',0)
  r.start();p.inv=0
  const x=p.x,z=p.z-3,s=r.snapshot()
  s.mobs=[{kind:'titan',x,z,action:'nova',phase:'strike',progress:.28,hp:500}]
  const read=()=>ringCue(s,p,68,IDLE)
  assert.equal(read().stage,'jump')
  s.mobs[0].phase='stun'
  assert.equal(read(),undefined)
  const spent={x,z,r:3.4,speed:15.2,life:1,type:'wave',crossed:1}
  s.hazards=[spent]
  assert.equal(read(),undefined)
  s.hazards.push({x,z,r:4,type:'echo',life:.37})
  assert.equal(read().stage,'jump')
  p.inv=1;assert.equal(read(),undefined)
  p.inv=0;s.wait=true;assert.equal(read(),undefined)
  s.wait=false;s.paused=true;assert.equal(read(),undefined)
  s.paused=false;p.hp=0;assert.equal(read(),undefined)
})
test('ground effects use the most recent clock and never change the incoming frame',()=>{
  const original=[{r:4,speed:15.2,type:'wave',life:2},{type:'storm',life:.03},{type:'brand',x:4,life:2}]
  const before=structuredClone(original)
  const draw=forecastHazards(original,.10)
  assert.ok(Math.abs(draw[0].r-5.52)<1e-7)
  assert.equal(draw[0].life,1.9)
  assert.equal(draw[1].life,0)
  assert.equal(draw[2],original[2])
  assert.deepEqual(original,before)
  assert.deepEqual(forecastHazards(original,4),forecastHazards(original,.22))
})
