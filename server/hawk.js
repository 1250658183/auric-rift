import {angle,clamp,diff,dist,DT,free,line,mix,moves,point} from '../shared/rules.js'
import {deck,onBridge} from '../shared/terrain.js'
import {weak} from '../shared/target.js'
import {featherPoint} from '../shared/feather.js'

// Both banks are considered before committing. Keep the more open lane,
// with a small preference for alternating sides. This does not use RNG.
export function attackRun(e,p,map){
  const a=angle(e,p),s=Math.sin(a),c=Math.cos(a),near=dist(e,p)
  const forward=clamp(near-10,-4,7),side=11.3
  const above=onBridge(map,e.x,e.z,e.base,.69)
  let best={x:0,z:0,score:-Infinity}
  for(const sign of [e.side,-e.side])for(const width of [side,6,0]){
    const x=sign*c*width+s*forward,z=sign*s*width-c*forward
    let score=sign===e.side?.3:0,ok=true
    const count=Math.ceil(Math.hypot(x,z)*2)
    for(let j=1;j<=count;j++){
      const u=j/count,X=e.x+x*u,Z=e.z+z*u
      if(!free(X,Z,.73,map,above?map.bridge.y:-1)||above&&!onBridge(map,X,Z,e.base,0)){
        ok=false;break
      }
      const o={x:X,y:deck(map,X,Z,e.base,.69)+2.32,z:Z}
      if(j%4===0&&line(o,point(p,1.06),map))score+=1.1
    }
    if(ok&&score+width>best.score)best={x,z,score:score+width}
  }
  return best
}
export function bank(e,p,map){
  if(!e.route)e.route=attackRun(e,p,map)
  const u=e.progress,eased=u*u*(3-2*u),v=(eased-(e.roll||0))/DT
  e.roll=eased
  e.vx=e.route.x*v;e.vz=e.route.z*v
  e.yaw+=clamp(diff(e.yaw,angle(e,p)),-.098,.098)
}
export function altitude(e,map,time){
  const q=e.progress
  // Rise before committing, skim low during the pass, then flare to brake.
  const cruise=2.61+.41*Math.sin(time*2.23+e.seed)
  const desired=e.phase==='wind'?2.76+1.16*Math.sin(q*Math.PI*.58):
    e.phase==='strike'?3.88-1.92*Math.sin(q*Math.PI):
    e.phase==='recover'?mix(3.85,cruise,q):e.phase==='stun'?1.23:cruise
  const b=map.bridge
  // A bird approaching the underside of the span progressively tucks in.
  const lateral=Math.max(0,Math.abs(e.x-b.x)-b.w-.77,b.lo-.77-e.z,e.z-b.hi-.77)
  const roof=e.base<b.y-.05?Math.max(.28,b.y-e.base-1.98+lateral*.61):6
  return e.base+Math.min(roof,mix(clamp(e.y-e.base,.28,5),desired,.167))
}
function clearArc(h,map){
  let a=h.from
  for(let i=1;i<=12;i++){
    const b=featherPoint(h,i/12)
    if(!line(a,b,map,.052))return false
    a=b
  }
  return true
}
export function feather(room,e,p){
  const map=room.map
  if(!p.hp||p.hide||p.flight)return
  // The second feather leads a continuous run. Changing direction after the
  // mark appears moves the player off the committed point.
  const span=(room.hard?.84:.96)+[.06,.04,0][e.contact]
  const lead=[.18,.82,.42][e.contact],from=weak(e)
  const speed=Math.max(1,Math.hypot(p.vx,p.vz)/9.4)
  for(const ahead of [lead,0]){
    const x=clamp(p.x+p.vx*ahead/speed,-map.w+.1,map.w-.1)
    const z=clamp(p.z+p.vz*ahead/speed,-map.d+.1,map.d-.1)
    const y=deck(map,x,z,p.y,.37)
    const h={type:'feather',x,y,z,from:point(from),r:2.74,life:span,span,rise:1.63,owner:e.id,
      dmg:moves.strafe.dmg}
    if(!clearArc(h,map)){
      h.rise=0
      if(!clearArc(h,map))continue
    }
    h.id=room.uid()
    room.danger.push(h)
    return
  }
}
