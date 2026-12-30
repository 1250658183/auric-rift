import {EYE,clamp,line,point,tip} from '../shared/rules.js'
import {drillPoint,hiveReady,hiveTuning,onDrill} from '../shared/hive.js'
import {target} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {weaponTime,canHit,center,damage,delta,distance,dot,event} from './weapon-geometry.js'

export const isHive=f=>f.mode==='wire'||f.mode==='drill'
// Keep the cluster and tripline contacts on the physical body of a
// leaping hound. Its simulated root remains grounded until landing.
export const hiveCenter=e=>e.phase==='strike'&&['pounce','leap'].includes(e.action)?
  point(target(e),torsoHeight(e)):center(e)
const cluster=f=>drillPoint(f.p,hiveCenter(f.foe))
function notify(room,f,intent,pos,mob=f.mob){
  event(room,f,'hive',{id:f.id,intent,mob,pins:f.pins,pos,to:f.to})
}

// Keep the original activation's damage callback, gear and shooter. All
// payouts are secondary damage: a crossing cannot seed another chain or pin.
function cross(room,f,e,pos){
  f.hits.add(e.id)
  notify(room,f,'hit',pos,e.id)
  damage(f,e,f.raw*f.pins*.35,false,false,undefined,true)
}

// Undefined delegates to ordinary recall. A failed placement instead denies
// the cast before the ammo, cooldown or any of the owned needles are spent.
export function launchHive(room,a,pins,shot,place){
  const {p}=a
  const marks=pins.map(f=>({mode:'sting',by:p.id,mob:f.foe.id,r:f.r,...hiveCenter(f.foe)}))
  const plan=hiveReady(p,marks,room.map)
  if(plan.mode==='swarm')return
  const {mode,mob,other,to,from}=plan,wire=mode==='wire'
  const first=pins.find(f=>f.foe.id===mob),second=wire&&pins.find(f=>f.foe.id===other)
  const {duration,radius}=hiveTuning[mode]
  const payload=wire?{to,other,hits:new Set()}:{foe:first.foe}
  if(!place(mode,duration,1,{...payload,pos:from,mob,r:radius,pins:plan.pins}))return false
  // Divide the six needles evenly, rolling spare capacity to the
  // other end. In particular a six-stack opener can't starve the second end.
  const n=wire?Math.min(first.r,Math.max(Math.ceil(plan.pins/2),plan.pins-second.r)):plan.pins
  first.r-=n
  if(!first.r)first.spent=true
  if(second){
    second.r-=plan.pins-n
    if(!second.r)second.spent=true
  }
  shot(from,wire,{mode,pins:plan.pins,projectile:true})
  notify(room,a,'set',from)
  if(wire){
    cross(room,a,first.foe,from)
    if(canHit(second.foe))cross(room,a,second.foe,to)
  }
  return true
}

function burst(room,f,intent){
  f.spent=true
  notify(room,f,intent,cluster(f))
  damage(f,f.foe,f.raw*f.pins*(intent==='break'?1.45:1),false,false,undefined,true)
}

// A follow-up must both hit the right body and aim at its small projected
// cluster on the same rewound frame. Solid cover at impact also wins.
export function breakDrill(room,a,e,drills,boxes){
  const f=drills.find(t=>t.foe===e&&t.slot===a.slot)
  if(!f)return false
  const sample=boxes().find(b=>b.id===e.id)
  const pos=sample?drillPoint(a.p,point(sample,torsoHeight(e))):cluster(f)
  if(!onDrill(a.p,pos,room.map)||!line(point(a.p,EYE),cluster(f),room.map))return false
  burst(room,f,'break')
  return true
}

export function stepHive(room,f,valid,expired){
  if(f.spent)return false
  const wire=f.mode==='wire'
  const cancel=()=>{
    notify(room,f,'cancel',wire?f.pos:cluster(f))
    return false
  }
  if(!valid||f.p.hive!==f.mode)return cancel()
  if(!wire){
    if(!expired)return true
    const eye=point(f.p,EYE),target=hiveCenter(f.foe)
    if(distance(eye,target)>f.params.seekRange||!line(eye,target,room.map))return cancel()
    burst(room,f,'timeout')
    return false
  }
  if(expired)return false
  if(!line(f.pos,f.to,room.map))return cancel()
  const axis=delta(f.pos,f.to),length2=dot(axis,axis)
  for(const e of room.enemies){
    if(!canHit(e)||f.hits.has(e.id))continue
    const pos=hiveCenter(e),u=dot(delta(f.pos,pos),axis)/(length2||1)
    if(u<0||u>1)continue
    const from=tip(f.pos,axis,u)
    if(distance(from,pos)>f.r||!line(from,pos,room.map))continue
    cross(room,f,e,pos)
    if(f.hits.size>=5)return false
  }
  return true
}

export function hiveTrace(room,f){
  if(f.p.hive!==f.mode)return
  const {id,mode,gun,pins,mob,r,to,other}=f
  return {id,mode,gun,by:f.p.id,pins,mob,r,...(to?{...f.pos,to,other}:cluster(f)),life:clamp((f.until-weaponTime(room))/f.span,0,1)}
}
