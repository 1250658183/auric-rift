import {angle,dist,free,line,point} from '../shared/rules.js'
import {deck,onBridge} from '../shared/terrain.js'

// The director assigns both halves of a district formation. A missing
// partner never prevents the caller's individual attack.
const pairs={
  slope:[0,'banner','kestrel'],low:[2,'bellows','wheelhound'],
  gallery:[1,'angler','crab'],canal:[1,'angler','jelly'],
  high:[2,'bellows','kiln'],inner:[3,'prismid','warden'],outer:[3,'prismid','dial']
}
export function assignedMate(room,e){
  if(room.site!==1||room.group<2||!e.pair)return
  if(!room.zone&&e.market==='low'&&e.role==='jackal')return 'sapper'
  const pair=pairs[e.market||e.district]
  if(pair&&room.zone===pair[0]&&e.role===pair[1])return pair[2]
}

export const firstElite=(room,e)=>e.elite&&!e.pattern&&!e.role&&!e.link&&!e.post&&!e.bounty&&
  e.kind!=='titan'&&room.hunt?.leader!==e.id&&room.site!==4&&(room.group>1||room.act>0)
export const openingReach=e=>e.kind==='hound'?12:e.kind==='guard'?11:0

// A long first step is a commitment to the visible, unobstructed ground
// at the start of the wind-up. No steering once the warning is drawn.
export function openingLunge(room,e,p,d,r){
  if(d>openingReach(e)||p.flight||p.inv>.55||room.players.some(q=>q.online&&!q.hp))return 0
  const map=room.map,high=onBridge(map,e.x,e.z,e.base,r)
  if(high!==onBridge(map,p.x,p.z,p.y,.37)||Math.abs(e.base-p.y)>2.35)return 0
  const length=d-(e.kind==='hound'?1.45:2.05),count=Math.ceil(length/.3)
  let y=e.base
  for(let i=1;i<=count;i++){
    const f=i*length/(count*d),x=e.x+(p.x-e.x)*f,z=e.z+(p.z-e.z)*f
    const floor=deck(map,x,z,y,r)
    if(high!==onBridge(map,x,z,floor,r)||Math.abs(y-floor)>.55||!free(x,z,r+.025,map,floor))return 0
    y=floor
  }
  return length
}

// Keep a copy, not a reference to the live player. After losing a corner
// investigate their last heading, then sweep the opposite shoulder. Never
// shoot a remembered position or cross a deck edge to get around a pillar.
const tracks=new WeakMap()
function offset(room,e,at,a,length,r){
  const x=at.x+Math.sin(a)*length,z=at.z-Math.cos(a)*length
  const y=deck(room.map,x,z,at.y,r),q={x,y,z}
  if(Math.abs(y-at.y)>1.55||!free(x,z,r+.06,room.map,y))return
  if(onBridge(room.map,at.x,at.z,at.y,r)!==onBridge(room.map,x,z,y,r))return
  return q
}
export function investigate(room,e,p,sighted,r){
  let s=tracks.get(e)
  if(sighted){
    if(!s||s.id!==p.id){s={id:p.id};tracks.set(e,s)}
    s.x=p.x;s.z=p.z;s.y=deck(room.map,p.x,p.z,p.y,.37)
    s.bearing=Math.hypot(p.vx||0,p.vz||0)>1?Math.atan2(p.vx,-p.vz):angle(e,p)
    s.search=undefined;s.last=undefined
    return
  }
  if(!s||s.id!==p.id)return
  if(!s.search){
    s.search=offset(room,e,s,s.bearing,1.7,r)||point(s)
    s.turn=e.side||1;s.step=0
    e.pathAt=0
  }
  if(s.exit&&s.until>room.time)return s.exit
  if(!s.last||room.time-s.last.t>=.46){
    // A body stalled on the edge of a box needs a lateral waypoint,
    // not a larger impulse into the same face. Reuse the normal nav solver.
    if(s.last&&dist(e,s.last)<.38&&dist(e,s.search)>1.6){
      const foot={x:e.x,y:e.base??e.y,z:e.z},a=angle(e,s.search)
      for(const turn of [s.turn,-s.turn]){
        const q=offset(room,e,foot,a+turn*1.77,2.35,r)
        if(q&&line(point(foot,.74),point(q,.74),room.map,r*.7)){
          s.exit=q;s.until=room.time+.48;s.turn=-turn;e.pathAt=0;break
        }
      }
    }
    s.last={t:room.time,x:e.x,z:e.z}
    if(dist(e,s.search)<1.6){
      const step=s.step++,a=s.bearing+(step%2?-1:1)*s.turn*(.72+(step%4)*.54)
      s.search=offset(room,e,s,a,3+(step%5)*1.5,r)||point(s)
    }
  }
  return s.until>room.time?s.exit:s.search
}
