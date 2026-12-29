import {tideDefense} from './regional.js'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'
import {DT,EYE,aim,angle,diff,dist,free,line,moves,point} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {deck,onBridge} from '../shared/terrain.js'
import {weak} from '../shared/target.js'
import {exposed} from '../shared/lance.js'
import {featherPoint} from '../shared/feather.js'
import {waypoint} from './nav.js'

const pairs=[['bulwark','runner'],['mender','spotter'],['weaver','stalker'],['jammer','runner'],
  ['bulwark','mender'],['spotter','runner'],['stalker','jammer']]
const affixes=Object.keys(enemyAffixes)
const memories=new WeakMap(),patches=new WeakSet(),spentFuses=new WeakSet()
const kit=e=>enemyRoles[e.role||e.kind]
const ordinary=e=>e.kind!=='titan'&&!e.link&&!e.post
const ecologyWave=room=>room.site!==4&&(room.act>0||room.group>1)
const tracked=e=>ordinary(e)&&!!(e.role||e.affix||e.squad)
const visible=p=>p?.online&&p.hp>0&&!p.hide
const centre=e=>point(e,torsoHeight(e))
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const behind=(p,e)=>Math.abs(diff(p.yaw,angle(p,e)))>Math.PI*.6
const taunted=(room,e)=>e.tauntUntil>room.time&&room.players.some(p=>p.id===e.taunt&&visible(p))
function memory(e){
  let s=memories.get(e)
  if(!s){s={};memories.set(e,s)}
  return s
}

// Match the existing core-carrier slot, tested before shifting the queue.
export function waveElite(room,remaining=room.queue.length){
  return room.site!==4&&remaining===4&&(room.group%2===0||room.act>=1)
}
// Call on a fully assembled regular queue, after the outpost splice/swap.
// Keep its first four entries and every marksman, flyby and core carrier.
export function substituteWave(room,queue){
  if(!ecologyWave(room))return queue
  const slots=[]
  for(let i=4;i<queue.length;i++)if(['hound','guard','wing'].includes(queue[i])&&!waveElite(room,queue.length-i)&&
    !(room.omen==='vanguard'&&queue.length-i===2))slots.push(i)
  if(!slots.length)return queue
  const roles=pairs[(4*room.act+room.group-2+(room.ecologyPattern??0))%pairs.length],result=queue.slice()
  for(let i=0;i<Math.min(roles.length,slots.length);i++)result[slots[Math.floor(i*slots.length/roles.length)]]=roles[i]
  return result
}

// Run.spawn resolves key -> family before placing, hovering and partitioning
// health. Call this on the finished enemy. Only queue spawns pass wave:true.
// An optional room.eliteRand() is independent of both gameplay RNG streams.
export function initEnemy(room,e,key=e.kind,{wave=false}={}){
  if(!ordinary(e)||room.site===4)return e
  if(Object.hasOwn(enemyRoles,key)&&enemyRoles[key].family!==key)e.role=key
  if(wave&&ecologyWave(room))e.squad=room.group
  if(!e.elite||e.affix)return e
  // With no separate room stream, hash the existing seed without consuming
  // RNG. Replays remain stable and non-elites never draw an affix roll.
  let hash=Math.imul((e.seed^e.id)>>>0,0x85ebca6b)
  hash=Math.imul(hash^(hash>>>16),0xc2b2ae35)
  const roll=room.eliteRand?.()??((hash^(hash>>>13))>>>0)/4294967296
  e.affix=affixes[Math.floor(roll*affixes.length)]
  if(e.affix==='plated'){
    // Shift existing layers, not flesh; hunt leaders scale flesh after spawn.
    const armor=Math.round((e.shMax||0)*.55)
    if(armor>0){
      const current=Math.min(armor,e.sh||0)
      e.sh-=current;e.shMax-=armor;e.ar=(e.ar||0)+current;e.arMax=(e.arMax||0)+armor
    }
  }
  return e
}

export function roleSnapshot(e){
  return {role:e.role,affix:e.affix,biome:e.biome,bounty:e.bounty,cloaked:e.hp>0&&e.phase==='move'&&memories.get(e)?.cloaked||undefined}
}

// Pass this after applied damage (not raw damage), on the surviving enemy.
// A short-lived, bounded pressure score feeds targeting and cover decisions.
export function noteThreat(room,p,e,dealt,{source='gun'}={}){
  if(!tracked(e)||!e.hp||!(dealt>0))return
  const s=memory(e),a=s.pressure,t=room.time
  if(e.affix==='barrier'&&!s.restored)s.shieldAt=t+3
  if(e.role==='stalker'){s.revealUntil=t+1.15;s.cloaked=false}
  if(source!=='gun')return
  const previous=a?.by===p.id?a.damage*Math.max(0,1-(t-a.at)/1.1):0
  s.pressure={by:p.id,at:t,damage:Math.min(previous+dealt,Math.max(90,e.max*.35)),hits:previous>0?a.hits+1:1}
}

// Replaces only select()'s bias (keep its distance, hide and seed terms).
// Existing Challenge taunts outrank spotter/pressure and cancel a retreat.
export function threatBias(room,e,p){
  const t=room.time,base=p.id===e.target?-3.1:p.id===e.aggro&&e.until>t?-6:0
  if(!tracked(e))return p.id===e.taunt&&e.tauntUntil>t?-26:base
  if(taunted(room,e))return p.id===e.taunt?-26:base
  const {pressure:a,call}=memories.get(e)||{}
  const extra=a?.by===p.id?Math.min(7,a.damage*.075)*Math.max(0,1-(t-a.at)/2.1):0
  const tagged=call?.to===p.id&&call.until>t&&call.from.hp>0&&visible(p)&&
    line(centre(call.from),point(p,1.1),room.map)
  return base-extra-(tagged?12:0)
}

// Only advise on floor positions on the same navigable layer. Pursue still
// routes with waypoint and moves with slide; never jump across the bridge.
function floorSpot(room,e,x,z){
  const map=room.map,foot=e.base??e.y,r=kit(e).r,y=deck(map,x,z,foot,r)
  if(Math.abs(y-foot)>1.7||!free(x,z,r+.08,map,y))return
  const high=onBridge(map,e.x,e.z,foot,r)
  if(high?!onBridge(map,x,z,y,-.35):onBridge(map,x,z,y,r))return
  return {x,y,z}
}
function findCover(room,e,p){
  const eye=point(p,EYE),height=e.y-(e.base??e.y)+torsoHeight(e)+.35
  const r=kit(e).r,pad=r+.36
  let best=8.8,pos
  for(const b of room.map.blocks){
    if(dist(e,b)>best+Math.hypot(b.w,b.d))continue
    const farX=b.x+(b.x<p.x?-1:1)*(b.w+pad),farZ=b.z+(b.z<p.z?-1:1)*(b.d+pad)
    for(const side of [-1,0,1])for(const [x,z] of [[farX,b.z+side*(b.d+pad)],[b.x+side*(b.w+pad),farZ]]){
      const q=floorSpot(room,e,x,z)
      if(!q||dist(e,q)>=best||dist(p,q)<4.2||line(eye,point(q,height),room.map))continue
      if(room.danger.some(h=>h.type==='feather'&&Math.abs(h.y-q.y)<2&&dist(h,q)<h.r+.6))continue
      const first=waypoint(e,q,room.map,r),cost=dist(e,first)+dist(first,q)
      if(cost<best){pos=q;best=cost}
    }
  }
  return pos
}
function retreat(room,e,s){
  if(e.affix!=='skirmisher'&&e.kind!=='ray'&&!['mender','weaver','spotter','jammer'].includes(e.role))return
  const t=room.time,a=s.pressure
  if(s.retreat?.until>t)return s.retreat.position
  if(!a||t-a.at>1||a.hits<2||a.damage<Math.max(38,e.max*.19)||s.coverAt>t)return
  const p=room.players.find(p=>p.id===a.by&&visible(p))
  if(!p)return
  const position=findCover(room,e,p)
  s.coverAt=t+(position?4.6:.8)
  if(position){s.retreat={position,until:t+1.55};return position}
}

const channel=e=>e.role==='runner'?'rush':!e.role&&e.kind==='ray'?'lock':undefined
function turnToAttack(room,e,p){
  const mode=channel(e)
  if(!mode||!e.squad)return true
  let ready=false
  for(const f of room.enemies){
    const other=channel(f)
    if(!other||other===mode||!f.hp||!ordinary(f)||f.squad!==e.squad||range(e,f)>34)continue
    if((f.phase==='wind'||f.phase==='strike')&&f.victim===p.id)return false
    if(f.phase!=='move'||f.cool>0||f.target&&f.target!==p.id||Math.abs(diff(f.yaw,angle(f,p)))>=.4)continue
    if(other==='lock'&&dist(f,p)<=1.4||other==='rush'&&Math.abs(p.y-(f.base??f.y))>2.7)continue
    if(range(centre(f),point(p,1.13))<kit(f).range&&line(centre(f),point(p,1.13),room.map))ready=true
  }
  // If both channels could start on this player, alternate first refusal.
  // An absent/blocked/out-of-range partner never holds up a ready attack.
  const ticks=room.t??Math.round(room.time/DT),rush=(Math.floor(ticks/108)+(p.slot||0))%2===0
  return !ready||(mode==='rush')===rush
}
function flank(room,e,p){
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw),side=(e.x-p.x)*c+(e.z-p.z)*s
  const first=Math.abs(side)>.7?Math.sign(side):e.side||1
  for(const sign of [first,-first]){
    const q=floorSpot(room,e,p.x-s*2.9+sign*c*3.35,p.z+c*2.9+sign*s*3.35)
    if(q)return q
  }
}

// Move phase only. A position overrides the movement goal, never the aim
// target. canAttack:false is an extra veto, not a bypass of normal AI gates.
export function squadOrder(room,e,p,los){
  if(!tracked(e)||e.phase!=='move')return
  const s=memory(e),t=room.time,q=point(p,1.13)
  const forced=taunted(room,e)
  if(forced){s.retreat=null;s.cloaked=false}
  else{
    const position=retreat(room,e,s)
    if(position)return {position,canAttack:false}
  }
  const foot=e.base??e.y,d=dist(e,p),sameFloor=Math.abs(p.y-foot)<=2.7
  if(!forced&&e.biome===1&&e.role==='mender'&&d<20){
    // Slip behind the shield bearer, but only on the same floor and while
    // the screen is still alive. Flanking immediately exposes the healer.
    const screen=room.enemies.find(f=>f!==e&&f.hp&&f.biome===1&&f.role==='bulwark'&&
      f.phase!=='spawn'&&range(e,f)<12&&line(centre(f),centre(e),room.map))
    if(screen){
      const a=angle(p,screen)
      const position=floorSpot(room,e,screen.x+Math.sin(a)*3.3,screen.z-Math.cos(a)*3.3)
      if(position)return {position,canAttack:true}
    }
  }
  if(e.role==='stalker'){
    const rear=behind(p,e)
    s.cloaked=!forced&&sameFloor&&rear&&d>2.75&&d<19&&!(s.revealUntil>t)
    if(!forced&&!rear&&sameFloor&&d>4.85&&d<18){
      const position=flank(room,e,p)
      if(position)return {position,canAttack:false}
    }
  }
  const inRange=los&&range(centre(e),q)<=kit(e).range&&(e.kind!=='hound'||sameFloor)
  if(e.role==='jammer'&&los&&d>1.4){
    // A stock ray stands off at 24 m, outside the jammer's entire beam.
    const a=angle(p,e),position=floorSpot(room,e,p.x+Math.sin(a)*14.5,p.z-Math.cos(a)*14.5)
    if(position||!inRange)return {position:position||p,canAttack:inRange}
  }
  if(e.role&&!inRange||los&&e.cool<=0&&!turnToAttack(room,e,p))return {canAttack:false}
}

// Reuse the existing fire-feather warning and resolver: terrain clips the
// visible path, and at expiry burnsFeet() checks jump height and 3D cover.
function firePatch(room,e,at,{r,span,dmg,rise},from){
  const {x,z}=at,y=deck(room.map,x,z,at.y,.37)
  if(Math.abs(y-at.y)>2.7||!free(x,z,.16,room.map,y))return false
  let count=0
  for(const h of room.danger){
    if(patches.has(h))count++
    if(h.type==='feather'&&Math.abs(y-h.y)<2.7&&dist(at,h)<Math.max(r,h.r))return false
  }
  if(count>=5)return false
  const h={type:'feather',owner:e.id,role:e.hp?e.role:'volatile',x,y,z,r,span,life:span,dmg,rise,from:from||{x,y:y+.31,z}}
  let last=h.from
  for(let i=1;i<=12;i++){
    const at=featherPoint(h,i/12)
    if(!line(last,at,room.map,.04))return false
    last=at
  }
  h.id=room.uid();room.danger.push(h);patches.add(h)
  return true
}
const feet=e=>({x:e.x,y:e.base??e.y,z:e.z})
const fuse={r:3.1,span:1.14,dmg:34,rise:.56}
const deathFuse={r:3.45,span:1.05,dmg:32,rise:.48}
const web=[{r:2.85,span:1.21,dmg:29,rise:1.16},{r:2.55,span:1.38,dmg:29,rise:1.16},{r:2.5,span:1.65,dmg:23,rise:1.47}]
function weave(room,e,p){
  const target=e.dest||p,from=weak(e)
  if(range(from,point(target,1.1))>enemyRoles.weaver.range||!line(from,point(target,1.1),room.map))return
  const a=angle(e,target),side=(e.side||1)*5.65
  const points=[target,{x:target.x+side*Math.cos(a),z:target.z+side*Math.sin(a),y:target.y}]
  if(e.biome===2){
    // In the foundry the web spreads in both directions, but the third
    // ember is delayed, leaving time to cross the wider seam.
    points.push({x:target.x-side*Math.cos(a),z:target.z-side*Math.sin(a),y:target.y})
  }
  for(let i=0;i<points.length;i++)if(range(from,points[i])<=enemyRoles.weaver.range)firePatch(room,e,points[i],web[i],from)
}
function mend(room,e){
  const from=centre(e)
  let pick,score=0
  for(const f of room.enemies){
    if(f===e||!f.hp||f.elite||!ordinary(f)||f.phase==='spawn'||f.role==='mender')continue
    const hp=Math.min(22,Math.max(0,f.max-f.hp)),sh=Math.min(16,Math.max(0,(f.shMax||0)-(f.sh||0)))
    if(hp+sh<9||hp+sh<score||hp+sh===score&&pick&&f.id>pick.f.id)continue
    const to=centre(f)
    if(range(from,to)>11||Math.abs(from.y-to.y)>3.4||!line(from,to,room.map))continue
    pick={f,to,hp,sh};score=hp+sh
  }
  if(!pick)return false
  pick.f.hp+=pick.hp
  if(pick.sh)pick.f.sh=(pick.f.sh||0)+pick.sh
  room.event('squad',{role:'mender',from,to:pick.to})
  return true
}
function spot(room,e,p){
  if(!e.squad||!visible(p)||p.id!==e.victim)return false
  const from=centre(e),to=point(p,1.1)
  if(range(from,to)>enemyRoles.spotter.range||!line(from,to,room.map))return false
  let count=0
  for(const f of room.enemies){
    if(f===e||!f.hp||!ordinary(f)||f.squad!==e.squad)continue
    const pos=centre(f)
    if(range(from,pos)>21||!line(from,pos,room.map))continue
    memory(f).call={from:e,to:p.id,until:room.time+2.8};count++
    if(e.biome===0&&f.biome===0&&f.role==='stalker'){
      // A successful scout mark releases waiting flankers, not their windup.
      f.cool=Math.min(.22,f.cool);f.rallyUntil=room.time+2
    }
  }
  if(count)room.event('squad',{role:'spotter',from,to,target:p.id})
  return count>0
}

// Use at beam construction in track(), before the existing lock logic. The
// same finite segment is used again at contact and in the ordinary lance FX.
export function roleBeam(e,beam){
  if(e.role!=='jammer')return beam
  const {from,to}=beam,d=range(from,to),cap=enemyRoles.jammer.range
  if(d<=cap+1e-8)return beam
  const t=cap/d
  return {...beam,to:{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}}
}
function jam(room,e,p){
  if(!e.beam?.locked)return
  const beam=roleBeam(e,e.beam)
  room.event('lance',{mob:e.id,role:e.role,...beam})
  if(!visible(p)||p.id!==e.victim||p.inv>0||p.boost>0)return
  const to=point(p,1.1)
  if(range(beam.from,to)>enemyRoles.jammer.range||!exposed(p,beam)||!line(beam.from,to,room.map,.028))return
  room.hurt(p,16,e)
  if(p.hp){p.dash=Math.max(p.dash||0,.85);p.skill=Math.max(p.skill||0,1.05)}
  let rallied=0
  if(p.hp&&e.biome===3)for(const f of room.enemies){
    if(!f.hp||f.biome!==3||f.kind!=='guard'||dist(f,p)>18||!line(centre(f),to,room.map))continue
    f.rallyUntil=room.time+1.75;f.aggro=p.id;f.until=f.rallyUntil
    room.event('squad',{role:'spotter',from:centre(e),to:centre(f),target:p.id})
    if(++rallied===2)break
  }
}
function ambush(room,e,p){
  const m=moves.pounce,base=e.base??e.y
  room.event('swing',{mob:e.id,action:e.action,x:e.x,y:base,z:e.z,yaw:e.yaw})
  if(!visible(p)||p.id!==e.victim||dist(e,p)>m.r||Math.abs(diff(e.yaw,angle(e,p)))>m.arc)return
  if(Math.abs(p.y-base)>2.7||p.y-deck(room.map,p.x,p.z,p.y,.37)>1.05)return
  if(line(point(e,1.03),point(p,1.15),room.map))room.hurt(p,behind(p,e)?39:19,e)
}

// Fired once on entry to the attack wind-up. The takeoff mark remains
// avoidable even if the lunge is later interrupted.
export function roleWind(room,e){
  if(e.biome===2&&e.role==='runner')firePatch(room,e,feet(e),{r:2.45,span:1.22,dmg:20,rise:.48})
}

export function pursuitRate(room,e){
  if(e.bounty)return 1.25
  if(e.affix==='fury'&&e.hp<=e.max*.5)return 1.42
  if(!(e.rallyUntil>room.time))return 1
  if(e.biome===0){
    const caller=memories.get(e)?.call?.from
    if(!caller?.hp||!line(centre(caller),centre(e),room.map))return 1
  }
  return 1.32
}

export function eliteStep(room,e){
  if(!e.affix||!ordinary(e)||e.phase==='stun')return
  const s=memory(e),t=room.time
  switch(e.affix){
    case 'barrier':
      if(!s.restored&&s.shieldAt<=t&&e.sh<e.shMax){
        e.sh=Math.min(e.shMax,e.sh+Math.ceil(e.shMax*.5));s.restored=true
        room.event('squad',{role:'mender',from:feet(e),to:centre(e)})
      }
      break
    case 'conductor':
      if(!(s.mendAt>t)){
        s.mendAt=t+(mend(room,e)?2.25:.45)
      }
      break
    case 'cinder':
      if(!(s.trailAt>t)&&(!s.trail||dist(e,s.trail)>3.4)){
        s.trailAt=t+1.3;s.trail=feet(e)
        firePatch(room,e,s.trail,{r:2.52,span:1.24,dmg:24,rise:.54})
      }
      break
    case 'mirror':{
      const a=s.pressure
      if(!a||t-a.at>1||a.hits<2||s.volleyAt>t||e.phase!=='move')return
      const p=room.players.find(p=>p.id===a.by&&visible(p))
      if(!p||dist(e,p)<5||dist(e,p)>28||room.projectiles.length>45)return
      const from=centre(e),to=point(p,1.06)
      if(!line(from,to,room.map))return
      s.volleyAt=t+3.4
      const pitch=Math.atan2(to.y-from.y,dist(e,p))
      for(const offset of [-.19,0,.19]){
        const v=aim(angle(from,to)+offset,pitch)
        room.projectiles.push({...from,id:room.uid(),vx:v.x*14,vy:v.y*14,vz:v.z*14,ttl:2.5,dmg:14})
      }
      break
    }
  }
}

// Call before the stock contact. Consume each scheduled contact of a replaced
// move, even when it misses, so an old attack can't fire as a second payload.
export function roleAttack(room,e,p){
  if(!e.role||!ordinary(e)||e.action!==kit(e).action)return false
  const first=!e.contact
  switch(e.role){
    case 'runner':if(first)firePatch(room,e,feet(e),fuse);return true
    case 'weaver':if(first)weave(room,e,p);return true
    case 'jammer':if(first)jam(room,e,p);return true
    case 'stalker':if(first)ambush(room,e,p);return true
    case 'mender':case 'spotter':{
      // Decide once per volley. Without a recipient, use the stock shot.
      const s=memory(e)
      if(first)s.support=e.role==='mender'?mend(room,e):spot(room,e,p)
      return !!s.support
    }
    default:return false
  }
}

// Weak hits bypass the frontal plate. A conch protects its neighbours from
// outside fire, but never stacks a second multiplier on the same impact.
export function roleDefense(room,p,e,{source='gun',critical=false,pose=e}={}){
  const tide=tideDefense(room,p,e)
  if(e.role!=='bulwark'||!ordinary(e)||source!=='gun'||critical||!['move','wind'].includes(pose.phase))return tide
  if(Math.abs(p.y+EYE-pose.y-1.34)>dist(pose,p)*.88+.45)return tide
  return Math.abs(diff(pose.yaw,angle(pose,p)))<=Math.PI/3?Math.min(tide,.48):tide
}

// Call exactly on the real death branch; no immediate damage or extra mob.
export function eliteDeath(room,e){
  if(e.hp||!ordinary(e)||room.site===4||!e.elite||e.affix!=='volatile'||spentFuses.has(e))return false
  spentFuses.add(e)
  const at=feet(e)
  if(!room.alive.some(p=>visible(p)&&Math.abs(p.y-at.y)<2.7&&dist(at,p)<=9&&line(point(at,.58),point(p,1.1),room.map)))return false
  return firePatch(room,e,at,deathFuse)
}
