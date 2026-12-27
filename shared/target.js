import {weakSpot,bodyLift} from '../src/beasts/targets.js'
import {beasts,wall,aim,point,mix,diff,rayBox,EYE} from './rules.js'
import {shape,scale,rigPose} from './guardians.js'
import {wingPoints} from './flightpose.js'
import {firstLens} from './prism.js'

// Never smooth the visual anchor a second time after sampling this timeline.
// All joins and discontinuities use the newer state on the authoritative tick.
export function between(a,b,t){
  if(!a||t>=1)return b
  if(t<=0)return a
  const e={...a}
  if(b.dashMode!==undefined)e.dashMode=b.dashMode
  for(const k of ['x','y','z','vx','vz'])e[k]=mix(a[k],b[k],t)
  if(a.beat!==undefined&&b.beat!==undefined)
    for(const k of ['beat','bank','cruise'])e[k]=mix(a[k],b[k],t)
  if(a.vy!==undefined&&b.vy!==undefined)e.vy=mix(a.vy,b.vy,t)
  e.yaw=a.yaw+diff(a.yaw,b.yaw)*t
  if(a.pitch!==undefined)e.pitch=mix(a.pitch,b.pitch,t)
  if(a.phase){
    if(a.post===4){
      if(b.post===4)e.watch=mix(a.watch,b.watch,t)
      if(t>=.5){e.post=b.post;e.exposed=b.exposed;e.victim=b.victim}
    }
    if(a.phase===b.phase){
      e.progress=mix(a.progress,b.progress,t)
      if(b.beam&&t>=.5)e.beam=b.beam
      if(t>=.5&&a.action==='leap')e.landing=b.landing
    }
    else if(t<.5)e.progress=b.phase==='dead'||b.phase==='stun'?a.progress:mix(a.progress,1,t*2)
    else {
      for(const k of ['phase','action','side','reach','victim','steadfast','duration','hp','ward'])
        if(k in b)e[k]=b[k]
      e.beam=b.beam;e.landing=b.landing
      e.progress=b.progress*(2*t-1)
    }
  }
  return e
}
export function weak(e){
  const {x,y,z,r}=weakSpot(shape(e),rigPose(e)),s=Math.sin(e.yaw),c=Math.cos(e.yaw),k=scale(e)
  return {x:e.x+(x*c-z*s)*k,z:e.z+(x*s+z*c)*k,y:e.y+y*k,r:r*k}
}
function ball(o,d,x,y,z,r){
  const X=x-o.x,Y=y-o.y,Z=z-o.z
  const center=X*d.x+Y*d.y+Z*d.z
  const v=r*r+center*center-X*X-Y*Y-Z*Z
  return v<0||center<0?Infinity:Math.max(0,center-Math.sqrt(v))
}
// A rounded cylinder, including the part of each armoured joint protruding
// from the spar. Outer trailing feathers remain cosmetic.
function spar(o,d,a,b,r){
  const x=o.x-a.x,y=o.y-a.y,z=o.z-a.z
  const u=b.x-a.x,v=b.y-a.y,w=b.z-a.z
  const l=u*u+v*v+w*w
  const proj=d.x*u+d.y*v+d.z*w,along=x*u+y*v+z*w
  const A=1-proj*proj/l,B=x*d.x+y*d.y+z*d.z-along*proj/l
  const C=x*x+y*y+z*z-along*along/l-r*r
  const discriminant=B*B-A*C
  let t=Infinity
  if(A>1e-9&&discriminant>=0){
    const hit=(-B-Math.sqrt(discriminant))/A,axis=along+hit*proj
    if(hit>=0&&axis>=0&&axis<=l)t=hit
  }
  return Math.min(t,ball(o,d,a.x,a.y,a.z,r),ball(o,d,b.x,b.y,b.z,r))
}
export function target(e){
  const {x,y,z}=e,kind=shape(e),k=scale(e),{r,h}=beasts[kind]
  const lift=bodyLift(kind,e)*k
  const box={id:e.id,x,y:y+lift,z,h:h*k,r:r*k,k,weak:weak(e),kind,cos:Math.cos(e.yaw),sin:Math.sin(e.yaw)}
  if(e.kind==='hawk')box.wings=wingPoints(e)
  return box
}
export function cast(o,d,map,targets,ignore){
  const obstruction=wall(o,d,map)
  let length=Math.min(157,obstruction),id=null,critical=false
  for(const t of targets){
    if(t.id===ignore)continue
    const {x,y,z,r,h,kind,weak:w,cos:c,sin:s}=t
    const crit=ball(o,d,w.x,w.y,w.z,w.r)
    const X=o.x-x,Z=o.z-z
    const depth=kind==='hound'?.77*(t.k||1):kind==='wing'?.49*(t.k||1):kind==='hawk'?.759:r*.83
    const top=kind==='hound'?h*.86:kind==='guard'?h*.87:h*.96
    const body=rayBox({x:c*X+s*Z,y:o.y-y,z:c*Z-s*X},{x:c*d.x+s*d.z,y:d.y,z:c*d.z-s*d.x},-r,.048,-depth,r,top,depth)
    const head=ball(o,d,w.x,w.y,w.z,w.r*1.28)
    let hit=Math.min(head,body)
    if(t.wings)for(const [a,b,c] of t.wings)hit=Math.min(hit,spar(o,d,a,b,.175),spar(o,d,b,c,.119))
    if(hit<length){
      id=t.id;length=hit
      critical=crit!==Infinity&&crit<obstruction
    }
  }
  return {length,id,critical}
}
export function sight(p,enemies,map){
  return cast(point(p,EYE),aim(p.yaw,p.pitch),map,enemies.filter(m=>m.hp>0).map(target))
}

// A label over an enemy's silhouette would otherwise invite a wasted shot.
// Use the same camera ray and first solid surface as an accurate rifle shot.
export function clearLens(o,h,map,targets,hazards){
  const x=h.x-o.x,y=h.y-o.y,z=h.z-o.z,len=Math.hypot(x,y,z)
  if(len<.001)return false
  const d={x:x/len,y:y/len,z:z/len}
  const hit=cast(o,d,map,targets)
  return firstLens(hazards,o,d,hit.length)?.h===h
}
