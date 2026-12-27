import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ability,harm,shoot} from '../server/arsenal.js'
import {placeLookouts,patrol,tracks} from '../server/outpost.js'
import {dist,angle,free,line,point,EYE,IDLE,guns} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'
import {weak,sight} from '../shared/target.js'

function setup(m,n=1,hard=false){
  const room=new Run('SENTRY',n===1,967+m.index)
  for(let i=0;i<n;i++)room.join('行者'+i,2)
  room.start(hard);room.act=m.index;room.begin()
  room.enemies=[];room.queue=[];room.visited=1;room.depart();room.patrol=true
  room.events=[]
  return room
}
function stand(p,m,x,z){
  assert.ok(free(x,z,.37,m))
  Object.assign(p,{x,y:ground(m,x,z),z,inv:0})
}
function aim(p,e){
  const at=weak(e)
  p.yaw=angle(p,at);p.pitch=Math.atan2(at.y-p.y-EYE,dist(p,at))
  return {...IDLE,yaw:p.yaw,pitch:p.pitch,n:1,fire:true,gun:p.gun}
}
function near(p,m,e,range=7){
  for(let i=0;i<32;i++){
    const x=e.x+range*Math.sin(i*2.4),z=e.z+range*Math.cos(i*2.4)
    if(free(x,z,.5,m)&&line(point({x,y:ground(m,x,z),z},EYE),weak(e),m)){
      stand(p,m,x,z)
      return
    }
  }
  assert.fail('no approach')
}
function finish(room,preserve){
  room.enemies=room.enemies.filter(e=>e.post)
  room.queue=[];room.next=-1
  room.step(new Map())
  if(preserve)assert.ok(room.enemies.includes(preserve))
}
for(const m of maps){
  const [upper,lower]=m.trails
  test(m.name+' starts ranged contact only with the centre pellet or a direct rail hit',()=>{
    for(const gun of [1,2]){
      const room=setup(m),[p]=room.players
      room.step(new Map())
      const e=room.enemies.find(q=>q.post===upper.site)
      stand(p,m,upper.x,upper.z);p.gun=gun
      aim(p,e)
      const spot=weak(e),eye=point(p,EYE)
      assert.equal(sight(p,room.enemies,m).id,e.id)
      if(gun===1){
        const g=guns[gun],theta=(g.pellets-1)*2.4
        p.yaw-=Math.cos(theta)*g.cone
        p.pitch-=Math.sin(theta)*g.cone
        assert.notEqual(sight(p,room.enemies,m).id,e.id)
      }else{
        // A star lies on the same sight line. Piercing it still leaves
        // the passive guard behind it at rest.
        const t=.39
        room.projectiles.push({x:eye.x+(spot.x-eye.x)*t,y:eye.y+(spot.y-eye.y)*t,z:eye.z+(spot.z-eye.z)*t,
          seek:p.id,vx:0,vy:0,vz:0})
      }
      shoot(room,p,{n:1})
      if(gun===2)assert.equal(room.projectiles.length,0)
      const vitality=()=>e.hp+e.sh+e.ar,max=e.max+e.shMax+e.arMax
      assert.equal(vitality(),max)
      assert.equal(room.group,1)
      aim(p,e);shoot(room,p,{n:2})
      assert.equal(room.site,upper.site)
      assert.ok(vitality()<max)
    }
  })
  test(upper.name+' offers a critical hit for the full patrol and '+lower.name+' keeps low cover',()=>{
    for(const t of [upper,lower]){
      const room=setup(m),p=room.players[0]
      room.step(new Map())
      assert.equal(room.enemies.length,2)
      const e=room.enemies.find(q=>q.post===t.site)
      stand(p,m,t.x,t.z)
      const speeds=[]
      for(let i=0;i<450;i++){
        patrol(e,room)
        assert.ok(free(e.x,e.z,.7,m))
        assert.equal(e.y,ground(m,e.x,e.z))
        assert.equal(e.post,t.site)
        speeds.push(Math.hypot(e.vx,e.vz))
        aim(p,e)
        const hit=sight(p,room.enemies,m)
        assert.equal(hit.id===e.id&&!!hit.critical,t.high)
        assert.equal(line(point(p,EYE),weak(e),m),t.high)
      }
      assert.ok(Math.min(...speeds)<.02&&Math.max(...speeds)>2.5)
      if(!t.high){
        shoot(room,p,{n:1})
        assert.equal(e.hp,e.max)
        assert.equal(room.events.filter(q=>q.type==='wave').length,0)
      }
    }
  })
  test(m.name+' high shot starts exactly one regular wave and preserves the other fork',()=>{
    for(const n of [1,2,4])for(const hard of [true,false]){
      const room=setup(m,n,hard),p=room.players[0]
      room.step(new Map())
      const e=room.enemies.find(q=>q.post===upper.site),other=room.enemies.find(q=>q!==e)
      const normal=setup(m,n,hard)
      normal.wave(upper.site)
      stand(p,m,upper.x,upper.z)
      assert.ok(dist(p,m.points[upper.site])>18.5)
      const at=room.t
      const c=aim(p,e)
      room.remember()
      for(let i=0;i<14;i++){room.step(new Map());if(hard||i%3===2)room.remember()}
      room.step(new Map([[p.id,{...c,at}]]))
      assert.equal(room.site,upper.site)
      assert.equal(room.group,2)
      assert.deepEqual(room.travel,[])
      assert.equal(e.post,0)
      assert.equal(room.total,normal.total)
      assert.equal(room.queue.length,room.total-2)
      const s=room.snapshot()
      assert.equal(s.events.filter(e=>e.type==='wave').length,1)
      assert.ok(s.events.some(q=>q.type==='wave'&&q.by===p.id))
      assert.ok(s.events.some(q=>q.type==='hit'&&q.mob===e.id&&q.crit))
      assert.equal(s.mobs.filter(e=>e.post).length,1)
      assert.equal(s.mobs.find(e=>e.post).id,other.id)
      const rays=s.mobs.filter(q=>q.kind==='ray')
      assert.equal(rays.length,1)
      assert.equal(room.queue.filter(kind=>kind==='ray').length+rays.length,normal.queue.filter(kind=>kind==='ray').length)
      assert.ok(s.events.some(q=>q.type==='wave'&&q.answer===true))
      assert.ok(room.alive.every(q=>dist(q,rays[0])>=11))
      assert.ok(line(point(p,1.16),point(rays[0],.62),m))
      finish(room,other)
      assert.equal(room.phase,'forge')
      assert.equal(room.visited,1|1<<upper.site)
      for(const q of room.players)room.choose(q,q.options[0])
      room.step(new Map())
      assert.deepEqual(room.travel,[lower.site])
      placeLookouts(room)
      assert.equal(room.enemies.length,1)
      near(p,m,other)
      room.step(new Map())
      assert.equal(room.site,lower.site)
      assert.equal(other.post,0)
      assert.equal(room.group,3)
      finish(room)
      assert.equal(room.visited,7)
      assert.deepEqual(room.travel,[3])
    }
  })
  test(m.name+' simultaneous shots from opposite sides never skip the second objective',()=>{
    for(const first of [1,2]){
      const room=setup(m,2)
      room.step(new Map())
      const shots=new Map()
      for(const [i,p] of room.players.entries()){
        const e=room.enemies.find(q=>q.post===(i?3-first:first))
        near(p,m,e)
        shots.set(p.id,aim(p,e))
      }
      room.step(shots)
      assert.equal(room.group,2)
      assert.equal(room.site,first)
      assert.equal(room.events.filter(q=>q.type==='wave').length,1)
      assert.equal(room.events.filter(q=>q.type==='reinforce').length,1)
      assert.equal(room.events.filter(q=>q.type==='hit').length,2)
      assert.equal(room.total,room.fallen+room.enemies.filter(q=>q.hp).length+room.queue.length)
      finish(room)
      assert.equal(room.phase,'forge')
      room.advance()
      assert.deepEqual(room.travel,[3-first])
      room.step(new Map())
      assert.ok(room.group===3||room.travel[0]===3-first)
      assert.equal(room.visited,1|1<<first)
      assert.ok(!room.enemies.some(e=>e.post))
    }
  })
  test(m.name+' skills and splash cannot pull a resting patrol',()=>{
    const room=setup(m)
    room.step(new Map())
    const e=room.enemies[0],p=room.players[0]
    near(p,m,e)
    for(const hero of [0,1,2]){
      p.hero=hero;p.skill=0;ability(room,p)
    }
    for(const type of ['arc','shock','blast','blade','pulse'])harm(room,p,e,200,false,type)
    assert.deepEqual(room.travel,[1,2])
    assert.equal(e.hp,e.max)
    room.step(new Map())
    assert.equal(room.group,2)
    assert.equal(room.site,1)
    assert.equal(room.events.filter(q=>q.type==='wave').length,1)
  })
  test(m.name+' an early scout cannot cause a guard to appear at their feet',()=>{
    const room=setup(m),p=room.players[0]
    const [x,z]=tracks[m.index][1]
    stand(p,m,x,z)
    placeLookouts(room)
    assert.equal(room.enemies.length,1)
    assert.equal(room.enemies[0].post,2)
    stand(p,m,upper.x,upper.z)
    placeLookouts(room)
    assert.equal(room.enemies.length,1)
    room.begin()
    assert.equal(room.posted,false)
    assert.equal(room.enemies.length,0)
  })
}
