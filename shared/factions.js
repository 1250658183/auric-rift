import {line,point,RADIUS} from './rules.js'
import {deck} from './terrain.js'

// Order follows the physical map even when chapters 2 and 3 are swapped.
// The first member keeps its individual mechanic from the previous release.
export const factions=[
  {name:'赤帆猎团',roles:['sapper','banner','kestrel','jackal'],support:['spotter','stalker'],
    combo:'猎旗夹击',tip:'旗将发令，搭档从另一侧截路。先断旗，向两道刃线的夹角外闪。'},
  {name:'镜湖潮群',roles:['conch','angler','crab','jelly'],support:['bulwark','mender'],
    combo:'牵潮围捕',tip:'鮟鱼把猎物拖向同伴的伏击点。横移避开水索，或先击破牵潮鮟。'},
  {name:'熔轨工坊',roles:['smith','bellows','kiln','wheelhound'],support:['runner','weaver'],
    combo:'鼓风连燃',tip:'风箱蛾借同伴的炉火引出连爆。击落风箱蛾，横穿火线后继续移动。'},
  {name:'逆时星庭',roles:['oracle','prismid','dial','warden'],support:['jammer','guard'],
    combo:'折光星阵',tip:'分光棱使从同伴处折射第二道光束。尽早切断连线，留意旧位置的回响。'}
]

function laneFraction(h,p){
  const x=h.end.x-h.x,z=h.end.z-h.z
  return Math.min(1,Math.max(0,((p.x-h.x)*x+(p.z-h.z)*z)/(x*x+z*z||1)))
}

// The horizontal footprint includes both end caps, even on a zero-length lane.
export function inFormation(h,p){
  let dx=p.x-h.x,dz=p.z-h.z
  if(h.shape==='lane'){
    if(!h.end)return false
    const t=laneFraction(h,p)
    dx-=(h.end.x-h.x)*t;dz-=(h.end.z-h.z)*t
  }else if(h.shape!=='disc'&&h.shape!=='ring')return false
  const d=dx*dx+dz*dz
  return d<=h.r*h.r&&(h.shape!=='ring'||d>=h.inner*h.inner)
}

const low=new Set(['jackal','crab','wheelhound','bellows','jelly','kiln'])
// Keep the HUD and authoritative impact in agreement on slopes and bridges.
export function exposedToFormation(h,p,map){
  if(!inFormation(h,p))return false
  const y=h.shape==='lane'?h.y+laneFraction(h,p)*(h.end.y-h.y):h.y
  const floor=deck(map,p.x,p.z,p.y,RADIUS)
  if(low.has(h.role)?Math.abs(floor-y)>2.4||p.y-floor>1:Math.abs(p.y-y)>3.8)return false
  const chest=point(p,1)
  return line(point(h,1),chest,map)&&(!h.origin||line(point(h.origin,1),chest,map))
}

// Linked attacks are projected onto a fixed patch of ground. Both the
// source and impact must have sight of the victim, including on bridges.
export function exposedToRelay(h,p,map){
  if(!inFormation(h,p))return false
  const floor=deck(map,p.x,p.z,p.y,RADIUS)
  const y=h.shape==='lane'?h.y+laneFraction(h,p)*(h.end.y-h.y):h.y
  if(Math.abs(floor-y)>2.4||p.y-floor>(h.aspect===2?.88:3.8))return false
  const chest=point(p,1)
  return line(h.from,chest,map)&&line(point(h,1),chest,map)
}
