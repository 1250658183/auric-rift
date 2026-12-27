import {EYE,RADIUS,free,line,point,rescueTarget} from './rules.js'
import {deck,onBridge} from './terrain.js'

const finite=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
const validMap=map=>!!map&&Number.isFinite(map.w)&&map.w>0&&Number.isFinite(map.d)&&map.d>0&&Array.isArray(map.blocks)
const radius=RADIUS+.08
function supported(map,p){
  return finite(p)&&Math.abs(p.y-deck(map,p.x,p.z,p.y))<=.025&&free(p.x,p.z,radius,map,p.y)
}

// At most 33 deterministic candidates. The origin's actual layer and the
// unobstructed fall determine support, never a cosmetic height or RNG draw.
export function groundPosition(map,origin){
  if(!validMap(map)||!finite(origin)||Math.abs(origin.x)>=map.w||Math.abs(origin.z)>=map.d)return null
  const above=onBridge(map,origin.x,origin.z,origin.y)
  for(const distance of [0,.65,1.3,1.95,2.6])for(let i=0;i<(distance?8:1);i++){
    const angle=i*Math.PI/4,x=origin.x+Math.cos(angle)*distance,z=origin.z+Math.sin(angle)*distance
    const y=deck(map,x,z,origin.y),q={x,y,z}
    if(!supported(map,q)||y>origin.y+.045)continue
    if(above?!onBridge(map,x,z,y,-radius):onBridge(map,x,z,y))continue
    if(line(point(origin,.25),point(q,.25),map))return q
  }
  return null
}

// Public state plus the map is sufficient for UI hints; the authority also
// checks private room/run/zone membership and the requested offer/slot IDs.
export function canClaimGround(room,p,offer){
  if(!room||!['play','forge'].includes(room.phase)||room.paused||room.wait||!p?.online||
    !Number.isFinite(p.hp)||p.hp<=0||!finite(p)||!validMap(room.map)||!Array.isArray(room.players)||
    !Number.isFinite(room.time)||room.time<0||!Number.isFinite(offer?.expires)||offer.expires<=room.time)return false
  const q=offer.ground
  if(!supported(room.map,q)||Math.hypot(p.x-q.x,p.z-q.z)>2.6||Math.abs(p.y-q.y)>1.1)return false
  if(rescueTarget(p,room.players,room.map))return false
  return line(point(p,EYE),point(q,.25),room.map)
}
