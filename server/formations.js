// The geometry in a formation warning is immutable. Movement, target changes
// and interpolation can never quietly relocate a second hit after the tell.
import {assignedMate} from './coordination.js'
import {factions,exposedToFormation} from '../shared/factions.js'
import {DT,RADIUS,aim,angle,clamp,dist,free,line,moves,point,slide} from '../shared/rules.js'
import {deck,onBridge} from '../shared/terrain.js'
import {moveRate,torsoHeight} from '../shared/guardians.js'

const casts=new Set(factions.flatMap(f=>f.roles.slice(1)))
export const formationAction=role=>casts.has(role)
const floor=(room,p)=>({x:p.x,y:deck(room.map,p.x,p.z,p.base??p.y,.37),z:p.z})
const centre=e=>point(e,torsoHeight(e))
const strikes=new WeakMap(),charges=new WeakMap()
const live=e=>e?.hp>0&&e.phase!=='stun'&&e.phase!=='spawn'&&!e.bounty&&!e.link&&!e.post
const clear=(room,e,f)=>live(f)&&dist(e,f)<=20&&line(centre(e),centre(f),room.map)

function partner(room,e,p){
  const f=factions[room.zone],mate=assignedMate(room,e)
  if(!f||!mate&&f.roles[1]!==e.role||!live(e)||room.site===4||dist(e,p)<4)return
  // The target can finish a short dash before either lock lands. Keep
  // the longer protection on actual revives and airborne entry.
  if(mate&&(p.hide||p.flight||p.inv>e.duration||room.players.some(q=>q.online&&!q.hp)||
    room.danger.some(h=>h.life>0&&(h.to===p.id||h.type==='feather'&&dist(p,h)<h.r+3))))return
  // No double link on one rider. A lone primary is still a real attack.
  if(room.danger.some(h=>h.type==='formation'&&h.partner&&h.life>0&&h.to===p.id))return
  const other=room.enemies.filter(b=>b!==e&&b.role!==e.role&&f.roles.includes(b.role)&&
    dist(b,p)>=4&&(!e.squad||!b.squad||e.squad===b.squad)&&
    (!mate||b.role===mate&&b.market===e.market&&b.district===e.district&&b.pair===e.pair&&b.phase==='move')&&
    clear(room,e,b)&&line(centre(b),point(p,1),room.map)&&!relaying(room,b))
  // Prefer a planned pair, then a real crossing angle over stacked beams.
  const score=b=>dist(e,b)-Math.abs(Math.sin(angle(p,b)-angle(p,e)))*12-
    (e.pair&&b.pair===e.pair?25:0)
  return other.sort((a,b)=>score(a)-score(b))[0]
}
function relaying(room,e){
  return room.danger?.some(h=>h.type==='formation'&&h.partner===e.id&&h.life>0)
}
// A second, pending hit is interruptible even if the first one has landed.
// An ally helping a cast can be broken while moving or recovering.
export function maintainingAttack(room,e){
  return room.danger?.some(h=>h.type==='formation'&&h.life>0&&
    (h.partner===e.id||h.owner===e.id))
}
function notify(room,h,intent,detail){
  const {id,owner,to,role,partner,shape,r,inner,end}=h
  room.event('formation',{id,owner,to,role,partner,shape,r,inner,pos:point(h),end,intent,...detail})
}
// Recede from blocked endpoints. Do not send a charge over a ledge or
// through a pillar: a body is wider than the beam that marked its course.
function offset(room,start,dir,length,radius=.08){
  const m=room.map
  let at=start
  for(let step=1,n=Math.max(1,Math.ceil(length/(radius>.3?.34:.58)));step<=n;step++){
    const d=length*step/n,x=start.x+dir.x*d,z=start.z+dir.z*d
    const y=deck(m,x,z,at.y,radius),q={x,y,z}
    if(!free(x,z,radius,m,y)||Math.abs(y-at.y)>1.65||!line(point(at,.85),point(q,.85),m,radius))break
    at=q
  }
  return at
}
const rotate=(v,sign)=>({x:v.z*sign,z:-v.x*sign})
function toward(room,a,b,extra=0,r=.08){
  return offset(room,a,aim(angle(a,b)),Math.max(0,dist(a,b)+extra),r)
}

export function formationWind(room,e,p){
  if(!formationAction(e.action))return
  e.vx=e.vz=0
  const role=e.role,m=moves[role],tick=DT*moveRate(false,room.hard)
  const rush=role==='jackal'||role==='wheelhound'
  // Match the two contact poses to simulation ticks at either attack speed.
  const contact=t=>DT*(1+Math.ceil(e.duration/tick)+Math.ceil(m.strike*t/tick))
  const delay=contact(rush?.58:.12)
  const a=floor(room,e),b=floor(room,p),d=dist(a,b),yaw=angle(a,b),dir=aim(yaw),perp=rotate(dir,1)
  const peer=partner(room,e,p),ally=peer&&floor(room,peer)
  const forward=(extra=1.8)=>toward(room,a,b,extra)
  let linked=false
  function add(shape,start,r,{end,inner,lag=0,dmg=m.dmg,duo=false,force=false}={}){
    const span=delay+lag
    const h={type:'formation',shape,role,id:room.uid(),owner:e.id,to:p.id,...start,r,end,inner,
      partner:duo?peer.id:undefined,span,life:span}
    // Keep mutable combat data off the wire.
    if(duo&&e.district)h.district=e.district
    const origin=duo?ally:a
    if(origin!==start)h.origin=origin
    if(duo&&assigned&&shape==='lane'&&dist(start,end)<dist(start,b)*.5)return
    strikes.set(h,{dmg,force,origin})
    room.danger.push(h)
    if(duo&&e.district)peer.cool=Math.max(peer.cool,span+.18)
    if(duo&&!linked){
      if(assigned)peer.vx=peer.vz=0
      linked=true;notify(room,h,'link')
    }
  }
  const lane=(start,end,r,opts)=>add('lane',start,r,{...opts,end})
  const echo=(target,r,lag,dmg)=>add('disc',target,r,{duo:true,lag,dmg})
  const predict=(seconds,cap=4)=>{
    const length=Math.min(cap,Math.hypot(p.vx||0,p.vz||0)*seconds)
    return length?offset(room,b,aim(Math.atan2(p.vx,-p.vz)),length):b
  }
  // Keep the old lead on the first lesson. Established pairs call the
  // rider's current crossing direction once, never steer after the warning.
  // A move-phase helper starts its own cast on the next beat, not on top
  // of the leader. Stagger, cover and killing either end can still cancel.
  const assigned=peer&&assignedMate(room,e)
  const coordinated=peer&&e.pair&&(room.act||room.group>1||e.squad<0)
  if(coordinated&&peer.phase==='move')peer.cool=Math.max(peer.cool,.47)
  const trail=coordinated?predict(.34,2.4):b
  e.yaw=yaw
  switch(role){
    case 'banner':
      lane(a,forward(),1.25)
      if(assigned==='kestrel'){
        // The flag pins the old lane. The bird aims across the next one,
        // then holds its own fan so the player can reverse out of the X.
        for(const seconds of [.68,.34,0]){
          const cross=predict(seconds,4.8),finish=toward(room,ally,cross,2.2)
          if(Math.abs(Math.sin(angle(ally,cross)-yaw))<.2||dist(ally,finish)+.1<dist(ally,cross))continue
          lane(ally,finish,1.02,{duo:true,lag:.43,dmg:moves.kestrel.dmg})
          peer.cool=Math.max(peer.cool,delay+.64)
          break
        }
      }else if(ally)lane(ally,toward(room,ally,coordinated?predict(.72,5.2):b,2.8),1.2,{duo:true,lag:.26,dmg:21})
      break
    case 'kestrel':
      for(const side of [-1,0,1])lane(a,offset(room,a,aim(yaw+side*.205),d+3),.72)
      break
    case 'jackal':case 'wheelhound':{
      // Stop the coordinated rush at the lock point. Overshooting it
      // would double-hit the trap and break sight of the scorpion.
      const end=toward(room,a,b,assigned==='sapper'?0:2.6,.47)
      charges.set(e,{start:a,end})
      lane(a,end,1.42)
      if(assigned==='sapper'){
        // A second tell behind the charge punishes a straight backpedal.
        // There is no follow-up if a wall cuts off the retreat.
        for(const shift of [0,.38,-.38,.72,-.72]){
          const trap=offset(room,b,aim(yaw+shift),3.5,RADIUS)
          if(dist(b,trap)<=3||!line(centre(peer),point(trap,.87),room.map))continue
          echo(trap,2.28,.46,moves.burrow.dmg)
          peer.cool=Math.max(peer.cool,delay+.72)
          break
        }
      }
      if(role==='wheelhound')lane(a,end,1.22,{lag:.48,dmg:15})
      break
    }
    case 'angler':{
      e.yaw=angle(a,trail)
      lane(a,toward(room,a,trail,1.8),1.12,{force:true})
      if(ally){
        const trap=offset(room,trail,aim(angle(trail,a)),clamp(dist(trail,a)-1.4,0,2.4),RADIUS)
        // The canal leaves a dry centre. In the gallery, moving off
        // the hook's landing point clears the crab's closing pincers.
        if(assigned==='jelly')add('ring',trap,4.55,{duo:true,inner:2.18,lag:.56,dmg:21})
        else echo(trap,2.28,.56,21)
      }
      break
    }
    case 'crab':{
      const sweep=(q,lag)=>lane(offset(room,q,perp,3.8),offset(room,q,rotate(dir,-1),3.8),1.24,{lag})
      sweep(b,0);sweep(offset(room,b,dir,2.42),contact(.62)-delay)
      break
    }
    case 'jelly':
      add('ring',b,5.5,{inner:2.2})
      break
    case 'bellows':
      lane(a,forward(3),1.85)
      if(ally){
        if(assigned==='wheelhound'){
          // A single low, jumpable diagonal instead of two blast discs.
          lane(ally,toward(room,ally,trail,3.1),1.24,{duo:true,lag:.44,dmg:19})
        }else{
          const moving=dist(trail,b)>.85
          const spread=aim(moving?angle(b,trail):angle(ally,b))
          echo(trail,2.48,.27,17)
          const after=offset(room,trail,spread,3.55)
          if(!assigned||dist(trail,after)>2.6)echo(after,2.46,.57,19)
        }
      }
      break
    case 'kiln':
      add('disc',b,2.48);add('ring',b,5.1,{inner:2.55,lag:.52,dmg:16})
      break
    case 'prismid':
      lane(a,forward(3),.99)
      if(ally){
        if(assigned==='dial')echo(b,2.86,.54,24)
        else{
          const q=assigned==='warden'?predict(.56,4):coordinated?predict(.86,6):predict(.48)
          lane(ally,toward(room,ally,q,2.5),1.18,{duo:true,lag:.31,dmg:24})
        }
      }
      break
    case 'dial':
      add('disc',b,2.9);add('disc',b,3.56,{lag:contact(.73)-delay,dmg:26})
      break
    case 'warden':{
      const q=predict(.4)
      e.yaw=angle(a,q)
      lane(a,toward(room,a,q,3),1.58)
      break
    }
  }
}

export function advanceCharge(room,e,level){
  const path=charges.get(e)
  if(!path||e.phase!=='strike')return
  const {start,end}=path
  const t=clamp(e.progress/.58,0,1),f=t*t*(3-2*t)
  const dx=start.x+(end.x-start.x)*f-e.x,dz=start.z+(end.z-start.z)*f-e.z
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.28))
  for(let i=0;i<n;i++){
    const x=e.x+dx/n,z=e.z+dz/n
    slide(e,room.map,dx/n,dz/n,.46,level)
    if(Math.hypot(x-e.x,z-e.z)>.001){charges.delete(e);return}
  }
  if(t>=1)charges.delete(e)
}
function tow(room,p,origin){
  const d=dist(p,origin)
  if(p.air||p.flight||p.boost||d<1.4)return
  const start=floor(room,p),dest=offset(room,start,aim(angle(p,origin)),Math.min(2.4,d-1.4),RADIUS)
  if(onBridge(room.map,p.x,p.z,p.y)!==onBridge(room.map,dest.x,dest.z,dest.y))return
  slide(p,room.map,dest.x-p.x,dest.z-p.z,RADIUS)
  p.y=deck(room.map,p.x,p.z,p.y,RADIUS)
}
export function resolveFormation(room,h,alive){
  const owner=room.enemies.find(e=>e.id===h.owner)
  const peer=h.partner&&room.enemies.find(e=>e.id===h.partner)
  const effect=strikes.get(h)
  // Endpoints resolve independently. A vanished actor, natural action
  // change or broken sight line is never evidence of a player interrupt.
  let reason,broken,by
  if(!effect||!owner||h.partner&&!peer)reason='missing'
  else if(!live(owner)||peer&&!live(peer)){
    const actor=!live(owner)?owner:peer
    reason=actor.hp<=0?'death':actor.phase==='stun'?'stun':'expired'
    if(reason!=='expired'){
      broken=actor.id
      if(actor.stoppedBy?.t===room.t)by=actor.stoppedBy?.by
    }
    if(actor===owner)charges.delete(owner)
  }else if(owner.action!==h.role)reason='expired'
  else if(peer&&dist(owner,peer)>20)reason='distance'
  else if(peer&&!line(centre(owner),centre(peer),room.map))reason='cover'
  if(reason){
    const p=by&&h.partner&&by!==h.to&&alive.find(p=>p.id===h.to&&p.online&&p.hp>0)
    const covered=p&&!p.hide&&(!p.inv||p.inv<h.life)&&exposedToFormation(h,p,room.map)?p.id:undefined
    notify(room,h,'cancel',{reason,broken,by,covered})
    return false
  }
  if(h.life>1e-8)return true
  notify(room,h,'impact')
  const {origin,dmg,force}=effect
  for(const p of alive){
    if(!p.hp||p.hide||p.inv>0||!exposedToFormation(h,p,room.map))continue
    room.hurt(p,dmg,{...origin,action:h.role})
    if(force&&p.hp)tow(room,p,origin)
  }
  if(h.role==='banner'&&peer){
    peer.rallyUntil=room.time+1.8;peer.aggro=h.to;peer.until=room.time+1.8;peer.cool=Math.min(peer.cool,.1)
  }
  return false
}
