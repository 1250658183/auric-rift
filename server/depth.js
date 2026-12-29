import {dist,RADIUS} from '../shared/rules.js'
import {deck} from '../shared/terrain.js'
import {expeditionState} from './expedition.js'

// Run.wave owns a fresh queue, including on rematch. No extra timer runs
// while paused, and no pursuit data is copied into the next encounter.
const encounters=new WeakMap(),bolts=new WeakSet()
const field=room=>room.group>=2&&room.site>=1&&room.site<=3&&!room.travel.length
const soldier=(room,e)=>e.hp&&!e.post&&!e.bounty&&e.squad===room.group
const busy=room=>room.players.some(p=>p.online&&(!p.hp||p.saved))||
  room.hunt&&room.enemies.some(e=>e.hp&&e.squad===-room.hunt.leader)||
  expeditionState(room).some(m=>m.state==='armed'||m.by!==undefined)

// Called immediately before shift(). Promote one incoming flank member:
// no extra body, no restored HP and no additional wave-clear condition.
// A team that keeps wiping the field before the next breach can skip it.
export function depthElite(room){
  if(!(room.tier>=3)||!field(room)||!room.director)return false
  const plan=room.director,i=plan.length-room.queue.length,part=plan[i]
  if(i<Math.floor(plan.length*.39)||part?.beat!=='pressure'||part.pair||part.courier||
    ['ray','hawk'].includes(room.queue[0]))return false
  const s=encounters.get(room.queue)
  if(!s||s.sent||busy(room)||!room.enemies.some(e=>soldier(room,e)))return false
  s.sent=true
  s.next=Math.max(s.next,room.time+1.35)
  // The normal 1.2 second portal tells the exact location and remains
  // vulnerable for the entire wind-up, even to a single lethal shot.
  room.event('pursuit',{label:'精英拦截 · 趁显形集火'})
  return true
}

function unsafe(room,king){
  if(!king||king.phase==='spawn'||king.phase==='stun'||king.ward)return true
  if((king.phase==='wind'||king.phase==='strike')&&['wheel','eclipse','nova','fissure'].includes(king.action))return true
  // Run changes phase after damage resolution. Yield one tick in advance.
  if(room.bossStage<(king.hp<=king.max*.34?3:king.hp<=king.max*.7?2:1))return true
  // The nova persists to the edge of a large arena. Give every rider the
  // full jump window, then release the interior behind the outgoing front.
  return room.danger.some(h=>h.type==='wave'?
    !room.alive.every(p=>h.r>dist(p,h)+4):
    ['wheel','prism','echo','brand','relay','line'].includes(h.type))
}

function target(room,p){
  return !p.hide&&!p.flight&&!p.boost&&!p.air&&!p.inv&&
    !room.danger.some(h=>h.to===p.id||h.type!=='wave'&&h.r&&dist(p,h)<h.r+3.5)&&
    !room.projectiles.some(b=>b.seek===p.id&&dist(p,b)<12)
}

function volley(room,s,boss){
  const team=room.alive,multi=team.length>1
  const choices=team.filter(p=>target(room,p))
  // Cover the least mobile rider first, but avoid picking on one seat.
  const score=p=>Math.hypot(p.vx,p.vz)+(p.id===s.last?10:0)
  const first=choices.sort((a,b)=>score(a)-score(b))[0]
  if(!first)return
  const r=multi?3.1:2.85,dmg=(boss?29:23)+(multi?3:0)
  // A stack gets one circle. Two non-overlapping marks resolve apart.
  const second=boss&&choices.find(p=>dist(p,first)>2*r+1)
  const lock=(p,span)=>{
    const {x,z}=p,y=deck(room.map,x,z,p.y,RADIUS)
    const h={id:room.uid(),type:'storm',to:p.id,x,y,z,r,life:span,span,dmg}
    bolts.add(h)
    room.danger.push(h)
  }
  lock(first,multi?1.2:1.35)
  if(second)lock(second,1.7)
  s.last=first.id;s.count++
  s.next=room.time+(multi?6.5:7.5)
  room.event('pursuit',{label:second?'双雷错落 · 分开出圈':'落雷点名 · 横移出圈'})
}

export function stepDepth(room){
  if(!(room.tier>=3))return
  const boss=room.site===4
  if(!field(room)&&!(boss&&room.tier>=5&&!room.travel.length))return
  let s=encounters.get(room.queue)
  if(!s){
    s={next:room.time+(boss?2:3),count:0}
    encounters.set(room.queue,s)
  }
  if(room.tier<4)return
  const casting=room.danger.some(h=>bolts.has(h))
  if(!casting&&(s.count>=(boss?4:2)||room.time<s.next))return
  const blocked=boss?unsafe(room,room.enemies.find(e=>e.kind==='titan'&&e.hp&&!e.post)):
    !room.enemies.some(e=>soldier(room,e))
  if(blocked||busy(room)){
    if(casting)room.danger=room.danger.filter(h=>!bolts.has(h))
    return
  }
  if(casting)return
  if(!boss&&(!room.director||room.tempo?.beat==='recover'||room.tempo?.beat==='ease'||
    room.queue.length>room.director.length*.6))return
  volley(room,s,boss)
}
