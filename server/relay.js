import {angle,clamp,dist,line,point,RADIUS} from '../shared/rules.js'
import {deck} from '../shared/terrain.js'
import {torsoHeight} from '../shared/guardians.js'
import {exposedToRelay} from '../shared/factions.js'

// Each order locks a footprint at announcement. The mark never follows a
// player through a dodge or a later change of direction.
function footprint(room,guard,player,aspect){
  const from=point(guard,torsoHeight(guard)),map=room.map
  const at=(x,z)=>({x,z,y:deck(map,x,z,player.y,RADIUS)})
  const mark=at(player.x,player.z)
  const lead=aspect===3?.42:aspect===2?.23:0
  if(lead){
    const ahead=at(clamp(player.x+clamp(player.vx*lead,-3,3),RADIUS-map.w,map.w-RADIUS),
      clamp(player.z+clamp(player.vz*lead,-3,3),RADIUS-map.d,map.d-RADIUS))
    if(line(from,point(ahead,1),map)&&Math.abs(ahead.y-mark.y)<1.7)Object.assign(mark,ahead)
  }
  const target={type:'relay',owner:guard.id,to:player.id,from,aspect}
  if(aspect===1)return {...target,...mark,shape:'ring',inner:2.25,r:5.7,span:1.58}
  if(aspect===2)return {...target,...mark,shape:'disc',r:3.55,span:1.42}
  const a=angle(guard,mark),dx=Math.sin(a),dz=-Math.cos(a)
  const ahead=Math.max(0,Math.min(6,map.w-Math.abs(mark.x),map.d-Math.abs(mark.z)))
  const behind=Math.min(dist(mark,guard),8)
  const start=at(mark.x-dx*behind,mark.z-dz*behind)
  const end=at(mark.x+dx*ahead,mark.z+dz*ahead)
  return {...target,...start,end,shape:'lane',r:aspect===3?1.55:1.82,span:aspect===3?1.46:1.32}
}

function finish(room,h,intent,reason,by){
  const p=by&&by!==h.to&&room.alive.find(q=>q.id===h.to)
  const covered=p&&p.inv<Math.max(h.life,1e-6)&&exposedToRelay(h,p,room.map)?p.id:undefined
  room.event('relay',{id:h.id,owner:h.owner,to:h.to,aspect:h.aspect,intent,reason,by,covered})
}

// A lethal shot and a pending telegraph may share one tick. Closing the
// encounter bypasses stepThreats, so settle its outstanding orders here.
export function clearRelays(room){
  for(const h of room.danger)if(h.type==='relay')finish(room,h,'cancel','end')
  room.danger=room.danger.filter(h=>h.type!=='relay')
}

export function interruptRelay(room,e,by){
  const hazard=room.danger.find(h=>h.type==='relay'&&h.owner===e.id&&!h.cancelled)
  if(!hazard)return false
  hazard.cancelled=true;hazard.by=by
  return true
}

// Run only from move. If two guards answer, stagger their warnings and
// never overlap attacks on the same target. Pause coordination for rescues
// or a full-arena mechanic. A blocked guard can still use its normal kit.
export function orderRelay(room,e){
  if(!e.link||room.site!==4)return false
  const t=room.time
  if(e.relayBusy>t){e.vx=e.vz=0;return true}
  if(!(e.relayAt<=t))return false
  e.relayAt=t+.22
  const king=room.enemies.find(m=>m.kind==='titan'&&m.hp)
  if(!king||king.phase==='stun'||room.danger.some(h=>h.type==='wheel'||h.type==='prism'||
    h.type==='relay'&&h.span-h.life<.86))return false
  if(room.online.some(q=>!q.hp))return false
  const from=point(e,torsoHeight(e))
  const choices=room.alive.filter(p=>!p.hide&&!p.flight&&!p.boost&&dist(e,p)<46&&
    !room.danger.some(h=>h.type==='relay'&&h.to===p.id)&&line(from,point(p,1),room.map))
  // Prefer an exposed firing position. Split duties with the guardian.
  const score=p=>(p.id===king.victim?6:0)+Math.min(9,Math.hypot(p.vx,p.vz))+dist(p,e)*.1
  const target=choices.sort((a,b)=>score(a)-score(b))[0]
  if(!target)return false
  const h=footprint(room,e,target,king.aspect)
  h.life=h.span;h.id=room.uid()
  room.danger.push(h)
  e.relayAt=t+6.5;e.relayBusy=t+h.span;e.cool=h.span+.42
  e.vx=e.vz=0;e.yaw=angle(e,target)
  finish(room,h,'start')
  return true
}

export function resolveRelay(room,h,alive){
  const owner=room.enemies.find(q=>q.id===h.owner&&q.link)
  const guard=owner?.hp?owner:null
  if(h.cancelled||!guard||guard.phase==='stun'||!room.enemies.some(e=>e.hp&&e.kind==='titan')){
    if(guard)guard.relayBusy=0
    const reason=h.cancelled?'weak':!owner?'missing':!guard?'death':guard.phase==='stun'?'stun':'end'
    const by=h.cancelled?h.by:reason!=='end'&&owner?.stoppedBy?.t===room.t?owner?.stoppedBy?.by:undefined
    finish(room,h,'cancel',reason,by)
    return false
  }
  if(h.life>0)return true
  finish(room,h,'impact')
  for(const p of alive)if(exposedToRelay(h,p,room.map))room.hurt(p,30,h)
  return false
}
