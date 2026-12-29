import {DT,angle,clamp,diff,dist,point,EYE,line,free} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'

// These small foot patrols belong to the two outposts. They share the
// existing guard rig and ordinary bullet collision with hostile guards.
const d=Math.SQRT1_2
export const tracks=[
  // Patrol the west alley, visible end to end from the Red Sail overlook.
  [null,[-40,30,0,1],[37,20,1,0]],
  [null,[43,44,d,-d],[-40,9,1,0]],
  // Keep the foundry lookout on the far side of the low-road heat shield.
  [null,[-44,42,0,1],[38,-1,1,0]],
  [null,[39,46,0,1],[-31,-14,1,0]]
].map((pair,i)=>pair.map(t=>t&&[t[0],t[1]+maps[i].pass.half,t[2],t[3]]))
export function placeLookouts(room){
  if(room.group!==1||room.posted)return
  room.posted=true
  for(const site of room.travel){
    const [x,z]=tracks[room.zone][site]
    if(room.alive.some(p=>dist(p,{x,z})<13)||room.enemies.some(e=>e.hp&&dist(e,{x,z})<3))continue
    const sentry=room.spawn('guard',false,{x,z})
    sentry.post=site
    sentry.phase='move'
    sentry.progress=1
    sentry.step=0
    sentry.yaw=room.map.trails.find(t=>t.site===site).side*Math.PI*.5
  }
}
export function patrol(e,room){
  const [x,z,ux,uz]=tracks[room.zone][e.post]
  e.step+=DT*.84
  const move=3*Math.sin(e.step),speed=2.52*Math.cos(e.step)
  e.x=x+move*ux;e.z=z+move*uz
  e.base=e.y=ground(room.map,e.x,e.z)
  e.vx=speed*ux;e.vz=speed*uz
  const to=room.alive.find(p=>dist(e,p)<13&&line(point(e,1.52),point(p,EYE),room.map))
  const facing=to?angle(e,to):Math.atan2(e.vx,-e.vz)
  e.yaw+=clamp(diff(e.yaw,facing),-.068,.068)
  if(to)engage(room,e,to)
}
export function engage(room,e,p){
  if(!e.post||!e.hp)return
  const site=e.post
  if(room.travel.includes(site)){
    room.wave(site,p.id)
  }else{
    // A second party member can pull the other patrol, but cannot start
    // another objective while the first one is still in progress.
    e.post=0;room.total++;room.next=0
    room.event('reinforce',{site,by:p.id})
  }
}

// A distant shot gives the marksman in this wave a chance to answer.
// Pick a perch by the guard the player just saw. Leave the shooter
// room to strafe, and refuse to place it beside a flanking teammate.
export function counterPosition(room,sentry,p){
  if(!p||dist(p,sentry)<22)return
  const heading=angle(p,sentry),alive=room.alive
  let best=-Infinity,spot
  for(const s of room.map.spawns){
    const gap=dist(p,s),near=dist(s,sentry)
    if(gap<16||gap>46||near>25||near<4)continue
    const delta=Math.abs(diff(heading,angle(p,s)))
    if(delta>.73||!free(s.x,s.z,.96,room.map))continue
    if(alive.some(q=>dist(q,s)<11)||room.enemies.some(e=>e.hp&&dist(e,s)<3.65))continue
    if(!line(point(s,3.08),point(p,1.16),room.map))continue
    const score=room.rand()*3.2-.46*Math.abs(gap-32)-10*Math.abs(delta-.23)-near*.28
    if(score>best){best=score;spot=s}
  }
  return spot
}
