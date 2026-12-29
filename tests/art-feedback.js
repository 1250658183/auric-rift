// The original study runs the renderer without production feedback. Supply
// rig and field hooks only to C/D, then restore the instance on teardown.
import {Feedback as LiveFeedback,transient} from '../src/detail-feedback.js'
import {finitePoint} from '../src/fx-composite.js'
const recall=e=>e.type==='bolt'&&e.mode==='swarm'&&e.gun===12&&finitePoint(e.from)&&finitePoint(e.to)
const contact=e=>e.type==='hit'&&e.weapon===12&&e.source==='gun'&&e.d>0&&finitePoint(e.pos)
const withdrawn=(e,flight)=>flight&&e.activation?.split(':').at(-1)===String(flight.serial)
const result=e=>e.stun?'break':e.crit?'weak':'pin'

export class Feedback extends LiveFeedback{
  constructor(renderer){
    super(renderer)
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
      try{
        if(this.frame)super.update(...this.frame)
        return draw(...args)
      }finally{this.restore()}
    })
  }
  update(...args){
    if(this.hasPass)this.frame=args
    else super.update(...args)
  }
  clear(){super.clear();this.frame=null}
  dispose(){
    for(const cancel of this.undo.splice(0))cancel()
    super.dispose()
  }
}

const banks=new WeakMap()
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
