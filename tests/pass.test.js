import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {Run} from '../server/run.js'
import {angle,motor,point,dist,EYE,line,aim,free,cap,DT} from '../shared/rules.js'
import {weak,cast,target} from '../shared/target.js'
import {firstShotRange,noticeTime,passRoad,watchRange} from '../shared/pass.js'
import {harm,shoot} from '../server/arsenal.js'
import {guardians} from '../shared/guardians.js'

function place(p,q){
  Object.assign(p,{x:q.x,y:q.y,z:q.z,inv:0})
}
function stage(index,high=true,n=1,hard=false){
  const r=new Run('PASS',false,207)
  for(let i=0;i<n;i++)r.join('Player'+i,2)
  r.start(hard);r.act=index;r.begin()
  r.enemies=[];r.queue=[];r.group=4;r.site=3;r.visited=15
  const m=r.map,[p]=r.players,q=m.pass.routes[+!high]
  for(const player of r.players)place(player,q)
  r.depart();r.events=[]
  const e=r.enemies[0]
  return {r,e,p,step:()=>r.step(new Map())}
}

for(const m of maps){
  const {name,index,pass}=m
  const [high,low]=pass.routes
  test(name+' offers a walkable high and low approach both ways, for every hero',()=>{
    const {p}=stage(index)
    assert.ok(high.y-low.y>17.5)
    assert.ok(2*m.d>=260&&pass.size>=72)
    for(const a of [high,low]){
      assert.equal(passRoad(m,a),a)
      const {mast}=a
      assert.ok(line(point(m.points[3],EYE),{x:mast.x,y:mast.top+3.45,z:mast.z},m))
      const path=a.path.map(([x,z])=>({x,z}))
      for(const route of [path,[...path].reverse()])for(let hero=0;hero<3;hero++){
        const start=route[0],b={...p,...start,y:ground(m,start.x,start.z),hero}
        let ticks=0,i=1
        while(ticks++<25/DT&&i<route.length){
          motor(b,{yaw:angle(b,route[i]),f:1,r:0},m)
          if(dist(b,route[i])<.47)i++
        }
        assert.equal(i,route.length,a.name+' blocked at '+i)
        assert.ok(ticks*DT>15)
      }
    }
  })
  test(name+' lets a first precision shot from the ridge break the guardian opener',()=>{
    const {r,e,p,step}=stage(index)
    assert.equal(e.post,4)
    assert.equal(r.snapshot().mobs[0].watch,0)
    for(let t=0;t<32;t++)step()
    assert.ok(e.exposed&&e.watch>.19)
    const w=weak(e),o=point(p,EYE),d=dist(w,p)
    assert.ok(d>=firstShotRange&&d<watchRange)
    p.yaw=angle(o,w);p.pitch=Math.atan2(w.y-o.y,d);p.ads=true
    const hit=cast(o,aim(p.yaw,p.pitch),m,[target(e)])
    assert.equal(hit.id,e.id);assert.ok(hit.critical)
    shoot(r,p,{})
    assert.equal(e.phase,'stun');assert.equal(e.duration,1.48)
    assert.ok(e.max-e.hp>e.max*.04)
    assert.equal(p.breaks,1)
    assert.equal(r.events.find(ev=>ev.type==='wave').opening,'ambush')
    assert.equal(r.queue[0],'guard')
    for(let t=0;t<60;t++)step()
    assert.equal(e.phase,'stun')
    assert.equal(r.projectiles.length,0)
    assert.equal(r.enemies.filter(e=>e.kind==='titan').length,1)
    assert.equal(r.site,4);assert.equal(r.group,5)
  })
  test(name+' keeps the gully outside the watch and supplies the party only once',()=>{
    const {r,e,p,step}=stage(index,false,4)
    for(const q of r.players){
      q.ammo.fill(0);q.dash=q.reload=q.skill=2
      if(q!==p)place(q,m.points[3])
    }
    for(let t=0;t<184;t++){
      step()
      assert.equal(e.watch,0)
      if(t===0)for(const q of r.players){
        assert.equal(q.skill+q.dash+q.reload,0)
        assert.ok(q.ammo.every((v,j)=>v===cap(q,j)))
      }
    }
    assert.equal(r.drops.filter(d=>d.pass).length,0)
    assert.equal(r.events.filter(ev=>ev.type==='loot'&&ev.pass).length,1)
    assert.equal(r.events.filter(ev=>ev.type==='discovered').length,0)
    assert.equal(r.site,3)
    assert.equal(line(point(p,EYE),weak(e),m),false)
  })
  test(name+' cancels the alarm behind cover and can reacquire the shooter',()=>{
    const {p,e,step,r}=stage(index)
    for(let t=0;t<56;t++)step()
    const peak=e.watch
    assert.ok(peak>.36&&peak<.41)
    place(p,low);step()
    assert.ok(e.watch<peak&&!e.exposed)
    for(let t=0;t<54;t++)step()
    assert.equal(e.watch,0);assert.equal(e.victim,0)
    place(p,high);step()
    assert.ok(e.watch>0&&e.watch<.02)
    assert.equal(r.events.filter(ev=>ev.type==='discovered').length,2)
  })
  for(const hard of [false,true])test(name+' fires a three-orb salvo at each exposed team member on '+(hard?'hard':'normal'),()=>{
    const {r,e,step}=stage(index,true,4,hard)
    const count=Math.ceil(noticeTime(hard)/DT-1e-8)
    for(let i=1;i<count;i++)step()
    assert.ok(e.watch>.98&&e.post===4)
    step()
    assert.equal(r.events.find(ev=>ev.type==='wave').opening,'seen')
    assert.equal(e.action,'seek');assert.equal(e.phase,'wind')
    assert.ok(e.steadfast)
    assert.equal(e.pattern,0)
    assert.equal(r.queue.length,2)
    const missiles=new Map()
    for(let i=0;i<156;i++){
      step()
      for(const b of r.projectiles)if(b.seek)missiles.set(b.id,b.seek)
    }
    for(const q of r.players)assert.equal([...missiles.values()].filter(id=>q.id===id).length,3)
  })
  test(name+' spawns a single roaming group ahead, with clearance for a split team',()=>{
    const {r,step}=stage(index,true,4,true)
    for(const q of r.players){
      const t=q.slot%2?high:low
      const x=t.x,z=pass.entry+3
      place(q,{x,z,y:ground(m,x,z)})
    }
    step()
    const enemies=r.enemies.filter(e=>!e.post)
    assert.ok(enemies.length>=4&&enemies.length<=6)
    for(const e of enemies){
      assert.ok(free(e.x,e.z,1.04,m))
      assert.ok(r.players.every(p=>dist(p,e)>=12))
    }
    for(let j=0;j<30;j++)step()
    assert.equal(r.enemies.length,enemies.length+1)
    assert.equal(r.group,4)
  })
}
test('a body shot on lookout scales the guardian for a late arrival and opens with a volley',()=>{
  const {r,p,e}=stage(0)
  const before=e.max
  const q=r.join('guest',1)
  assert.ok(q)
  harm(r,p,e,100,false)
  assert.equal(e.max,Math.round(guardians[0].hp*2.24))
  assert.ok(e.max>before*2&&e.hp<e.max)
  assert.equal(r.events.find(ev=>ev.type==='wave').opening,'alert')
  assert.equal(e.action,'seek')
  harm(r,q,e,10,true)
  assert.equal(r.events.filter(ev=>ev.type==='wave').length,1)
  assert.equal(e.phase,'wind')
})
test('the near approach starts the original opener with the same guardian',()=>{
  const {r,p,e,step}=stage(1)
  place(p,{x:e.x,y:e.base,z:e.z+8})
  step()
  assert.equal(r.site,4);assert.equal(r.enemies[0],e)
  assert.equal(e.post,0);assert.equal(e.pattern,0)
  assert.equal(r.events.find(ev=>ev.type==='wave').opening,undefined)
  assert.equal(r.enemies.length,1)
})
