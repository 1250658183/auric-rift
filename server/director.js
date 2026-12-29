// Compose the wave before the first arrival. Every encounter (including a
// courier chase) spends the original head count and shares the live cap.
import {angle,dist,free,point,line} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {fieldSlots,waveElite} from './squad.js'
import {factions} from '../shared/factions.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {giveOffers} from './loot.js'
import {openTempo,focusLane} from './tempo.js'
import {planDistrict,districtLane,forwardLane,arrival} from './district-tactics.js'

const signals=['风标点名 · 回身防伏击','叠潮盾阵 · 先切医虫','炉火交网 · 逆向脱围','星缚追刃 · 躲开狙线']
const tell=(room,e,beat,label)=>room.event('encounter',{beat,label,pos:point(e,.55)})
export const breachTime=1.2
export const chaseTime=10

// A private stream keeps timing and surprise rolls independent of shooting,
// loot and world events. Queue indices are frozen before draining begins.
export function waveCount(group,act,seats){
  const base=6+2*group+act*2+Math.ceil((seats-1)*(3+group*.69))
  // Keep the first lesson. Later garrisons bring a regional fire team.
  return base+(group===1&&!act?0:2+act+Math.floor(seats/2))
}

export function planWave(room){
  openTempo(room)
  if(room.site===4)return null
  const queue=room.queue,region=factions[room.zone],n=queue.length
  const ordinary=fieldSlots(room,queue),parts=[]
  const seats=room.online.length
  // In a full party one of the first four slots often belongs to a sniper.
  // Bring a fifth slot into the same burst so the patrol can cover the pair.
  const district=seats>=3&&room.map?.district&&room.site===1&&!room.response&&
    room.alive.some(p=>dist(p,room.map.points[1])<=29)
  const opener=district?5:seats>2?4:3
  const finalCount=n===8?3:4
  const last=n-finalCount,groupSize=seats>=3?5:seats===2?4:3
  let index=0,group=0
  const burst=(size,beat,label)=>{
    group++
    for(let i=0;i<size;i++)parts.push({beat,group,label,start:i===0,end:i===size-1,
      flank:beat==='pressure'?(i%2?1:-1):0})
    index+=size
  }
  // Keep a pressure beat between the scouts and the final elite escort.
  burst(Math.min(opener,last-2),'scout',room.group===1?signals[room.zone]:region.name+' · '+region.combo)
  // On a sentry response the marksman owns the first dodge window. Its
  // escorts can advance immediately after the breach, but fire second.
  if(room.response&&queue[0]==='ray'){
    parts[0].counterShot=true
    for(let i=1;i<index;i++)parts[i].cover=true
  }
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
    // Shift the rest of the formation rather than losing the only member
    // of one species in a short solo wave. Special slots stay put.
    for(let k=ordinary.length-1;k>0&&ordinary[k]>i;k--)queue[ordinary[k]]=queue[ordinary[k-1]]
    queue[i]='hound'
    room.courierSent=true
  }
  if(room.tempo?.market)planMarket(room,parts,ordinary)
  else if(room.tempo)planDistrict(room,parts,ordinary)
  // Bind the nearest unpaired local to each leader. The tutorial's
  // specialist arrives first, later camps can lead from either side.
  const locals=ordinary.filter(i=>region.roles.includes(queue[i]))
  for(const i of locals){
    if(parts[i].pair||queue[i]!==region.roles[1])continue
    const candidates=locals.filter(j=>!parts[j].pair&&queue[j]!==queue[i])
    const cost=j=>Math.abs(i-j)+(parts[i].group===parts[j].group?0:3)
    const j=candidates.sort((a,b)=>cost(a)-cost(b)||b-a)[0]
    if(j===undefined)continue
    parts[i].pair=parts[j].pair=i+1
    // The first solo region teaches one firing lane at a time. Keep the
    // sentry response intact, including its initial dodge window.
    if(room.tempo&&parts[i].group===parts[j].group&&!parts[i].cover&&!parts[j].cover){
      const a=Math.min(i,j),b=Math.max(i,j)
      parts[a].escort=b
      parts[a].together=b===a+1
      // On a solo approach, bring a close fighter up the short lane.
      // The two specialists keep separate firing angles farther back.
      if(seats===1&&!room.tempo.market&&room.group>1){
        const front=ordinary.find(k=>parts[k].group===parts[i].group&&
          !parts[k].pair&&!parts[k].courier&&!parts[k].cover&&queue[k]!==region.roles[1])
        if(front!==undefined)parts[front].advance=true
      }
    }
  }
  return parts
}

// Swap only ordinary slots, after reserving sentry, courier and core
// carriers. The same roster, reward rolls and spawn warnings survive either
// opening. Revalidate both sightlines when the vanguard actually arrives.
function planMarket(room,parts,ordinary){
  const slope=room.tempo.market==='slope'
  const slots=ordinary.filter(i=>!parts[i].courier)
  const queue=room.queue.slice()
  // When the street patrol is still fighting, reinforce it from the gate
  // first. One or two scouts take the short lane while the caller and
  // escort enter together on the flanks, all in the original opening burst.
  const patrol=!room.response&&room.enemies.some(e=>e.hp&&!e.post)
  const space=slots.filter(i=>parts[i].beat==='scout').length-2
  const screen=patrol?['spotter','stalker'].slice(0,Math.max(0,space)):[]
  const keys=screen.concat(slope?['banner','kestrel']:['jackal','sapper'])
  for(const [index,key] of keys.entries()){
    const i=slots[index],j=slots.find(k=>k>=i&&queue[k]===key)
    if(j===undefined){room.tempo.market=undefined;return}
    const old=queue[i];queue[i]=key;queue[j]=old
  }
  const [a,b]=slots.slice(screen.length)
  for(const i of slots.slice(0,screen.length))parts[i].screen=true
  for(const i of slots)room.queue[i]=queue[i]
  Object.assign(parts[a],{market:room.tempo.market,pair:a+1,escort:b,together:b===a+1,lead:true})
  Object.assign(parts[b],{market:room.tempo.market,pair:a+1})
  parts[0].label=slope?'侧坡斜射 · 断旗或借柱躲箭':'低路诱冲 · 横闪再离开沙圈'
}

function reinforceStreet(room){
  const map=room.map,goal=map.points[1],alive=room.alive
  const lead=alive.reduce((a,b)=>dist(a,goal)<dist(b,goal)?a:b)
  let best=-Infinity,spot
  for(const q of [...Object.values(map.bazaar.routes).flat(),...map.spawns]){
    const d=dist(q,lead)
    if(d<9.65||d>15||dist(q,goal)>24||Math.abs(lead.y-q.y)>3||
      alive.some(p=>dist(p,q)<9.65)||room.enemies.some(e=>e.hp&&dist(e,q)<3.5)||
      !free(q.x,q.z,.85,map,q.y)||!line(point(q,1),point(lead,1.1),map,.09))continue
    const score=2*Math.cos(angle(lead,q)-angle(lead,goal))-Math.abs(d-10)
    if(score>best){spot=q;best=score}
  }
  return spot
}

function marketLane(room,part){
  const map=room.map,routes=map.bazaar.routes,other=room.director[part.escort]
  const slope=part.market==='slope',side=slope?routes.slope:routes.shop
  const near=(q,route)=>Math.min(...route.map(c=>dist(q,c)))
  const living=room.alive
  // Sample both shoulders of each authored road as well as its centre.
  // Check the footing against current occupancy, never reserve across floors.
  const roads=Object.values(routes).flat()
  const shoulders=roads.flatMap(q=>[-3.2,3.2].map(dx=>{
    const x=q.x+dx,z=q.z
    return {x,z,y:ground(map,x,z)}
  })).filter(q=>free(q.x,q.z,1.35,map,q.y))
  const candidates=[...roads,...shoulders,...map.spawns].filter(q=>
    dist(q,map.points[1])<=24&&free(q.x,q.z,.86,map,q.y)&&
    living.every(f=>dist(f,q)>=10)&&room.enemies.every(e=>!e.hp||dist(e,q)>=3.5))
  let best=-Infinity,spot
  for(const p of living){
    if(p.hide||p.flight)continue
    const chest=point(p,1.05)
    const lanes=candidates.filter(q=>dist(p,q)<=26&&Math.abs(p.y-q.y)<(slope?4.3:2.65)&&
      line(point(q,.78),chest,map,.1))
    // The charge must fit as a body. A clear centre ray beside a narrow
    // door post is insufficient, even when both sightlines are open.
    const front=slope?lanes:lanes.filter(u=>line(point(u,.83),point(p,.83),map,.48))
    for(const u of front)for(const v of lanes){
      const gap=dist(u,v)
      if(gap<4.5||gap>13.9||Math.abs(u.y-v.y)>2.35)continue
      const a=angle(p,u),b=angle(p,v),cross=Math.abs(Math.sin(a-b))
      if(cross<.23||!line(point(u,.85),point(v,.85),map,.08))continue
      const face=Math.cos(a-p.yaw)+Math.cos(b-p.yaw)
      const score=face*2+cross*(slope?8:4)-near(u,routes.street)*.65-near(v,side)*(slope?1.1:.38)-
        Math.abs(dist(p,u)-(slope?19:13.2))*(slope?1:3)-Math.abs(dist(p,v)-(slope?19:13.5))*(slope?.8:1.6)-
        Math.abs(gap-8)*.65-
        living.reduce((cost,f)=>cost+Math.max(0,12.75-dist(f,u),12.75-dist(f,v))*4,0)
      if(score<=best)continue
      spot=u;best=score;other.preferred=v
      part.mark=other.mark=p.id
    }
  }
  return spot
}

// Read the same score index for placement and arrival, immediately after
// shift(). The normal spawn solver retains exclusion distances and cover.
const currentPart=room=>room.director?.[room.director.length-room.queue.length-1]
export function entryFlank(room){
  const part=currentPart(room)
  if(room.tempo?.beat==='recover'||room.tempo?.beat==='ease'||!part?.flank||part.courier||room.online.length!==room.alive.length)return 0
  return part.flank
}

// Pick two validated, separated firing lines *before* sending the first
// fighter. The second fighter must recheck occupancy and sight on arrival.
// Score around the objective and favour the player's forward hemisphere so
// both breach warnings can be read and either end can be shot.
function openingLane(room,part){
  if(part.escort===undefined)return
  const other=room.director[part.escort],living=room.alive,map=room.map
  const goal=map.points[room.site]
  let best=-Infinity,spot
  for(const p of living){
    if(p.hide)continue
    const chest=point(p,1.1),lanes=[]
    for(const q of map.spawns){
      const d=dist(p,q)
      if(d<11||d>22||Math.abs(p.y-q.y)>2.5||living.some(f=>f!==p&&dist(f,q)<10)||
        room.enemies.some(e=>e.hp&&dist(e,q)<3.5)||!free(q.x,q.z,.78,map,q.y))continue
      const eye=point(q,.9)
      if(!line(eye,chest,map,.06))continue
      const range=living.length===1&&room.tempo?19.5:16
      const a=angle(p,q),score=Math.cos(a-p.yaw)*4-.65*Math.abs(d-range)-.12*dist(q,goal)
      lanes.push({q,a,eye,score})
    }
    const overlap=room.enemies.filter(e=>e.hp&&e.pair&&e.aggro===p.id&&e.until>room.time).length
    for(const u of lanes)for(const v of lanes){
      const gap=dist(u.q,v.q)
      if(gap<6||gap>15||Math.abs(u.q.y-v.q.y)>2.35)continue
      const cross=Math.sin(v.a-u.a)
      if(Math.abs(cross)<.28)continue
      const score=u.score+v.score+Math.abs(cross)*7+cross*(part.flank||1)-overlap*4+(room.tempo?.focus===p.id?6:0)
      if(score<=best||!line(u.eye,v.eye,map,.08))continue
      best=score;spot=u.q;other.preferred=v.q
      part.mark=other.mark=p.id
    }
  }
  return spot
}

// Place the second member beside its living partner. Only use validated map
// spawn points. If every nearby line is obstructed or somebody needs a revive,
// fall back to the usual independent placement. Never move a queued marksman.
export function formationSpot(room,key){
  const part=currentPart(room)
  if(!part||room.online.length!==room.alive.length)return
  if(room.tempo?.beat==='recover'||room.tempo?.beat==='ease')return
  const remaining=room.queue.length+1
  if(room.tempo&&(waveElite(room,remaining)||room.omen==='vanguard'&&remaining===2))
    return forwardLane(room,key,true)
  if(part.screen)return reinforceStreet(room)
  if(part.district&&part.lead)return districtLane(room,part)??openingLane(room,part)
  if(part.advance&&(!part.pair||room.tempo?.district))return forwardLane(room,key)
  if(!part.pair)return
  if(part.market&&part.lead)return marketLane(room,part)
  const ally=room.enemies.find(e=>e.hp&&e.squad===room.group&&e.pair===part.pair)
  if(!ally)return openingLane(room,part)
  const {family,r}=enemyRoles[key]
  const height=family==='ray'?3:family==='wing'?2.3:1.05
  const eye=point(ally,.85),living=room.alive,flank=part.flank||ally.side
  const targets=part.district?living.map(p=>arrival(room.map,p)):living
  let best=-Infinity,spot
  for(const q of (part.market||part.district)&&part.preferred?[part.preferred,...room.map.spawns]:room.map.spawns){
    const gap=dist(ally,q)
    if(gap>14||gap<3.5||Math.abs(q.y-ally.base)>2.4||
      living.some(p=>dist(p,q)<9.5)||room.enemies.some(e=>e.hp&&dist(e,q)<3.2)||
      !free(q.x,q.z,r+.08,room.map,q.y))continue
    const from=point(q,height)
    if(!line(from,eye,room.map,.06))continue
    if(part.district&&targets.some(p=>dist(p,q)<10))continue
    for(const p of targets){
      const target=point(p,1.13)
      if(!line(from,target,room.map)||!line(eye,target,room.map))continue
      const reserved=q===part.preferred&&part.mark===p.id
      const score=(reserved?30:0)+flank*Math.sin(angle(p,q)-angle(p,ally))*4-Math.abs(gap-7)
        -.45*Math.max(0,dist(q,p)-enemyRoles[key].range)
      if(score>best){best=score;spot=q}
    }
  }
  return spot
}

// Called just after the corresponding queue entry is removed. Throttle the
// next burst when someone is down or the current fight still fills the lane.
export function arriveWave(room,e,pressure,relief){
  const part=currentPart(room)
  if(!part)return .38
  e.duration=breachTime
  if(part.cover)e.cool=Math.max(e.cool||0,breachTime+.86)
  const key=e.role||e.kind
  const region=factions[room.zone]
  if(part.pair)e.pair=part.pair
  if(part.market||part.district){
    if(part.market)e.market=part.market
    else e.district=part.district
    // Let both emerge before the first call. Give the second line an
    // opening beat of its own rather than making it mask the two tells.
    e.cool=Math.max(e.cool,breachTime+(part.lead ? .08 : .62))
  }
  // A caller whose mate arrives two ticks later starts on their shared
  // movement frame. This avoids losing a full partner-search cycle.
  if(part.together&&key===region.roles[1]&&room.tempo&&!part.market)
    e.cool=Math.max(e.cool,breachTime+.06)
  if(!part.mark&&!part.cover&&!part.courier&&part.beat==='pressure')part.mark=focusLane(room,e)?.id
  if(part.counterShot)e.counterShot=true
  else if((room.tempo?.market||room.tempo?.district)&&part.beat==='scout'&&!part.market&&!part.district)
    e.cool=Math.max(e.cool,breachTime+.75)
  if(part.mark){
    const p=room.alive.find(p=>p.id===part.mark&&!p.hide)
    const target=p&&part.district?arrival(room.map,p):p
    if(target&&line(point(e,.9),point(target,1.1),room.map)){
      if(key!==region.roles[1]&&!part.lead)e.cool=Math.max(e.cool,breachTime+.35)
      if(!p.flight){
        e.aggro=target.id;e.until=room.time+breachTime+.85
      }
      e.yaw=angle(e,target)
    }
  }
  if(region.roles.includes(key)||region.support.includes(key)){
    e.biome=room.zone
    e.squad=room.group
  }
  if(part.courier){
    e.bounty=room.time+breachTime+chaseTime
    e.den=point(e)
    tell(room,e,'bounty','鎏金信使 · 10 秒截获传说武器')
  }else if(part.start)tell(room,e,part.beat,part.label)
  // Let fire teams breach two ticks apart even against high burst damage.
  // Each body is vulnerable throughout the full 72-tick warning.
  const beat=room.tempo?.beat
  const quiet=beat==='recover'||beat==='ease'
  if(part.advance&&room.tempo?.district&&!quiet&&room.online.length>=3)return .045
  if(e.elite&&!quiet&&room.tempo&&room.online.length===room.alive.length&&!part.end)return .032
  if(part.together&&!quiet&&room.online.length===room.alive.length)return .032
  if(!part.end)return (part.beat==='scout'?.17:.105)-pressure*.035
  const seats=room.online.length
  const down=room.alive.length<seats
  const engaged=room.enemies.filter(f=>f.hp&&!f.post).length
  // A clean solo lane can admit the next group while the player is
  // still engaging the last guard. Stop the early call on any real hit.
  if(seats===1&&room.tempo?.beat==='probe'&&room.group>1&&engaged<=3&&
     room.tempo.peak===0&&!room.tempo.incoming&&!part.cover&&!down)return .84
  if(!down&&quiet&&engaged>1)return beat==='recover'?2.12:1.82
  if(!down&&beat==='cross'&&!part.cover&&engaged<=seats*2+1)return engaged<=1||seats===1 ? .8 : .44
  // A sparse front line calls the next squad while its vanguard is
  // materialising. A real fight, the first lesson, and a rescue retain
  // their gaps. Each new body still signals for the full breach time.
  if(!down&&seats>=2&&(room.act||room.group>1)&&!part.cover&&engaged>=2&&engaged<=seats*2+1&&
    !room.enemies.some(f=>f.hp&&!f.post&&(f.phase==='wind'||f.phase==='strike')))
    return seats>2?.44:.66
  const crowded=engaged>=3+seats
  const cleared=engaged<=seats&&!down&&(room.act>0||room.group>1)
  return Math.max(.8,(down?2.45:crowded?1.82:cleared?1.04:1.26)+relief*.42-pressure*.45)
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
