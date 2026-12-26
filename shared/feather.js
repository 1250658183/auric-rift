import {clamp,dist,line,mix,point} from './rules.js'
import {deck} from './terrain.js'

// The mark is locked at release. Physics and rendering use the same arc and
// endpoint. A visible projectile does not home, even if its target dashes.
export function featherPoint(h,t=1-h.life/h.span){
  t=clamp(t,0,1)
  return {x:mix(h.from.x,h.x,t),z:mix(h.from.z,h.z,t),y:mix(h.from.y,h.y+.14,t)+4*h.rise*t*(1-t)}
}
export const overMark=(h,p)=>dist(h,p)<h.r+.1&&Math.abs(h.y-p.y)<3.2
export function burnsFeet(h,p,map){
  if(!overMark(h,p))return false
  const floor=deck(map,p.x,p.z,p.y,.37)
  return p.y-floor<.91&&line(point(h,.57),point(p,.82),map)
}
