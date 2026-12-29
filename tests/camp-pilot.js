import {nearCamp} from '../shared/camp.js'
import {maps} from '../shared/maps.js'
import {angle} from '../shared/rules.js'
import {toward} from './pilot.js'

// Act only after the server has seen the walk end. In particular, a final
// shot in midair can put the predicted player in range for just one frame.
export function atCamp(s,p){
  return !p.air&&!p.flight&&!p.boost&&Math.hypot(p.vx,p.vz)<.15&&nearCamp(p,p.stations,maps[s.zone])
}

// No attacks or travel abilities in camp. Sequence numbers keep advancing
// here even while the combat tick in the room snapshot is frozen.
export function campPilot(s,p,n){
  const map=maps[s.zone],goal=p.stations?.find(q=>q.kind==='blessing')??p.stations?.[0]
  const c={n,f:0,r:0,yaw:p.yaw,pitch:0,gun:p.gun}
  if(!goal||p.flight)return c
  c.yaw=angle(p,goal)
  if(!nearCamp(p,p.stations,map)){
    c.yaw=angle(p,toward(map,p,goal,n))
    c.f=1
  }
  return c
}
