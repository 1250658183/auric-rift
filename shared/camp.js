import {motor,point,dist,angle,line,EYE} from './rules.js'
import {isSlot} from './loot.js'
import {ground} from './terrain.js'

export const stationNames={blessing:'圣匣选卡',peddler:'行商买枪',smithy:'工匠升级'}

// World XZ pairs by physical map. The first clearing can be either site
// 1 or 2. Its stalls face the battle from the exit toward the other site.
const clearings=[
  [[-17,66.5,-20.5,64.25,-15,70.5],[22,63.5,25,63.5,19,62.5],[-15,2.5,-18,3.5,-14,-1.5]],
  [[20,82.5,20,86,21,79.5],[-16.5,46.5,-17.5,43.5,-17.5,49.5],[-.5,6,-1,9,.5,3]],
  [[-21,73.5,-24,71.5,-18,75.5],[24,44.75,28,44.75,20.5,44.5],[-16.75,-12.75,-19.75,-12.25,-12.5,-13]],
  [[17.5,80.5,17.5,83.5,18.5,77.5],[-19.5,47.5,-17.5,45,-22.5,49.5],[6,-10,2.5,-9.5,9.5,-9.5]]
]
export function campSites(_p,map,site=1){
  const origin=map.points?.[site]??{x:0,z:0},spots=clearings[map.index]?.[site-1]
  // The guardian arenas have a level exit apron beyond the centre.
  return ['blessing','peddler','smithy'].map((kind,i)=>{
    const x=spots?spots[i*2]:origin.x+[0,-3.5,3.5][i]
    const z=spots?spots[i*2+1]:origin.z-11
    return {kind,x,y:ground(map,x,z),z,yaw:-angle(origin,{x,z})}
  })
}
function inReach(p,q,map){
  return dist(p,q)<=4&&Math.abs(q.y-p.y)<=1.6&&line(point(p,EYE),point(q,1),map)
}
export function nearCamp(p,stations,map){
  return !!stations?.some(q=>inReach(p,q,map))
}
export function focusStation(p,stations,map){
  let best,score=.74
  for(const q of stations??[]){
    if(!inReach(p,q,map))continue
    const d=dist(p,q)
    const dot=((q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw))/Math.max(.01,d)
    const s=d<.78?1.01:dot-.015*d
    if(s>score){best=q;score=s}
  }
  return best
}
// No weapon/ability effects in camp. Movement, including landing after a
// mid-air final shot, runs identically in prediction and authority.
export function campMove(p,c,map){
  motor(p,{f:c?.f??0,r:c?.r??0,yaw:c?.yaw,pitch:c?.pitch,jump:!!c?.jump},map)
  if(isSlot(c?.gun))p.gun=c.gun
  if(c?.n)p.ack=c.n
}
