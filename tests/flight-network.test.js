import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {maps,ground} from '../shared/maps.js'
import {motor,padAt,IDLE,angle,dist,PAD_RADIUS,PAD_GRACE,DT} from '../shared/rules.js'
import {Run} from '../server/run.js'
import {enqueue,consume,round} from '../server/inputs.js'
import {correctCamera,relaxCamera} from '../src/motion.js'

test('only a matching local takeoff intent may use the narrow edge allowance',()=>{
  for(const m of maps)for(const pad of m.pads){
    const start=new Run('EDGE',true,311),p=start.join('流沙',0)
    start.start();start.act=m.index;start.begin()
    for(const [d,hint,allowed] of [[0,0,false],[0,pad.to,false],[.04,undefined,false],[.04,0,false],
      [.04,pad.to,false],[PAD_GRACE-.001,pad.site,true],[PAD_GRACE+.001,pad.site,false]]){
      const x=pad.x+PAD_RADIUS+d,z=pad.z
      const v={...p,x,y:ground(m,x,z),z}
      motor(v,{...IDLE,jump:true,pad:hint},m)
      assert.equal(v.flight,allowed?pad.to:0)
      assert.ok(v.air,'an ordinary jump always works')
    }
  }
})

// 60 Hz control and authority, input batches of two, 20 Hz state updates.
// Vary both one-way delays while preserving the order of each WebSocket.
// Replay pending commands against the exact wire precision used in production.
function cross(m,pad,delay,jitter,reaction,seed){
  const r=new Run('TRIAL',true,seed),p=r.join('行者',0)
  r.start();r.act=m.index;r.begin()
  const target=m.pads[pad.to-1],yaw=angle(pad,target)
  const x=pad.x-6.04*Math.sin(yaw),z=pad.z+6.04*Math.cos(yaw)
  Object.assign(p,{x,z,yaw,y:ground(m,x,z)})
  const seat={p,pending:[]},tx=[],rx=[]
  const oldEye=new Vector3(),visual=new Vector3(),offset=new Vector3()
  let sim=structuredClone(p),pending=[],out=[],inside=0,pressed=false,launched=false
  const send=(queue,v,t,phase=0)=>{
    const ripple=(Math.sin(4.14*seed+1.71*t+phase)+Math.sin(1.67*seed+t*.43+phase))*.47
    const due=t+Math.max(0,Math.round(.06*(delay+jitter*ripple)))
    queue.push({v,t:Math.max(due,queue.at(-1)?.t||0)})
  }
  for(let t=0;t<270;t++){
    oldEye.set(sim.x,sim.y,sim.z).add(offset)
    const previous=sim.flight
    while(rx.length&&rx[0].t<=t){
      const snap=rx.shift().v,old=sim
      pending=pending.filter(v=>v.n>snap.ack)
      sim=snap
      for(const c of pending)motor(sim,c,m)
      correctCamera(offset,old,sim)
      if(old.flight&&old.glide>2)assert.equal(sim.flight,old.flight)
    }
    const jump=!pressed&&!!padAt(sim,m)&&inside++>=reaction
    pressed||=jump
    const cmd={n:t+1,f:!pressed||jump||sim.flight?1:0,r:0,jump,yaw,gun:0}
    if(jump)cmd.pad=padAt(sim,m).site
    relaxCamera(offset,sim,DT)
    if(previous||sim.flight||sim.padCD>.48){
      // This difference excludes the intended ballistic movement of the tick.
      visual.set(sim.x,sim.y,sim.z).add(offset)
      assert.ok(oldEye.distanceTo(visual)<=.15001,'camera correction exceeded 15 cm per simulation step')
    }
    motor(sim,cmd,m)
    out.push(cmd);pending.push(cmd)
    if(out.length===2||jump){send(tx,out,t);out=[]}
    while(tx.length&&tx[0].t<=t)for(const c of tx.shift().v)enqueue(seat.pending,c)
    r.control(p,seat.pending.length?consume(seat):undefined)
    if(p.flight)launched=true
    if((t+seed)%3===0)send(rx,JSON.parse(JSON.stringify(p,round)),t,13)
  }
  assert.ok(pressed&&launched&&!p.air,'server launch and landing')
  assert.ok(dist(p,target)<PAD_RADIUS,'remains on the far pad')
  assert.equal(r.events.filter(e=>e.type==='launch').length,1)
}

for(const [delay,jitter] of [[45,0],[58,20],[92,45],[108,84]]){
  test('wind pads over ordered links with '+delay+' ms delay and '+jitter+' ms jitter',()=>{
    for(const m of maps)for(const pad of m.pads)for(const reaction of [0,4,9,13,20,24])
      for(let i=1;i<=9;i++)cross(m,pad,delay,jitter,reaction,i)
  })
}
