import test from 'node:test'
import assert from 'node:assert/strict'
import {DT,EYE,IDLE,RADIUS,boons,heroes,motor,place,slide,arcPoint,dist} from '../shared/rules.js'
import {dashStyle,LEGACY_DASH_SECONDS,LEGACY_DASH_SPEED} from '../shared/disciplines.js'
import {maps,ground} from '../shared/maps.js'
import {round} from '../server/inputs.js'

const flat=()=>({w:100,d:100,blocks:[]})
function actor(hero=0,map=flat(),attrs={}){
  const p={hero,gun:0,mods:boons.map(()=>0),runes:0,shots:0,tuning:0}
  place(p,map)
  return Object.assign(p,{x:0,z:0,inv:0},attrs)
}
const near=(actual,expected,epsilon=1e-9)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} != ${expected}`)
const carryCap=hero=>Math.min(12.5,heroes[hero].speed*1.65)
const speed=p=>Math.hypot(p.vx,p.vz)
const bodyFields=['x','y','z','vx','vy','vz','yaw','pitch','air','flight','glide','padCD','buffer','coyote',
  'land','dash','boost','dashMode','dx','dz','inv','hide','over','ads','focus']
const body=p=>Object.fromEntries(bodyFields.map(k=>[k,p[k]]))
const low=(height=.26,attrs={})=>({x:0,z:0,w:.5,d:.5,h:height,base:0,top:height,...attrs})

for(let hero=0;hero<3;hero++){
  test(`hero ${hero}: front-loaded dash has a smooth tail and exactly retains fixed-step distance`,()=>{
    const map=flat(),p=actor(hero,map),style=dashStyle(p),velocities=[]
    const ticks=Math.ceil(style.seconds/DT)
    for(let i=0;i<ticks;i++){
      const z=p.z
      motor(p,{...IDLE,dash:i===0},map)
      velocities.push((z-p.z)/DT)
      assert.equal(p.dashMode,1)
      near(p.dx,0);near(p.dz,-style.speed/LEGACY_DASH_SPEED)
      near(p.dash,style.cd-i*DT)
      near(p.inv,style.immune-i*DT)
    }
    assert.ok(velocities[0]>style.speed*1.4)
    assert.ok(velocities.at(-1)<style.speed*.6&&velocities.at(-1)>style.speed*.55)
    for(let i=1;i<ticks;i++){
      assert.ok(velocities[i]<velocities[i-1])
      assert.ok(velocities[i-1]-velocities[i]<style.speed*.19,'bounded change between samples')
    }
    near(-p.z,ticks*style.speed*DT)
    near(p.boost,style.seconds-(ticks-1)*DT)
    motor(p,IDLE,map)
    assert.equal(p.boost,0);assert.equal(p.dashMode,0)
    near(p.z,-ticks*style.speed*DT)
  })

  test(`hero ${hero}: steering stays within 0.12 radians of the original heading`,()=>{
    const map=flat(),p=actor(hero,map),style=dashStyle(p),ticks=Math.ceil(style.seconds/DT)
    let travel=0
    for(let i=0;i<ticks;i++){
      const x=p.x,z=p.z
      motor(p,{...IDLE,dash:i===0,f:i===0?1:0,r:i===0?0:i%2?1:-1,yaw:i===0?0:i*.41},map)
      const dx=p.x-x,dz=p.z-z
      assert.ok(-dz>0,'never turns a forward dash backwards')
      assert.ok(Math.abs(Math.atan2(dx,-dz))<=.12+1e-10)
      travel+=Math.hypot(dx,dz)
      near(p.dx,0);near(p.dz,-style.speed/LEGACY_DASH_SPEED)
    }
    near(travel,ticks*style.speed*DT)
    assert.ok(-p.z>=travel*Math.cos(.12)-1e-9)
    assert.ok(Math.abs(p.x)<=travel*Math.sin(.12)+1e-9)
  })

  test(`hero ${hero}: dash-jump consumes boost, caps retention, decays and cannot be stacked in air`,()=>{
    const map=flat(),style=dashStyle({hero}),ticks=Math.ceil(style.seconds/DT)
    for(const takeoff of [0,2,ticks-1]){
      const p=actor(hero,map)
      for(let i=0;i<takeoff;i++)motor(p,{...IDLE,f:1,dash:i===0},map)
      const z=p.z
      motor(p,{...IDLE,f:1,dash:takeoff===0,jump:true},map)
      assert.equal(p.boost,0);assert.equal(p.dashMode,0)
      assert.ok(p.air&&p.vy>0&&p.inv>0&&p.dash>0)
      assert.ok(speed(p)>heroes[hero].speed&&speed(p)<=carryCap(hero)+1e-9)
      near((z-p.z)/DT,speed(p))
      if(takeoff===0)near(speed(p),carryCap(hero))
      const initial=speed(p)
      for(let i=1;i<=12;i++){
        motor(p,{...IDLE,f:1,jump:i%2===0,dash:true},map)
        near(speed(p),heroes[hero].speed+(initial-heroes[hero].speed)*Math.exp(-10.6*DT*i))
        assert.ok(speed(p)<=carryCap(hero)+1e-9)
        assert.equal(p.boost,0)
      }
      for(let i=0;i<60&&p.air;i++)motor(p,{...IDLE,f:1},map)
      assert.equal(p.air,false)
      assert.ok(speed(p)<heroes[hero].speed+.01,'no persistent bunny-hop velocity')
      motor(p,{...IDLE,f:1,jump:true},map)
      assert.ok(speed(p)<heroes[hero].speed+.01,'ordinary second jump does not refresh momentum')
    }
  })

  test(`hero ${hero}: F veil remains a flat, unsteered unit-direction boost, including after Shift`,()=>{
    for(const replace of [false,true])for(const jump of [false,true]){
      const map=flat(),p=actor(hero,map)
      if(replace)motor(p,{...IDLE,f:1,dash:true},map)
      // This is the required server/prediction F contract, not a hero dash.
      Object.assign(p,{boost:LEGACY_DASH_SECONDS,dx:0,dz:1,dashMode:0,dash:0})
      const start=p.z,ticks=Math.ceil(LEGACY_DASH_SECONDS/DT)-1
      for(let i=0;i<ticks;i++){
        const x=p.x,z=p.z
        motor(p,{...IDLE,f:1,r:i%2?1:-1,yaw:i*.45,jump:jump&&i===0},map)
        near((p.z-z)/DT,LEGACY_DASH_SPEED)
        near(p.x,x)
        assert.equal(p.dashMode,0)
      }
      near(p.z-start,ticks*LEGACY_DASH_SPEED*DT)
      motor(p,IDLE,map)
      assert.equal(p.boost,0);assert.equal(p.dashMode,0)
      assert.ok(speed(p)<heroes[hero].speed+1e-9,'veil does not inject dash-jump momentum')
    }
  })
}

test('normal jumps use 24 rising / 32.4 falling gravity, shorter descent, and modest air control',()=>{
  const map=flat(),p=actor(0,map)
  let ascent=0,descent=0,peak=0,falling=false
  for(let i=0;i<90;i++){
    const vy=i===0?8.95:p.vy,y=p.y
    motor(p,{...IDLE,jump:i===0},map)
    if(!p.air)break
    near(p.vy,vy-(vy>=0?24:32.4)*DT)
    near(p.y,y+p.vy*DT)
    peak=Math.max(peak,p.y)
    if(p.vy<=0)falling=true
    if(falling)descent++;else ascent++
  }
  assert.equal(p.air,false)
  assert.ok(peak>1.55&&peak<1.7)
  assert.ok(descent<ascent,'descent is intentionally heavier, not a taller jump')
  const q=actor(0,map,{air:true,y:8,vy:1,coyote:0})
  motor(q,{...IDLE,r:1},map)
  near(q.vx,heroes[0].speed*(1-Math.exp(-10.6*DT)))
  assert.ok(q.vx>heroes[0].speed*(1-Math.exp(-8.2*DT)))
  assert.ok(q.vx<heroes[0].speed*.18,'air response is still much slower than grounded acceleration')
})

test('ordinary coyote and buffered jumps remain one-shot and pad flight suppresses buffering',()=>{
  const map=flat(),p=actor(0,map,{air:true,y:.08,vy:-1,coyote:.06})
  motor(p,{...IDLE,jump:true},map)
  near(p.vy,8.95-24*DT)
  assert.equal(p.coyote,0);assert.equal(p.buffer,0)
  const late=actor(0,map,{air:true,y:2,vy:-1,coyote:DT/2})
  motor(late,{...IDLE,jump:true},map)
  assert.ok(late.vy<0);assert.ok(late.buffer>0)
  const q=actor(0,map,{air:true,y:.005,vy:-1,coyote:0})
  motor(q,{...IDLE,jump:true},map)
  assert.equal(q.air,false);assert.ok(q.buffer>0)
  motor(q,IDLE,map)
  assert.ok(q.air&&q.vy>0);assert.equal(q.buffer,0)
  const mapWithPad={...flat(),pads:[{x:0,y:0,z:0,to:2,ticks:60},{x:10,y:0,z:0,to:1,ticks:60}]}
  const rider=actor(0,mapWithPad)
  motor(rider,{...IDLE,jump:true},mapWithPad)
  motor(rider,{...IDLE,jump:true},mapWithPad)
  assert.equal(rider.buffer,0)
})

test('low steps work on both stable slide axes, diagonally, and at a dash collision',()=>{
  for(const height of [.25,.26,.28])for(const axis of ['x','z','diagonal','dash']){
    const map=flat();map.blocks=[low(height)]
    const attrs=axis==='z'?{z:-.9}:axis==='diagonal'?{x:-.9,z:-.9}:{x:-.9}
    const p=actor(0,map,attrs)
    const c={...IDLE,r:axis==='z'?0:1,f:axis==='z'||axis==='diagonal'?-1:0}
    for(let i=0;i<12;i++){
      motor(p,{...c,dash:axis==='dash'&&i===0},map)
      if(p.y===height)break
    }
    near(p.y,height);assert.equal(p.air,false);assert.equal(p.vy,0)
    assert.ok(axis==='z'?p.z>-.5-RADIUS:p.x>-.5-RADIUS)
  }
  const map=flat();map.blocks=[low()]
  const nonMotor={x:-.9,y:0,z:0,vy:0}
  slide(nonMotor,map,.1,0,RADIUS)
  near(nonMotor.x,-.5-RADIUS);near(nonMotor.y,0)
})

test('step-up rejects tall cover, near-top tall cover, unsupported feet, floating blocks and airborne riders',()=>{
  for(const cause of ['too high','tall top','air','unsupported','floating','tall neighbour']){
    const map=flat(),p=actor(0,map,{x:-.9})
    if(cause==='too high')map.blocks=[low(.3)]
    else if(cause==='tall top'){
      map.blocks=[low(3,{top:3,base:0})];p.y=2.74
      map.terrain=new Float32Array(201*201).fill(2.74)
      p.y=ground(map,p.x,p.z)
    }else if(cause==='floating')map.blocks=[low(.25,{top:.28,base:.03})]
    else map.blocks=[low()]
    if(cause==='air'){p.air=true;p.y=.01;p.coyote=0;p.vy=-.1}
    if(cause==='unsupported')p.y=.1
    if(cause==='tall neighbour')map.blocks.push(low(3,{z:.65,d:.3}))
    const y=p.y
    motor(p,{...IDLE,r:1,dash:true},map)
    assert.ok(p.x<=-.5-RADIUS+1e-9,cause)
    assert.ok(p.y<=y+1e-9,cause)
  }
})

test('pad-flight collisions never opt into low step-up, even close to the floor',()=>{
  const map=flat();map.blocks=[low()]
  map.pads=[{x:-.9,y:0,z:0,to:2,ticks:60},{x:6.45,y:0,z:0,to:1,ticks:60}]
  const p=actor(0,map,{x:-.9,y:.12,vy:-1,vx:7.35,flight:2,glide:60,air:true,coyote:0})
  motor(p,{...IDLE,r:1,jump:true},map)
  near(p.x,-.5-RADIUS)
  near(p.y,.12+(-1-24*DT)*DT)
  assert.equal(p.flight,2);assert.equal(p.glide,59);assert.equal(p.buffer,0)
  assert.equal(p.air,true);assert.ok(p.y<.26)
})

test('steps require bridge-soffit clearance and never promote the underpass to the upper layer',()=>{
  for(const ceiling of [2.05,2.53]){
    const map=flat();map.blocks=[low()]
    map.bridge={x:0,w:2,lo:-2,hi:2,y:ceiling}
    const p=actor(0,map,{x:-.9})
    motor(p,{...IDLE,r:1,dash:true},map)
    if(ceiling===2.05){near(p.x,-.5-RADIUS);near(p.y,0)}
    else{near(p.y,.26);assert.ok(p.y+EYE+.21<=ceiling-.46);assert.ok(p.y<ceiling-.045)}
  }
  for(const map of maps){
    const b=map.bridge,z=(b.lo+b.hi)/2,base=ground(map,b.x,z)
    const under=actor(0,map,{x:b.x,y:base,z})
    for(let i=0;i<45;i++){
      motor(under,{...IDLE,r:1,dash:i===0,jump:i===10},map)
      assert.ok(under.y+EYE<b.y-.46,map.name)
    }
    const bank=map.blocks.find(q=>q.type==='abutment')
    const p=actor(0,map,{x:bank.x-bank.w-RADIUS-.04,z:bank.z,y:ground(map,bank.x-bank.w-RADIUS-.04,bank.z)})
    // Even a tall block whose top is only 26 cm above supported feet is not a small step.
    const copy={...map,terrain:new Float32Array((map.w*2+1)*(map.d*2+1)).fill(bank.top-.26),blocks:[bank]}
    p.y=bank.top-.26
    motor(p,{...IDLE,r:1,dash:true},copy)
    assert.ok(p.x<=bank.x-bank.w-RADIUS+1e-9)
    assert.ok(p.y<bank.top-.045)
  }
})

test('all heroes keep unsteered pad arcs exact, with 24 gravity on both halves and no dash-jump conversion',()=>{
  for(const map of maps)for(const pad of map.pads)for(let hero=0;hero<3;hero++){
    const goal=map.pads[pad.to-1],p=actor(hero,map,{x:pad.x,y:pad.y,z:pad.z})
    const copy=structuredClone(p)
    for(let i=0;i<pad.ticks;i++){
      const c={...IDLE,jump:i===0||i>pad.ticks-6,yaw:i*.021}
      const vy=p.vy
      motor(p,c,map);motor(copy,c,map)
      assert.deepEqual(body(p),body(copy))
      const expected=arcPoint(pad,goal,(i+1)/pad.ticks)
      assert.ok(dist(p,expected)<1e-7)
      near(p.y,expected.y,1e-6)
      if(i>0&&i<pad.ticks-1)near(p.vy,vy-24*DT)
      assert.equal(p.flight,i+1<pad.ticks?pad.to:0)
      assert.equal(p.dashMode,0);assert.equal(p.buffer,0)
    }
    assert.equal(p.air,false);assert.ok(p.padCD>0)
    const dashRider=actor(hero,map,{x:pad.x,y:pad.y,z:pad.z})
    motor(dashRider,{...IDLE,jump:true,dash:true,r:1},map)
    assert.equal(dashRider.flight,pad.to)
    assert.ok(dashRider.boost>0)
    assert.equal(dashRider.dashMode,0)
    near(dashRider.vx,(goal.x-pad.x)/(pad.ticks*DT))
    near(dashRider.vz,(goal.z-pad.z)/(pad.ticks*DT))
  }
})

test('replay from a full public movement snapshot reproduces every field and place clears the tag',()=>{
  for(let hero=0;hero<3;hero++){
    const map=flat();map.blocks=[low(.26,{x:1.4,z:-3})]
    const p=actor(hero,map),commands=Array.from({length:220},(_,i)=>({...IDLE,
      f:i<160?1:0,r:i%29<10?.3:0,yaw:Math.sin(i*.07)*.25,pitch:Math.cos(i*.11)*.2,
      dash:[0,151].includes(i),jump:[4,55,154].includes(i),ads:i>180}))
    const history=[structuredClone(p)]
    for(const c of commands){motor(p,c,map);history.push(structuredClone(p))}
    assert.ok(history.some(p=>p.dashMode===1))
    assert.ok(history.some(p=>p.air&&!p.boost&&speed(p)>heroes[hero].speed))
    for(const ack of [1,3,5,12,55,152,154,159,190]){
      const predicted=structuredClone(history[ack])
      for(let i=ack;i<commands.length;i++){
        motor(predicted,commands[i],map)
        assert.deepEqual(body(predicted),body(history[i+1]),`hero ${hero}, ack ${ack}, tick ${i}`)
      }
      // Rounded snapshots remain close and the new integer tag is exact on the wire.
      const wire=JSON.parse(JSON.stringify(history[ack],round))
      assert.equal(wire.dashMode,history[ack].dashMode)
      for(let i=ack;i<Math.min(ack+6,commands.length);i++){
        motor(wire,commands[i],map)
        assert.equal(wire.dashMode,history[i+1].dashMode)
        for(const k of ['x','y','z','vx','vy','vz','dx','dz'])near(wire[k],history[i+1][k],.001)
      }
    }
    p.dashMode=1;p.boost=.1
    place(p,map)
    assert.equal(p.dashMode,0);assert.equal(p.boost,0)
    delete p.dashMode
    motor(p,IDLE,map)
    assert.equal(p.dashMode,0,'an old snapshot defaults to scripted/no dash')
  }
})
