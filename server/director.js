// Compose the wave before the first arrival. Every encounter (including a
// courier chase) spends the original head count and shares the live cap.
import {angle,dist,free,point,line} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {waveElite} from './squad.js'
import {giveOffers} from './loot.js'

const regions=[
  {special:'sapper',pair:['spotter','stalker'],signal:'风标点名 · 回身防伏击'},
  {special:'conch',pair:['bulwark','mender'],signal:'叠潮盾阵 · 先切医虫'},
  {special:'smith',pair:['runner','weaver'],signal:'炉火交网 · 逆向脱围'},
  {special:'oracle',pair:['jammer','guard'],signal:'星缚追刃 · 躲开狙线'}
]
const tell=(room,e,beat,label)=>room.event('encounter',{beat,label,pos:point(e,.55)})
export const breachTime=1.2
export const chaseTime=10

// A private stream keeps timing and surprise rolls independent of shooting,
// loot and world events. Queue indices are frozen before draining begins.
export function planWave(room){
  if(room.site===4)return null
  const queue=room.queue,region=regions[room.zone],n=queue.length
  const ordinary=[],parts=[]
  for(let i=0;i<n;i++){
    const remaining=n-i
    if(!['ray','hawk'].includes(queue[i])&&!waveElite(room,remaining)&&
      !(room.omen==='vanguard'&&remaining===2))ordinary.push(i)
  }
  // Reserve the first vanguard and countersniper. The second and third
  // arrivals already teach the regional counterplay, even in the tutorial.
  const seats=room.online.length
  const opener=seats>2?4:3
  for(let i=0;i<2;i++)queue[ordinary[i+1]]=region.pair[i]
  const finalCount=n===8?3:4
  const last=n-finalCount,groupSize=seats>=3?5:seats===2?4:3
  let index=0
  const burst=(size,beat,label)=>{
    for(let i=0;i<size;i++)parts.push({beat,label,start:i===0,end:i===size-1,
      flank:beat==='pressure'?(i%2?1:-1):0})
    index+=size
  }
  // Keep a pressure beat between the scouts and the final elite escort.
  burst(Math.min(opener,last-2),'scout',region.signal)
  while(index<last){
    const left=last-index
    const size=left<=groupSize+1?left:groupSize
    burst(size,'pressure',index<=opener?'夹击 · 留意侧翼':'增援 · 变换掩体')
  }
  burst(finalCount,'surge',waveElite(room,4)?'精英入阵 · 集火破甲':'最后一队 · 突围')
  // At most one courier per zone. Use a regular slot during the push,
  // never a marksman, elite, flyby, opening duo or sleeping lookout.
  const candidates=ordinary.slice(3).filter(i=>i<last)
  if(room.group>1&&!room.courierSent&&candidates.length&&room.directorRand()<.28){
    const i=candidates[Math.floor(room.directorRand()*candidates.length)]
    parts[i].courier=true
    queue[i]='hound'
    room.courierSent=true
  }
  // Spend one regular reinforcement on the local specialist. Reserve the
  // original duo, courier, sniper response, flybys and elite/core carriers.
  const spare=ordinary.slice(3).filter(i=>!parts[i].courier)
  const special=spare.find(i=>['guard','hound','wing'].includes(queue[i]))??spare[0]
  if(special!==undefined)queue[special]=region.special
  return parts
}

// Read the same score index for placement and arrival, immediately after
// shift(). The normal spawn solver retains exclusion distances and cover.
const currentPart=room=>room.director?.[room.director.length-room.queue.length-1]
export function entryFlank(room){
  const part=currentPart(room)
  if(!part?.flank||part.courier||room.online.length!==room.alive.length)return 0
  return part.flank
}

// Called just after the corresponding queue entry is removed. Throttle the
// next burst when someone is down or the current fight still fills the lane.
export function arriveWave(room,e,pressure,relief){
  const part=currentPart(room)
  if(!part)return .38
  e.duration=breachTime
  const key=e.role||e.kind
  if(key===regions[room.zone].special||regions[room.zone].pair.includes(key)){
    e.biome=room.zone
    e.squad=room.group
  }
  if(part.courier){
    e.bounty=room.time+breachTime+chaseTime
    e.den=point(e)
    tell(room,e,'bounty','鎏金信使 · 10 秒截获传说武器')
  }else if(part.start)tell(room,e,part.beat,part.label)
  if(!part.end)return (part.beat==='scout'?.17:.105)-pressure*.035
  const seats=room.online.length
  const down=room.alive.length<seats
  const engaged=room.enemies.filter(f=>f.hp&&!f.post).length
  const crowded=engaged>=3+seats
  return (down?2.45:crowded?1.82:1.26)+relief*.42-pressure*.45
}

export function rewardBounty(room,e){
  if(!e.bounty||e.hp||room.time+1e-8>=e.bounty)return
  e.bounty=undefined
  for(const p of room.online)giveOffers(room,p,'bounty',point(e))
  tell(room,e,'reward','截获成功 · 全队各得 12 铸币与传说武器')
}

export function expireCourier(room,e){
  if(e.hp&&e.bounty&&room.time+1e-8>=e.bounty){
    e.bounty=undefined
    e.hp=0;e.phase='dead';e.duration=.48;e.progress=0
    e.vx=e.vz=0
    room.fallen++
    tell(room,e,'escape','信使已携宝逃离')
  }
}

// Short transverse dashes, tethered to the breach. Players can cut the
// corner rather than chasing a target to the opposite side of the map.
export function courierOrder(room,e,p){
  if(e.turnAt>room.time&&dist(e,e.route)>1)return {position:e.route,canAttack:false}
  const a=angle(p,e),side=e.side
  let best=-Infinity,route
  for(const delta of [1.12,-1.12,1.77,-1.77,.55,-.55,2.48,-2.48,3.14]){
    const x=e.x+Math.sin(a+side*delta)*6,z=e.z-Math.cos(a+side*delta)*6
    const q={x,y:ground(room.map,x,z),z}
    if(!free(x,z,.65,room.map,q.y)||Math.abs(q.y-e.base)>1.7||
      !line(point(e,.65),point(q,.65),room.map,.46))continue
    const score=Math.min(22,dist(q,p))-Math.max(0,dist(q,e.den)-10)*2.7-
      Math.abs(delta-1.12)+(line(point(q,.7),point(p,1.1),room.map)?3:0)
    if(score>best){route=q;best=score}
  }
  e.route=route||e.den;e.turnAt=room.time+1.02;e.side*=-1
  return {position:e.route,canAttack:false}
}
