import {free,dist,line,point,EYE,angle} from '../shared/rules.js'
import {ground} from '../shared/maps.js'

// Choose actual positions on the two approaches. Keep the hunters clear of
// allies, masonry and each other. A shooter can always retreat to the main
// route, where the remaining hunters are counted in the next encounter.
export function ring(room,p,trail){
  if(room.hunt)return false
  const {map}=room,candidates=[],selected=[]
  for(const sign of [-1,1])for(const dz of [0,2,4,6,10,14,18,22,26,29])for(const dx of [0,-3.6,3.6]){
    if(!dz&&sign<0)continue
    const x=trail.x+dx,z=trail.bell.z+dz*sign
    if(!free(x,z,1.22,map))continue
    const q={x,z,y:ground(map,x,z)}
    if(room.alive.some(p=>dist(p,q)<8.5)||room.enemies.some(m=>m.hp&&dist(m,q)<3.3))continue
    const visible=line(point(p,EYE),point(q,trail.high?3.12:1.3),map)
    const distance=dist(p,q)
    const facing=Math.cos(angle(p,trail.bell)-angle(p,q))
    candidates.push({q,distance,visible,facing})
  }
  const count=1+Math.ceil(room.online.length*.7)+(room.hard?1:0)
  for(let i=0;i<count;i++){
    let best=-Infinity,pick
    for(const {q,distance,visible,facing} of candidates){
      const spacing=Math.min(14,...selected.map(a=>dist(a,q)))
      if(spacing<3.5||distance>39)continue
      const ideal=i?12+i:trail.high?22:12
      // Keep the elite's first wind-up readable from the sight picture
      // the shooter chose. Only escorts favour independent flanking angles.
      const sight=i?(visible?8:0):(visible?36:0)+facing*25
      const value=sight-Math.abs(distance-ideal)+spacing*.47
      if(value>best){best=value;pick=q}
    }
    if(pick)selected.push(pick)
  }
  if(!selected.length)return false
  const escort=trail.high?['ray','hound','wing','guard','hound']:['guard','hound','hound','wing','guard']
  for(const [i,q] of selected.entries()){
    const e=room.spawn(escort[i],!i,q)
    if(i===0){
      e.hp=e.max=Math.round(e.max*2.4)
      room.hunt={site:trail.site,leader:e.id}
    }
  }
  if(!room.travel.length){room.total+=selected.length;room.next=0}
  room.event('hunt',{site:trail.site,by:p.id,pos:trail.bell})
  return true
}
