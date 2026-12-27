import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {motor,place,padAt,arcPoint,dist,free,line,point,angle,IDLE,EYE,PAD_RADIUS,rescueTarget} from '../shared/rules.js'
import {Run} from '../server/run.js'
import {harm,ability} from '../server/arsenal.js'

function start(map,pad,hero=0){
  const r=new Run('WIND',false,739)
  const p=r.join('流沙',hero)
  r.start();r.act=map.index;r.begin()
  const {x,y,z}=pad
  Object.assign(p,{x,y,z,inv:0})
  return {r,p}
}
for(const m of maps){
  const title=m.name+' · '
  test(title+'launch is a voluntary jump, from the right ground layer only',()=>{
    for(const q of m.pads){
      const {p}=start(m,q)
      assert.equal(padAt(p,m),q)
      for(let i=0;i<36;i++)motor(p,{f:1,r:0},m)
      assert.equal(p.flight,0)
      assert.equal(padAt(p,m),undefined)
      motor(p,{...IDLE,jump:true},m)
      assert.ok(p.vy>0&&!p.flight)
      Object.assign(p,{x:q.x,z:q.z,y:q.y+3,air:false})
      assert.equal(padAt(p,m),undefined)
      Object.assign(p,{y:q.y,air:true,coyote:0,vy:-1})
      motor(p,{...IDLE,jump:true},m)
      motor(p,IDLE,m)
      assert.equal(p.flight,0,'a buffered landing does not launch the player')
    }
  })
  test(title+'flight follows the marked arc in either direction without moving the aim',()=>{
    for(const q of m.pads){
      const {r,p}=start(m,q),goal=m.pads[q.to-1]
      p.yaw=angle(p,goal)
      const copy=structuredClone(p)
      let peak=0
      for(let i=0;i<q.ticks;i++){
        const c={...IDLE,jump:i===0||i>q.ticks-5,fire:i===67,ads:i===67,pitch:-.008*i,yaw:.014*i}
        const eyes=point(p,EYE)
        r.control(p,c)
        motor(copy,c,m)
        const expect=arcPoint(q,goal,(i+1)/q.ticks)
        assert.ok(dist(p,expect)<1e-7&&Math.abs(p.y-expect.y)<1e-6)
        for(const k of ['x','y','z','vx','vy','vz','dx','dz','boost','dash','dashMode','flight','glide','padCD','air','coyote','buffer','land'])assert.equal(p[k],copy[k],k)
        assert.equal(p.yaw,c.yaw)
        assert.equal(p.pitch,c.pitch)
        assert.equal(p.flight,i+1<q.ticks?q.to:0)
        assert.ok(line(eyes,point(p,EYE),m,.16))
        peak=Math.max(peak,p.y)
      }
      assert.ok(peak>m.peak+8)
      assert.equal(p.shots,1)
      assert.equal(r.events.filter(e=>e.type==='launch').length,1)
      assert.ok(!p.air&&p.padCD>0)
      for(let i=0;i<40;i++)r.control(p,IDLE)
      assert.equal(padAt(p,m),goal)
      r.control(p,{...IDLE,jump:true})
      assert.equal(p.flight,q.site,'return flight')
      place(p,m)
      assert.ok(!p.flight&&!p.glide&&!p.padCD&&!p.boost&&!p.dashMode)
    }
  })
  test(title+'edge launches stay clear of towers and land on the opposite disc',()=>{
    const {p}=start(m,m.pads[0])
    for(const pad of m.pads){
      const target=m.pads[pad.to-1]
      for(let i=0;i<20;i++)for(let j=0;j<24;j++)for(let k=0;k<2;k++){
        const a=i*Math.PI/10,x=pad.x+(PAD_RADIUS-.001)*Math.cos(a),z=pad.z+(PAD_RADIUS-.001)*Math.sin(a)
        p.hero=i%3;p.mods[3]=k*2
        place(p,m)
        Object.assign(p,{x,z,y:ground(m,x,z),inv:0})
        const c={f:1,r:0,yaw:j*Math.PI/12}
        let t=0
        do{
          c.jump=t===0;c.dash=!!k&&(t%70===0||t>pad.ticks-11)
          motor(p,c,m)
          assert.ok(free(p.x,p.z,.369,m,p.y))
          if(t===0&&k)assert.ok(p.inv>0)
          t++
        }while(p.flight&&t<200)
        assert.ok(t>=pad.ticks&&t<=pad.ticks+1)
        assert.ok(dist(p,target)<1.2)
        assert.equal(p.y,ground(m,p.x,p.z))
        assert.equal(p.air,false)
      }
    }
  })
}
test('downed riders land and can be revived at ground level, never from midair',()=>{
  const m=maps[0],[a,b]=m.pads,{p,r}=start(m,a)
  const q=r.join('白羽',1)
  r.control(p,{...IDLE,jump:true})
  for(let i=0;i<65;i++)r.control(p,IDLE)
  Object.assign(q,{x:p.x,y:ground(m,p.x,p.z),z:p.z})
  r.drops=[{kind:'core',life:30,x:p.x,z:p.z,y:q.y}]
  r.control(p,IDLE)
  assert.equal(p.rank,0)
  r.hurt(p,1000,q)
  assert.equal(p.hp,0)
  assert.equal(rescueTarget(q,[p],m),undefined)
  for(let i=0;i<120;i++)r.control(p,{...IDLE,fire:true,dash:true})
  assert.ok(!p.air&&dist(p,b)<.01&&!p.hp)
  assert.equal(p.shots,0)
  Object.assign(q,{x:b.x,y:b.y,z:b.z})
  assert.equal(rescueTarget(q,[p],m),p)
  for(let i=0;i<83;i++)r.control(q,{...IDLE,use:true})
  assert.ok(p.hp>0)
})

test('friends who join during a crossing meet the team on solid ground',()=>{
  for(const m of maps)for(const q of m.pads){
    const {r,p}=start(m,q),goal=m.pads[q.to-1]
    p.mods[2]=1;p.runes=4;p.rank=3
    r.control(p,{...IDLE,jump:true})
    for(let i=0;i<68;i++)r.control(p,IDLE)
    assert.ok(p.flight&&p.y>m.peak+4)
    const a=r.join('晚到',1)
    assert.ok(dist(a,goal)>=2&&dist(a,goal)<4)
    assert.equal(a.y,ground(m,a.x,a.z))
    assert.ok(free(a.x,a.z,.52,m,a.y)&&!a.flight&&!a.air&&a.inv===4)
    assert.equal(a.rank,p.rank);assert.equal(a.runes,p.runes);assert.deepEqual(a.mods,p.mods)
    Object.assign(a,{x:q.x,z:q.z,y:q.y})
    const b=r.join('归来',2)
    assert.ok(dist(b,a)<=3.7,'choose a grounded guide when available')
    assert.ok(free(b.x,b.z,.52,m,b.y))
  }
})

test('a high rider cannot pulse or receive close-range bonuses against the ground',()=>{
  const m=maps[0],q=m.pads[0],{r,p}=start(m,q,1)
  const e=r.spawn('guard',false,{x:q.x,z:q.z+.85})
  e.hp=1000
  const vitality=()=>e.hp+e.sh+e.ar,before=vitality()
  p.y=q.y+22
  r.projectiles=[point(q,1),point(q,22)]
  ability(r,p)
  assert.equal(vitality(),before)
  assert.deepEqual(r.projectiles,[point(q,1)])
  harm(r,p,e,100)
  assert.equal(vitality(),before-100)
  p.y=q.y;p.skill=0
  harm(r,p,e,100)
  assert.equal(vitality(),before-225)
  ability(r,p)
  assert.equal(vitality(),before-225-Math.round(158*1.25*1.16))
  assert.equal(r.projectiles.length,0)
})
