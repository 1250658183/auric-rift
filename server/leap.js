import {DT,angle,diff,dist,clamp,moves,slide} from '../shared/rules.js'
import {onBridge,deck} from '../shared/terrain.js'
import {guardian} from '../shared/guardians.js'

const leap=moves.leap

// Trace the same eased steps as the strike. Using only the endpoint would
// put a warning beyond a pillar even when the beast stops at its near edge.
function trace(e,map,rate){
  const r=guardian(e).r,q={x:e.x,z:e.z,y:e.base}
  const tick=DT*rate/leap.strike
  let moved=0
  for(let time=tick;;time+=tick){
    const u=Math.min(1,time/leap.contact),d=u*u*(3-2*u)*e.lunge
    const level=onBridge(map,q.x,q.z,q.y,r+.58)?map.bridge.y:-1
    slide(q,map,Math.sin(e.yaw)*(d-moved),-Math.cos(e.yaw)*(d-moved),r,level)
    q.y=deck(map,q.x,q.z,q.y,r)
    if(u===1)return q
    moved=d
  }
}

export function aimLeap(e,p,room,rate){
  if(e.landing)return
  const time=((1-leap.lock)*e.duration+leap.contact*leap.strike)/rate
  // The hunter extrapolates a run, not a future change of direction. Bound
  // lead even on a wind pad, and never warp the rig around to face a dash.
  const lead=Math.min(time*.87,7.7/Math.max(.01,Math.hypot(p.vx,p.vz)))
  e.dest={x:p.x+p.vx*lead,y:p.y,z:p.z+p.vz*lead}
  e.yaw+=clamp(diff(e.yaw,angle(e,e.dest)),-.059,.059)
  e.lunge=clamp(dist(e,e.dest)-1.98,0,leap.range)
  if(e.progress<leap.lock)return
  e.vx=e.vz=0
  e.landing=trace(e,room.map,rate)
  e.leapRate=rate
  room.event('pinned',{by:e.id,pos:e.landing,to:e.victim})
}
