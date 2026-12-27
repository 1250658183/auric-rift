import {aim,DT,EYE,line,point} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {advanceDisciplineTimers,disciplines,tacticCD,ultimateLevel} from '../shared/disciplines.js'
import {build,buildTuning as tuning} from '../shared/buildcraft.js'

const noRefund=Symbol('ultimate damage'),chargeScale=10000
// Call with actual resolved damage, after mitigation and overkill. A genuine
// break without damage can pass 0 and stun=true. Prefer direct hits at the
// damage seam so secondary effects from ultimates never charge the meter.
export function chargeUltimate(p,amount,critical=false,stun=false,direct=true){
  const before=ultimateLevel(p)
  if(p[noRefund])return before
  let gain=0
  if(Number.isFinite(amount)&&amount>=0){
    gain=Math.min(420,amount)*(critical===true?1.2:1)/2400+(stun===true?.095:0)
    if(direct&&p.mods?.[build.capacitor])gain*=tuning.capacitorCharge
    // Use snapshot precision so a displayed full meter is actually usable.
    gain=Math.round(gain*chargeScale)/chargeScale
  }
  return p.ult=Math.min(1,Math.round((before+gain)*chargeScale)/chargeScale)
}

const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const byDistance=(a,b)=>a.d-b.d||a.e.id-b.e.id
const live=e=>Number.isFinite(e.hp)&&e.hp>0&&!e.post
const extend=(p,key,value)=>{p[key]=Math.max(Number.isFinite(p[key])?p[key]:0,value)}
const cue=(room,p,pos,discipline)=>room.event('ability',{by:p.id,hero:p.hero,pos,discipline})
const bolt=(room,p,from,to,discipline)=>room.event('bolt',{by:p.id,hero:p.hero,from,to,discipline})

function visible(room,from,to,d,rule){
  return d<=rule.range&&Math.abs(to.y-from.y)<=rule.rise&&line(from,to,room.map)
}
function foe(room,from,e,rule){
  if(!e||!live(e))return
  const to=point(e,torsoHeight(e)),d=length(from,to)
  if(visible(room,from,to,d,rule))return {e,to,d}
}
function foes(room,from,rule){
  const list=[]
  for(const e of room.enemies){
    const hit=foe(room,from,e,rule)
    if(hit)list.push(hit)
  }
  return list
}
function aimed(p,from,hits,cone){
  if(!Number.isFinite(p.yaw)||!Number.isFinite(p.pitch))return
  const dir=aim(p.yaw,p.pitch)
  let chosen,best=cone
  for(const hit of hits){
    const {to,d}=hit
    const facing=d<.001?1:((to.x-from.x)*dir.x+(to.y-from.y)*dir.y+(to.z-from.z)*dir.z)/d
    if(facing>=best&&(!chosen||facing>best||byDistance(hit,chosen)<0)){best=facing;chosen=hit}
  }
  return chosen
}

function protect(room,p,o,rule,ops){
  const allies=[]
  for(const q of room.alive){
    if(q.id===p.id||q.online===false||!(q.hp>0))continue
    const to=point(q,1.2),d=length(o,to)
    if(visible(room,o,to,d,rule))allies.push({q,to,d})
  }
  allies.sort((a,b)=>a.d-b.d||a.q.id-b.q.id)
  for(const {q,to} of [{q:p,to:o},...allies.slice(0,rule.max-1)]){
    ops.restore(q,0,rule.shield)
    extend(q,'inv',rule.immune)
    if(q.healWait>rule.healWait)q.healWait=rule.healWait
    if(q!==p)bolt(room,p,o,to,'tactic')
  }
}
function tactic(room,p,rule,ops){
  const o=point(p,p.hero===0?EYE:1.2)
  const hit=p.hero===0?aimed(p,o,foes(room,o,rule),rule.cone):null
  if(p.hero===0&&!hit)return false
  p.tactic=tacticCD(p)
  cue(room,p,o,'tactic')
  if(hit){
    p.relayId=hit.e.id;p.relayLeft=rule.hold
    bolt(room,p,o,hit.to,'tactic')
    ops.harm(hit.e,rule.damage,'tactic','shock')
  }else if(p.hero===1)protect(room,p,o,rule,ops)
  else{
    extend(p,'hide',rule.hide)
    extend(p,'inv',rule.immune)
  }
  return true
}

function ultimateHit(p,ops,e,damage,element){
  // Also suppress credit from synchronous on-kill/element effects in harm.
  p[noRefund]=true
  try{ops.harm(e,damage,'ultimate',element)}finally{delete p[noRefund]}
}
function relay(room,p,o,rule,ops,hits,hit){
  const visited=new Set()
  p.relayId=p.relayLeft=0
  for(let i=0;i<rule.max&&hit;i++){
    const {e,to}=hit
    visited.add(e.id)
    bolt(room,p,o,to,'ultimate')
    ultimateHit(p,ops,e,i?rule.relayDamage:rule.damage,'shock')
    if(i+1===rule.max)break
    o=to;hit=undefined
    let nearest=rule.jump
    // The initial shortlist is visible from the caster. Each hop must
    // additionally have a clear path of its own, never through a corner.
    for(const next of hits){
      if(visited.has(next.e.id)||!live(next.e)||Math.abs(next.to.y-o.y)>rule.jumpRise)continue
      const d=length(o,next.to)
      if(d>nearest||d===nearest&&hit&&next.e.id>hit.e.id||!line(o,next.to,room.map))continue
      nearest=d;hit=next
    }
  }
}
function ultimate(room,p,rule,ops){
  if(p.hero===2&&(p.boost>0||p.flight))return false
  const o=point(p,p.hero===1?1.2:EYE),hits=foes(room,o,rule)
  const first=p.hero===1?hits.sort(byDistance)[0]:
    (p.hero===0&&p.relayLeft>0&&hits.find(h=>h.e.id===p.relayId))||aimed(p,o,hits,rule.cone)
  if(!first)return false
  p.ult=0
  cue(room,p,o,'ultimate')
  if(p.hero===0)relay(room,p,o,rule,ops,hits,first)
  else if(p.hero===1){
    extend(p,'inv',rule.immune)
    room.event('blast',{by:p.id,pos:o,r:rule.range,discipline:'ultimate'})
    for(const {e} of hits.slice(0,rule.max))if(live(e)){
      ultimateHit(p,ops,e,rule.damage,'ember')
      if(live(e)&&e.kind!=='titan'&&!e.ward){e.taunt=p.id;e.tauntUntil=room.time+rule.taunt}
    }
  }else{
    p.ultTarget=first.e.id;p.ultWind=rule.wind
  }
  return true
}
function finishExecute(room,p,rule,ops){
  const id=p.ultTarget
  p.ultTarget=p.ultWind=0
  const o=point(p,EYE),candidate=foe(room,o,room.enemies.find(e=>e.id===id),rule)
  if(!candidate||!aimed(p,o,[candidate],rule.cone))return
  const {e,to}=candidate
  bolt(room,p,o,to,'ultimate')
  ultimateHit(p,ops,e,!e.ward&&e.hp<=e.max*rule.executeAt?rule.finisher:rule.damage)
}

// Call once per authority tick (including idle/down ticks), after motor so
// the pose is current. Only edge flags are read from input. Effects use the
// live room, not a client's rewind tick, target id, or requested damage.
export function disciplineStep(room,p,input,ops){
  if(room.phase!=='play'||room.paused||room.wait||!Number.isFinite(room.time))return
  advanceDisciplineTimers(p,DT)
  const kit=Number.isInteger(p.hero)&&disciplines[p.hero]
  if(!kit||p.online===false||!Number.isFinite(p.hp)||p.hp<=0||
    !Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)){
    p.ultTarget=p.ultWind=p.relayId=p.relayLeft=0
    return
  }
  if(p.ultTarget){
    if(p.hero!==2||p.boost>0||p.flight)p.ultTarget=p.ultWind=0
    else if(!p.ultWind)finishExecute(room,p,kit.ultimate,ops)
    return
  }
  if(input?.ultimate===true&&ultimateLevel(p)===1&&ultimate(room,p,kit.ultimate,ops))return 'ultimate'
  if(input?.tactic===true&&!p.tactic&&tactic(room,p,kit.tactic,ops))return 'tactic'
}
