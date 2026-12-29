import test from 'node:test'
import assert from 'node:assert/strict'
import {DT,IDLE,boons,heroes,guns,free,place,motor,RADIUS,wallContact} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'
import {Run} from '../server/run.js'
import {round} from '../server/inputs.js'
import {Kick,footing} from '../src/motion.js'

const court={w:30,d:30,blocks:[{x:0,z:0,w:1,d:3,h:6,base:0}]}
const empty={w:30,d:30,blocks:[]}
const actor=(hero=0)=>{
  const p={hero,gun:0,mods:boons.map(()=>0),runes:0}
  place(p,court)
  return Object.assign(p,{x:1+RADIUS,z:0,inv:0})
}
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} differs from ${b}`)
const speed=p=>Math.hypot(p.vx,p.vz)

test('a second jump at a solid wall can launch in either tangent or straight out, once per landing',()=>{
  for(let hero=0;hero<3;hero++)for(const f of [-1,0,1]){
    const p=actor(hero)
    motor(p,{...IDLE,jump:true},court)
    assert.equal(wallContact(p,court),undefined)
    for(let i=0;i<14;i++)motor(p,{...IDLE,r:-1},court)
    assert.deepEqual(wallContact(p,court),{x:1,z:0})
    p.dash=.7
    motor(p,{...IDLE,f,jump:true},court)
    assert.equal(p.wallKick,12);assert.equal(p.buffer,0);assert.equal(p.inv,0)
    close(p.dash,.7-DT)
    assert.ok(p.vy>6&&p.vx>6)
    if(f)assert.ok(-f*p.vz>8)
    else close(p.vz,0)
    assert.ok(speed(p)<=12.5+1e-10)
    // Force another contact before touching down. No repeated impulse.
    const q={...p,x:1+RADIUS,vy:0}
    assert.equal(wallContact(q,court),undefined)
    motor(q,{...IDLE,jump:true},court)
    assert.ok(q.vy<0);assert.equal(q.wallKick,11)
    for(let i=0;i<100&&p.air;i++)motor(p,{...IDLE,f},court)
    assert.ok(!p.air&&p.wallKick===0&&p.x>2.1)
    p.wallKick=1;place(p,court)
    assert.equal(p.wallKick,0)
  }
})
test('contact rejects the wrong layer, corners, air platforms, low ledges and scripted boosts',()=>{
  const p={...actor(),y:1,air:true,coyote:0,vy:-1}
  assert.deepEqual(wallContact({...p,x:-1.48},court),{x:-1,z:0})
  assert.deepEqual(wallContact({...p,x:0,z:3.4},court),{x:0,z:1})
  assert.deepEqual(wallContact({...p,x:0,z:-3.4},court),{x:0,z:-1})
  for(const patch of [{wallKick:1},{hp:0},{flight:1},{boost:.05},{coyote:.01},{air:false},
    {x:1.63},{z:3.1},{y:.15},{y:5.7},{vy:-15},{vy:6}]){
    assert.equal(wallContact({...p,...patch},court),undefined,JSON.stringify(patch))
  }
  for(const patch of [{h:1.2},{base:3},{type:'palm'}]){
    assert.equal(wallContact(p,{...court,blocks:[{...court.blocks[0],...patch}]}),undefined)
  }
  assert.equal(wallContact(p,{...court,bridge:{x:0,w:2,lo:-3,hi:3,y:3.6}}),undefined)
  assert.equal(wallContact({...p,x:30-RADIUS},empty),undefined)
})
test('every zone provides real wall-kick opportunities that survive an in-flight wire snapshot',()=>{
  for(const map of maps){
    const room=new Run('WALL',true,854)
    const p=room.join('行者',0)
    room.start();room.act=map.index;room.begin()
    let opportunities=0
    for(const b of map.blocks){
      const x=b.x+b.w+RADIUS+.01,z=b.z,y=ground(map,x,z)
      if(!free(x,z,RADIUS,map,y)||!free(x+1.3,z,RADIUS,map,y))continue
      Object.assign(p,{x,y,z,vx:0,vy:0,vz:0,air:false,wallKick:0})
      for(let i=0;i<14;i++)motor(p,{...IDLE,jump:i===0},map)
      if(wallContact(p,map)?.x!==1)continue
      room.control(p,{...IDLE,jump:true})
      assert.equal(p.wallKick,12)
      const wire=JSON.parse(JSON.stringify(room.snapshot().players[0],round))
      assert.equal(wire.wallKick,12)
      for(let i=0;i<9;i++){
        const cmd={...IDLE,r:1}
        motor(wire,cmd,map);room.control(p,cmd)
        for(const key of ['x','y','z','vx','vy','vz'])close(p[key],wire[key],.001)
        assert.equal(wire.wallKick,p.wallKick)
      }
      assert.ok(p.x>x+.5)
      opportunities++
    }
    assert.ok(opportunities>12,map.name+' has '+opportunities+' accessible launch faces')
  }
})
test('air strafing rotates excess dash momentum without adding speed or deleting it on a lateral command',()=>{
  for(let hero=0;hero<3;hero++){
    const p=actor(hero)
    motor(p,{...IDLE,f:1,dash:true,jump:true},empty)
    const s=heroes[hero].speed,launch=speed(p)
    for(let tick=1;tick<=10;tick++){
      motor(p,{...IDLE,r:1},empty)
      close(speed(p),s+(launch-s)*Math.exp(-10.6*DT*tick))
      close(Math.atan2(p.vx,-p.vz),8*DT*tick)
    }
    assert.ok(p.vx>s*.95)
    const old=p.vx
    motor(p,{...IDLE,r:-1},empty)
    assert.ok(p.vx<old*.8)
  }
})
test('real release brakes sharply and settles, missing packets coast, counter-strafing turns in one tick',()=>{
  const p=actor()
  for(let i=0;i<20;i++)motor(p,{...IDLE,f:1},empty)
  const z=p.z,q={...p},reverse={...p}
  motor(p,{...IDLE},empty);motor(q,IDLE,empty);motor(reverse,{...IDLE,f:-1},empty)
  assert.ok(speed(p)<speed(q)&&reverse.vz>0)
  for(let i=0;i<6;i++)motor(p,{...IDLE},empty)
  assert.equal(speed(p),0)
  assert.ok(z-p.z<.08)
})
test('horizontal tracking no longer freezes vertical recovery and vertical tracking does not freeze horizontal recoil',()=>{
  for(const axis of ['x','y']){
    const k=new Kick(),freeAxis=axis==='x'?'y':'x'
    k.fire({pitch:0},guns[0])
    const original={...k}
    for(let tick=0;tick<30;tick++){
      const delta=-original[axis]*.01
      k.compensate(axis==='x'?delta:0,axis==='y'?delta:0)
      k.update(DT)
    }
    close(k[axis],original[axis]*.7)
    assert.ok(Math.abs(k[freeAxis])<Math.abs(original[freeAxis])*.05)
  }
})
test('footing eases small steps only, scales landing impulse by impact, rebounds, and leaves aim alone',()=>{
  const p=actor(),start=footing(p,null,DT)
  const step=footing({...p,y:.28},start,DT)
  assert.ok(step.drop>.16&&step.drop<.28)
  assert.equal(footing({...p,y:1},start,DT).drop,0)
  assert.equal(footing({...p,y:.18,air:true},step,DT).drop,0)
  const a=footing({...p,land:.18},{vy:-5},DT)
  const b=footing({...p,land:.18},{vy:-13},DT)
  assert.ok(a.drop>0&&b.drop>a.drop*2)
  const c=footing({...p,land:.055},b,DT)
  assert.ok(c.drop<0&&Math.abs(c.drop)<b.drop*.4)
  assert.equal(footing(p,c,DT).drop,0)
  assert.ok(footing({...p,air:true,wallKick:6},null,DT).wall>.95)
  assert.equal(footing({...p,air:true,wallKick:1},null,DT).wall,0)
  assert.equal(p.pitch,0);assert.equal(p.yaw,0)
})
test('90 degree strafes near the carry cutoff stay continuous on rounded snapshots',()=>{
  for(const dash of [false,true])for(let angle=0;angle<360;angle+=13){
    const p=actor(),yaw=angle*Math.PI/180
    for(let i=0;i<20;i++)motor(p,{...IDLE,f:1,yaw},empty)
    if(dash)motor(p,{...IDLE,f:1,yaw,dash,jump:true},empty)
    for(let i=0;i<31;i++){
      const wire=JSON.parse(JSON.stringify(p,round)),exact={...p}
      for(let j=0;j<6;j++){
        const turn={...IDLE,r:1,yaw}
        motor(wire,turn,empty);motor(exact,turn,empty)
        assert.ok(Math.hypot(exact.x-wire.x,exact.z-wire.z)<.001)
      }
      motor(p,{...IDLE,f:1,yaw},empty)
    }
  }
})
