// Local weapon feedback. Nothing here participates in hit detection or
// prediction. Anchor to accepted hit and bolt events, never the firing input.
import {Vector3} from 'three'
import {Ballistics} from './ballistics.js'
import {finitePoint} from './fx-composite.js'

const {sin,cos,exp,PI}=Math
const unit=x=>Math.min(1,Math.max(0,x))
const gold=0xffaa14,white=0xfff9c7,mint=0x54fff2,red=0xff4b23
const recall=e=>e.type==='bolt'&&e.mode==='swarm'&&e.gun===12&&finitePoint(e.from)&&finitePoint(e.to)
const starter=['spark','scatter','rail']
const contact=e=>e.type==='hit'&&(e.weapon===12||[0,1,2].includes(e.weapon))&&
  e.source==='gun'&&Number.isFinite(e.d)&&e.d>0&&finitePoint(e.pos)
// Death, elemental reactions, lucky hits and defense fractures keep the
// existing high-priority contact. Only add a short weapon silhouette.
const special=e=>!!(e.kill||!e.stun&&(e.reaction||e.broken||e.lucky))
const withdrawn=(e,flight)=>e.weapon===12&&flight&&typeof e.activation==='string'&&e.activation.endsWith(':'+flight.serial)
const result=e=>e.stun?'break':e.crit?'weak':starter[e.weapon]??'pin'
const v=()=>new Vector3()
const direction=j=>(j%2?PI:0)+(j%2?-1:1)*[-.16,-.48,.19][j>>1]

// The actual metal needles, fragments and ribbons use a single depth-tested
// surface. Keep a clear aperture around the target and leave its feet alone.
class Strokes extends Ballistics{
  constructor(world){
    super(world,3072)
    this.mesh.name='fx-weapon-contacts'
    this.eye=v();this.o=v();this.anchor=v();this.tip=v();this.tail=v();this.side=v()
  }
  protect(rig){
    this.protected=!!rig?.focus
    if(this.protected)rig.focus.getWorldPosition(this.eye)
  }
  edge(a,b,power,tail=0){
    if(this.protected){
      // Leave the real lens clean even when the torso rolls into a burst.
      const x=(a.x+b.x)*.5-this.eye.x,y=(a.y+b.y)*.5-this.eye.y,z=(a.z+b.z)*.5-this.eye.z
      const dx=x*this.x.x+y*this.x.y+z*this.x.z,dy=x*this.y.x+y*this.y.y+z*this.y.z
      const k=unit((dx*dx+dy*dy-.036)*14)
      power*=k;tail*=k
    }
    super.edge(a,b,power,tail)
  }
  blade(o,angle,from,to,width,color,k){
    if(!this.start(2,color))return
    const r=this.polar(angle)
    this.side.copy(this.x).multiplyScalar(-sin(angle)).addScaledVector(this.y,cos(angle))
    this.a.copy(o).addScaledVector(r,from)
    this.edge(this.a,this.a,k)
    this.c.copy(o).addScaledVector(r,.36*from+.64*to)
    this.a.copy(this.c).addScaledVector(this.side,width)
    this.b.copy(this.c).addScaledVector(this.side,-width)
    this.edge(this.a,this.b,k,k*.7)
    this.a.copy(o).addScaledVector(r,to)
    this.edge(this.a,this.a,k)
  }
  set(point,cam){
    const distance=this.axis(point,cam.position)
    if(distance<.9)return false
    this.size=Math.min(1.65,Math.max(.79,distance*.086),distance*.33)
    this.o.copy(point).addScaledVector(this.d,Math.min(distance*.34,.92))
    return true
  }
  pin(q,cam,j,t,tint){
    if(!this.set(q,cam))return
    const a=direction(j),s=this.size,k=.94*unit(q.life*9)
    // Seat, bounce, settle. The number of seated needles comes solely from
    // trace.r. The six chambers of the receiver show ammunition separately.
    const slide=Math.max(0,1-t/.075)**2*.64+.048*exp(-t*17)*sin(t*80)
    const start=.25+slide*s,end=start+.76*s
    this.blade(this.o,a,start,end,.053*s,tint,k)
    this.blade(this.o,a,start,end,.017*s,white,k)
    this.anchor.copy(this.o).addScaledVector(this.polar(a),end-.16*s)
    if(!this.low)for(const wing of [-1,1])this.blade(this.anchor,a+wing*.43,0,.22*s,.032*s,tint,k)
    this.anchor.addScaledVector(this.polar(a),.064*s)
    this.ring(this.anchor,.106*s,.053*s,white,k,a,PI*2,6)
  }
  signature(weapon,t,k){
    const s=this.size
    if(weapon===0){
      // A pair of short, offset electrical cuts. Alternate roll by side.
      const r=.23+s*t*.28
      for(const a of [-.27,PI-.27]){
        this.blade(this.o,a,r,r+s*(.61-.26*t),.037*s,mint,k)
        if(!this.low)this.blade(this.o,a+.18,r+.06*s,r+.32*s,.024*s,white,k)
      }
    }else if(weapon===1){
      // Coalesced per target. No invented pellet count or extra impacts.
      const r=.3+s*Math.sqrt(t)*.57
      for(const a of [0,PI]){
        this.ring(this.o,r,.12*s,red,k,a-1.05,2.1,this.low?5:10)
        for(let j=-1;j<=1;j++)this.blade(this.o,a+j*.48,r,r+(.24+.13*j)*s,.058*s,gold,k)
      }
    }else if(weapon===2){
      // An opening pair of split diamonds along the penetration axis.
      const r=.28+s*.39*t
      for(const a of [0,PI]){
        this.ring(this.o,r,.081*s,0x937bff,k,a-1.36,2.72,2)
        if(!this.low)this.ring(this.o,r+.13*s,.05*s,0xede5ff,k,a-1.36,2.72,2)
        this.blade(this.o,a,r,r+s*(1.09-.82*t),.037*s,0xa6eaff,k)
      }
    }
  }
  impact(h,cam,t){
    if(!this.set(h.pos,cam))return
    const weak=h.kind==='weak',broken=h.kind==='break',u=unit(t/h.span)
    const s=this.size,k=(1-u*u)**2
    if(h.special)return this.signature(h.weapon,u,k*.72)
    if(h.layer==='shield'&&!this.low)this.ring(this.o,.31+s*.42*u,.036*s,0x70dfff,k*.79)
    if(h.weapon!==12&&!broken)this.signature(h.weapon,u,k*(weak?.46:1))
    if(weak){
      // Two inward-closing arcs leave the real eye and reticle legible.
      const r=.285+s*(.39*exp(-28*t)+.15*u)
      for(const a of [0,PI]){
        this.ring(this.o,r,.075*s,mint,k,a-.99,1.98,this.low?6:16)
        if(!this.low)this.ring(this.o,r+.067*s,.029*s,white,k,a-.68,1.36,10)
        this.blade(this.o,a,r,r+s*(1.05-.87*u),.056*s,white,k)
      }
    }else if(broken){
      // Two halves of a snapped seal kick out and fall away independently.
      for(const side of [-1,1]){
        this.anchor.copy(this.o).addScaledVector(this.x,side*s*(.12+.69*Math.sqrt(u)))
          .addScaledVector(this.y,s*(u-1.6*u*u))
        const a=(side===1?0:PI)+side*u*1.63
        this.ring(this.anchor,.51*s,.125*s,red,k,a-1.27,2.54,4)
        this.ring(this.anchor,.41*s,.048*s,white,k,a-1.27,2.54,4)
        for(const j of [-1,1])this.blade(this.anchor,a+j*.94,.36*s,(.98+.24*u)*s,.075*s,gold,k)
      }
    }
    const n=this.low?3:broken?14:weak?8:h.weapon===12?7:3
    for(let j=0;j<n;j++){
      const a=(j%2?PI:0)+sin(j*9.31+.42)*(.85+u*.18)
      const r=.23+s*Math.sqrt(u)*(.56+.28*cos(j*4)+(broken?.59:0))
      this.blade(this.o,a,r,r+s*(.26+.16*sin(j*3.1))*(1-u),s*(broken?.045:.039),
        j%3===0?white:weak?mint:broken?red:h.weapon===0?mint:h.weapon===2?0xc2b3ff:gold,k)
    }
  }
  flight(f,cam,t){
    if(!this.set(f.to,cam))return
    const s=this.size,u=unit(t/.285),fade=unit((.35-t)/.095)
    // Pull the pin from its last socket through the server's takeoff point.
    // The second curve stops exactly at the server's actual destination.
    const a=direction(f.j),lift=Math.min(.95,.62*s)
    this.anchor.copy(this.x).multiplyScalar(cos(a)).addScaledVector(this.y,sin(a))
    const sample=(p,out)=>{
      if(p<.41){
        const k=p/.41
        out.lerpVectors(f.pin,f.from,k).addScaledVector(this.anchor,s*((1-k)*.62+sin(k*PI)*.83))
        return out.addScaledVector(this.d,(1-k)*.91)
      }
      const k=(p-.41)/.59
      out.lerpVectors(f.from,f.to,k*k).addScaledVector(this.anchor,sin(k*PI)*lift)
      return out.addScaledVector(this.y,sin(k*PI)*(.66+.13*(f.j%3)))
    }
    const clearance=()=>{
      // Suppress glints and ribbon edges near the eye above the sternum.
      this.c.subVectors(this.tip,f.to)
      return unit((Math.hypot(this.c.dot(this.x),this.c.dot(this.y)-.52)-.25)*8)
    }
    const steps=this.low?9:18
    for(const core of [false,true]){
      if(this.low&&core)break
      if(!this.start(steps,core?white:gold))return
      for(let i=0;i<=steps;i++){
        const k=1-i/steps,p=Math.max(0,u-.38*(1-k))
        sample(p,this.tip);sample(Math.min(1,p+.006),this.tail)
        this.side.subVectors(this.tip,this.tail).cross(this.d).normalize()
        const w=(core?.019:.061)*k*s
        this.a.copy(this.tip).addScaledVector(this.side,w)
        this.b.copy(this.tip).addScaledVector(this.side,-w)
        const power=k*fade*clearance()
        this.edge(this.a,this.b,power,power*(core?.8:.2))
      }
    }
    sample(u,this.tip)
    if(this.tip.distanceTo(cam.position)>.75&&clearance()>.9){
      this.blade(this.tip,a,-.105*s,.105*s,.067*s,white,fade)
      this.ring(this.tip,.11*s,.061*s,gold,fade,u*9,PI*2,6)
    }
  }
}

// One deterministic transient per impact family, cached in the production mixer.
export function transient(ctx,kind){
  const rate=ctx.sampleRate
  const span={spark:.096,scatter:.206,rail:.244,pin:.147,weak:.26,break:.454,return:.37}[kind]
  const buffer=ctx.createBuffer(1,Math.ceil(rate*span),rate),samples=buffer.getChannelData(0)
  let seed=247
  function burst(at,duration,start,end,volume,noise=0){
    const n=Math.ceil(rate*duration),offset=Math.round(rate*at)
    let phase=0,low=0
    for(let j=0;j<n&&j+offset<samples.length;j++){
      const u=j/(n-1),f=start*Math.pow(end/start,u)
      const envelope=unit(j/(rate*.0016))*(1-u)**2
      seed=seed*16807%2147483647
      low+=Math.min(.94,f*6/rate)*(seed/1073741824-1-low)
      phase+=2*PI*f/rate
      samples[j+offset]+=volume*envelope*(noise?low*noise:sin(phase))
    }
  }
  if(kind==='spark'){
    // Short discharge, no tonal tail under automatic fire.
    burst(0,.039,7800,910,.33,1)
    burst(.003,.058,1650,251,.146)
    burst(.014,.078,326,76,.137)
  }else if(kind==='scatter'){
    // A single low contact with hot grit falling away in two ticks.
    burst(0,.173,253,61,.25)
    burst(.001,.111,5390,163,.38,1)
    burst(.036,.056,3830,360,.21,1)
    burst(.076,.104,2180,123,.19,1)
  }else if(kind==='rail'){
    // Bright edge followed by a falling resonant tail.
    burst(0,.052,6230,274,.29,1)
    burst(.004,.129,673,145,.139)
    burst(.012,.221,2161,1529,.099)
    burst(.028,.167,2238,1723,.066)
  }else if(kind==='return'){
    // Pneumatic release, three staggered wing beats and a final latch.
    burst(0,.127,780,6100,.34,1)
    for(let j=0;j<3;j++){
      const t=.032+j*.052
      burst(t,.174,1160+j*81,330,.083)
      burst(t,.146,4700,920,.16,1)
    }
    burst(.242,.105,391,67,.24)
    burst(.246,.111,6700,431,.23,1)
  }else if(kind==='break'){
    // Staff splinter, cloth snap, then a heavy off-axis second contact.
    burst(0,.196,227,49,.34)
    burst(0,.159,8700,590,.35,1)
    burst(.047,.089,460,59,.19)
    burst(.117,.317,3200,153,.39,1)
    burst(.124,.33,133,47,.23)
  }else{
    // The initial puncture is common. A weak hit has a brittle second click.
    burst(0,.037,7200,560,.22,1)
    burst(.004,.099,737,134,.181)
    burst(.021,.117,2195,1780,.067)
    if(kind==='weak'){
      burst(.054,.053,5200,1130,.3,1)
      burst(.057,.191,3167,3133,.119)
      burst(.059,.149,4625,4395,.063)
      burst(.073,.122,544,158,.14)
    }
  }
  const gain={spark:.83,scatter:.68,rail:.81,pin:1,weak:.81,break:.52,return:.72}[kind]
  for(let i=0;i<samples.length;i++)samples[i]*=gain
  return buffer
}

// Animate only decorative subtrees. Some rigs mount the lens to an
// articulating chest or turret. Never rotate its ancestors or the root.
const gestures={
  guard:['chest','shield'],hound:['back','tail1'],wing:['thorax','shell1'],ray:['thorax','horn1'],
  sapper:['back','tail1'],banner:['chest','pole','sabre','arm1','arm-1','banner0','banner1','banner2','banner3','banner4'],
  kestrel:['thorax','wing1'],jackal:['back','tail1'],conch:['thorax','operculum1'],
  angler:['thorax','fin1'],crab:['chitin','cleaver1'],jelly:['bell','ripple'],
  smith:['chest','maul'],bellows:['thorax','mantle1'],kiln:['boiler','ram1'],wheelhound:['motor','fin1'],
  oracle:['thorax','sector1'],prismid:['thorax','sail1'],dial:['thorax','pendulum'],warden:['chest','sword']
}
const rigCache=new WeakMap()
function rigFor(root){
  if(!root)return
  if(rigCache.has(root))return rigCache.get(root)
  const focus=root.getObjectByName('focus'),protectedBones=new Set()
  for(let p=focus;p;p=p.parent)protectedBones.add(p)
  const bones={}
  for(const key of gestures[root.name]??[]){
    const bone=root.getObjectByName(key)
    if(bone?.isBone&&!protectedBones.has(bone))bones[key]={bone,q:bone.quaternion.clone()}
  }
  const rig={focus,bones,name:root.name}
  rigCache.set(root,rig)
  return rig
}

function accent(rig,h,t,restore){
  const names=gestures[rig?.name]
  if(!names)return
  const broken=h.kind==='break',weak=h.kind==='weak'
  const strike=unit(t/(broken?.089:.038)),u=unit((t-.039)/(h.span-.039))
  const tense=sin(strike*PI/2)*(1-u*u)**2
  const kick=tense*(broken?1:weak?.51:.16)
  function turn(name,x,y,z){
    const saved=rig.bones[name]
    if(!saved)return
    const {bone,q}=saved
    q.copy(bone.quaternion)
    restore.push(saved)
    bone.rotation.x+=x;bone.rotation.y+=y;bone.rotation.z+=z
  }
  if(rig.name!=='banner'){
    const jolt=kick*(h.weapon===1?1.12:h.weapon===0?.72:1)
    turn(names[0],.123*jolt,.115*jolt,-.048*jolt)
    turn(names[1],-.22*jolt,0,.17*jolt)
    return
  }
  turn('chest',.17*kick,.22*kick,-.095*kick)
  turn('pole',-.36*kick,.05*kick,-.57*kick)
  turn('sabre',.31*kick,0,.43*kick)
  if(broken||weak){
    const ripple=sin(t*34)*exp(-t*8)
    turn('arm1',-.41*kick,0,-.14*kick)
    turn('arm-1',-.34*kick,0,.21*kick)
    for(let i=0;i<5;i++)turn('banner'+i,0,-.09*kick+.093*ripple,.086*kick)
  }
}

const spans={spark:.11,scatter:.209,rail:.234,pin:.16,weak:.255,break:.56,return:.35}
const priority={spark:0,scatter:0,rail:0,pin:0,return:1,weak:2,break:3}
const importantFirst=(a,b)=>priority[b.kind]-priority[a.kind]
export class Feedback{
  constructor(renderer){
    this.renderer=renderer
    this.ink=new Strokes(renderer.world)
    this.poses=new Map()
    this.pins=new Map()
    this.effects=[]
    this.saved=[]
    this.time=0
    if(renderer.fx?.fields)renderer.fx.fields.detailPins=true
  }
  restore(){
    for(const {bone,q} of this.saved)bone.quaternion.copy(q)
    this.saved.length=0
  }
  clear(){
    this.restore()
    this.ink.clear()
    this.effects.length=0;this.pins.clear();this.poses.clear()
    this.flight=this.sounding=null
    this.time=0;this.id=undefined
  }
  dispose(){
    this.clear()
    const {mesh}=this.ink
    mesh.removeFromParent();mesh.material.dispose();mesh.geometry.dispose()
    if(this.renderer.fx?.fields)this.renderer.fx.fields.detailPins=false
  }
  // A true result replaces only the original world effect. The HUD, damage
  // report, network reconciliation and the base rig still receive the event.
  event(e,id,state,time){
    if(!e||id==null||e.by!==id)return false
    this.id=id
    const stamp=Number.isFinite(time)?time:null
    if(recall(e)){
      if(this.flight?.serial!==e.serial)this.flight={serial:e.serial,n:0}
      const order=this.flight.n++
      if(order>=6)return true
      let best=1.35,source
      for(const pin of this.pins.values()){
        if(!pin.remaining)continue
        const d=pin.pos.distanceTo(e.from)
        if(d<best){best=d;source=pin}
      }
      this.effects.push({kind:'return',from:v().copy(e.from),to:v().copy(e.to),
        pin:source?.pos.clone()??v().copy(e.from),j:source?--source.remaining:order,
        start:stamp,delay:order*.014,span:spans.return})
    }else if(contact(e)){
      if(special(e)&&e.weapon===12)return false
      if(!e.stun&&withdrawn(e,this.flight))return true
      const kind=result(e)
      this.effects.push({kind,weapon:e.weapon,special:special(e),layer:e.layer,pos:v().copy(e.pos),mob:e.mob,start:stamp,delay:0,span:spans[kind]})
    }else return false
    // Spend the finite strip budget on interruptions before incidental
    // contacts. Stable order within a rank keeps simultaneous bolts intact.
    if(this.effects.length>1)this.effects.sort(importantFirst)
    if(this.effects.length>24){
      const lowest=this.effects.at(-1).kind
      this.effects.splice(this.effects.findIndex(h=>priority[h.kind]===priority[lowest]),1)
    }
    return !special(e)
  }
  update(state,time,dt,id=this.id){
    if(!state||!Number.isFinite(time))return
    this.restore()
    if(time<this.time)this.clear()
    this.time=time;this.id=id
    const {pins,poses,effects,ink,renderer:{cam,actors,opt,post}}=this
    ink.begin();poses.clear()
    ink.low=!!post?.basic
    ink.capacity=ink.low?1024:3072
    const player=state.players?.find(p=>p.id===id)
    const tint=player?.hive==='wire'?0x43ffcf:player?.hive==='drill'?0xff9b39:gold
    for(const pin of pins.values())pin.live=false
    for(const q of state.traces??[]){
      if(q.mode!=='sting'||q.by!==id||!finitePoint(q)||!(q.r>0)||!(q.life>0))continue
      const n=Math.min(6,Math.floor(q.r))
      let pin=pins.get(q.id)
      if(!pin){
        pin={pos:v(),seated:[]}
        pins.set(q.id,pin)
      }
      pin.live=true;pin.pos.copy(q);pin.remaining=n
      while(pin.seated.length<n)pin.seated.push(time)
      pin.seated.length=n
      ink.protect(rigFor(actors?.get(q.mob)?.root))
      for(let j=0;j<n;j++)ink.pin(q,cam,j,time-pin.seated[j],tint)
    }
    for(const [key,pin] of pins)if(!pin.live)pins.delete(key)
    let count=0
    for(const h of effects){
      h.start??=time
      const t=time-h.start-h.delay
      if(t>=h.span)continue
      effects[count++]=h
      if(t<0)continue
      if(h.kind==='return'){
        ink.protect()
        ink.flight(h,cam,t)
      }else{
        const rig=rigFor(actors?.get(h.mob)?.root)
        ink.protect(rig)
        ink.impact(h,cam,t)
        if(rig&&!h.special&&(!poses.has(rig)||poses.get(rig).kind===h.kind))poses.set(rig,h)
      }
    }
    effects.length=count
    if(opt?.hitstop!==false)for(const [rig,h] of poses)accent(rig,h,time-h.start,this.saved)
    ink.flush()
  }
  // Called within Sound's validated local scope; use its mixer, limiter and
  // voice priority. A volley gets one contact of each rank, not one per mob.
  sound(audio,e){
    let kind
    if(recall(e)){
      this.sounding={serial:e.serial}
      kind='return'
    }else if(contact(e)){
      if(special(e))return false
      if(!e.stun&&withdrawn(e,this.sounding))return true
      kind=result(e)
    }else return false
    const key='detail:'+kind
    if(!audio.claim(key,kind==='return'?.16:.032))return true
    audio.buffers[key]??=transient(audio.ctx,kind)
    const pitch=kind==='weak'||kind==='break'?[1.09,.84,1.16][e.weapon]??1:1
    audio.sample(key,1,pitch)
    // Keep the struck material audible, especially on non-breaking impact.
    if(e.layer==='shield')audio.pulse(1610,2200,.071,.058,false,0,.024)
    else if(e.layer==='armor'&&e.weapon!==12)audio.pulse(780,220,.054,.055,true,0,.018,'bandpass')
    return true
  }
}
