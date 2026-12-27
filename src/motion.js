import {clamp} from '../shared/rules.js'
import {equippedGun} from '../shared/weapons.js'

// Reconcile the camera only. Inputs, shots, actor collisions and the landing
// point always use the current authoritative state plus unacknowledged inputs.
export function correctCamera(v,a,b){
  if(!a?.hp||!b?.hp)return
  const x=a.x-b.x,y=a.y-b.y,z=a.z-b.z,n=x*x+y*y+z*z
  const riding=a.flight&&a.flight===b.flight||
    a.flight&&b.padCD>.46&&a.glide<9||b.flight&&a.padCD>.46&&b.glide<9||
    a.padCD>.35&&b.padCD>.35
  if(!n||!riding&&n<=.00004)return
  if(n>=(riding?14:3)){v.set(0,0,0);return}
  v.x+=x;v.y+=y;v.z+=z
  v.clampLength(0,riding?2.64:.48)
}

export function relaxCamera(v,p,dt){
  if(!p.flight&&!(p.padCD>.38)){v.multiplyScalar(Math.exp(-dt*22));return}
  // The first and last metres are traversed at up to 40 m/s. A two-tick
  // clock correction should not become an instantaneous jump on the screen.
  const rate=p.ads?16:11
  const amount=Math.min(1-Math.exp(-dt*rate),dt*9/Math.max(.0001,v.length()))
  v.multiplyScalar(1-amount)
}

// Client clock in simulation ticks. Smooth variations in arrival time instead
// of applying each packet's clock error directly to animation and movement.
export class Timeline{
  clear(){this.tick=this.arrived=this.time=this.delay=this.sync=undefined}
  push(t,ms){
    if(this.time===undefined||t<this.arrived||ms-this.time>450){
      this.delay=4.05;this.sync=t-this.delay;this.tick=this.sync
    }else if(t>this.arrived){
      const passed=.06*(ms-this.time)
      const drift=Math.abs(passed-(t-this.arrived))
      const desired=clamp(3.8+drift*1.6,3.8,8)
      this.delay+=(desired-this.delay)*(desired>this.delay?.19:.03)
      const est=this.sync+passed,err=t-this.delay-est
      this.sync=Math.abs(err)>7?t-this.delay:est+err*.11
    }
    this.arrived=t;this.time=ms
  }
  at(ms,oldest){
    const next=this.sync+Math.max(0,(ms-this.time)*.06)
    this.tick=clamp(Math.max(this.tick,next),oldest,this.arrived)
    return this.tick
  }
}

// Delivery gaps are distinct from round-trip latency. Ignore menu time,
// hidden tabs and loading barriers when measuring combat responsiveness.
export class ArrivalMeter{
  constructor(){this.clear()}
  clear(){this.last=null;this.gaps=[];this.peak=0}
  push(now){
    if(this.last!==null){
      const dt=Math.round(now-this.last)
      while(this.gaps.length&&this.gaps.at(-1).gap<=dt)this.gaps.pop()
      this.gaps.push({now,gap:dt})
      while(this.gaps[0].now<now-3000)this.gaps.shift()
      this.peak=this.gaps[0].gap
    }
    this.last=now
  }
}

// Analytical damped impulses. Offsets affect the actual aim ray, and return
// to zero identically at 30, 60 and 144 Hz. No dependence on pointer speed.
export class Kick{
  constructor(){this.reset()}
  reset(){this.x=this.y=this.vx=this.vy=0}
  fire(p,amount,g=equippedGun(p),alt=false){
    const gain=amount*g.recoil*(p.ads?.61:1)*(alt?1.32:1)
    const y=[.0057,.027,.016][g.model]*gain
    this.vy+=y*Math.E*23
    this.vx+=Math.sin(p.shots*2.17)*y*10
  }
  update(dt){
    const damp=Math.exp(-23*dt)
    for(const k of ['x','y']){
      const v='v'+k,a=this[v]+this[k]*23
      this[k]=(this[k]+a*dt)*damp
      this[v]=(this[v]-23*a*dt)*damp
    }
  }
}
