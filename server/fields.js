import {resolveRelay} from './relay.js'
import {resolveFormation} from './formations.js'
import {DT,angle,aim,diff,dist,clamp,line,point,moves,xyz} from '../shared/rules.js'
import {ground,deck} from '../shared/terrain.js'
import {weak} from '../shared/target.js'
import {socket,shock,shockSpeed} from '../shared/guardians.js'
import {forging,offsetFromBlade,spinTime,touchesBlade,wheelClear} from '../shared/wheel.js'
import {burnsFeet} from '../shared/feather.js'
import {interceptBarrier} from './special-weapons.js'
import {resolveRegional} from './regional.js'
import {stepMirror} from './prism.js'

// Storm and fissure telegraphs are placed from the server's live prediction
// of a player's movement. Each has a non-tracking interval before impact.
export function storm(room,e,p,n){
  const m=moves[e.action],stage=room.bossStage||1
  const lead=n%2?.36:.13
  const drop=(x,z,r,span)=>{
    x=clamp(x,-room.map.w,room.map.w);z=clamp(z,-room.map.d,room.map.d)
    room.danger.push({id:room.uid(),type:'storm',x,z,y:deck(room.map,x,z,p.y,.37),r,span,life:span,dmg:m.dmg})
  }
  drop(p.x+p.vx*lead,p.z+p.vz*lead,stage===3?3.85:3.46,stage===3?.93:1.08)
  if(n===0&&stage>=2){
    const a=angle(e,p)+(stage%2?-1:1)*Math.PI/2
    drop(p.x+6*Math.sin(a),p.z-6*Math.cos(a),2.84,1.14)
  }
}
// A guardian can pinpoint sustained fire from one remote position. Track
// each shooter separately, then lock the terrain, never the moving player.
// The first successful break and a change of perch are always safe.
export function reply(room,e,p){
  const records=e.nests??=new Map()
  let a=records.get(p.id)
  const near=dist(p,e)<38
  if(p.hide||p.flight||p.boost||!p.hp){
    records.delete(p.id)
    return
  }
  if(!a||near!==a.near||dist(a,p)>(near?1.95:3.18)||room.time-a.last>1.57){
    records.set(p.id,{x:p.x,z:p.z,near,first:room.time,last:room.time,next:a?.next||0})
    return
  }
  a.last=room.time
  if(room.time-a.first<(near?1.55:.88)||room.time<a.next||e.phase==='stun'||e.action==='eclipse')return
  if(near){
    // Punish a sustained firing position, not a single powerful opener.
    // Lock a single patch with time to walk out. Respect rescue windows
    // and yield to the larger arena attacks or existing local warnings.
    if(room.online.some(q=>!q.hp)||!line(weak(e),point(p,1.15),room.map)||
      room.danger.some(h=>['relay','wheel','prism','brand'].includes(h.type)||
        (h.type==='storm'||h.type==='feather')&&dist(p,h)<h.r+3.1))return
    const {x,z}=p,y=deck(room.map,x,z,p.y,.37),span=1.35
    a.next=room.time+5.2
    room.danger.push({type:'storm',id:room.uid(),x,y,z,r:3.15,life:span,span,dmg:30,reply:3,to:p.id})
    return
  }
  if(room.danger.some(h=>h.reply&&dist(h,p)<4.35))return
  a.next=room.time+(room.hard?3.9:4.56)
  const {x,z}=p,y=deck(room.map,x,z,p.y,.37)
  const span=room.hard?1.25:1.43
  room.danger.push({type:'storm',id:room.uid(),x,y,z,r:3.61,life:span,span,dmg:65,reply:1,to:p.id})
  room.event('reprisal',{x,y,z,to:p.id})
}
export function fault(room,e,p,n){
  const a=angle(e,p)
  for(const offset of [-7.5,0,7.5]){
    // A wide central lane flanked by two narrow ones. The follow-up pivots
    // toward the updated target, leaving one second to exit the new stripe.
    if(offset&&room.online.length>2&&n>0)continue
    const x=e.x+Math.cos(a)*offset,z=e.z+Math.sin(a)*offset
    const span=n?1.04:1.22
    room.danger.push({type:'line',id:room.uid(),x,z,y:ground(room.map,x,z),yaw:a,
      len:Math.min(235,Math.max(55,dist(e,p)+20)),r:offset?1.37:2.02,life:span,span,dmg:moves.fissure.dmg})
  }
}
export function pulse(room,e,echo=false){
  const speed=shockSpeed(room.bossStage)
  const far=Math.max(60,...room.alive.map(p=>dist(p,e)+34))
  const span=far/speed
  room.danger.push({id:room.uid(),type:'wave',x:e.x,y:e.base,z:e.z,r:shock.radius,speed,span,life:span,dmg:moves.nova.dmg})
  if(!echo&&e.aspect===3&&room.bossStage>1){
    const life=1.42
    room.danger.push({id:room.uid(),type:'echo',x:e.x,y:e.base,z:e.z,r:4,span:life,life})
  }
  room.event('pulse',{pos:point(e,.16)})
}
// During the transition, each survivor carries a mobile blast radius. There
// is no penalty for standing inside your own ring. Team-mates can see it too.
export function separate(room){
  const team=room.alive
  if(team.length<2||room.danger.some(h=>h.type==='brand'))return
  const life=room.hard?2.1:2.6
  for(const p of team)room.danger.push({id:room.uid(),type:'brand',owner:p.id,x:p.x,z:p.z,
    y:deck(room.map,p.x,p.z,p.y,.37),r:5.5,dmg:45,life,span:life})
  room.event('brand')
}
// Only the lagoon's second star cuts across a steady run. Estimate curvature
// from headings observed during its approach, ignoring stops and reversals.
// Keep the short tracking history out of snapshots and released with the star.
const headings=new WeakMap()
const commit=.69
function angularRate(b,p){
  const last=headings.get(b)
  const heading=Math.atan2(p.vz,p.vx),speed=Math.hypot(p.vx,p.vz)
  let rate=0
  if(last&&speed>4&&last.speed>4){
    const d=diff(last.heading,heading)/DT
    if(Math.abs(d)<1.65)rate=.68*last.rate+.32*d
  }
  headings.set(b,{heading,speed,rate})
  return rate
}
function intercept(b,p,speed){
  const x=p.x-b.x,y=p.y+1.08-b.y,z=p.z-b.z
  const cap=Math.min(1,8/Math.max(.01,Math.hypot(p.vx,p.vz)))
  const vx=p.vx*cap,vz=p.vz*cap
  const d=x*vx+z*vz,s=speed*speed-vx*vx-vz*vz
  let eta=(d+Math.sqrt(d*d+s*(x*x+y*y+z*z)))/s
  const spin=b.age?angularRate(b,p):0
  let dx=x,dz=z
  for(let i=0;i<3;i++){
    const t=Math.min(.87,eta)
    const u=Math.abs(spin)>.01?Math.sin(spin*t)/spin:t
    const v=Math.abs(spin)>.01?(1-Math.cos(spin*t))/spin:0
    dx=x+vx*u-vz*v;dz=z+vz*u+vx*v
    eta=Math.hypot(dx,y,dz)/speed
  }
  return {yaw:Math.atan2(dx,-dz),pitch:Math.atan2(y,Math.hypot(dx,dz)),eta}
}
export function seeker(room,e,p,n){
  const core=weak(e),port=socket(e,core,n)
  const start=line(core,port,room.map,.16)?port:core
  const gap=dist(start,p),close=clamp((gap-2)/10,0,1)
  const a=angle(start,p)+(n===1?.73:n===0?-.61:-.21)*close
  const speed=room.bossStage===3?15:12.7
  const lead=e.aspect===1&&n===1?intercept(start,p,speed):null
  const arc=lead?clamp((lead.eta-commit)*4,0,1):0
  const v=lead?aim(lead.yaw+.24*arc,lead.pitch+.15*arc):
    aim(a,Math.atan2(p.y+1.08-start.y,gap)*(1-close)+.22*close)
  room.projectiles.push({...start,id:room.uid(),seek:p.id,r:.415,speed,
    cutoff:lead?true:undefined,
    vx:v.x*speed,vy:v.y*speed,vz:v.z*speed,ttl:Math.min(17,3.8+dist(start,p)/speed),age:0,dmg:moves.seek.dmg})
}
function advanceMissile(b,room){
  b.age+=DT
  const p=room.players.find(p=>p.id===b.seek&&p.hp&&p.online)
  if(!p||b.spent)return
  const length=dist(b,p),lead=b.cutoff?intercept(b,p,b.speed):null
  // Commit close to the player. Late sidesteps should work even if the orb
  // flew a long way to find its target.
  if(!lead&&length<3.85){b.spent=true;return}
  const yaw=Math.atan2(b.vx,-b.vz),want=lead?.yaw??angle(b,p)
  const vy=Math.atan2(b.vy,Math.hypot(b.vx,b.vz))
  const pitch=lead?.pitch??Math.atan2(p.y+1.08-b.y,length)
  const turn=DT*(lead?3.8:b.age<.19?1.06:2.64)
  const wd=aim(yaw+clamp(diff(yaw,want),-turn,turn),vy+clamp(pitch-vy,-turn,turn))
  b.vx=wd.x*b.speed;b.vz=wd.z*b.speed;b.vy=wd.y*b.speed
  if(lead&&lead.eta<commit)b.spent=true
}
function victim(room,p,h){
  if(h.type==='line'){
    const x=p.x-h.x,z=p.z-h.z,si=Math.sin(h.yaw),co=Math.cos(h.yaw)
    const d=x*si-z*co
    return d>=0&&d<=h.len&&Math.abs(x*co+z*si)<h.r+.12
  }
  return dist(p,h)<h.r+.12
}
const bladeOffsets=new WeakMap()
function rotate(room,h,alive){
  const owner=room.enemies.find(e=>e.id===h.owner&&e.hp)
  if(!forging(owner))return false
  let previous=bladeOffsets.get(h)
  if(!previous){previous=new Map();bladeOffsets.set(h,previous)}
  for(let i=0;i<h.grace.length;i++)h.grace[i]=Math.max(0,h.grace[i]-DT)
  for(const p of alive){
    const offset=offsetFromBlade(h,p)
    const contact=touchesBlade(h,p,offset,previous.get(p.id))
    previous.set(p.id,offset)
    if(!contact||h.grace[p.slot]||spinTime(h)<0||owner.phase!=='strike')continue
    // Crossing the same blade while airborne consumes that pass too. The
    // next half-turn is still dangerous. At the centre, allow a full pass.
    h.grace[p.slot]=dist(p,h)<1.8?Math.PI/Math.abs(h.rate):.64
    if(p.y-deck(room.map,p.x,p.z,p.y,.37)<wheelClear)room.hurt(p,h.dmg,h)
  }
  return h.life>0
}
export function stepThreats(room){
  const alive=room.alive
  room.projectiles=room.projectiles.filter(b=>{
    if(b.seek)advanceMissile(b,room)
    const pos=xyz(b.x+b.vx*DT,b.y+b.vy*DT,b.z+b.vz*DT)
    if((b.ttl-=DT)<=0||!line(b,pos,room.map,b.seek?.12:.045)){
      if(b.seek)room.event('orb',{pos:point(b)})
      return false
    }
    if(interceptBarrier(room,b,pos))return false
    Object.assign(b,pos)
    for(const p of alive)if(dist(p,b)<(b.seek?.87:.64)&&b.y>p.y-.16&&b.y<p.y+2.12){
      room.hurt(p,b.dmg,b)
      if(b.seek)room.event('orb',{pos:point(b)})
      return false
    }
    return true
  })
  const echoes=[]
  room.danger=room.danger.filter(h=>{
    h.life-=DT
    if(h.type==='relay')return resolveRelay(room,h,alive)
    if(h.type==='formation')return resolveFormation(room,h,alive)
    if(h.type==='regional')return resolveRegional(room,h,alive)
    if(h.type==='prism')return stepMirror(room,h,alive)
    if(h.type==='wheel')return rotate(room,h,alive)
    if(h.type==='feather'){
      if(h.life>0)return true
      room.event('ember',{pos:point(h,.14),r:h.r,owner:h.owner,role:h.role})
      for(const p of alive)if(burnsFeet(h,p,room.map))room.hurt(p,h.dmg,h)
      return false
    }
    if(h.type==='brand'){
      const q=alive.find(p=>p.id===h.owner)
      if(!q||!q.hp)return false
      h.x=q.x;h.z=q.z;h.y=deck(room.map,h.x,h.z,q.y,.37)
      if(h.life>0)return true
      room.event('brandBurst',{pos:point(h,.16),r:h.r})
      for(const p of alive)if(p.id!==q.id&&dist(p,h)<h.r&&Math.abs(p.y-q.y)<4.4)room.hurt(p,h.dmg,h)
      return false
    }
    if(h.type==='echo'){
      if(h.life>0)return true
      echoes.push({...h,base:h.y});return false
    }
    if(h.type==='wave'){
      h.r+=h.speed*DT
      for(const p of alive)if(!(h.crossed&1<<p.slot)&&Math.abs(dist(p,h)-h.r)<shock.edge){
        h.crossed=(h.crossed||0)|1<<p.slot
        if(p.y-deck(room.map,p.x,p.z,p.y,.37)<shock.clear)room.hurt(p,h.dmg,h)
      }
      return h.life>0
    }
    if(h.life>0)return true
    room.event(h.type==='line'?'eruption':'meteor',{...h,type:h.type==='line'?'eruption':'meteor'})
    for(const p of alive)if(victim(room,p,h)&&(h.type==='line'||Math.abs(h.y-p.y)<4.5))room.hurt(p,h.dmg,h)
    if(h.reply===1){
      h.life=h.span=.66;h.reply=2;h.dmg=54
      return true
    }
    return false
  })
  for(const e of echoes)pulse(room,e,true)
}
