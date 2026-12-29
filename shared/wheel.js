import {angle,clamp,dist,moves,DT} from './rules.js'

// Two opposed blades trace a full turn. Positive angular velocity goes
// from -Z toward +X. Only the physical leading edge can deal damage.
const pi=Math.PI
export const forging=e=>e?.hp>0&&e.action==='wheel'&&(e.phase==='wind'||e.phase==='strike')
export const wheelLimit=e=>Math.ceil(e.max*.068)
export const wheelClear=.79
const half=a=>(a%pi+pi)%pi

export function startAngle(center,players,sign){
  const a=players.map(p=>half(sign*angle(center,p))).sort((x,y)=>x-y)
  if(!a.length)return 0
  // Begin inside the widest angular gap, with space in front of a blade
  // even when four players surround the target at equal intervals.
  let best=-1,start=0
  for(let i=0;i<a.length;i++){
    const gap=(a[i+1]??a[0]+pi)-a[i]
    if(gap>best){
      best=gap
      start=a[i]+gap*.19
    }
  }
  return start*sign
}
export function wheelField(room,e,speed){
  const wait=(Math.ceil(moves.wheel.wind/(speed*DT))+1)*DT
  const span=wait+moves.wheel.strike/speed
  const sign=e.side>0?1:-1
  return {type:'wheel',id:room.uid(),owner:e.id,x:e.x,y:e.base,z:e.z,
    yaw:startAngle(e,room.alive,sign),rate:sign*2*pi*speed/moves.wheel.strike,
    wait,span,life:span,dmg:moves.wheel.dmg,grace:[0,0,0,0]}
}
export const spinTime=(h,ahead=0)=>h.span-h.life-h.wait+ahead
export const bladeAngle=(h,ahead=0)=>h.yaw+h.rate*clamp(spinTime(h,ahead),0,h.span-h.wait)
export function offsetFromBlade(h,p,ahead=0){
  const a=bladeAngle(h,ahead)
  return Math.cos(a)*(p.x-h.x)+Math.sin(a)*(p.z-h.z)
}
export function touchesBlade(h,p,offset,previous){
  // A screen-spanning edge may travel several metres per step. Catch a
  // change of side even at long range. Keep the close-up warning brief.
  return offset*previous<0||Math.abs(offset)<=clamp(dist(h,p)*.082,.18,.55)
}
