import {DT,RADIUS,clamp,dist,motor,moves} from '../shared/rules.js'
import {moveRate,shock,shockSpeed} from '../shared/guardians.js'
import {deck} from '../shared/terrain.js'
import {maps} from '../shared/maps.js'
import {offsetFromBlade,touchesBlade,spinTime,wheelClear} from '../shared/wheel.js'
import {burnsFeet} from '../shared/feather.js'

// A homing star can initially fly away from the target before swinging back.
// After commitment it is a straight shot. Stop demanding another dodge once
// the player and orb are separating, including during the high-speed dash.
export function approaching(star,p){
  if(!star.spent)return true
  const vx=star.vx-(p.boost?p.dx*31:p.vx),vz=star.vz-(p.boost?p.dz*31:p.vz)
  return (p.x-star.x)*vx+(p.z-star.z)*vz+(p.y+1.08-star.y)*(star.vy-p.vy)>=0
}

// Position of the leading edge relative to the next actionable command.
// Projection is read-only. The server still decides every dodge and impact.
export function ringCue(s,p,roundTrip=0,input){
  if(!p.hp||s.wait||s.paused)return
  const fronts=[],feathers=[]
  let wheel
  for(const h of s.hazards){
    if(h.type==='wave'&&!(h.crossed&1<<p.slot))fronts.push(h)
    else if(h.type==='echo')fronts.push({...h,r:shock.radius,speed:shockSpeed(s.bossStage),wait:h.life})
    else if(h.type==='wheel')wheel=h
    else if(h.type==='feather')feathers.push(h)
  }
  // At point-blank range a human needs the cue before the front spawns.
  // A stagger changes phase immediately and invalidates this prediction.
  const b=s.mobs.find(e=>e.hp&&e.kind==='titan'&&e.action==='nova')
  if(b&&(b.phase==='wind'||b.phase==='strike'&&b.progress<shock.release)){
    const left=b.phase==='wind'?(1-b.progress)*moves.nova.wind+moves.nova.strike*shock.release:
      (shock.release-b.progress)*moves.nova.strike
    fronts.push({x:b.x,z:b.z,r:shock.radius,speed:shockSpeed(s.bossStage),
      wait:left/moveRate(s.bossStage===3,s.hard)})
  }
  if(!fronts.length&&!wheel&&!feathers.length)return
  const lead=clamp(roundTrip/1000,0,.28)
  const map=maps[s.zone],q={...p}
  const len=Math.max(1,Math.hypot(q.vx,q.vz))
  const move=input?{f:input.f,r:input.r,yaw:input.yaw,ads:input.ads}:
    {f:-q.vz/len,r:q.vx/len,yaw:0,ads:p.ads}
  let previous
  for(let j=0;j<=63;j++){
    const t=j*DT
    // Waiting one frame to jump is safer than jumping on the first flash.
    // Check the predicted feet at impact so a player already escaping on
    // foot isn't told to turn back, jump, or spend a dash.
    for(const h of feathers){
      const elapsed=t+lead-h.life
      if(elapsed< -1e-8||elapsed>=DT-1e-8||q.inv>0||!burnsFeet(h,q,map))continue
      const late=t<.155||p.air&&!p.coyote
      const stage=t>.54?'soon':late?p.dash?'move':'dash':'jump'
      return {stage,t,feather:true}
    }
    if(wheel&&t+lead<wheel.life){
      const offset=offsetFromBlade(wheel,q,t+lead)
      if(t+lead>=wheel.grace[p.slot]&&spinTime(wheel,t+lead)>=0&&touchesBlade(wheel,q,offset,previous)){
        if(q.inv>0||q.y-deck(map,q.x,q.z,q.y,RADIUS)>=wheelClear)wheel=null
        else return {stage:t>.55?'soon':(t<.15||p.air&&!p.coyote)&&!p.dash?'dash':'jump',t,wheel:true}
      }
      previous=offset
    }
    for(const h of fronts){
      const elapsed=t+lead-(h.wait||0)
      if(elapsed<0)continue
      const distance=dist(q,h)-(h.r+elapsed*h.speed)
      if(Math.abs(distance)>=shock.edge)continue
      const safe=q.inv>0||q.y-deck(map,q.x,q.z,q.y,RADIUS)>shock.clear
      if(safe)return
      const stage=t>.55?'soon':(t<.15||p.air&&!p.coyote)&&!p.dash?'dash':'jump'
      return {stage,t}
    }
    // Retain accelerations, terrain, cover, jump and current dash. Never
    // replay edge-triggered inputs (such as another dash or a second jump).
    motor(q,move,map)
  }
}

// Draw ground hazards at the estimated server time. Keep enemies and bullets
// on the interpolation clock used to rewind shots.
export function forecastHazards(hazards,age){
  const seconds=clamp(age,0,.22)
  if(!seconds||!hazards.length)return hazards
  return hazards.map(h=>{
    if(h.type==='brand')return h
    const life=Math.max(0,h.life-seconds)
    return h.type==='wave'?{...h,life,r:h.r+h.speed*seconds}:{...h,life}
  })
}
