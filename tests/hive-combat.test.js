import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {stepWeaponActions,weaponTraces} from '../server/weapon-actions.js'
import {DT,EYE,IDLE,angle,point} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {guns} from '../shared/weapons.js'
import {hiveReady,drillPoint,onDrill,hiveTuning} from '../shared/hive.js'

const center=e=>point(e,torsoHeight(e))
const gun=guns[12]
const ticks=mode=>Math.round(hiveTuning[mode].duration/DT)

// Exercise ordinary control/trigger acceptance, live ray casts, activations,
// gear, timeouts and snapshots. Targets are stationary unless a test moves one.
function arena(mode,seats=1){
  const r=new Run('NEEDLE',seats===1,611)
  for(let i=0;i<seats;i++)r.join('hunter'+i,0,[12,1,2])
  r.start();weaponBench(r)
  Object.defineProperty(r,'map',{value:{w:70,d:100,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],drops:[],queue:[],group:2,time:1,t:60,hitRand:()=>1})
  const [p,q]=r.players
  for(const player of r.players)Object.assign(player,{x:0,y:0,z:0,yaw:0,pitch:0,gun:0,rank:0,hive:mode})
  const traces=(type,who=p)=>weaponTraces(r).filter(t=>t.by===who.id&&t.mode===type)
  const ready=(who=p)=>hiveReady(who,JSON.parse(JSON.stringify(r.snapshot())).traces,r.map)
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,sh:0,ar:0,phase:'move',...props})
  const wall=(x,z,w,d)=>r.map.blocks.push({x,z,w,d,h:6})
  const events=(type,intent)=>r.events.filter(e=>e.type===type&&(!intent||e.intent===intent))
  function step(n=1){
    for(let i=0;i<n;i++){
      r.t++;r.time+=DT
      for(const player of r.online)r.control(player,IDLE)
      stepWeaponActions(r)
    }
  }
  function fire(pos,alt=false,who=p,at){
    while(who.refire>DT)step()
    const yaw=angle(who,pos),pitch=Math.atan2(pos.y-who.y-EYE,Math.hypot(pos.x-who.x,pos.z-who.z))
    const serial=who.shots
    r.control(who,{...IDLE,n:who.ack+1,at:at??r.t,yaw,pitch,fire:!alt,alt,ads:true})
    return who.shots>serial
  }
  const pin=(e,n=1,who=p)=>{for(let i=0;i<n;i++)assert.ok(fire(center(e),false,who))}
  return {r,p,q,traces,ready,mob,wall,events,step,fire,pin}
}

test('unmodified or unknown forks retain ordinary recall; both threshold misses also use the stock trigger',()=>{
  for(const mode of [undefined,'unknown','wire','drill']){
    const {mob,pin,ready,fire,events,traces}=arena(mode)
    const a=mob(0,-10),b=mob(2,-10)
    pin(a,2)
    if(!['wire','drill'].includes(mode))pin(b,3)
    const plan=ready()
    assert.equal(plan.mode,'swarm')
    assert.ok(fire(center(a),true))
    assert.equal(events('shot').at(-1).mode,'swarm')
    assert.equal(events('bolt').length,plan.pins)
    assert.equal(traces('sting').length,0)
    assert.equal(events('hive').length,0)
  }
})

test('wire predicts its real endpoints and spends a balanced six-pin budget without duplicate swarm damage',()=>{
  const {p,r,ready,fire,mob,pin,events,traces}=arena('wire')
  const a=mob(-3,-12),b=mob(3,-12),c=mob(6,-12)
  pin(c);pin(a,6);pin(b,5)
  const plan=ready(),ammo=p.ammo[0]
  assert.deepEqual([plan.mode,plan.hosts,plan.pins],['wire',3,6])
  assert.equal(plan.mob,b.id);assert.equal(plan.other,c.id)
  const before=events('hit').length
  assert.ok(fire(center(b),true))
  const [wire]=traces('wire')
  assert.equal(wire.mob,b.id);assert.equal(wire.other,c.id)
  assert.equal(wire.pins,6)
  assert.deepEqual(point(wire),plan.from);assert.deepEqual(wire.to,plan.to)
  assert.deepEqual(traces('sting').map(t=>[t.mob,t.r]),[[a.id,6]])
  assert.equal(p.ammo[0],ammo-gun.alt.ammo)
  assert.equal(events('hit').length-before,2)
  assert.equal(events('bolt').length,0)
  assert.equal(events('shot').at(-1).mode,'wire')
  assert.equal(events('hive','set').length,1)
  assert.ok(!JSON.stringify(r.snapshot().traces).includes('foe'))
})

test('wire pays each enemy once, anchored in the world, capped at five targets including both hosts',()=>{
  const {mob,pin,fire,step,events,traces}=arena('wire')
  const a=mob(-4,-10),b=mob(4,-10),runner=mob(0,-12),idle=mob(1,-10,{post:2})
  pin(a);pin(b)
  assert.ok(fire(center(b),true))
  const [wire]=traces('wire')
  a.x=-8;b.x=8
  step()
  assert.equal(traces('wire')[0].x,wire.x)
  assert.equal(events('hive','hit').length,2)
  runner.z=-10;step(15)
  runner.z=-7;step();runner.z=-10;step()
  assert.equal(events('hive','hit').filter(h=>h.mob===runner.id).length,1)
  assert.equal(idle.hp,5000)
  const last=Array.from({length:4},(_,n)=>mob(n-2,-10))
  step(160)
  const hits=events('hive','hit')
  assert.equal(new Set(hits.map(h=>h.mob)).size,5)
  assert.equal(hits.length,5)
  assert.equal(last.filter(e=>e.hp<5000).length,2)
  assert.equal(traces('wire').length,0)
  assert.equal(events('hit').filter(h=>h.mob===runner.id)[0].d,Math.round(gun.dmg*gun.alt.mult*2*.35*.97))
})

test('cover vetoes a link without eating an obstructed pin; a new wall cuts an active wire',()=>{
  const {r,mob,pin,fire,ready,wall,traces,step,events}=arena('wire')
  const a=mob(-3,-10),b=mob(3,-10)
  pin(a);pin(b)
  wall(0,-10,.1,1)
  assert.equal(ready().mode,'swarm')
  wall(0,-5,5,.1)
  assert.equal(ready().pins,0)
  assert.equal(fire(center(a),true),false)
  assert.equal(traces('sting').length,2)
  r.map.blocks.length=0
  assert.equal(ready().mode,'wire')
  fire(center(a),true)
  wall(0,-10,.1,.3)
  const crossing=mob(1,-10)
  step()
  assert.equal(traces('wire').length,0)
  assert.equal(events('hive','cancel').length,1)
  assert.equal(crossing.hp,5000)
})

test('wire expires on its authored tick and a hidden side target cannot be hit through thin cover',()=>{
  const {mob,pin,fire,step,wall,traces}=arena('wire')
  const a=mob(-3,-9),b=mob(3,-9)
  pin(a);pin(b);fire(center(a),true)
  const shielded=mob(1,-9.75),late=mob(0,-11)
  wall(1,-9.4,.4,.04)
  step(ticks('wire')-1)
  assert.equal(traces('wire').length,1)
  assert.equal(shielded.hp,5000)
  late.z=-9;step()
  assert.equal(traces('wire').length,0)
  assert.equal(late.hp,5000)
})

test('drill needs a real follow-up shot on the moving cluster, not a body hit or a stored direction',()=>{
  const {p,r,mob,pin,fire,ready,traces,step,events}=arena('drill')
  const a=mob(0,-12)
  pin(a,3)
  const plan=ready()
  assert.equal(plan.mode,'drill')
  assert.deepEqual(plan.from,drillPoint(p,center(a)))
  assert.ok(fire(center(a),true))
  const [mark]=traces('drill')
  assert.equal(onDrill(p,mark,r.map),false)
  assert.equal(events('hit').length,3)
  assert.equal(events('bolt').length,0)
  assert.equal(traces('sting').length,0)
  a.x=2
  fire(mark)
  assert.equal(events('hive','break').length,0)
  fire(center(a))
  assert.equal(events('hive','break').length,0)
  const [live]=traces('drill')
  assert.ok(fire(live))
  assert.ok(onDrill(p,live,r.map))
  assert.equal(traces('drill').length,0)
  assert.equal(events('hive','break').length,1)
  const burst=events('hit').at(-1)
  assert.equal(burst.d,Math.round(gun.dmg*gun.alt.mult*3*1.45*1.09*.97))
  assert.equal(traces('sting')[0].r,1,'only the off-centre body hit placed a new pin')
  step(120)
  assert.equal(events('hive','timeout').length,0)
  assert.equal(events('hit').filter(h=>h.activation===burst.activation).length,1)
})

test('an unbroken cluster pays exactly one base activation even after switching slots',()=>{
  const {r,p,mob,pin,fire,step,events,traces}=arena('drill')
  const a=mob(0,-12)
  pin(a,4);fire(center(a),true)
  r.control(p,{...IDLE,gun:1})
  step(ticks('drill')-1)
  assert.equal(p.gun,1);assert.equal(events('hit').length,4)
  step()
  assert.equal(events('hive','timeout').length,1)
  const hit=events('hit').at(-1)
  assert.equal(hit.weapon,12);assert.equal(hit.gun,0)
  assert.equal(hit.d,Math.round(gun.dmg*gun.alt.mult*4*1.09*.97))
  assert.equal(traces('drill').length,0)
  step(100)
  assert.equal(events('hit').length,5)
})

test('a second body, teammate shot and newly raised wall cannot pierce a cluster',()=>{
  const {p,q,r,mob,pin,fire,wall,step,events,traces}=arena('drill',2)
  const a=mob(0,-12)
  pin(a,3);fire(center(a),true)
  const [mark]=traces('drill')
  fire(mark,false,q)
  assert.equal(events('hive','break').length,0)
  const blocker=mob(.15,-6)
  fire(mark)
  assert.ok(blocker.hp<5000)
  blocker.x=8
  wall(0,-4,2,.1)
  fire(mark)
  assert.equal(onDrill(p,mark,r.map),false)
  step(120)
  assert.equal(events('hive','break').length+events('hive','timeout').length,0)
  assert.equal(events('hive','cancel').length,1)
})

test('two shooters can mark and break the same host independently, with a single receipt per committed V',()=>{
  const {p,q,mob,pin,ready,fire,traces,step,events}=arena('drill',2)
  const a=mob(0,-9)
  pin(a,3,p);pin(a,5,q)
  assert.equal(ready(p).pins,3);assert.equal(ready(q).pins,5)
  fire(center(a),true,p)
  assert.equal(ready(q).pins,5)
  fire(center(a),true,q)
  const [pa]=traces('drill',p),[qa]=traces('drill',q)
  assert.notEqual(pa.id,qa.id)
  assert.equal(pa.pins,3);assert.equal(qa.pins,5)
  fire(pa,false,p)
  assert.equal(traces('drill',q).length,1)
  const ammo=p.ammo[0]
  assert.equal(fire(pa,true,p),false)
  assert.equal(p.ammo[0],ammo)
  fire(qa,false,q);step(120)
  assert.deepEqual(events('hive','break').map(h=>[h.by,h.pins]),[[p.id,3],[q.id,5]])
  assert.equal(events('hive','timeout').length,0)
})

test('a player with one needle cannot borrow another player’s second anchor, even for a simultaneous wire',()=>{
  const {p,q,mob,pin,ready,fire,traces,events}=arena('wire',2)
  const a=mob(-2,-10),b=mob(2,-10)
  pin(a,1,p);pin(b,1,q)
  assert.equal(ready(p).mode,'swarm')
  assert.equal(ready(q).mode,'swarm')
  pin(b,1,p);pin(a,1,q)
  fire(center(a),true,p)
  assert.equal(traces('sting',p).length,0)
  assert.equal(traces('sting',q).length,2)
  fire(center(b),true,q)
  assert.equal(traces('wire',p).length,1)
  assert.equal(traces('wire',q).length,1)
  assert.deepEqual(events('hive','hit').map(h=>h.by),[p.id,p.id,q.id,q.id])
})

test('dead or removed hosts invalidate old pins and all unspent drill damage, even when encounter IDs are reused',()=>{
  for(const when of ['pinned','armed'])for(const remove of [false,true]){
    const {r,mob,pin,ready,fire,traces,step,events}=arena('drill')
    const a=mob(0,-10)
    pin(a,3)
    if(when==='armed')fire(center(a),true)
    if(remove)r.enemies.splice(r.enemies.indexOf(a),1)
    else a.hp=0
    const b=mob(0,-10,{id:a.id})
    assert.equal(ready().pins,0)
    assert.equal(traces('drill').length,0)
    assert.equal(fire(center(b),true),false)
    step(150)
    assert.equal(b.hp,5000)
    assert.equal(events('hit').length,3)
  }
})

test('offline, downed, removed, unequipped and expired owners cannot leak a late payload to another seat',()=>{
  for(const mode of ['drill','wire'])for(const cause of ['offline','removed','down','gear','end']){
    const {p,r,mob,pin,fire,traces,step,events}=arena(mode,2)
    const a=mob(-2,-10),b=mob(2,-10)
    pin(a,3)
    if(mode==='wire')pin(b)
    assert.ok(fire(center(a),true))
    assert.equal(traces(mode).length,1)
    const paid=events('hit').length,runner=mob(0,-10)
    if(cause==='offline')p.online=false
    if(cause==='removed')r.players=r.players.filter(q=>q!==p)
    if(cause==='down')p.hp=0
    if(cause==='gear')p.gear[0]={...p.gear[0]}
    if(cause==='end')p.hive=undefined
    assert.equal(traces(mode).length,0)
    step()
    p.online=true
    step(160)
    assert.equal(runner.hp,5000)
    assert.equal(events('hit').length,paid)
    assert.equal(r.weaponEffects.length,0)
  }
})

test('the submitted firing frame determines a moving-cluster hit, but new solid cover still prevents payoff',()=>{
  for(const blocked of [true,false]){
    const {r,mob,pin,fire,step,wall,traces,events}=arena('drill')
    const a=mob(0,-10)
    pin(a,3);fire(center(a),true);step(34)
    r.remember()
    const tick=r.t,[mark]=traces('drill')
    a.x=2;step(6);r.remember()
    if(blocked)wall(1,-5,.3,.05)
    fire(mark,false,undefined,tick)
    assert.equal(events('hive','break').length,blocked?0:1)
    step(120)
    assert.equal(events('hive','timeout').length,0)
  }
})

test('full effect budget denies an upgrade without consuming ammo, cooldown or its pins',()=>{
  for(const mode of ['wire','drill']){
    const {p,r,mob,pin,fire,ready,events,step}=arena(mode)
    const a=mob(0,-10),b=mob(3,-10)
    pin(a,3)
    if(mode==='wire')pin(b)
    step(12)
    const plan=ready(),ammo=p.ammo[0]
    assert.equal(plan.mode,mode)
    while(r.weaponEffects.length<96)r.weaponEffects.push({mode:'reserved',p})
    assert.equal(fire(plan.from,true),false)
    assert.deepEqual(ready(),plan)
    assert.equal(events('hive').length,0)
    assert.equal(p.ammo[0],ammo);assert.ok(p.refire<=0)
  }
})

test('a legendary hive grants no extra chain, inherited rune or new needle from wire damage',()=>{
  const {p,mob,pin,fire,step,events,traces}=arena('wire')
  p.gear[0]={gun:12,level:0,rarity:3,affix:6}
  const a=mob(-2,-10),b=mob(2,-10),c=mob(0,-10)
  pin(a,3);pin(b,3)
  p.runes=1;p.arcHits=3
  const before=events('hit').length
  fire(center(b),true);step()
  const extra=events('hit').slice(before)
  assert.equal(extra.length,3)
  assert.ok(extra.some(h=>h.mob===c.id))
  assert.ok(extra.every(h=>h.source==='gun'))
  assert.equal(new Set(extra.map(h=>h.activation)).size,1)
  assert.equal(p.arcHits,3)
  assert.equal(traces('sting').length,0)
})
