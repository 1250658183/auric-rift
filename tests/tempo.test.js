import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {attackBudget,focusLane,stepTempo} from '../server/tempo.js'
import {formationSpot,arriveWave} from '../server/director.js'
import {dist,free,line,point} from '../shared/rules.js'
import {ground} from '../shared/maps.js'

function run(seed=0,seats=1){
  const room=new Run('WEST',seats===1,seed)
  for(let i=0;i<seats;i++)room.join('P'+i,i%3)
  room.start(0)
  return room
}
function enter(r){
  for(const p of r.players){
    const x=-21+p.slot*.85,z=90+p.slot*.18
    Object.assign(p,{x,z,y:ground(r.map,x,z),inv:0})
  }
  r.wave(1)
}
const advance=(r,n)=>{for(let i=0;i<n;i++)r.step(new Map())}

test('field timing only applies to regular encounters after the tutorial, and expires on exit',()=>{
  const r=run()
  assert.equal(r.tempo,null)
  for(let act=0;act<4;act++){
    r.act=act;r.begin()
    assert.equal(!!r.tempo,act>0)
    for(const site of [1,2,3]){
      r.wave(site)
      assert.equal(r.snapshot().tempo.beat,'probe')
      assert.equal(r.tempo.market,undefined,'no market deployment from the remote starting area')
      r.depart()
      assert.equal(r.snapshot().tempo,undefined)
    }
    r.wave(4)
    assert.equal(r.tempo,null)
  }
})

test('a stationary shooter earns a covered, bounded focus which follows neither a dodge nor a hidden player',()=>{
  const r=run(0,2),[a,b]=r.players
  enter(r);stepTempo(r)
  a.shots+=3;r.time=1.5;stepTempo(r)
  assert.equal(r.tempo.focus,a.id)
  assert.equal(r.snapshot().tempo.beat,'cross')
  assert.equal(attackBudget(r,{},a),4)
  const e=r.map.bazaar.routes.street[3]
  assert.equal(focusLane(r,{...e,tauntUntil:2}),undefined)
  assert.equal(focusLane(r,e),a)
  assert.equal(focusLane(r,e),undefined)
  a.x+=2.2;b.hide=2;r.time+=.05;stepTempo(r)
  assert.equal(r.tempo.focus,undefined)
  r.time+=3.85;stepTempo(r)
  assert.equal(r.tempo.beat,'recover')
  assert.equal(attackBudget(r,{},a),1)
  r.time+=.85;stepTempo(r)
  assert.equal(r.tempo.beat,'probe')
})

test('only real hurts contribute to peak pressure. Knockdown, rescue and re-entry have bounded relief',()=>{
  const r=run(1,2),[a,b]=r.players
  enter(r)
  a.inv=.1;r.hurt(a,50,b);stepTempo(r)
  assert.equal(r.tempo.peak,0)
  a.inv=0;r.hurt(a,43,b);stepTempo(r)
  assert.equal(r.tempo.peak,43)
  assert.equal(r.tempo.beat,'ease')
  assert.equal(attackBudget(r,{},a),1)
  assert.equal(attackBudget(r,{},b),2)
  r.hurt(b,900,a);stepTempo(r)
  assert.equal(r.tempo.beat,'recover')
  r.time+=2.3;stepTempo(r)
  assert.equal(r.tempo.beat,'probe','a permanent down cannot lock the encounter')
  b.saved=true;stepTempo(r)
  assert.equal(r.tempo.beat,'recover')
  b.saved=false;r.revive(b,a);stepTempo(r)
  assert.equal(r.tempo.beat,'recover')
  r.time+=1.1;stepTempo(r)
  assert.equal(r.tempo.beat,'probe')
})

test('one fan counts once. Closing projectile and another wind-up ease pressure without erasing existing attacks',()=>{
  const r=run(),[p]=r.players
  enter(r)
  r.enemies=[{id:300,hp:5,victim:p.id,phase:'wind'}]
  r.danger=[1,2,3].map(i=>({id:i,owner:300,to:p.id,type:'formation',life:.5}))
  stepTempo(r);assert.equal(r.tempo.incoming,1)
  const b={x:p.x,z:p.z-3,y:p.y+1,vx:0,vz:10,vy:0,ttl:.6}
  r.projectiles=[{...b,id:301},{...b,id:303,vz:-10}]
  r.enemies.push({id:302,hp:10,victim:p.id,phase:'strike'})
  stepTempo(r)
  assert.equal(r.tempo.incoming,3)
  assert.equal(r.tempo.beat,'ease')
  assert.equal(r.danger.length,3)
  assert.equal(r.projectiles.length,2)
  r.time=1.31;stepTempo(r)
  assert.equal(r.tempo.beat,'recover')
})

test('same seed replays the layout, rematch swaps it, and the ordinary roster and loot stream are conserved',()=>{
  for(const n of [1,2,3,4]){
    const a=run(42,n),b=run(42,n),c=run(42,n)
    c.marketOffset^=1
    for(const r of [a,b,c])enter(r)
    assert.deepEqual(a.queue,b.queue)
    assert.deepEqual(a.queue.slice(0,2),['jackal','sapper'])
    assert.deepEqual(c.queue.slice(0,2),['banner','kestrel'])
    assert.deepEqual(a.queue.toSorted(),c.queue.toSorted())
    assert.equal(a.lootRand(),c.lootRand())
    assert.equal(a.directorRand(),c.directorRand())
    assert.equal(a.rand(),c.rand())
    a.start(0);enter(a)
    assert.equal(a.tempo.market,'slope')
  }
})

test('both market pairs arrive in sight and at safe distances after the same 72-tick warning',()=>{
  for(const n of [1,2,3,4])for(const seed of [0,1]){
    const r=run(seed,n)
    enter(r);advance(r,4)
    const [a,b]=r.enemies
    assert.equal(a.market,r.tempo.market)
    assert.equal(a.market,b.market)
    assert.equal(a.pair,b.pair)
    assert.equal(a.aggro,b.aggro)
    const p=r.alive.find(p=>p.id===a.aggro)
    assert.ok(p)
    for(const e of [a,b]){
      assert.equal(e.duration,1.2)
      assert.ok(free(e.x,e.z,.67,r.map,e.base))
      assert.ok(r.players.every(q=>dist(e,q)>=9.5))
      assert.ok(line(point(e,.85),point(p,1.1),r.map))
    }
    assert.ok(dist(a,b)>=3.5&&dist(a,b)<=14)
    advance(r,68)
    assert.equal(a.phase,'spawn')
    if(n===1){
      advance(r,70)
      assert.ok(r.events.some(f=>f.type==='formation'&&f.intent==='link'&&f.owner===a.id&&f.partner===b.id))
    }
  }
})

test('an occupied reserved position or a fallen player invalidates the second placement',()=>{
  for(const down of [true,false]){
    const r=run(1,2)
    enter(r)
    const key=r.queue.shift(),spot=formationSpot(r,key)
    const e=r.spawn(key,false,spot,true)
    arriveWave(r,e,0,0)
    const reserved=r.director[1].preferred
    assert.ok(reserved)
    if(down)r.players[1].hp=0
    else Object.assign(r.players[1],reserved)
    const second=formationSpot(r,r.queue.shift())
    if(down)assert.equal(second,undefined)
    else assert.ok(!second||dist(second,reserved)>=9.5)
  }
})

test('a surviving patrol receives its own short lane without changing the roster or reserve slots',()=>{
  for(const n of [1,2,3,4])for(const seed of [0,1]){
    const r=run(seed,n),control=run(seed,n)
    for(const room of [r,control]){
      room.directorRand=()=>0
      room.spawn('guard',false,{x:-40,z:66}).post=1
    }
    enter(r)
    control.wave(1)
    assert.equal(r.total,control.total)
    assert.deepEqual(r.queue.toSorted(),control.queue.toSorted())
    assert.equal(r.queue[0],'spotter')
    assert.deepEqual(r.director.map(d=>d.courier),control.director.map(d=>d.courier))
    assert.equal(r.queue.indexOf('ray'),control.queue.indexOf('ray'))
    assert.equal(r.queue.at(-4),control.queue.at(-4))
    advance(r,28)
    const [leader,mate]=r.enemies.filter(e=>e.market)
    assert.equal(leader.pair,mate.pair)
    assert.equal(leader.role,seed?'banner':'jackal')
    assert.equal(mate.role,seed?'kestrel':'sapper')
    assert.ok(r.alive.every(p=>dist(p,leader)>=9.5&&dist(p,mate)>=9.5))
  }
})
