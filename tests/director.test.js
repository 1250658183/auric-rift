import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {arriveWave,formationSpot,entryFlank,rewardBounty} from '../server/director.js'
import {factions} from '../shared/factions.js'
import {affixPool} from '../shared/loot.js'
import {dist,point} from '../shared/rules.js'

function start(zone=0,seats=1,hard=false,seed=256){
  const r=new Run('BREACH',seats===1,seed)
  for(let i=0;i<seats;i++)r.join('追猎者'+i,i%3)
  r.start(hard)
  if(zone){r.act=zone;r.begin()}
  for(const p of r.players)p.inv=500
  return r
}
const advance=(r,ticks)=>{for(let i=0;i<ticks;i++)r.step(new Map())}
const beats=r=>r.events.filter(e=>e.type==='encounter').map(e=>e.beat)
test('opening has regional pairs, tightly spaced scouts, a lull, pincer and surge at the same headcount',()=>{
  const pairs=[['spotter','stalker'],['bulwark','mender'],['runner','weaver'],['jammer','guard']]
  for(const zone of [0,1,2,3])for(const seats of [1,2,3,4]){
    const r=start(zone,seats)
    const budget=r.total,entries=[]
    assert.deepEqual(r.queue.slice(1,3),pairs[zone])
    assert.deepEqual([...new Set(r.director.map(b=>b.beat))],['scout','pressure','surge'])
    const ids=new Set()
    for(let t=0;t<1200&&r.queue.length;t++){
      advance(r,1)
      for(const e of r.enemies)if(!ids.has(e.id)){
        entries.push(t);ids.add(e.id)
        const j=entries.length-1
        if(j===1||j===2)assert.equal(r.snapshot().mobs.find(f=>f.id===e.id).biome,zone)
        assert.equal(e.duration,1.2)
        if(j){
          const gap=t-entries[j-1]
          if(r.director[j].start)assert.ok(gap>=45, 'recovery between bursts, ticks='+gap)
          else assert.ok(gap<=11,'within burst, ticks='+gap)
        }
        // Isolate the arrival schedule from elite burst resistance.
        if(e.elite)e.hp=1
        harm(r,r.players[0],e,1e7)
      }
      assert.equal(r.fallen+r.queue.length,budget)
    }
    assert.equal(ids.size,budget)
    assert.deepEqual([...new Set(beats(r))],['scout','pressure','surge'])
    assert.ok(r.events.filter(e=>e.type==='encounter').every(e=>e.label&&Number.isFinite(e.pos.y)))
  }
})

test('telegraph never shortens on hard, no attack or pursuit for exactly 72 ticks, live cap holds',()=>{
  for(const hard of [false,true]){
    const r=start(2,2,hard)
    advance(r,1)
    const e=r.enemies[0],pos=point(e)
    advance(r,71)
    assert.equal(e.phase,'spawn')
    assert.ok(Math.abs(e.progress-71/72)<1e-8)
    assert.deepEqual(point(e),pos)
    advance(r,1)
    assert.equal(e.phase,'move')
    advance(r,480)
    assert.equal(r.enemies.length,10)
    assert.equal(r.enemies.length+r.queue.length,r.total)
    assert.ok(r.events.some(e=>e.type==='wind'))
  }
})

test('rescue breaks flank placement and delays next burst; special slots and boss arrivals stay separate',()=>{
  const r=start(1,2)
  function shift(room){
    room.queue.shift()
    return arriveWave(room,{x:0,y:0,z:1},0,0)
  }
  const twin=start(1,2)
  shift(twin);shift(twin)
  const delay=shift(twin)
  r.players[1].hp=0
  shift(r);shift(r)
  assert.ok(shift(r)>delay+1)
  shift(r);shift(twin)
  const first=entryFlank(twin)
  assert.equal(Math.abs(first),1)
  assert.equal(entryFlank(r),0)
  shift(twin)
  assert.equal(entryFlank(twin),-first)
  r.wave(4)
  assert.equal(r.director,null)
  assert.equal(r.queue[0],'guard')
  assert.equal(entryFlank(r),0)
})

function courier(){
  const r=start(0,2)
  r.directorRand=()=>0
  r.wave(1)
  const count=r.total
  for(let i=0;i<500;i++){
    advance(r,1)
    const e=r.enemies.find(e=>e.bounty)
    if(e){
      assert.equal(r.snapshot().mobs.find(f=>f.id===e.id).bounty,e.bounty)
      assert.ok(e.bounty>r.time+11)
      assert.equal(r.enemies.length+r.queue.length,count)
      assert.ok(beats(r).includes('bounty'))
      return {r,e}
    }
  }
  assert.fail('courier did not arrive')
}
test('a running courier pays each seat a private legendary on capture, once, never twice in the zone',()=>{
  const {r,e}=courier(),origin=point(e)
  advance(r,102)
  assert.ok(dist(e,origin)>1)
  assert.equal(e.phase,'move')
  assert.equal(e.pattern,0)
  const balances=r.players.map(p=>p.coins)
  harm(r,r.players[0],e,1e7)
  rewardBounty(r,e)
  assert.equal(beats(r).filter(beat=>beat==='reward').length,1)
  for(const [i,p] of r.players.entries()){
    assert.equal(p.coins-balances[i],i===0?13:12)
    const gifts=p.offers.filter(o=>o.rarity===3)
    assert.equal(gifts.length,1)
    assert.ok(gifts[0].ground&&dist(gifts[0].ground,e)<3)
    assert.ok(affixPool(gifts[0].gun,3).includes(gifts[0].affix))
  }
  r.wave(2)
  assert.ok(!r.director.some(part=>part.courier))
})
test('a missed courier leaves without a kill, drop or reward and never blocks progression',()=>{
  const {r,e}=courier(),deadline=e.bounty
  while(r.time<deadline-.03)advance(r,1)
  assert.ok(e.hp>0)
  advance(r,3)
  assert.equal(e.hp,0)
  assert.equal(r.fallen,1)
  assert.equal(beats(r).filter(beat=>beat==='escape').length,1)
  for(const p of r.players){
    assert.equal(p.kills,0)
    assert.equal(p.offers.length,0)
  }
  for(let i=0;i<900&&r.phase==='play';i++){
    for(const e of r.enemies)if(e.hp)harm(r,r.players[0],e,1e7)
    advance(r,1)
  }
  assert.equal(r.phase,'forge')
})

test('escapes resolve before damage on the deadline tick and pause freezes the gate',()=>{
  const {r,e}=courier()
  r.paused=true
  const time=r.time
  advance(r,100)
  assert.equal(r.time,time)
  r.paused=false
  r.time=e.bounty-1/60
  e.hp=1
  e.status={by:r.players[0].id,element:'ember',next:r.time,until:r.time+1}
  advance(r,1)
  assert.equal(e.hp,0)
  assert.equal(beats(r).at(-1),'escape')
  assert.equal(r.players[0].kills,0)
  assert.equal(r.players[0].coins,0)
})

test('every field camp fields the full local roster at the new budget, even with a courier or an outpost',()=>{
  const all=factions.flatMap(f=>f.roles)
  for(const [zone,{roles}] of factions.entries())for(const seats of [1,2,3,4]){
    const r=start(zone,seats)
    let count=0,local=0
    for(let group=1;group<=4;group++){
      if(group>1){
        r.enemies=[]
        r.spawn('guard',false,r.map.points[group-1]).post=group-1
        r.wave(group-1)
      }
      const units=r.queue.filter(k=>all.includes(k))
      assert.deepEqual(new Set(units),new Set(roles))
      assert.equal(r.total,6+2*group+zone*2+Math.ceil((seats-1)*(3+group*.69))+(group===1&&!zone?0:2+zone+Math.floor(seats/2)))
      const pairs=new Map()
      r.director.forEach(({pair,courier},i)=>{
        if(!pair)return
        assert.ok(!courier&&roles.includes(r.queue[i]))
        if(!pairs.has(pair))pairs.set(pair,[])
        pairs.get(pair).push(r.queue[i])
      })
      assert.ok(pairs.size>0)
      for(const pair of pairs.values())assert.ok(pair.length===2&&pair.includes(roles[1])&&pair[0]!==pair[1])
      count+=r.total
      local+=units.length
    }
    // Four old specialists per zone. Ordinary field encounters now have a
    // local majority even after counting every sentry, core and flyby.
    assert.ok(local/count>.55)
  }
})

test('paired entry rejects crowded points, occlusion and rescue, with no fallback teleport',()=>{
  const p={x:0,y:0,z:0,hp:1},ally={x:0,y:0,z:16,base:0,hp:1,pair:1,squad:1,side:1}
  const safe={x:7,y:0,z:16}
  const room={group:1,director:[{pair:1}],queue:[],enemies:[ally],online:[p],alive:[p],
    map:{w:70,d:70,blocks:[],spawns:[{x:0,y:0,z:8},{x:1,y:0,z:16},safe]}}
  assert.equal(formationSpot(room,'banner'),safe)
  room.map.blocks.push({x:3.5,z:16,w:.5,d:1,h:6})
  assert.equal(formationSpot(room,'banner'),undefined)
  room.map.blocks=[]
  room.online.push({hp:0})
  assert.equal(formationSpot(room,'banner'),undefined)
  room.online.pop()
  ally.hp=0
  assert.equal(formationSpot(room,'banner'),undefined)
})

test('one- and four-seat openings deliver a real linked strike without flooding the arena',()=>{
  for(const [zone,{roles}] of factions.entries())for(const seats of [1,4]){
    const r=start(zone,seats)
    let linked=false
    for(let i=0;i<420;i++){
      advance(r,1)
      const fields=r.danger.filter(h=>h.type==='formation')
      assert.ok(new Set(fields.map(h=>h.owner)).size<=4)
      for(const h of fields){
        assert.ok(new Set(fields.filter(f=>f.to===h.to).map(f=>f.owner)).size<=2)
        assert.ok(new Set(fields.filter(f=>f.role===h.role).map(f=>f.owner)).size<=2)
      }
      const event=r.events.find(h=>h.type==='formation'&&h.intent==='link')
      if(!event)continue
      const f=r.enemies.find(m=>m.id===event.partner)
      assert.ok(roles.includes(f.role)&&f.role!==roles[1])
      assert.equal(event.role,roles[1])
      linked=true;break
    }
    assert.ok(linked,roles[1]+' failed to coordinate at '+seats+' seats')
  }
})
