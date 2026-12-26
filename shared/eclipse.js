import {line,point,dist,free,moves} from './rules.js'
import {ground} from './terrain.js'
import {moveRate} from './guardians.js'

export const sun=e=>point(e,7.48)
export const covered=(map,e,p)=>!line(sun(e),point(p,1.34),map)
export const eclipseLimit=e=>Math.ceil(e.max*.052)
export const channeling=e=>e?.hp>0&&e.phase==='wind'&&e.action==='eclipse'
export const secondsLeft=(s,e)=>(1-e.progress)*moves.eclipse.wind/moveRate(s.bossStage===3,s.hard)

// Positions just beyond tall cover. Always check actual visibility and foot
// clearance. A decorative pillar never offers protection by itself.
export function shadows(map,e){
  const result=[]
  for(const b of map.blocks){
    if(b.h<3.4||b.type==='palm'||dist(b,e)>(map.pass?138:52))continue
    const dx=b.x-e.x,dz=b.z-e.z
    const side=Math.max(Math.abs(dx)/(b.w+1.06),Math.abs(dz)/(b.d+1.06))
    if(side<.1)continue
    const x=b.x+dx/side,z=b.z+dz/side,y=ground(map,x,z)
    const q={x,y,z}
    if(free(x,z,.62,map,y)&&covered(map,e,q))result.push(q)
  }
  return result
}
