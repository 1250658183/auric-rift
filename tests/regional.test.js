import {factions} from '../shared/factions.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {prepare,stepEnemy,stepThreats} from '../server/ai.js'
import {harm} from '../server/arsenal.js'
import {roleDefense} from '../server/squad.js'
import {DT,dist,angle,point,moves} from '../shared/rules.js'

const roles=['sapper','conch','smith','oracle']
const actions=['burrow','tide','anvil','omen']
const fields=r=>r.danger.filter(h=>h.type==='regional')
const hits=r=>r.events.filter(e=>e.type==='hurt')
const pulses=r=>r.events.filter(e=>e.type==='regional')
const wall=(r,z)=>r.map.blocks.push({x:0,z,w:5,d:.1,h:7})
const room=(seats=1,hard=false)=>{
  const r=new Run('REGION',seats===1,67)
  for(let i=0;i<seats;i++)r.join('hunter'+i,i%3)
  r.start(hard)
  return r
}

// Fresh, flat collision fixture. Use the real roles, wind-up, ray checks,
// authority clock, damage layers and threat resolver throughout each trial.
function encounter(role,d,hard=false){
  const r=room(1,hard),[p]=r.players
  r.queue=[];r.next=999
  Object.defineProperty(r,'map',{value:{w:70,d:70,blocks:[]}})
  Object.assign(p,{x:0,y:0,z:0,vx:0,vz:0,inv:0})
  const e=r.spawn(role,false,{x:0,z:-d})
  Object.assign(e,{phase:'move',yaw:angle(e,p),cool:0})
  const tick=(n=1)=>{
    for(let i=0;i<n;i++){
      r.time+=DT;r.t++
      p.inv=Math.max(0,p.inv-DT)
      stepEnemy(e,r)
      stepThreats(r)
    }
  }
  return {r,p,e,tick}
}

test('all four native waves introduce their own specialist and resolve their tell at one and four seats',()=>{
  for(const seats of [1,4])for(const [zone,role] of roles.entries()){
    const r=room(seats)
    r.act=zone;r.begin()
    for(const p of r.players)p.inv=30
    assert.equal(r.queue[3],role)
    let released=false,seen=false
    for(let t=0;t<750;t++){
      r.step(new Map())
      const mob=r.enemies.find(m=>m.role===role)
      if(!mob)continue
      if(!seen){
        seen=true
        assert.ok(r.time<1.7)
        const wire=r.snapshot().mobs.find(m=>m.id===mob.id)
        assert.equal(wire.role,role)
        assert.equal(wire.biome,zone)
      }
      if(pulses(r).length){
        assert.equal(pulses(r)[0].role,role)
        assert.equal(mob.action,actions[zone])
        released=true
        break
      }
    }
    assert.ok(released,role+' failed to deliver its attack')
  }
})

test('each regional squad fields its own specialists without changing budget, counter or courier',()=>{
  for(const size of [1,2,3,4])for(const hard of [false,true]){
    const r=room(size,hard)
    for(const [zone,key] of roles.entries()){
      r.act=zone;r.begin()
      for(let group=1;group<=4;group++){
        r.directorRand=()=>0;r.courierSent=false
        r.omen='vanguard'
        r.group=group-1;r.enemies=[]
        if(group>1)r.spawn('guard',false,r.map.points[group-1]).post=group-1
        r.wave(group-1)
        const budget=6+2*group+zone*2+Math.ceil((size-1)*(3+group*.69))+(group===1&&!zone?0:2+zone+Math.floor(size/2))
        assert.equal(r.total,budget)
        const local=factions[zone].roles
        const slots=r.queue.map((k,i)=>local.includes(k)?i:-1).filter(i=>i>=0)
        assert.deepEqual(new Set(slots.map(i=>r.queue[i])),new Set(local))
        assert.ok(r.queue.every(k=>!roles.includes(k)||k===key))
        for(const slot of slots){
          assert.ok(!r.director[slot].courier)
          if(group===1)assert.ok(slot>=3)
          if(group%2===0||zone>0)assert.notEqual(r.queue.length-slot,4)
          assert.notEqual(r.queue.length-slot,2)
        }
        if(group>1)assert.ok(r.queue.includes('ray'))
      }
      r.wave(4)
      assert.ok(!r.queue.some(k=>roles.includes(k)))
    }
  }
})

test('sapper commits to the sand mark, keeps its hitbox, and misses sidesteps, jumps and solid walls',()=>{
  for(const response of ['still','dodge','jump','wall','interrupt']){
    const {r,e,p,tick}=encounter('sapper',10)
    tick()
    const [h]=fields(r),from=point(e)
    assert.equal(h.role,'sapper')
    assert.equal(h.to,p.id)
    assert.ok(h.life>=1.3)
    if(response==='dodge')p.x=3.4
    if(response==='jump')p.y=1.3
    if(response==='wall')wall(r,-4)
    tick(65)
    assert.ok(dist(e,from)>1&&dist(e,h)>1)
    assert.equal(h.x,0)
    const pre=e.hp
    harm(r,p,e,response==='interrupt'?35:3,response==='interrupt')
    assert.ok(e.hp<pre)
    if(response==='interrupt')assert.equal(e.phase,'stun')
    assert.equal(hits(r).length,0)
    tick(25)
    assert.equal(fields(r).length,0)
    if(response==='wall')assert.ok(e.z<-4)
    if(response==='still'){
      assert.equal(hits(r)[0].amount,moves.burrow.dmg)
      assert.ok(dist(e,h)<.05)
    }else assert.equal(hits(r).length,0,response)
  }
})

test('conch protects only visible peers from outside; entry and killing the source both restore damage',()=>{
  const {r,p,e,tick}=encounter('conch',12)
  const f=r.spawn('hound',false,{x:0,z:-8})
  f.phase='move'
  tick(50)
  assert.equal(fields(r).length,0)
  tick(10)
  const [h]=fields(r)
  assert.equal(h.owner,e.id)
  assert.equal(h.role,'conch')
  assert.equal(roleDefense(r,p,e),1)
  assert.equal(roleDefense(r,p,f),.42)
  const hp=f.hp
  harm(r,p,f,50)
  assert.equal(hp-f.hp,21)
  p.z=-6
  harm(r,p,f,50)
  assert.equal(hp-f.hp,71)
  p.z=0
  wall(r,-10)
  assert.equal(roleDefense(r,p,f),1)
  r.map.blocks.length=0
  f.base=4
  assert.equal(roleDefense(r,p,f),1)
  f.base=0
  assert.equal(roleDefense(r,p,f),.42)
  harm(r,p,e,1e6)
  assert.equal(roleDefense(r,p,f),1,'death removes cover within the same tick')
  tick()
  assert.equal(fields(r).length,0)
})

test('a conch dome has a finite lifetime and the isolated conch fires its own volley',()=>{
  const {r,p,e,tick}=encounter('conch',12)
  const f=r.spawn('hound',false,{x:0,z:-8})
  tick(61)
  assert.equal(fields(r).length,1)
  tick(205)
  assert.equal(roleDefense(r,p,f),1)
  assert.equal(fields(r).length,0)
  tick(56)
  assert.equal(e.phase,'move','emitter cannot immediately recast')
  f.hp=0
  tick(62)
  assert.equal(e.action,'shot')
  assert.ok(r.projectiles.length>0||hits(r).length>0)
})

test('smith chain hammers fixed ground in order and the telegraph stops at cover',()=>{
  for(const response of ['still','side','jump','wall']){
    const {r,e,p,tick}=encounter('smith',7)
    if(response==='wall'){
      wall(r,-2)
      prepare(e,p,'anvil',r)
    }else tick()
    const marks=fields(r)
    assert.equal(marks.length,response==='wall'?1:3)
    for(const [i,h] of marks.entries()){
      assert.ok(Math.abs(h.x)<1e-6)
      assert.ok(Math.abs(h.z-(-4+i*4))<1e-6)
      if(i)assert.ok(Math.abs(h.life-marks[i-1].life-.31)<1e-7)
    }
    if(response==='side')p.x=3
    if(response==='jump')p.y=1.15
    tick(72)
    assert.equal(pulses(r).length,1)
    assert.equal(hits(r).length,0)
    tick(20)
    assert.equal(hits(r).length,response==='still'?1:0)
    tick(20)
    assert.equal(pulses(r).length,marks.length)
    assert.equal(fields(r).length,0)
  }
})

test('oracle locks the predicted future point, ignores bystanders, and loses the channel behind cover',()=>{
  for(const response of ['follow','reverse','cover','interrupt']){
    const {r,e,p,tick}=encounter('oracle',20,true)
    p.vx=6
    tick()
    const [h]=fields(r)
    assert.ok(h.x>5&&h.x<8)
    assert.equal(h.to,p.id)
    const observer={...p,id:500,x:h.x}
    r.players.push(observer)
    if(response==='interrupt'){
      e.phase='stun';e.duration=.7
    }else if(response==='cover')wall(r,-7)
    if(response==='reverse')p.vx=-6
    for(let i=0;i<68;i++){p.x+=p.vx*DT;tick()}
    assert.equal(observer.sh,p.sh+(response==='follow'?Math.round(1.28*moves.omen.dmg):0))
    assert.equal(hits(r).length,response==='follow'?1:0)
    assert.equal(pulses(r).length,response==='cover'||response==='interrupt'?0:1)
  }
})
