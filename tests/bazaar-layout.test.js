import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {angle,beasts,boons,dist,DT,EYE,free,heroes,IDLE,line,motor,place,point,RADIUS,rescueTarget,slide} from '../shared/rules.js'
import {sight} from '../shared/target.js'
import {waypoint} from '../server/nav.js'
import {Run} from '../server/run.js'

const map=maps[0],{blocks,doors,routes,replaced,rejected,shop}=map.bazaar
const at=(x,z)=>({x,z,y:ground(map,x,z)})
const floor=(x,z)=>ground(map,x,z)
const paths={...routes,flank:[at(-33,80),doors.front,at(-33,68),doors.side,at(-21,68)]}
const sees=(a,b,m=map)=>line(point(a,EYE),point(b,1.32),m)

test('only Westwind has a bazaar and every fitted object is a real collision block',()=>{
  assert.ok(maps.slice(1).every(m=>!m.bazaar&&!m.blocks.some(b=>b.market)))
  assert.equal(map.points[map.bazaar.site].name,'西风集市')
  assert.equal(new Set(blocks.map(b=>b.part)).size,15)
  for(const b of blocks){
    assert.ok(map.blocks.includes(b))
    assert.equal(b.base,floor(b.x,b.z))
    assert.ok(Math.abs(b.base+b.h-b.top)<1e-8)
    assert.equal(free(b.x,b.z,RADIUS,map,b.base),false,b.part)
    assert.equal(free(b.x,b.z,.05,map,b.top),true,b.part)
    if(b.market==='wall')assert.equal(b.top,shop.top)
  }
  assert.equal(replaced.length,6)
  for(const q of replaced)assert.ok(q.reason&&!map.blocks.some(b=>b.x===q.x&&b.z===q.z))
  for(const q of Object.values(doors)){
    assert.equal(q.width,4)
    assert.ok(free(q.x,q.z,q.width*.5-.001,map))
    assert.ok(!free(q.x,q.z,q.width*.5+.001,map))
    assert.ok(line(point(q,.2),point(q,10),map,.15),'no hidden ceiling')
  }
})

function walk(path,hero,dash){
  const p={hero,gun:0,mods:boons.map(()=>0)}
  place(p,map)
  Object.assign(p,path[0])
  let used=false,i=1
  for(let n=0;i<path.length&&n*DT<12;n++){
    const goal=path[i],stride=dash&&!used&&dist(p,goal)>5.5
    motor(p,{...IDLE,f:1,yaw:angle(p,goal),dash:stride},map)
    used||=p.boost>0
    assert.ok(free(p.x,p.z,RADIUS-.0001,map,p.y))
    assert.equal(p.flight,0)
    assert.ok(!p.air&&Math.abs(p.y-floor(p.x,p.z))<.001)
    if(dist(p,goal)<.32)i++
  }
  assert.equal(i,path.length,'stalled at '+[p.x,p.z])
  assert.equal(used,dash)
}

for(const [name,path] of Object.entries(paths))test(name+' is walkable both ways and each hero can dash through',()=>{
  // Sample the entire segment, not just the ground art's control points.
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],steps=Math.ceil(dist(a,b)*20)
    for(let j=0;j<=steps;j++){
      const x=a.x+(b.x-a.x)*j/steps,z=a.z+(b.z-a.z)*j/steps
      assert.ok(free(x,z,1.8,map),'tight bend '+[x,z])
    }
  }
  for(const hero of heroes.keys())for(const dash of [false,true]){
    walk(path,hero,dash)
    walk([...path].reverse(),hero,dash)
  }
})

test('street has a long shot, shop breaks it, side door restores it and east slope overlooks the plaza',()=>{
  const entrance=at(-21,92),far=at(-21,63),room=at(-33,73),turn=at(-33,68)
  assert.ok(sees(entrance,far))
  assert.ok(!sees(at(-25,92),at(-25,81)),'gate pier must stop fire')
  assert.ok(!sees(room,at(-21,73)))
  assert.ok(sees(turn,at(-21,68)))
  assert.ok(sees(at(-33,82),at(-33,60)))
  assert.ok(!sees(at(-10,77),map.points[1]))
  assert.ok(sees(at(-10,70),map.points[1]))
  assert.ok(floor(-10,70)>map.points[1].y+2)
  // A real primary ray into the same marked guard must agree with cover.
  const guard={...at(-21,68),id:7,hp:100,kind:'guard',yaw:0,phase:'move',progress:0}
  const hit=from=>sight({...from,yaw:angle(from,guard),
    pitch:Math.atan2(guard.y+1.32-from.y-EYE,dist(from,guard))},[guard],map).id
  assert.equal(hit(room),null)
  assert.equal(hit(turn),guard.id)
})

function navigate(m,from,to,r){
  const actor={...from}
  let goal
  for(let i=0;i<650&&dist(actor,to)>.2;i++){
    if(i%12===0||dist(actor,goal)<.2)goal=waypoint(actor,to,m,r)
    const step=Math.min(1,.13/Math.max(.001,dist(actor,goal)))
    slide(actor,m,(goal.x-actor.x)*step,(goal.z-actor.z)*step,r,-1)
    actor.y=floor(actor.x,actor.z)
    assert.ok(free(actor.x,actor.z,r-.0001,m))
  }
  assert.ok(dist(actor,to)<.21,'stalled radius '+r+' at '+[actor.x,actor.z]+' heading for '+[to.x,to.z])
}

test('navigation uses the shop exits with every body radius, including the titan',()=>{
  const radii=new Set([RADIUS,...Object.values(beasts).map(b=>b.r)])
  for(const r of radii)for(const entry of [map.points[0],at(-33,81),at(-33,61),at(-10,70),at(-41,71),map.pads[0]]){
    navigate(map,entry,at(-33,70),r)
    navigate(map,at(-33,70),entry,r)
  }
})

test('a rider pressed into the north jamb can turn and leave via the side door',()=>{
  // Four-seat seed 45, after the scripted flank ends. Strafe into the
  // masonry first, then follow the pathfinder instead of strafing in place.
  for(const hero of heroes.keys()){
    const p={hero,gun:0,mods:boons.map(()=>0)},street=at(-24,68)
    place(p,map)
    Object.assign(p,at(-29.3,64.53))
    for(let tick=0;tick<18;tick++)motor(p,{...IDLE,r:1},map)
    assert.ok(Math.abs(p.x+28.97)<1e-6)
    let crossed=false
    for(let tick=0;tick<90&&dist(p,street)>.3;tick++){
      const next=waypoint(p,street,map,RADIUS)
      motor(p,{...IDLE,yaw:angle(p,next),f:1},map)
      if(Math.abs(p.x-doors.side.x)<.1){
        assert.ok(Math.abs(p.z-doors.side.z)<doors.side.width/2-RADIUS)
        crossed=true
      }
    }
    assert.ok(crossed&&dist(p,street)<.31)
  }
})

test('a blocked side door cuts the shot, with a real return path via another door',()=>{
  const closed={...map,blocks:[...map.blocks,{x:-28.3,z:68,w:.3,d:2,h:9}]}
  const inside=at(-33,68),outside=at(-21,68)
  assert.equal(free(doors.side.x,doors.side.z,RADIUS,closed),false)
  assert.equal(sees(inside,outside,closed),false)
  navigate(closed,inside,outside,beasts.ray.r)
})

test('the 110 spawn slots retain their spacing, with auditable replacements and valid 1–4 seat spawns',()=>{
  assert.equal(map.spawns.length,110)
  assert.equal(rejected.length,6)
  for(const q of rejected){
    const hit=blocks.find(b=>b.part===q.reason)
    assert.ok(Math.abs(q.x-hit.x)<hit.w+2.1&&Math.abs(q.z-hit.z)<hit.d+2.1)
    assert.ok(map.spawns.some(p=>dist(p,q.replacement)<.001))
  }
  for(const [i,s] of map.spawns.entries()){
    assert.ok(free(s.x,s.z,2.1,map))
    assert.equal(s.y,floor(s.x,s.z))
    assert.ok(map.spawns.slice(i+1).every(p=>dist(s,p)>3.32))
  }
  for(let n=1;n<=4;n++){
    const room=new Run('BAZAAR',n===1,187+n)
    for(let i=0;i<n;i++)room.join('seat'+i,i%3)
    room.start()
    for(const p of room.players)assert.ok(free(p.x,p.z,RADIUS,map))
    room.site=1
    const starts=[at(-21,82),at(-10,70),at(-33,68),at(-33,73)]
    room.players.forEach((p,i)=>Object.assign(p,starts[i]))
    for(const kind of ['guard','wing','hound','ray','hawk']){
      const pos=room.spawnPoint(kind,1,1)
      assert.ok(room.players.every(p=>dist(p,pos)>=9))
      const e=room.spawn(kind,false,pos)
      assert.ok(free(e.x,e.z,beasts[kind].r,map,e.base))
    }
  }
})

test('three teammates can join in the shop and rescue across each doorway but never a solid wall',()=>{
  for(const [name,q] of Object.entries(doors)){
    const r=new Run('JOIN',false,297)
    const p=r.join('guide',0)
    r.start()
    const dx=name==='side'?1.3:0,dz=name==='front'?1.3:name==='back'?-1.3:0
    Object.assign(p,at(q.x-dx,q.z-dz))
    for(let i=1;i<4;i++){
      const ally=r.join('ally'+i,i%3)
      assert.ok(free(ally.x,ally.z,.52,map,ally.y))
      assert.ok(dist(ally,p)<4&&sees(ally,p))
      assert.ok(r.players.every(v=>v===ally||dist(v,ally)>=1))
    }
    const ally=r.players[1]
    Object.assign(ally,at(q.x+dx,q.z+dz),{hp:0,down:10})
    assert.equal(rescueTarget(p,r.players,map),ally)
    for(let i=0;i<82;i++)r.control(p,{...IDLE,use:true})
    assert.ok(ally.hp>0&&p.saves===1)
    Object.assign(p,at(-29.5,70.8))
    Object.assign(ally,at(-27,70.8),{hp:0})
    assert.equal(rescueTarget(p,r.players,map),undefined)
  }
})
