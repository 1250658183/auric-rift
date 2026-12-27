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

// Catalog-indexed rise, horizontal rhythm, vertical/horizontal caps and return
// rate. These are real aim offsets, not presentation shake or random sway.
const recoil=[
  [.006, [1,1,-.5,-1,.5,-.5], .09,.022,9],
  [.027, [1,-.8,.5,-1],       .12,.028,11],
  [.016, [.5,-1,1,-.5],      .085,.019,10],
  [.019, [-.5,1,-1,.5],     .10,.022,9],
  [.007, [1,-.4,-.6,.8],    .065,.018,11],
  [.028, [-1,.5,1,-.5],     .14,.032,8],
  [.0065,[.5,-.5,-1,1],     .06,.016,12],
  [.015, [1,-1,-.5,.5],     .09,.021,10],
  [.0068,[.7,.7,-1.4],      .075,.019,10],
  [.011, [-.6,1,.6,-1],     .08,.020,9],
  [.024, [.8,-1,.4,-.8],    .12,.028,8],
  [.0055,[.4,-.4,.6,-.6],   .055,.014,12]
]
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback

export class Kick{
  constructor(){this.reset()}
  reset(){this.x=this.y=this.hold=this.age=this.phase=0;this.catalog=-1;this.rate=10}
  // Caller deduplicates predicted/confirmed rounds before calling once per
  // accepted shot. Slot and shot serial are NOT catalog IDs or rhythm indices.
  fire(p,g=equippedGun(p),alt=false){
    const profile=Number.isInteger(g?.id)&&recoil[g.id]
    if(!profile)return
    const [rise,rhythm,capY,capX,rate]=profile
    const period=clamp(finite(alt?g.alt?.period:g.period,.1),.01,2)
    if(this.catalog!==g.id||this.age>Math.max(.28,period*1.5)+1e-9)this.phase=0
    this.catalog=g.id;this.age=0;this.rate=rate
    const gain=clamp(finite(g.recoil,1),0,3)*(p.ads?.61:1)*(alt?1.32:1)
    const y=rise*gain*(1+Math.min(this.phase,5)*.045)
    // Never store invisible vertical credit above the outgoing pitch limit.
    this.y+=Math.max(0,Math.min(y,capY-this.y,1.48-finite(p.pitch,0)))
    const x=rise*gain*.24*rhythm[this.phase%rhythm.length]
    // Switching to a smaller cap must not snap existing recoil backwards.
    this.x=clamp(this.x+x,Math.min(-capX,this.x),Math.max(capX,this.x))
    this.phase++
    if(this.phase>=5+rhythm.length)this.phase=5
    this.hold=Math.max(this.hold,clamp(period*.6,.12,.32))
  }
  // Consume opposing input from credit, while transferring the same amount
  // back to base aim: (base + delta + credit) + (offset - credit) is exactly
  // the user's requested net delta. Recovery cannot double that compensation.
  compensate(x,y){
    const delta={x:finite(x,0),y:finite(y,0)}
    let consumed=false
    for(const k of ['x','y'])if(delta[k]*this[k]<0){
      const credit=Math.sign(this[k])*Math.min(Math.abs(delta[k]),Math.abs(this[k]))
      this[k]-=credit;delta[k]+=credit;consumed=true
    }
    if(consumed)this.hold=Math.max(this.hold,.12)
    return delta
  }
  update(dt){
    if(!Number.isFinite(dt)||dt<=0)return
    this.age+=dt
    const elapsed=Math.max(0,dt-this.hold)
    this.hold=Math.max(0,this.hold-dt)
    const damp=Math.exp(-this.rate*elapsed)
    this.x*=damp;this.y*=damp
  }
}
