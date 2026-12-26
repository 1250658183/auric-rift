import {gold,black,lazuli,celadon,bronze,bone,scarlet,shade,TAU} from './craft.js'
import {ground} from '../../shared/terrain.js'
import {PAD_RADIUS,angle} from '../../shared/rules.js'

// Inlay the compass in the actual hillside. Local +v points down the airway.
// All parts batch with the architecture, including the narrow metal bevels.
export function launchPads(b,map){
  const panel=[lazuli,bone,scarlet,bronze][map.index]
  for(const p of map.pads){
    const yaw=angle(p,map.pads[p.to-1]),s=Math.sin(yaw),c=Math.cos(yaw)
    const pos=(u,v,h=.05)=>{
      const x=p.x+c*u+s*v,z=p.z+s*u-c*v
      return [x,ground(map,x,z)+h,z]
    }
    const radial=(a,r,h)=>pos(Math.sin(a)*r,Math.cos(a)*r,h)
    const n=48
    for(let i=0;i<n;i++){
      const a=i*TAU/n,d=(i+1)*TAU/n
      const band=(style,r,R,h=.05,H=h,t=0)=>{
        b.face(style,radial(a+t,r,h),radial(a+t,R,H),radial(d-t,R,H),radial(d-t,r,h))
      }
      band(black,PAD_RADIUS+.14,PAD_RADIUS+.18,.044,-.038)
      band(gold,PAD_RADIUS+.045,PAD_RADIUS+.14,.066,.044)
      band(celadon,PAD_RADIUS-.034,PAD_RADIUS+.045,.064)
      band(black,1.23,PAD_RADIUS-.034,.053)
      band(i%6===0?gold:shade(panel,.88),1.28,1.605,.073,.076,.012)
      if(i%3===0)band(celadon,1.36,1.56,.086,.089,.047)
      band(gold,1.19,1.25,.065)
      band(shade(lazuli,.52),.65,1.19,.059)
      b.face(shade(lazuli,.52),pos(0,0,.06),radial(a,.65,.059),radial(d,.65,.059))
    }
    // Paired swept wings and a point at the tail of the compass.
    for(const side of [-1,1]){
      const mark=(material,w,v,h,dy)=>{
        for(let i=0;i<4;i++){
          const r=i/4,R=r+.25
          b.face(material,pos(side*w*r,v-r*.52,h),pos(side*w*r,v-r*.52-dy,h),
            pos(side*w*R,v-R*.52-dy,h),pos(side*w*R,v-R*.52,h))
        }
      }
      for(const v of [.87,.28]){
        mark(black,.89,v+.065,.084,.436)
        mark(gold,.85,v+.029,.097,.342)
        mark(celadon,.79,v,.111,.224)
      }
      b.face(gold,pos(0,-.44,.104),pos(side*.315,-.659,.104),pos(0,-1.04,.105))
    }
  }
}
