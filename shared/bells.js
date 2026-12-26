import {angle,diff,dist,EYE,point,line} from './rules.js'

export const bellRadius=.94
export function openHunt(s){
  return !s.hunt&&s.phase==='play'&&s.site!==4&&(s.group>=2||!!s.travel?.length)
}
export function sideRoute(m,p){
  const shift=m.pass?.half??0
  return m.trails?.find(t=>p.x*t.side>m.heart&&Math.abs(p.z-shift)<(m.d-shift)*.68)
}
export function huntCore(s){
  if(s.hunt)return s.drops.find(d=>d.kind==='core'&&d.mob===s.hunt.leader&&d.life>0)
}
// Deliberate central aim from one of the side paths. Fire from the main
// battlefield, a wind pad or the opposite ridge cannot start a hunt.
export function nearbyBell(m,s,p){
  if(!p.hp||p.flight||!openHunt(s))return
  const route=sideRoute(m,p)
  if(route&&dist(p,route.bell)<29)return route
}
export function visibleBell(m,s,p){
  const route=nearbyBell(m,s,p)
  if(!route)return
  const g=route.bell,eyes=point(p,EYE)
  if(Math.abs(diff(p.yaw,angle(p,g)))>.92)return
  if(Math.abs(p.pitch-Math.atan2(g.y-eyes.y,dist(p,g)))>.68)return
  if(line(eyes,g,m))return route
}
export function bellHit(origin,dir,bell,limit){
  const x=bell.x-origin.x,y=bell.y-origin.y,z=bell.z-origin.z
  const along=x*dir.x+y*dir.y+z*dir.z
  if(along<=0)return
  const square=bellRadius*bellRadius+along*along-x*x-y*y-z*z
  if(square<0)return
  const hit=along-Math.sqrt(square)
  if(hit>0&&hit<limit)return hit
}
