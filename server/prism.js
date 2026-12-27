import {EYE,angle,aim,clamp,dist,free,line,point} from '../shared/rules.js'
import {deck,ground} from '../shared/terrain.js'
import {prismTempo,prismWait,cutLeft,inCut,lensRadius} from '../shared/prism.js'
import {cast,target} from '../shared/target.js'

// Prefer the edge of the guardian's silhouette. Check both world cover and
// living guards, then try the opposite shoulder or a shorter sight line.
// Never place a core inside masonry or behind another core.
function hides(from,to,h){
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z
  const dx=h.x-from.x,dy=h.y-from.y,dz=h.z-from.z
  const u=clamp((dx*x+dy*y+dz*z)/(x*x+y*y+z*z),0,1)
  return Math.hypot(dx-x*u,dy-y*u,dz-z*u)<lensRadius+.43
}
function anchor(room,e,p,placed,targets){
  const origin=point(p,EYE),bearing=angle(p,e),sign=p.slot%2?1:-1
  for(const range of [11.8,8.3,5.25])for(let i=0;i<18;i++){
    const a=bearing+(i%2?-1:1)*sign*(.35+Math.floor(i/2)*.316)
    const x=p.x+Math.sin(a)*range,z=p.z-Math.cos(a)*range
    const y=Math.max(ground(room.map,x,z)+2.45,origin.y+.278*range+.47*(p.slot%2))
    const q={x,y,z}
    if(!free(x,z,1.1,room.map,y-1.2)||placed.some(v=>dist(v,q)<3.45)||dist(e,q)<3.5)continue
    if(placed.some(v=>hides(origin,q,v)||hides(point(room.players.find(t=>t.id===v.to),EYE),v,q)))continue
    if(!line(origin,q,room.map,.36)||!line(point(p,1.14),q,room.map))continue
    const d=aim(a,Math.atan2(y-origin.y,range))
    if(cast(origin,d,room.map,targets).length<Math.hypot(range,y-origin.y)+.3)continue
    return q
  }
}

function focus(h,p,map){
  // The first cut follows the player. The second leads a running target.
  // Keep the marked strip fixed throughout the actual dodge window.
  const speed=Math.hypot(p.vx||0,p.vz||0)
  const lead=(h.cut===1?.94:h.cut===2?.48:0)*h.wait*Math.min(1,7.8/Math.max(.01,speed))
  const x=clamp(p.x+(p.vx||0)*lead,-map.w,map.w)
  const z=clamp(p.z+(p.vz||0)*lead,-map.d,map.d)
  const a=angle(h,{x,z})
  h.mark={x,y:deck(map,x,z,p.y,.37),z,s:Math.sin(a),c:Math.cos(a)}
}
export function mirrors(room,e){
  const placed=[],targets=room.enemies.filter(m=>m.hp).map(target)
  const tempo=prismTempo(room.hard),wait=prismWait(room.hard)
  const span=tempo*3+.4
  for(const p of room.alive){
    const q=anchor(room,e,p,placed,targets)
    if(!q)continue
    const h={type:'prism',id:room.uid(),owner:e.id,to:p.id,...q,tempo,wait,span,life:span,
      cut:0,locked:false,facets:3,dmg:76}
    focus(h,p,room.map)
    placed.push(h);room.danger.push(h)
  }
  if(placed.length)room.event('mirrors',{count:placed.length,lit:placed.map(q=>q.to)})
  return placed
}
export function chip(room,p,h){
  if(!h.facets)return
  h.facets=Math.max(0,h.facets-((p.loadout?.[p.gun]??p.gun)===2?3:1))
  const pos=point(h)
  if(!h.facets)p.breaks++
  room.event(h.facets?'chip':'shatter',{by:p.id,to:h.to,id:h.id,pos,left:h.facets})
}
export function stepMirror(room,h,alive){
  if(!h.facets)return false
  const p=alive.find(q=>q.id===h.to&&q.hp)
  if(!h.locked){
    if(!p)return false
    focus(h,p,room.map)
    if(cutLeft(h)<=h.wait+1e-8){
      h.locked=true
      room.event('fixed',{id:h.id,to:h.to,cut:h.cut,mark:h.mark})
    }
  }
  if(cutLeft(h)>1e-8)return true
  const hit=[]
  for(const q of alive)if(q.hp&&inCut(h,q,room.map)){
    if(!q.inv)hit.push(q.id)
    room.hurt(q,h.dmg,h)
  }
  room.event('sunline',{id:h.id,to:h.to,cut:h.cut,pos:point(h),mark:h.mark,hit})
  if(++h.cut>=3||!p?.hp)return false
  h.locked=false
  focus(h,p,room.map)
  return true
}
