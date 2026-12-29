import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {districtLane,forwardLane} from '../server/district-tactics.js'
import {arriveWave,formationSpot} from '../server/director.js'
import {tacticName} from '../shared/district-guide.js'
import {IDLE,dist,free,line,point} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'

const cases=[
  [1,0,'gallery','angler','crab'],[1,1,'canal','angler','jelly'],
  [2,1,'high','bellows','kiln'],[2,0,'low','bellows','wheelhound'],
  [3,0,'inner','prismid','warden'],[3,1,'outer','prismid','dial']
]
function scene(zone,seed,seats=1,swap=false){
  const r=new Run('POST',seats===1,seed)
  for(let i=0;i<seats;i++)r.join('P'+i,i%3)
  r.start(0)
  if(swap)r.zones=[0,2,1,3]
  r.act=r.zones.indexOf(zone)
  r.begin()
  return r
}
const advance=(r,n)=>{for(let i=0;i<n;i++)r.step(new Map())}
function walkIn(r){
  const [x,z]=[null,[12.5,76],[-14.75,93.75],[14,70]][r.zone]
  for(const p of r.players)Object.assign(p,{x,z,y:ground(r.map,x,z),inv:0})
  r.wave(1)
}

for(const [zone,seed,key,caller,helper] of cases){
  test(key+' holds two ordinary slots across seat counts, route swaps and a courier',()=>{
    for(const seats of [1,2,3,4]){
      const r=scene(zone,seed,seats,seats%2===0)
      const old=scene(zone,seed,seats,seats%2===0)
      for(const room of [r,old]){
        room.directorRand=()=>0
        room.spawn('guard',false,room.map.points[1]).post=1
      }
      old.wave(1);walkIn(r)
      assert.equal(old.tempo.district,undefined)
      assert.equal(r.snapshot().tempo.district,key)
      assert.equal(r.total,old.total)
      assert.deepEqual(r.queue.toSorted(),old.queue.toSorted())
      assert.equal(r.queue.at(-4),old.queue.at(-4))
      assert.deepEqual(r.director.map(d=>d.courier),old.director.map(d=>d.courier))
      for(const role of ['ray','hawk'])assert.equal(r.queue.indexOf(role),old.queue.indexOf(role))
      assert.equal(r.rand(),old.rand())
      assert.equal(r.lootRand(),old.lootRand())
      const assignments=r.director.flatMap((p,i)=>p.district?[i]:[])
      assert.equal(assignments.length,2)
      const [a,b]=assignments
      assert.deepEqual([r.queue[a],r.queue[b]],[caller,helper])
      assert.equal(r.director[a].pair,r.director[b].pair)
      assert.equal(r.director[b].beat,'scout')
      assert.ok(r.director[0].label.includes(tacticName(zone,key)))
    }
  })

  test(key+' starts together and remains interruptible throughout the visible breach',()=>{
    const r=scene(zone,seed)
    walkIn(r)
    advance(r,28)
    const [a,b]=r.enemies.filter(e=>e.district)
    assert.deepEqual([a.role,b.role],[caller,helper])
    assert.equal(a.pair,b.pair)
    assert.equal(a.district,key)
    assert.equal(b.district,key)
    for(const e of [a,b]){
      assert.equal(e.phase,'spawn')
      assert.equal(e.duration,1.2)
      assert.ok(free(e.x,e.z,.78,r.map,e.base))
      assert.ok(dist(e,r.players[0])>=9.5)
    }
    assert.ok(dist(a,b)>=3.5&&dist(a,b)<=14)
    advance(r,108)
    assert.ok(r.events.some(e=>e.intent==='link'&&e.owner===a.id&&e.partner===b.id))
  })
}

test('both real wind jumps reserve space at the pad and never designate a flying rider',()=>{
  for(const [zone,seed,key] of cases.filter(c=>c[0]!==2)){
    const r=scene(zone,seed),[p]=r.players
    r.group=2;r.queue=[];r.visited=5;r.depart();r.patrol=true
    const [landing,{x,y,z}]=r.map.pads
    Object.assign(p,{x,y,z,air:false,inv:0})
    r.step(new Map([[p.id,{...IDLE,n:1,jump:true,pad:2}]]))
    for(let tick=0;tick<190&&r.site!==1;tick++)advance(r,1)
    assert.equal(p.flight,1)
    assert.equal(r.tempo.district,key)
    advance(r,28)
    const pair=r.enemies.filter(e=>e.district)
    assert.equal(pair.length,2)
    for(const e of pair){
      assert.ok(dist(e,landing)>=10)
      assert.equal(e.aggro,undefined)
      assert.equal(e.victim,0)
    }
    advance(r,108)
    assert.equal(p.flight,0)
    assert.ok(r.events.some(e=>e.intent==='link'&&e.owner===pair[0].id&&e.partner===pair[1].id))
  }
})

test('a blocked district and a rescue both release their reserved positions',()=>{
  const r=scene(3,0,2)
  walkIn(r)
  const part=r.director.find(d=>d.lead)
  const covered={...r.map,blocks:[{x:0,z:0,w:250,d:250,h:150}]}
  assert.equal(districtLane({map:covered,alive:r.alive,enemies:[],site:1,zone:3},part),undefined)
  while(r.queue.length){
    const key=r.queue.shift()
    const next=r.director[r.director.length-r.queue.length-1]
    if(next.lead){
      const spot=formationSpot(r,key)
      const e=r.spawn(key,false,spot,true)
      arriveWave(r,e,0,0)
      r.players[1].hp=0
      assert.equal(formationSpot(r,r.queue.shift()),undefined)
      return
    }
  }
  assert.fail('missing lead pair')
})

test('elite lanes check range, cover and the nearest other player before dispatch',()=>{
  const p={x:0,y:0,z:0,yaw:0},side={x:8,y:0,z:-8},rear={x:17,y:0,z:-12}
  const map={w:60,d:60,blocks:[],spawns:[side,rear]}
  const r={map,alive:[p],enemies:[],site:1}
  map.points=[null,side]
  assert.equal(forwardLane(r,'guard',true),side)
  assert.equal(forwardLane(r,'wing',true),rear)
  r.alive.push({...p,x:10,z:-7})
  assert.equal(forwardLane(r,'guard',true),undefined)
  r.alive.pop()
  map.blocks.push({x:4,z:-4,w:1,d:1,h:6})
  assert.ok(!line(point(p,1),point(side,1),map))
  assert.equal(forwardLane(r,'guard',true),undefined)
})
