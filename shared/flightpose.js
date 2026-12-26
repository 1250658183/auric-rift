import {actionCurve,ease} from '../src/beasts/targets.js'

// Single source of truth for the falcon's articulated wing spars. Angles
// travel with the ordinary snapshots and interpolate on the shot rewind clock.
const {cos,sin,exp,PI}=Math
const follow=(x,y,k,dt)=>y+(x-y)*exp(-k*dt)
export const shoulder=s=>[s*.406,.125,.018]
export const wrist=s=>[s*.707,.066,.106]
export const tip=s=>[s*.66,.052,-.22]
export function advanceFlap(p,dt,c=actionCurve('hawk',p)){
  const vx=p.vx||0,vz=p.vz||0
  const pace=p.phase==='move'?Math.min(Math.hypot(vx,vz)/8.7,1):0
  const lean=(vx*cos(p.yaw)+vz*sin(p.yaw))/10
  const dive=p.phase==='strike'?sin(PI*c.t):0
  p.cruise=follow(p.cruise??pace,pace,14,dt)
  p.bank=follow(p.bank||0,Math.min(1,Math.max(-1,lean)),10,dt)
  p.beat=(p.beat??((p.seed||0)*.61803%1)*2*PI)+dt*(9.7+6.8*c.charge+4.2*p.cruise-6.4*dive)
}
export function flightPose(p,c=actionCurve('hawk',p)){
  const {charge:q,recoil:k,slump}=c
  const side=p.bank||0,gait=p.cruise||0,wingbeat=p.beat||0
  const arrival=p.phase==='spawn'?1-ease(c.t,.086,.795):0
  const dive=p.phase==='strike'?sin(PI*c.t):0
  const sweep=.19*gait+.18*q+.48*dive+.77*arrival+.36*slump
  const flap=sin(wingbeat),arc=cos(wingbeat)
  const rise=(.24+.25*gait+.25*q)*(1-.89*dive)
  const center=[0,.694+.047*flap+.081*q-.068*dive-.045*k,0]
  const chest=[.14*q-.24*dive-.12*gait+.063*arc-.17*slump,-.108*side,-.64*side+.041*flap-.45*slump,'YXZ']
  const reach=.24+rise*flap+.37*q-.217*dive-.38*arrival
  const upper=s=>[.105*arc-.21*dive,-s*(.081+.51*sweep),s*reach,'ZXY']
  const lower=s=>[-.143*arc,s*(.29-.243*sweep),s*(-.226+rise*(sin(wingbeat-.87)-flap)*.72+.062*k),'ZXY']
  return {side,gait,dive,sweep,wingbeat,flap,arc,rise,center,chest,upper,lower}
}
function rotate([x,y,z],[rx,ry,rz,order],[dx,dy,dz]){
  // Apply the nested intrinsic Euler rotations from tip to base.
  const a=cos(rx),b=sin(rx),c=cos(ry),d=sin(ry),e=cos(rz),f=sin(rz)
  if(order==='YXZ'){
    const u=e*x-f*y,v=f*x+e*y,w=b*v+a*z
    return [dx+c*u+d*w,dy+a*v-b*z,dz-d*u+c*w]
  }
  const u=c*x+d*z,v=-d*x+c*z,w=a*y-b*v
  return [dx+e*u-f*w,dy+f*u+e*w,dz+b*y+a*v]
}
export function wingPoints(p){
  const pose=flightPose(p),{chest,center}=pose
  const c=cos(p.yaw),s=sin(p.yaw)
  const world=v=>{
    const [x,y,z]=rotate(v,chest,center)
    return {x:p.x+c*x-s*z,y:p.y+y,z:p.z+s*x+c*z}
  }
  return [-1,1].map(side=>{
    const start=shoulder(side),mid=wrist(side),upper=pose.upper(side)
    const end=rotate(tip(side),pose.lower(side),mid)
    return [world(start),world(rotate(mid,upper,start)),world(rotate(end,upper,start))]
  })
}
