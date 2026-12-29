import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {angle,beasts,boons,dist,DT,EYE,free,heroes,IDLE,line,motor,place,point,RADIUS,rescueTarget,slide} from '../shared/rules.js'
import {sight} from '../shared/target.js'
import {waypoint} from '../server/nav.js'
import {Run} from '../server/run.js'

function walk(m,path,hero,dash){
  const p={hero,gun:0,mods:boons.map(()=>0)}
  place(p,m)
  Object.assign(p,path[0])
  let i=1,used=false
  for(let t=0;t*DT<22&&i<path.length;t++){
    const target=path[i]
    motor(p,{...IDLE,f:1,yaw:angle(p,target),dash:dash&&!used&&dist(p,target)>5.5},m)
    used||=p.boost>0
    assert.ok(free(p.x,p.z,RADIUS-.0001,m,p.y))
    assert.equal(p.flight,0)
    assert.ok(!p.air&&Math.abs(ground(m,p.x,p.z)-p.y)<.001)
    if(dist(p,target)<.32)i++
  }
  assert.equal(i,path.length,'stalled at '+[p.x,p.z]+' en route to '+JSON.stringify(path[i]))
  assert.equal(used,dash)
}

function navigate(m,a,b,r){
  const e={...a}
  let goal
  for(let i=0;i<720&&dist(e,b)>.2;i++){
    if(i%12===0||dist(e,goal)<.2)goal=waypoint(e,b,m,r)
    const scale=Math.min(1,.13/Math.max(.001,dist(e,goal)))
    slide(e,m,(goal.x-e.x)*scale,(goal.z-e.z)*scale,r,-1)
    e.y=ground(m,e.x,e.z)
    assert.ok(free(e.x,e.z,r-.0001,m))
  }
  assert.ok(dist(e,b)<.21,'blocked at '+[e.x,e.z]+' r='+r+' heading to '+[b.x,b.z])
}

for(const m of maps.slice(1)){
  const {site,routes,blocks,replaced,rejected}=m.district
  const title=m.points[site].name+' · '
  const at=(x,z)=>({x,z,y:ground(m,x,z)})
  const eyes=(a,b)=>line(point(a,EYE),point(b,1.32),m)
  const [count,nOld,nMoved]=[[132,5,4],[136,2,8],[142,3,5]][m.index-1]

  test(title+'all solids are shared, grounded and separated, with traceable replacements',()=>{
    assert.equal(site,1)
    assert.equal(Object.keys(routes).length,3)
    assert.equal(new Set(blocks.map(b=>b.part)).size,blocks.length)
    for(const b of blocks){
      assert.ok(b.part&&b.district&&m.blocks.includes(b))
      assert.equal(b.base,ground(m,b.x,b.z))
      assert.equal(b.top,b.base+b.h)
      assert.equal(free(b.x,b.z,.05,m,b.top),true)
      assert.equal(free(b.x,b.z,.05,m,b.base),false)
      for(const q of m.blocks)if(q!==b){
        const gap=Math.max(Math.abs(q.x-b.x)-b.w-q.w,Math.abs(q.z-b.z)-b.d-q.d)
        assert.ok(gap>2*beasts.ray.r,b.part+' too close to '+[q.x,q.z])
      }
    }
    assert.equal(replaced.length,nOld)
    for(const b of replaced)assert.ok(!m.blocks.includes(b)&&!b.pass&&!b.flank)
    assert.equal(rejected.length,nMoved)
    for(const slot of rejected){
      const q=blocks.find(b=>b.part===slot.reason)
      assert.ok(Math.abs(slot.x-q.x)<q.w+2.1&&Math.abs(slot.z-q.z)<q.d+2.1)
      assert.ok(m.spawns.some(p=>dist(p,slot.replacement)<.001))
    }
    assert.equal(m.spawns.length,count)
    for(const [i,p] of m.spawns.entries()){
      assert.ok(free(p.x,p.z,2.1,m))
      assert.ok(m.spawns.slice(i+1).every(q=>dist(p,q)>3.32))
    }
    for(const p of [...m.points,...m.spawns,...m.pads,...m.trails])assert.equal(p.y,ground(m,p.x,p.z))
    const [pad,goal]=m.pads,yaw=angle(pad,goal)
    // The network test starts the player 6.04m behind the takeoff point.
    for(let t=0;t<=124;t++)assert.ok(free(pad.x-.05*t*Math.sin(yaw),pad.z+.05*t*Math.cos(yaw),RADIUS,m))
  })

  for(const [name,path] of Object.entries(routes))test(title+name+' supports two-way runs, dashes, rescues and wide bodies',()=>{
    for(const p of path)assert.equal(p.y,ground(m,p.x,p.z))
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],steps=Math.ceil(dist(a,b)*20)
      for(let j=0;j<=steps;j++){
        const x=a.x+(b.x-a.x)*j/steps,z=a.z+(b.z-a.z)*j/steps
        assert.ok(free(x,z,1.8,m),'tight turn '+[x,z])
      }
      const k=Math.min(1,2.6/dist(a,b))
      const ally={...at(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k),online:true,id:2,hp:0}
      assert.equal(rescueTarget({...a,id:1,hp:100},[ally],m),ally)
    }
    for(const hero of heroes.keys())for(const dash of [false,true]){
      walk(m,path,hero,dash)
      walk(m,[...path].reverse(),hero,dash)
    }
  })

  test(title+'navigation can converge and retreat from each side with every body radius',()=>{
    const ends=Object.values(routes).flatMap(path=>[path[0],path[Math.floor(path.length/2)],path.at(-1)])
    for(const r of new Set([RADIUS,...Object.values(beasts).map(b=>b.r)]))for(const a of ends){
      navigate(m,a,m.points[1],r)
      navigate(m,m.points[1],a,r)
    }
  })

  test(title+'one to four players on separate lanes leave legal spawns for all families',()=>{
    const spots=[m.points[1],...Object.values(routes).map(p=>p[Math.floor(p.length/2)])]
    for(let n=1;n<=4;n++){
      const room=new Run('DISTRICT',n===1,1701+n)
      for(let i=0;i<n;i++)room.join('seat'+i,i%3)
      room.start();room.act=m.index;room.begin();room.site=1
      room.players.forEach((p,i)=>Object.assign(p,spots[i]))
      for(const kind of ['guard','wing','ray','hawk','hound']){
        const spot=room.spawnPoint(kind,1,1)
        assert.ok(room.players.every(p=>dist(p,spot)>=9))
        const e=room.spawn(kind,false,spot)
        assert.ok(free(e.x,e.z,beasts[kind].r,m,e.base))
      }
    }
  })

  test(title+'changing lane cuts and reopens actual gunfire, with cover between rescuers',()=>{
    const [open,blocked,wall]=[
      [[[21.5,97,21.5,72],[30,96,30,71],[14,84,38,84]],[[15,90,22,90],[29,77,39,77]],'column3'],
      [[[-37,78,-23,78],[-13,84,-23,84]],[[-37,88,-23,88],[-13,88,-23,88]],'shield3'],
      [[[12,85,18,85],[18,83,28.5,83],[33.5,85,28.5,85]],[[12,88,18,88],[18,85,28.5,85],[33.5,89,28.5,89]],'spire6']
    ][m.index-1]
    for(const group of [open,blocked])for(const [x,z,u,v] of group){
      const a=at(x,z),b=at(u,v),clear=group===open
      assert.ok(free(x,z,RADIUS,m)&&free(u,v,beasts.guard.r,m))
      assert.equal(eyes(a,b),clear)
      const guard={...b,id:9,hp:100,kind:'guard',yaw:0,phase:'move',progress:0}
      const pitch=Math.atan2(b.y+1.32-a.y-EYE,dist(a,b))
      assert.equal(sight({...a,yaw:angle(a,b),pitch},[guard],m).id,clear?guard.id:null)
    }
    const w=blocks.find(b=>b.part===wall)
    const a={...at(w.x-1.55,w.z),id:1,hp:100},b={...at(w.x+1.55,w.z),id:2,online:true,hp:0}
    assert.ok(free(a.x,a.z,RADIUS,m)&&free(b.x,b.z,RADIUS,m))
    assert.equal(rescueTarget(a,[b],m),undefined)
    assert.equal(rescueTarget(a,[b],{...m,blocks:m.blocks.filter(q=>q!==w)}),b)
  })
}

test('gallery, furnace and astrolabe use different ground profiles and connected loops',()=>{
  const [,water,forge,sky]=maps
  assert.ok(ground(water,21.5,84)-ground(water,30,84)>1.54)
  assert.ok(ground(forge,-23,76)-ground(forge,-37,76)>3.44)
  const {center,routes:{inner,outer,chord}}=sky.district
  assert.deepEqual(center,chord.find(p=>dist(p,center)===0))
  assert.ok(center.y-ground(sky,24,79)>1.59)
  for(const ring of [inner,outer]){
    assert.deepEqual(ring[0],ring.at(-1))
    for(const side of [-1,1])assert.ok(ring.some(p=>
      p.x===center.x&&Math.sign(p.z-center.z)===side&&p.z>=chord.at(-1).z&&p.z<=chord[0].z))
  }
})
