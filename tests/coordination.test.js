import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {prepare,stepEnemy,stepThreats} from '../server/ai.js'
import {harm} from '../server/arsenal.js'
import {investigate} from '../server/coordination.js'
import {DT,dist,angle,free,line,point} from '../shared/rules.js'
import {inFormation} from '../shared/factions.js'

function roomFor(market='slope'){
  const r=new Run('COORD',true,42)
  const p=r.join('枪手',0)
  r.start(false)
  Object.defineProperty(r,'map',{value:{index:0,w:40,d:40,blocks:[],pads:[],points:[{},{}]}})
  Object.assign(r,{group:2,site:1,queue:[],enemies:[],events:[],danger:[],drops:[],tempo:null})
  Object.assign(p,{x:0,y:0,z:0,vx:0,vz:0,inv:0,hide:0})
  const spawn=(role,x,z)=>{
    const e=r.spawn(role,false,{x,z})
    return Object.assign(e,{phase:'move',yaw:angle(e,p),market,pair:1,squad:2,biome:0,cool:0})
  }
  const low=market==='low'
  const lead=spawn(low?'jackal':'banner',0,-10)
  const mate=spawn(low?'sapper':'kestrel',9,-8)
  const cast=()=>prepare(lead,p,lead.role,r)
  const tick=()=>{
    r.time+=DT;r.t++
    for(const e of r.enemies)stepEnemy(e,r)
    stepThreats(r)
  }
  return {r,p,lead,mate,cast,tick}
}
const block=(x,z,w=1,d=1)=>({x,z,w,d,h:8,top:8})
for(const market of ['slope','low']){
  test(market+' uses its assigned market pair, locks both positions and leaves a lateral escape',()=>{
    const {r,p,lead,mate,tick}=roomFor(market)
    p.vx=4
    tick()
    const [first,next]=r.danger
    assert.equal(first.owner,lead.id)
    assert.equal(next.partner,mate.id)
    assert.equal(next.shape,market==='slope'?'lane':'disc')
    assert.ok(next.span-first.span>=.4)
    assert.ok(mate.cool>next.life)
    assert.equal(r.events.filter(e=>e.intent==='link').length,1)
    if(market==='low'){
      assert.ok(!inFormation(next,p))
      assert.ok(inFormation(next,{x:0,z:3.5}))
    }else{
      assert.ok(inFormation(next,{x:2.72,z:0}))
      assert.ok(!inFormation(next,{x:-3,z:0}))
    }
    const anchor=point(next),end=next.end&&point(next.end)
    for(let i=0;i<120&&r.danger.includes(next);i++){
      p.x=Math.max(-6,p.x-6*DT)
      tick()
      assert.deepEqual(point(next),anchor)
      assert.deepEqual(next.end,end)
    }
    assert.ok(r.events.some(e=>e.intent==='impact'&&e.id===next.id))
    assert.ok(!r.events.some(e=>e.type==='hurt'))
  })

  test(market+' holds its second attack during a rescue and never stacks another warning on the same rider',()=>{
    for(const reason of ['down','busy','other pair','stunned','blocked','already casting']){
      const {r,p,mate,cast}=roomFor(market)
      if(reason==='down')r.players.push({id:77,hp:0,online:true})
      if(reason==='busy')r.danger.push({type:'regional',life:.5,to:p.id})
      if(reason==='other pair')mate.pair=10
      if(reason==='stunned')mate.phase='stun'
      if(reason==='blocked')r.map.blocks.push(block(4.5,-9))
      if(reason==='already casting')mate.phase='wind'
      cast()
      assert.ok(r.danger.some(h=>h.type==='formation'))
      assert.ok(!r.danger.some(h=>h.partner),reason)
    }
  })
}

test('cancellation names the exact cast endpoint and only credits a same-tick kill or stagger',()=>{
  for(const mode of ['death','stun','distance','cover','missing','expired','stale']){
    for(const side of ['owner','partner']){
      const {r,p,lead,mate,cast}=roomFor()
      cast()
      const h=r.danger[1],victim=side==='owner'?lead:mate
      if(mode==='death')harm(r,p,victim,1e6)
      if(mode==='stun')harm(r,p,victim,victim.max*.24,true)
      if(mode==='distance')mate.x=26
      if(mode==='cover')r.map.blocks.push(block(4.5,-9))
      if(mode==='missing')r.enemies=r.enemies.filter(e=>e!==victim)
      if(mode==='expired')lead.action=''
      if(mode==='stale'){victim.phase='stun';victim.stoppedBy={by:77,t:r.t-1}}
      stepThreats(r)
      const event=r.events.find(e=>e.intent==='cancel'&&e.id===h.id)
      assert.equal(event?.reason,mode==='stale'?'stun':mode)
      assert.equal(event.broken,['stun','death','stale'].includes(mode)?victim.id:undefined)
      assert.equal(event.by,['stun','death'].includes(mode)?p.id:undefined)
    }
  }
})

test('after the blind corner, actors inspect a copy of the last sighting and never fire through cover',()=>{
  const {r,p,tick}=roomFor()
  const e=r.spawn('guard',false,{x:0,z:-11})
  Object.assign(e,{phase:'move',cool:0,yaw:0})
  r.enemies=[e]
  tick()
  r.map.blocks.push(block(0,-5,1.6,1.5))
  p.x=1;p.z=1
  tick()
  const last=point(e.order)
  p.x=-1;p.z=2
  tick()
  assert.deepEqual(point(e.order),last)
  let turned=false,reacquired=false
  for(let i=0;i<210;i++){
    const before=point(e),visible=line(point(e,1.1),point(p,1.13),r.map)
    tick()
    if(Math.abs(e.x)>2)turned=true
    assert.ok(dist(e,before)<.2)
    assert.ok(free(e.x,e.z,.525,r.map))
    if(e.phase==='wind'){
      assert.ok(visible)
      reacquired=true
      break
    }
  }
  assert.ok(turned&&reacquired)
})

test('a stalled pursuer tries a legal side step without moving the actor directly',()=>{
  const {r,p,lead:e}=roomFor()
  investigate(r,e,p,true,.53)
  r.map.blocks.push(block(0,-8.2,1,1))
  const before=point(e),first=investigate(r,e,p,false,.53)
  r.time+=.5
  const q=investigate(r,e,p,false,.53)
  assert.ok(Math.abs(q.x-first.x)>1)
  assert.ok(free(q.x,q.z,.53,r.map))
  assert.deepEqual(point(e),before)
})

test('breaking a link credits only a different, exposed player vulnerable at impact',()=>{
  for(const mode of ['covered','self','moved','hidden','immune','brief','down','offline','behind','wall']){
    const {r,p,mate,cast}=roomFor(mode==='behind'?'low':'slope')
    const ally={...p,id:r.uid(),x:5}
    r.players.push(ally)
    cast()
    const h=r.danger[1]
    assert.ok(h?.partner)
    if(mode==='moved')p.x=-6
    if(mode==='hidden')p.hide=1
    if(mode==='immune')p.inv=4
    if(mode==='brief')p.inv=.1
    if(mode==='down')p.hp=0
    if(mode==='offline')p.online=false
    if(mode==='wall')r.map.blocks.push(block(4.5,-4))
    harm(r,mode==='self'?p:ally,mate,1e6)
    stepThreats(r)
    const event=r.events.find(e=>e.intent==='cancel'&&e.id===h.id)
    assert.equal(event.covered,mode==='covered'||mode==='brief'?p.id:undefined,mode)
  }
})

test('a short dash can expire before the tell, but a rider landing or reviving gets space',()=>{
  for(const state of ['dash','landing','revive']){
    const {r,p,cast}=roomFor('low')
    if(state==='landing')p.flight=1
    p.inv=state==='revive'?2.7:.09
    cast()
    assert.equal(r.danger.some(h=>h.partner),state==='dash')
  }
})

test('a blocked prediction falls back to a clear diagonal without shooting through the wall',()=>{
  const {r,p,cast}=roomFor()
  p.vx=7
  r.map.blocks.push(block(6.88,-4,.3,.3))
  cast()
  const h=r.danger.find(h=>h.partner)
  assert.ok(h&&inFormation(h,{x:2.38,z:0}))
  assert.ok(!inFormation(h,{x:4.76,z:0}))
  assert.ok(line(point(h,.85),point(h.end,.85),r.map,.08))
})

test('a coordinated caller picks a second visible rider over a teammate already marked, never over a taunt',()=>{
  for(const taunt of [false,true]){
    const {r,p,lead,tick}=roomFor()
    const q={...p,id:r.uid(),slot:1,x:-2}
    r.players.push(q)
    if(taunt){lead.taunt=p.id;lead.tauntUntil=2}
    r.danger.push({type:'formation',life:1,to:p.id,owner:999,role:'banner'})
    tick()
    assert.equal(lead.victim,taunt?p.id:q.id)
    assert.equal(r.events.some(e=>e.intent==='link'&&e.to===q.id),!taunt)
  }
})
