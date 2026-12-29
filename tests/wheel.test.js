import test from 'node:test'
import assert from 'node:assert/strict'
import {furnace,motionTrial} from './wheel-stage.js'
import {angle,dist,DT,EYE,IDLE,moves} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {ground} from '../shared/maps.js'
import {bladeAngle,forging,offsetFromBlade,startAngle,touchesBlade,wheelLimit} from '../shared/wheel.js'
import {harm} from '../server/arsenal.js'
import {ringCue,forecastHazards} from '../src/dodge.js'

const idle=new Map()
const wheel=r=>r.danger.find(h=>h.type==='wheel')
function begin(n=1,hard=false,phase=2,hero=0){
  const f=furnace(n,hard,phase,hero)
  const {r,b}=f
  for(let i=0;i<60&&!wheel(r);i++)r.step(idle)
  assert.ok(forging(b)&&b.phase==='wind')
  return f
}
function spin(r,b){
  for(let i=0;i<130&&b.phase==='wind';i++)r.step(idle)
  assert.equal(b.phase,'strike')
  assert.equal(b.action,'wheel')
  assert.ok(!b.steadfast)
  assert.ok(wheel(r))
}
test('four players face two sweeps each on both difficulties',()=>{
  for(const n of [1,2,3,4])for(const hard of [false,true])for(const phase of [2,3]){
    const {r,b}=begin(n,hard,phase)
    spin(r,b)
    const h=wheel(r),from=bladeAngle(h)
    let elapsed=0
    for(;elapsed<280&&wheel(r);elapsed++)r.step(idle)
    assert.ok(elapsed>195&&elapsed<265)
    assert.ok(Math.abs(Math.abs(bladeAngle({...h,life:0})-from)-Math.PI*2)<1e-6)
    assert.equal(r.events.filter(q=>q.type==='wheel').length,1)
    for(const p of r.players){
      const hits=r.events.filter(q=>q.type==='hurt'&&q.id===p.id)
      assert.equal(hits.length,2)
      assert.equal(hits[0].amount,Math.round(moves.wheel.dmg*(hard?1.28:1)))
    }
    assert.equal(wheel(r),undefined)
  }
})
test('an interrupted wheel drops both instantaneous damage and later visual cues',()=>{
  const {r,b,p}=begin(1,false,2,2)
  p.rank=4
  const fire=()=>{
    const w=weak(b)
    const c={...IDLE,n:r.t+1,yaw:angle(p,w),pitch:Math.atan2(w.y-p.y-EYE,dist(p,w)),fire:true}
    r.step(new Map([[p.id,c]]))
  }
  fire()
  assert.equal(b.stress,0,'the telegraph is armoured')
  spin(r,b)
  harm(r,p,b,55,false)
  assert.equal(b.stress,0)
  fire()
  const peak=r.snapshot().mobs[0].disruption
  assert.ok(peak>.5&&peak<.6)
  assert.ok(b.stress<wheelLimit(b))
  for(let i=0;i<27;i++)r.step(idle)
  fire()
  assert.equal(b.phase,'stun')
  assert.equal(p.breaks,1)
  assert.equal(wheel(r),undefined)
  assert.equal(ringCue(r.snapshot(),p),undefined)
  assert.equal(r.events.filter(e=>e.type==='quenched').length,1)
  for(let i=0;i<120;i++)r.step(idle)
  assert.equal(r.events.filter(q=>q.type==='hurt').length,0)
  assert.ok(b.wheelUsed&&!forging(b))
})
test('a pending phase change cannot add a shield or accelerate a live wheel',()=>{
  const {r,b}=begin(1,true)
  const speed=wheel(r).rate
  b.hp=Math.round(b.max*.28)
  while(wheel(r)){
    assert.equal(r.bossStage,2)
    assert.equal(b.ward||0,0)
    assert.equal(wheel(r).rate,speed)
    r.step(idle)
  }
  assert.equal(r.bossStage,3)
  assert.ok(b.ward)
})
test('unanswered fire reaches far players even across ground and bridge layers',()=>{
  const {r,b,p}=begin(4)
  const map=r.map,bridge=map.bridge
  for(const [i,q] of r.players.entries()){
    q.z=i===0?map.d-5:0
    q.x=i===0?0:i===3?map.trails[0].x:bridge.x
    q.y=i===1?bridge.y:ground(map,q.x,q.z)
  }
  assert.ok(dist(p,b)>146)
  while(wheel(r))r.step(idle)
  for(const q of r.players)assert.equal(r.events.filter(e=>e.type==='hurt'&&e.id===q.id).length,2)
})
test('a blade sweeping faster than one hitbox per tick cannot tunnel across a distant player',()=>{
  const center={x:0,z:0},p={x:0,z:-150}
  const h={...center,yaw:-.012,span:5,life:3,wait:2,rate:1.63}
  const a=offsetFromBlade(h,p),b=offsetFromBlade(h,p,DT)
  assert.ok(Math.abs(a)>1&&Math.abs(b)>1)
  assert.ok(touchesBlade(h,p,b,a))
  assert.ok(!touchesBlade(h,p,b,b))
})
test('forecast uses a copy and matches server rotation in either direction',()=>{
  const {r}=begin(4),h=wheel(r)
  for(const sign of [-1,1]){
    const angle=startAngle(h,r.alive,sign)
    const test={...h,yaw:angle,rate:Math.abs(h.rate)*sign,life:1.48}
    const f=forecastHazards([test],.135)[0]
    assert.equal(test.life,1.48)
    assert.ok(Math.abs(bladeAngle(test,.135)-bladeAngle(f))<1e-8)
    assert.equal(Math.sign(bladeAngle(f)-bladeAngle(test)),sign)
  }
})
test('the stagger and defeat paths cancel the current sweep before damage',()=>{
  const {r,b,p}=begin(2,false,3)
  spin(r,b)
  b.hp=1
  harm(r,p,b,100)
  r.step(idle)
  assert.ok(!r.danger.length)
  assert.ok(!r.events.some(q=>q.type==='hurt'))
})
test('jump prompts can cover the entire party even with a 200 ms round trip',()=>{
  for(const hard of [false,true])for(const stage of [2,3])for(const hero of [0,1,2]){
    const d=motionTrial({n:4,hard,stage,hero,delay:12,react:18})
    assert.ok(!d.hits.length&&d.timing.length===8&&d.action.length===8)
  }
})
