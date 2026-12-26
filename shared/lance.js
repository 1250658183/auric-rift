import {clamp,tip,wall,xyz} from './rules.js'

// Resolve the visible path once when the beam locks. Server damage uses this
// exact finite segment, so a post or a bridge cannot be shot through.
export function traceLance(map,origin,target){
  const dx=target.x-origin.x,dz=target.z-origin.z,dy=target.y-origin.y
  const l=Math.max(.001,Math.hypot(dx,dy,dz))
  const dir=xyz(dx/l,dy/l,dz/l),from=xyz(origin.x,origin.y,origin.z)
  const reach=clamp(wall(from,dir,map,.028),0,74)
  return {from,to:tip(from,dir,reach)}
}
export function exposed(p,ray){
  const {from:a,to:b}=ray,x=b.x-a.x,z=b.z-a.z,y=b.y-a.y
  const X=p.x-a.x,Z=p.z-a.z,dot=X*x+Z*z,horizontal=x*x+z*z
  // The closest point on a vertical capsule lies on its cylindrical side
  // or one of the two end caps, including for steep shots from overhead.
  const below=p.y+.38-a.y,above=p.y+1.53-a.y
  const near=(t,r=0)=>(X-x*t)**2+(Z-z*t)**2+r*r<.527**2
  const t=clamp(dot/Math.max(.00001,horizontal),0,1)
  if(y*t>=below&&y*t<=above&&near(t))return true
  for(const h of [below,above]){
    const u=clamp((dot+y*h)/Math.max(.00001,horizontal+y*y),0,1)
    if(near(u,h-y*u))return true
  }
  return false
}
