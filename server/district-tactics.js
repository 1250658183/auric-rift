// Site-one assaults follow authored paths on the physical map, even when
// the campaign visits the forge before the gardens. No gameplay RNG here.
import {angle,dist,free,line,point} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {tacticName} from '../shared/district-guide.js'

const plans=[
  null,
  [
    {lane:'gallery',side:'cross',pair:['angler','crab'],reach:18,wing:14,turn:1,tip:'绕柱避索，再退开双钳'},
    {lane:'canal',side:'gallery',pair:['angler','jelly'],reach:21,wing:18,turn:-1,tip:'横切水索，留在环心'}
  ],[
    {lane:'high',side:'loop',pair:['bellows','kiln'],reach:19,wing:22,turn:-1,tip:'借炉体断火线'},
    {lane:'low',side:'high',pair:['bellows','wheelhound'],reach:18,wing:14,turn:1,tip:'横过热轨，别折返'}
  ],[
    {lane:'inner',side:'chord',pair:['prismid','warden'],reach:19,wing:15,turn:1,tip:'等剑痕定向再反切'},
    {lane:'outer',side:'inner',pair:['prismid','dial'],reach:23,wing:19,turn:-1,tip:'绕塔断光，避开旧落点'}
  ]
]

export function planDistrict(room,parts,ordinary){
  const {map,zone,queue}=room
  if(!map.district||room.site!==map.district.site||room.response||
     !room.alive.some(p=>dist(p,map.points[room.site])<=29))return
  const plan=plans[zone][(room.marketOffset+room.run+zone)%2]
  const slots=ordinary.filter(i=>!parts[i].courier)
  const open=slots.filter(i=>parts[i].beat==='scout')
  if(open.length<2)return
  // Let one existing scout take the short approach. Do not delay a caller
  // beyond the first burst, or displace a marksman, courier, elite or core.
  // A reserved marksman can split the last two slots. Keep the pair
  // adjacent and put the displaced scout on the opposite shoulder.
  const b=open.findLast(i=>open.includes(i-1))??open.at(-1)
  const a=open[open.indexOf(b)-1],next=queue.slice()
  for(const [index,key] of plan.pair.entries()){
    const slot=index?b:a
    const other=slots.find(i=>next[i]===key)
    if(other===undefined)return
    next[other]=next[slot];next[slot]=key
  }
  for(const i of slots)queue[i]=next[i]
  room.tempo.district=plan.lane
  parts[0].label=tacticName(zone,plan.lane)+' · '+plan.tip
  Object.assign(parts[a],{district:plan.lane,pair:a+1,lead:true,plan,escort:b,together:b===a+1})
  Object.assign(parts[b],{district:plan.lane,pair:a+1})
  for(const i of open)if(i!==a&&i!==b)parts[i].advance=true
}

// A spawn has to be legal at the instant the actor enters. The partner's
// reserved point receives a second occupancy and sight check on arrival.
function available(room,players,q,min){
  return free(q.x,q.z,.86,room.map,q.y)&&!room.map.pads?.some(a=>dist(a,q)<2.2)&&players.every(p=>dist(p,q)>=min)&&
    room.enemies.every(e=>!e.hp||dist(e,q)>=3.5)
}

function stations(map){
  const result=[]
  for(const road of Object.values(map.district.routes)){
    for(const [i,q] of road.entries()){
      result.push(q)
      if(!i)continue
      const a=road[i-1],x=(q.x+a.x)/2,z=(q.z+a.z)/2
      result.push({x,z,y:ground(map,x,z)})
    }
  }
  // A flank entrance can sit on the far side of a column or furnace.
  // Sample the approach around the objective as well as the route itself.
  // These fixed world points never drift towards a particular player.
  const center=map.points[map.district.site]
  for(let dx=-24;dx<=24;dx+=3)for(let dz=-24;dz<=24;dz+=3){
    if(dx*dx+dz*dz>26*26)continue
    const x=center.x+dx,z=center.z+dz,y=ground(map,x,z)
    if(free(x,z,1.35,map,y))result.push({x,z,y})
  }
  return result
}
function distanceTo(q,road){
  let d=Infinity
  for(const at of road)d=Math.min(d,dist(q,at))
  return d
}
const eye={guard:1.33,hound:.78,wing:2.47,ray:3.2}

// Entering a site by wind spring can activate it 25 m above the valley.
// Stage guards outside the public landing pad, not under a moving rider.
// The ordinary AI still has to acquire the real player after the breach.
export function arrival(map,p){
  const pad=p.flight&&map.pads[p.flight-1]
  return pad?{...pad,id:p.id,yaw:p.yaw,hide:p.hide}:p
}

// Score the two lanes together. Seek a clear route to one player without
// exposing both specialists to every other rifle on the approach.
export function districtLane(room,part){
  const {map,alive,zone}=room,plan=part.plan,routes=map.district.routes
  const [height,wing]=plan.pair.map(k=>eye[enemyRoles[k].family])
  const positions=alive.map(p=>arrival(map,p))
  const choices=[]
  for(const q of [...stations(map),...map.spawns]){
    if(dist(q,map.points[room.site])>26||!available(room,alive,q,10)||positions.some(p=>dist(q,p)<10))continue
    let exposure=0
    if(alive.length>1)for(const p of positions){
      exposure+=Math.max(0,19-dist(q,p))*3
      if(dist(q,p)<32&&line(point(q,1.3),point(p,1.55),map))exposure+=3.5
    }
    choices.push({q,lead:point(q,height),peer:point(q,wing),exposure,
      lane:distanceTo(q,routes[plan.lane]),side:distanceTo(q,routes[plan.side])})
  }
  let best=-Infinity,spot
  for(const p of positions){
    if(p.hide||dist(p,map.points[room.site])>29)continue
    const target=point(p,1.1),visible=[]
    for(const station of choices){
      const {q}=station,d=dist(p,q)
      if(d>plan.reach+6||Math.abs(q.y-p.y)>(zone===2?6.25:4.35)||
        !line(point(q,.88),target,map,.07))continue
      const yaw=angle(p,q),face=Math.cos(yaw-p.yaw)
      const spacing=Math.max(0,16.5-d)
      visible.push({...station,d,yaw,face,spacing,caller:line(station.lead,target,map,.06),
        helper:line(station.peer,target,map,.06)})
    }
    for(const a of visible)if(a.caller)for(const b of visible){
      if(!b.helper)continue
      const gap=dist(a.q,b.q),cross=Math.sin(b.yaw-a.yaw)
      if(gap<5||gap>13.9||Math.abs(cross)<.24||Math.abs(a.q.y-b.q.y)>2.35)continue
      const score=2*(a.face+b.face)+Math.abs(cross)*7+cross*plan.turn*4-
        Math.abs(a.d-plan.reach)-Math.abs(b.d-plan.wing)*.7-a.lane*1.1-b.side*.7-
        (a.spacing+b.spacing)*(room.zone===2?3:1.65)-a.exposure-b.exposure
      if(score<=best||!line(a.lead,b.peer,map,.08))continue
      best=score;spot=a.q
      const other=room.director[part.escort]
      other.preferred=b.q
      part.mark=other.mark=p.id
    }
  }
  return spot
}

// A local front rank draws the short lane. Elites use their own range and
// prefer a solid flank to a naked approach. No acceptable line means the
// normal spawn solver handles the slot, without a closer forced fallback.
export function forwardLane(room,key,elite=false){
  const {alive,map}=room,family=enemyRoles[key].family
  const near=family==='guard'||family==='hound'
  const min=elite&&!near?18:10,max=elite?(near?14:28):14.5
  const goal=map.points[room.site]
  let best=-Infinity,spot
  const local=room.tempo?.district&&!elite
  const players=local?alive.map(p=>arrival(map,p)):alive
  const candidates=local?[...map.spawns,...stations(map)]:map.spawns
  for(const q of candidates){
    if(!available(room,players,q,min)||local&&alive.some(p=>dist(p,q)<10))continue
    const from=point(q,eye[family]??2.9)
    for(const p of players){
      const d=dist(q,p)
      if(p.hide||p.flight||d>max||Math.abs(p.y-q.y)>3.4||!line(from,point(p,1.1),map,.1))continue
      if(near&&!line(point(q,1),point(p,1),map,.39))continue
      const yaw=angle(p,q)
      const cover=elite&&map.blocks.some(b=>b.h>=1.7&&dist(b,q)<7&&
        Math.abs(Math.sin(angle(q,b)-yaw))>.7)
      const face=Math.cos(yaw-p.yaw)
      const bearing=elite?-Math.abs(face-.48)*5:face*2
      const score=bearing-Math.abs(d-(min+1.3))-.11*dist(q,goal)+(cover?3:0)
      if(score>best){best=score;spot=q}
    }
  }
  return spot
}
