// node tests/hive-range.js [--video]
// --video writes 720p30 JPEG sequences and offline WAVs. On macOS, encode
// each of corridor / elite with (substituting the folder name for <scene>)
// swift tests/art-encode.swift proof/hive-range/<scene> proof/hive-range/<scene>.mp4 30
// Offline paired control. The regular player, collision, gun, timers, damage,
// snapshot and renderer paths stay live. Only target motion replaces the AI.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {Run} from '../server/run.js'
import {stepWeaponActions,weaponTraces} from '../server/weapon-actions.js'
import {ailment} from '../server/arsenal.js'
import {angle,DT,EYE,HZ,IDLE} from '../shared/rules.js'
import {ground} from '../shared/maps.js'
import {torsoHeight} from '../shared/guardians.js'
import {hiveReady} from '../shared/hive.js'

const videoSeed=6,altTick=100,chaseTick=150,closeTick=220
const rounds=[24,40,60,74],fps=30,out='proof/hive-range'
const seconds=n=>+(n/HZ).toFixed(3)
const center=e=>({x:e.x,y:e.y+torsoHeight(e),z:e.z})
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const routes=['stock','wire','drill']
const scenes=['corridor','elite']
const preview=process.argv.includes('--preview')
const video=preview||process.argv.includes('--video')
const sum=(a,key)=>a.reduce((n,b)=>n+b[key],0)

function sample(seed,scene,route,spread,miss=false,record=false){
  const solo=scene==='elite',r=new Run('RANGE',true,seed)
  r.hiveTrial=true
  const p=r.join('蜂巢',0,[12,1,2])
  r.start()
  r.resetScene()
  Object.assign(r,{time:0,t:0,events:[],total:solo?1:4})
  Object.assign(p,{x:0,y:0,z:118,gun:0,hive:route==='stock'?undefined:route})
  assert.deepEqual(p.gear[0],{gun:12,level:0,rarity:0,affix:0})
  assert.equal(p.rank,0)
  assert.equal(p.mods.some(Boolean),false)
  const initial=solo?[[0,108]]:[[-2.5,108],[2.5,108],[-.91,102.3],[.91,101.3]]
  const mobs=initial.map(([x,z])=>{
    const hp=solo?768:192
    return Object.assign(r.spawn('guard',solo,{x,z}),{hp,max:hp,sh:0,shMax:0,ar:0,arMax:0,phase:'move',steadfast:true})
  })
  const opening=sum(mobs,'hp')
  // The wave crosses the anchor line at two distinct instants. The elite
  // strafes continuously so a shot copied from the V frame cannot break it.
  function advance(e,i){
    if(!e.hp){
      e.progress=Math.min(1,e.progress+DT/(e.duration||.75))
      return
    }
    const x=solo?1.16*Math.sin(1.46*r.time):initial[i][0]
    const z=i<2?108:Math.min(110.8,initial[i][1]+r.time*(i===2?2.55:2.37))
    const y=ground(r.map,x,z)
    Object.assign(e,{x,y,z,base:y,vx:(x-e.x)*HZ,vz:(z-e.z)*HZ,yaw:angle({x,z},p)})
  }
  const frames=[],events=[],hits=[],shots=[],effects=[]
  const endHost=spread?1:0
  let before,burst,ammo=0,clear=0
  // Count only positive damage events. Several returning needles can hit the
  // same mob. Track actual bodies, primary connects and ammo independently.
  const stats=()=>({
    ammo,primary:shots.filter(e=>!e.alt&&e.hit).length,
    hits:hits.length,targets:new Set(hits.map(e=>e.mob)).size,damage:sum(hits,'d'),
    broken:effects.filter(e=>e.intent==='break').length,
    set:effects.filter(e=>e.mode==='drill'&&e.intent==='set').length,
    timeout:effects.filter(e=>e.intent==='timeout').length,
    crossed:effects.filter(e=>e.mode==='wire'&&e.intent==='hit').length
  })
  for(let n=1;n<=HZ*16;n++){
    r.time=n*DT;r.t=n
    mobs.forEach(advance)
    const traces=weaponTraces(r),drill=traces.find(t=>t.mode==='drill')
    const alt=n===altTick,clean=n>closeTick
    const fire=rounds.includes(n)||n===chaseTick||clean&&n%12===0
    let q=center(mobs[endHost])
    if(n<=60){
      const from=center(mobs[0]),t=ease((n-41)/17)
      q={x:from.x+(q.x-from.x)*t,y:q.y,z:q.z}
    }
    if(drill&&!miss&&n>altTick+12){
      const t=ease((n-altTick-12)/32)
      q={x:q.x+(drill.x-q.x)*t,y:q.y+(drill.y-q.y)*t,z:q.z+(drill.z-q.z)*t}
    }
    if(n>chaseTick&&!solo){
      const t=ease((n-chaseTick)/24)
      q={x:q.x*(1-t),y:q.y,z:q.z}
    }
    if(clean){
      const victim=mobs.find(e=>e.hp>0)
      if(victim)q=center(victim)
    }
    const yaw=angle(p,q),pitch=Math.atan2(q.y-p.y-EYE,Math.hypot(q.x-p.x,q.z-p.z))
    if(alt){
      const ready=hiveReady({...p,yaw,pitch},traces,r.map)
      const stacks=traces.filter(t=>t.by===p.id&&t.mode==='sting').map(t=>t.r)
      before={tick:n,hosts:stacks.length,stacks,mode:ready.mode,pins:ready.pins}
    }
    const old=p.ammo[0]
    r.control(p,{...IDLE,n,at:n,yaw,pitch,ads:true,fire,alt})
    stepWeaponActions(r)
    for(const e of mobs)ailment(r,e)
    ammo+=Math.max(0,old-p.ammo[0])
    for(const e of r.events){
      if(e.type==='shot')shots.push(e)
      if(e.type==='hit'&&e.d>0)hits.push(e)
      if(e.type==='hive')effects.push(e)
    }
    if(record&&n<=closeTick)events.push(...r.events)
    r.events.length=0
    if(n===closeTick)burst=stats()
    if(!clear&&mobs.every(e=>!e.hp))clear=n
    if(record&&n<=closeTick&&n%(HZ/fps)===0){
      const s=r.snapshot()
      // Keep wire data identical to a client snapshot including immutable
      // copies of arrays (ammo, hazards, events) that the Run reuses.
      frames.push(JSON.parse(JSON.stringify({s:{...s,events:events.splice(0)},stats:stats(),before})))
    }
    if(clear&&n>=closeTick)break
  }
  const altShots=shots.filter(e=>e.alt)
  assert.equal(altShots.length,1)
  assert.equal(before.hosts,spread?2:1)
  assert.deepEqual(before.stacks,spread?[2,2]:[4])
  assert.equal(ammo,shots.length+1)
  assert.equal(burst.ammo,7)
  assert.equal(sum(hits,'d'),p.damage)
  assert.equal(sum(hits,'d'),opening)
  assert.ok(clear>0)
  const expected=route==='wire'&&spread?'wire':route==='drill'&&!spread?'drill':'swarm'
  assert.equal(before.mode,expected)
  assert.equal(altShots[0].mode,expected)
  if(expected==='wire'){
    const victims=effects.filter(e=>e.intent==='hit').map(e=>e.mob)
    assert.equal(burst.crossed,4)
    assert.equal(new Set(victims).size,4)
  }
  if(expected==='drill'&&solo){
    assert.equal(burst.set,1)
    assert.equal(burst.broken,+!miss)
    assert.equal(burst.timeout,+miss)
  }
  const result={seed,scene,route,plan:spread?'split':'focus',miss,before,burst,clear:seconds(clear),ammo}
  return {result,frames}
}

// Both distributions on all three corridor loadouts, including sub-threshold
// recalls. On a solo elite there is no second legal host. The negative control
// deliberately shoots centre mass instead of the moving off-axis cluster.
const rows=[],clips=[],matrix=[]
for(const scene of scenes){
  for(const route of routes){
    for(const spread of scene==='elite'?[false]:[true,false]){
      matrix.push({scene,route,spread,miss:false})
    }
  }
}
matrix.push({scene:'elite',route:'drill',spread:false,miss:true})
for(let seed=1;seed<=32;seed++){
  for(const {scene,route,spread,miss} of matrix){
    const selected=video&&seed===videoSeed&&(scene==='elite'||spread===(route!=='drill'))
    const run=sample(seed,scene,route,spread,miss,selected)
    rows.push(run.result)
    if(selected)clips.push(run)
  }
}

const averages=matrix.map(q=>{
  const set=rows.filter(r=>r.scene===q.scene&&r.route===q.route&&(r.plan==='split')===q.spread&&r.miss===q.miss)
  const bursts=set.map(r=>r.burst)
  const avg=(a,key)=>+(sum(a,key)/a.length).toFixed(2)
  return {...q,mode:set[0].before.mode,hosts:set[0].before.hosts,
    openingAmmo:avg(bursts,'ammo'),hits:avg(bursts,'hits'),targets:avg(bursts,'targets'),damage:avg(bursts,'damage'),
    broken:sum(bursts,'broken'),drills:sum(bursts,'set'),timeout:sum(bursts,'timeout'),
    clear:avg(set,'clear'),ammo:avg(set,'ammo')}
})
mkdirSync(out,{recursive:true})
const picked=rows.filter(r=>r.seed===videoSeed)
console.table(picked.map(({scene,route,plan,miss,before,burst,clear,ammo})=>({
  scene,route,plan,miss,mode:before.mode,hosts:before.hosts,...burst,clear,totalAmmo:ammo
})))
console.table(averages)
writeFileSync(out+'/range.json',JSON.stringify({videoSeed,fps,level:0,totalHp:768,
  ticks:{rounds,altTick,chaseTick,closeTick},picked,averages,rows},null,2)+'\n')
const names={stock:'原版',swarm:'归巢',wire:'穿线',drill:'钻芯',elite:'单精英',corridor:'群怪走廊'}
const labels=['种子','靶场','改造','上针分布','追击部位','V前宿主数','V动作','V前针数','开场耗弹','主射命中','有效命中','受击目标','开场伤害','触线数','生成针簇','追击破簇','针簇超时','清场时间（秒）','全程耗弹']
const csv=rows.map(({seed,scene,route,miss,before:b,burst:t,clear,ammo})=>[
  seed,names[scene],names[route],b.stacks.join(' + '),miss||b.mode!=='drill'?'躯干':'针簇',b.hosts,names[b.mode],b.pins,
  t.ammo,t.primary,t.hits,t.targets,t.damage,t.crossed,t.set,t.broken,t.timeout,clear,ammo
])
writeFileSync(out+'/range.csv','\ufeff'+[labels,...csv].map(r=>r.join(',')).join('\r\n')+'\r\n')
if(video){
  const {record}=await import('./hive-range-video.js')
  await record(preview?clips.slice(1,2):clips,{out,fps,preview})
}
