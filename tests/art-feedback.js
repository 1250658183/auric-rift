// Issue 9, variants C/D. Nothing here participates in hit detection or
// prediction. Anchor to accepted hit and bolt events, never the firing input.
import {Vector3} from 'three'
import {Ballistics} from '../src/ballistics.js'
import {finitePoint} from '../src/fx-composite.js'

const {sin,cos,exp,PI}=Math
const unit=x=>Math.min(1,Math.max(0,x))
const gold=0xffaa14,white=0xfff9c7,mint=0x54fff2,red=0xff4b23
const recall=e=>e.type==='bolt'&&e.mode==='swarm'&&e.gun===12&&finitePoint(e.from)&&finitePoint(e.to)
const contact=e=>e.type==='hit'&&e.weapon===12&&e.source==='gun'&&e.d>0&&finitePoint(e.pos)
const withdrawn=(e,flight)=>flight&&e.activation?.split(':').at(-1)===String(flight.serial)
const result=e=>e.stun?'break':e.crit?'weak':'pin'
const v=()=>new Vector3()
const direction=j=>(j%2?PI:0)+(j%2?-1:1)*[-.16,-.48,.19][j>>1]

// The actual metal needles, fragments and ribbons use a single depth-tested
// surface. Keep a clear aperture around the target and leave its feet alone.
class Strokes extends Ballistics{
  constructor(world){
    super(world,3072)
    this.mesh.name='study-hive'
    this.o=v();this.anchor=v();this.tip=v();this.tail=v();this.side=v()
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
    this.size=Math.min(1.65,Math.max(.79,distance*.086))
    this.o.copy(point).addScaledVector(this.d,Math.min(distance*.34,.92))
    return true
  }
  pin(q,cam,j,t){
    if(!this.set(q,cam))return
    const a=direction(j),s=this.size,k=.94*unit(q.life*9)
    // Seat, bounce, settle. The number of seated needles comes solely from
    // trace.r. The six chambers of the receiver show ammunition separately.
    const slide=Math.max(0,1-t/.075)**2*.64+.048*exp(-t*17)*sin(t*80)
    const start=.25+slide*s,end=start+.76*s
    this.blade(this.o,a,start,end,.053*s,gold,k)
    this.blade(this.o,a,start,end,.017*s,white,k)
    this.anchor.copy(this.o).addScaledVector(this.polar(a),end-.16*s)
    for(const wing of [-1,1])this.blade(this.anchor,a+wing*.43,0,.22*s,.032*s,gold,k)
    this.anchor.addScaledVector(this.polar(a),.064*s)
    this.ring(this.anchor,.106*s,.053*s,white,k,a,PI*2,6)
  }
  impact(h,cam,t){
    if(!this.set(h.pos,cam))return
    const weak=h.kind==='weak',broken=h.kind==='break',u=unit(t/h.span)
    const s=this.size,k=(1-u*u)**2
    if(weak){
      // Two inward-closing arcs leave the real eye and reticle legible.
      const r=.285+s*(.39*exp(-28*t)+.15*u)
      for(const a of [0,PI]){
        this.ring(this.o,r,.075*s,mint,k,a-.99,1.98,16)
        this.ring(this.o,r+.067*s,.029*s,white,k,a-.68,1.36,10)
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
    const n=broken?14:weak?8:7
    for(let j=0;j<n;j++){
      const a=(j%2?PI:0)+sin(j*9.31+.42)*(.85+u*.18)
      const r=.23+s*Math.sqrt(u)*(.56+.28*cos(j*4)+(broken?.59:0))
      this.blade(this.o,a,r,r+s*(.26+.16*sin(j*3.1))*(1-u),s*(broken?.045:.039),
        j%3===0?white:weak?mint:broken?red:gold,k)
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
    for(const core of [false,true]){
      if(!this.start(18,core?white:gold))return
      for(let i=0;i<=18;i++){
        const k=1-i/18,p=Math.max(0,u-.38*(1-k))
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

// Apply the accent between skeletal evaluation and the world pass only.
// The next animation sample always sees its original pose, even on pause.
function accent(root,kind,t,restore){
  if(root?.name!=='banner')return
  const broken=kind==='break',weak=kind==='weak'
  const duration=broken?.56:weak?.255:.145
  const strike=unit(t/(broken?.089:.038)),u=unit((t-.039)/(duration-.039))
  const tense=sin(strike*PI/2)*(1-u*u)**2
  const ripple=sin(t*34)*exp(-t*8)
  const kick=tense*(broken?1:weak?.51:.16)
  function turn(name,x,y,z){
    const b=root.getObjectByName(name)
    if(!b?.isBone)return
    restore.push([b,b.quaternion.clone()])
    b.rotation.x+=x;b.rotation.y+=y;b.rotation.z+=z
  }
  turn('chest',.17*kick,.22*kick,-.095*kick)
  turn('pole',-.36*kick,.05*kick,-.57*kick)
  turn('sabre',.31*kick,0,.43*kick)
  if(broken||weak){
    turn('arm1',-.41*kick,0,-.14*kick)
    turn('arm-1',-.34*kick,0,.21*kick)
    for(let i=0;i<5;i++)turn('banner'+i,0,-.09*kick+.093*ripple,.086*kick)
  }
}

export class Feedback{
  constructor(renderer){
    this.renderer=renderer
    this.ink=new Strokes(renderer.world)
    this.clear()
    this.undo=[]
    const wrap=(object,name,f)=>{
      if(!object?.[name])return
      const original=object[name],own=Object.hasOwn(object,name)
      object[name]=f(original.bind(object))
      this.undo.push(()=>{if(own)object[name]=original;else delete object[name]})
    }
    // Replace the old orbiting count and repeated stock recall bursts.
    // Other weapons and teammates still use the normal effects path.
    wrap(renderer.fx?.fields,'field',base=>(q,p,...rest)=>{
      if(q.mode!=='sting'||q.by!==p.id)return base(q,p,...rest)
      this.id=p.id
    })
    wrap(renderer.fx,'event',base=>(e,id)=>{
      if(e.by===id&&(recall(e)||contact(e)&&!e.kill&&!e.reaction&&!e.broken))return
      return base(e,id)
    })
    this.hasPass=!!renderer.post?.draw
    wrap(renderer.post,'draw',draw=>(...args)=>{
      const restore=[]
      try{
        this.paint(restore)
        return draw(...args)
      }finally{
        for(const [bone,q] of restore)bone.quaternion.copy(q)
      }
    })
  }
  clear(){
    this.ink.clear()
    this.effects=[];this.pins=new Map();this.flight=null
    this.time=0;this.state=null;this.id=undefined
  }
  dispose(){
    for(const cancel of this.undo.splice(0))cancel()
    const {mesh}=this.ink
    mesh.removeFromParent();mesh.material.dispose();mesh.geometry.dispose()
    this.clear()
  }
  event(e,id,state,time){
    if(!e||id==null||e.by!==id||!Number.isFinite(time))return
    this.id=id
    if(recall(e)){
      if(this.flight?.serial!==e.serial)this.flight={serial:e.serial,n:0}
      const order=this.flight.n++
      if(order>=6)return
      let best=1.35,source
      for(const pin of this.pins.values()){
        if(!pin.remaining)continue
        const d=pin.pos.distanceTo(e.from)
        if(d<best){best=d;source=pin}
      }
      this.effects.push({kind:'return',from:v().copy(e.from),to:v().copy(e.to),
        pin:source?.pos.clone()??v().copy(e.from),j:source?--source.remaining:order,
        start:time+order*.014,span:.35})
    }else if(contact(e)){
      if(!e.stun&&withdrawn(e,this.flight))return
      const kind=result(e)
      this.effects.push({kind,pos:v().copy(e.pos),mob:e.mob,start:time,kill:e.kill,
        span:e.stun?.56:e.crit?.255:.16})
    }
    if(this.effects.length>24)this.effects.shift()
  }
  update(state,time,dt){
    if(!state||!Number.isFinite(time))return
    if(time<this.time)this.clear()
    this.time=time;this.state=state
    const next=new Map()
    for(const q of state.traces??[]){
      if(q.mode!=='sting'||q.by!==this.id||!finitePoint(q)||!(q.r>0))continue
      const n=Math.min(6,Math.floor(q.r)),last=this.pins.get(q.id)
      const seated=last?.seated.slice(0,n)??[]
      while(seated.length<n)seated.push(time)
      next.set(q.id,{q,pos:v().copy(q),remaining:n,seated})
    }
    this.pins=next
    this.effects=this.effects.filter(h=>time-h.start<h.span)
    if(!this.hasPass)this.paint()
  }
  paint(restore){
    const {ink,time,renderer:{cam,actors,opt}}=this
    if(!this.state)return
    ink.begin()
    for(const mark of this.pins.values()){
      for(let j=0;j<mark.seated.length;j++)ink.pin(mark.q,cam,j,time-mark.seated[j])
    }
    const poses=new Map()
    for(const h of this.effects){
      const t=time-h.start
      if(t<0)continue
      if(h.kind==='return')ink.flight(h,cam,t)
      else{
        ink.impact(h,cam,t)
        if(!h.kill&&poses.get(h.mob)?.kind!=='break')poses.set(h.mob,h)
      }
    }
    if(restore&&opt?.hitstop!==false){
      for(const [id,h] of poses)accent(actors?.get(id)?.root,h.kind,time-h.start,restore)
    }
    ink.flush()
  }
}

// Render short, non-tonal transients directly into the study's audio clock.
// Fixed grit samples make C and D comparable. No assets or live output.
const banks=new WeakMap()
function transient(ctx,kind){
  const rate=ctx.sampleRate
  const span={pin:.147,weak:.26,break:.454,return:.37}[kind]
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
  if(kind==='return'){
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
  const gain={pin:1,weak:.81,break:.52,return:.72}[kind]
  for(let i=0;i<samples.length;i++)samples[i]*=gain
  return buffer
}

// Return true only when this replaces the corresponding stock event sound.
// Shots, including misses, retain the same muzzle report in all four arms.
export function feedbackSound(ctx,destination,e,id,time){
  if(!e||id==null||e.by!==id||!Number.isFinite(time)||time<0)return false
  if(!recall(e)&&!contact(e))return false
  let bank=banks.get(ctx)
  if(!bank){bank={};banks.set(ctx,bank)}
  let kind
  if(recall(e)){
    if(e.serial===bank.flight?.serial&&time===bank.flight?.time)return true
    bank.flight={serial:e.serial,time}
    kind='return'
  }else{
    if(!e.stun&&withdrawn(e,bank.flight))return true
    kind=result(e)
    if(e.kill&&!e.stun)return false
  }
  const source=ctx.createBufferSource()
  source.buffer=bank[kind]??=transient(ctx,kind)
  source.connect(destination??ctx.destination)
  source.onended=()=>source.disconnect()
  source.start(time)
  return true
}
