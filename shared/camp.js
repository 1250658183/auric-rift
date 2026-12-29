import {motor,point,dist,free,line,EYE} from './rules.js'
import {isSlot} from './loot.js'
import {deck} from './terrain.js'

// A private projection around the seat's arrival pose. Keep each anchor on
// the same reachable surface. Shortcuts remain available on narrow ledges.
export const stationNames={blessing:'启封圣匣',peddler:'风帆行商',smithy:'炉火工匠'}
export function campSites(p,map){
  const out=[]
  for(const [kind,offset] of [['blessing',0],['peddler',-.685],['smithy',.685]]){
    search:for(const d of [3.25,4.1,2.45,5.4])for(let i=0;i<24;i++){
      const a=p.yaw+offset+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12
      const x=p.x+d*Math.sin(a),z=p.z-d*Math.cos(a),y=deck(map,x,z,p.y)
      const q={kind,x,y,z,yaw:-a}
      if(Math.abs(p.y-y)>2.1||!free(x,z,.97,map,y)||out.some(t=>dist(q,t)<2.1))continue
      if(!line(point(p,EYE),point(q,1),map,.24))continue
      out.push(q);break search
    }
  }
  return out
}
export function focusStation(p,stations,map){
  let best,score=.74
  for(const q of stations??[]){
    const d=dist(p,q)
    if(d>3.8||Math.abs(q.y-p.y)>1.6||!line(point(p,EYE),point(q,1),map))continue
    const dot=((q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw))/Math.max(.01,d)
    const s=d<.78?1.01:dot-.015*d
    if(s>score){best=q;score=s}
  }
  return best
}
// No weapon/ability effects in camp. Movement, including landing after a
// mid-air final shot, runs identically in prediction and authority.
export function campMove(p,c,map){
  motor(p,{f:c?.f??0,r:c?.r??0,yaw:c?.yaw,pitch:c?.pitch,jump:!!c?.jump},map)
  if(isSlot(c?.gun))p.gun=c.gun
  if(c?.n)p.ack=c.n
}
