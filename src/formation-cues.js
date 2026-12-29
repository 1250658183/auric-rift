import {tacticName} from '../shared/district-guide.js'
import {exposedToFormation,exposedToRelay,factions} from '../shared/factions.js'
import {beasts,EYE,line,point} from '../shared/rules.js'
import {cast,target,weak} from '../shared/target.js'
import {firstLens} from '../shared/prism.js'
import {equippedGun} from '../shared/weapons.js'

// A confirmed cancellation is different from protecting an ally who
// would have been caught. Only the server can credit that second case.
export function assistLabel(event,id,players){
  if(!event?.covered||event.by===event.covered||event.intent!=='cancel'||
    !['weak','stun','death'].includes(event.reason)||
    !(event.type==='relay'||event.type==='formation'&&event.partner))return ''
  const own=event.by===id
  if(!own&&event.covered!==id)return ''
  const peer=players.find(p=>p.id===(own?event.covered:event.by))
  if(!peer)return ''
  const name=Array.from(peer.name).slice(0,6).join('')
  const what=event.type==='relay'?'追击':'合击'
  return own?'替 '+name+' 打断'+what:name+' 替你打断'+what
}

const callouts={
  banner:'横移避风刃',kestrel:'横移躲箭',jackal:'侧闪避冲锋',
  angler:'横移避水索',crab:'横移避开双钳',jelly:'进内圈或退远',
  bellows:'横移躲开风道',kiln:'跑出火圈',wheelhound:'横移，别折返',
  prismid:'横移躲开光束',dial:'跑出圈，别折返',warden:'闪出剑痕'
}
export const formationRole=role=>Object.hasOwn(callouts,role)

// A relay locks the floor, never the rider. A bystander crossing that mark
// needs a dodge cue, while a teammate outside it can cover the marked rider.
export function relayCue(state,p,map){
  if(state.phase!=='play'||state.wait||state.paused||!p.hp)return
  let best
  for(const h of state.hazards){
    if(h.type!=='relay'||h.cancelled||!(h.life>0&&h.span>0))continue
    const danger=!(p.inv>=h.life)&&exposedToRelay(h,p,map)
    const rank=danger?0:h.to===p.id?1:2
    if(!best||rank<best.rank||rank===best.rank&&h.life<best.h.life)best={h,danger,rank}
  }
  return best
}

export function relayWarning(h,p,ping){
  const t=Math.max(0,h.life-(ping||0)/1000)
  const dodge=h.shape==='ring'?'紫环 · 进内圈或退远':
    h.shape==='disc'?(t>.55||t<.15||p.air?'离开紫圈':'起跳或离圈'):
    h.aspect===3?'预判线 · 变向横闪':'紫线 · 横闪'
  return dodge+'　'+t.toFixed(1)+' s'
}

// A player can run into somebody else's attack, or have already escaped
// their own. Follow the fixed damage volume, not the initial victim.
export function threat(state,p,map){
  if(state.phase!=='play'||!p.hp||state.wait||state.paused)return
  let first
  for(const h of state.hazards){
    if(h.type!=='formation'||!(h.life>0)||p.inv>=h.life||p.hide>=h.life||first&&h.life>first.life)continue
    if(first&&h.life===first.life&&!h.partner)continue
    if(exposedToFormation(h,p,map))first=h
  }
  return first
}

const counter={
  gallery:'跑出夹击圈',canal:'进内圈或退远',high:'跑出连续火圈',
  low:'横移避开热轨',inner:'侧移躲开剑刃',outer:'跑出圈，别折返'
}
export function warning(h,zone,ping){
  const left=Math.max(0,h.life-(ping||0)/1000).toFixed(1)+' s'
  if(h.partner&&h.district&&counter[h.district]&&tacticName(zone,h.district))
    return tacticName(zone,h.district)+'　'+counter[h.district]+'　'+left
  const escape=h.shape==='lane'?'横移出线':h.shape==='ring'?'进内圈或退远':'跑出红圈'
  const solo=h.role==='kiln'&&h.shape==='ring'?'余火环 · 进内圈或退远':callouts[h.role]||escape
  return (h.partner?factions[zone].combo+'　'+escape:solo)+'　'+left
}

// While the warning is active, either source can interrupt a follow-up
// even after the first hit lands. Recommend just one reachable target.
const bodyOnly=new Set(['lob','return','homing','tether','fan'])
export function breakTarget(h,state,p,map,project,x,y){
  const gun=equippedGun(p)
  if(!gun||gun.primary==='sentry'||gun.primary==='mine'||p.ammo?.[p.gun]===0)return
  const delay=Math.max(p.reload||0,p.swap||0,p.refire||0)
  if(delay>=h.life)return
  const params=gun.primaryParams,eye=point(p,EYE)
  const range=params.range??params.speed*params.fuse
  let best
  for(const e of state.mobs){
    if(e.id!==h.owner&&e.id!==h.partner||!e.hp||e.post||e.cloaked||e.ward||e.phase==='stun')continue
    const body=point(e,beasts[e.kind].h*.82)
    const d=Math.hypot(body.x-eye.x,body.y-eye.y,body.z-eye.z)
    const travel=gun.primary==='lob'?params.fuse:params.speed?d/params.speed:0
    if(d>range||delay+travel>=h.life||!line(eye,body,map))continue
    const interrupt=(!e.steadfast||h.type==='relay')&&!bodyOnly.has(gun.primary)
    const aim=interrupt?weak(e):body
    const pt=project(aim)
    if(!pt||interrupt&&!line(eye,aim,map))continue
    if(h.type==='relay'){
      // A guardian or mirror between the rider and the guard intercepts
      // the shot. Don't light up an unreachable interruption point.
      const len=Math.hypot(aim.x-eye.x,aim.y-eye.y,aim.z-eye.z)||1
      const ray={x:(aim.x-eye.x)/len,y:(aim.y-eye.y)/len,z:(aim.z-eye.z)/len}
      const hit=cast(eye,ray,map,state.mobs.filter(q=>q.hp).map(target))
      if(hit.id!==e.id||firstLens(state.hazards,eye,ray,hit.length))continue
    }
    const score=(interrupt?0:1)+Math.hypot(pt[0]-x,pt[1]-y)/y+.3*e.hp/e.max
    if(!best||score<best.score)best={id:e.id,mob:e,interrupt,score}
  }
  return best
}

// Draw below the unit icons. The inner region of a ring is intentionally
// unpainted. A round stroke is the same capsule as the server's lane.
export function formationMap(c,state,k,danger){
  for(const h of state.hazards){
    const relay=h.type==='relay'
    if(!relay&&h.type!=='formation'||h.cancelled||!(h.life>0&&h.r>0))continue
    const u=h.x*k,v=h.z*k,r=h.r*k
    const color=relay?(h===danger?'#ff69be':'#c28aff'):h===danger?'#ff5936':h.partner?'#ffb450':'#f98775'
    c.save()
    c.beginPath()
    if(h.shape==='lane'&&h.end){
      c.moveTo(u,v);c.lineTo(h.end.x*k,h.end.z*k)
      c.lineCap='round';c.lineWidth=r*2;c.strokeStyle=color+'80';c.stroke()
    }else{
      c.arc(u,v,r,0,Math.PI*2)
      if(h.shape==='ring'){
        c.moveTo(u+h.inner*k,v);c.arc(u,v,h.inner*k,0,Math.PI*2,true)
      }
      c.fillStyle=color+'72';c.fill('evenodd')
    }
    c.strokeStyle=color;c.lineWidth=h===danger?1.6:1;c.stroke()
    if(relay&&h.from){
      const x=h.from.x*k,y=h.from.z*k
      c.beginPath();c.arc(x,y,7,-Math.PI*.5,Math.PI*(2*h.life/h.span-.5))
      c.strokeStyle='#f9deff';c.lineWidth=2;c.stroke()
    }
    if(h.partner){
      const a=state.mobs.find(e=>e.id===h.owner),b=state.mobs.find(e=>e.id===h.partner)
      if(a?.hp&&b?.hp&&!a.cloaked&&!b.cloaked){
        c.setLineDash([3,3]);c.strokeStyle='#ffd686'
        c.beginPath();c.moveTo(a.x*k,a.z*k);c.lineTo(b.x*k,b.z*k);c.stroke()
      }
    }
    c.restore()
  }
}
