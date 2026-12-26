import {clamp,dist,free,xyz} from '../shared/rules.js'
import {onBridge} from '../shared/terrain.js'

// All navigation rays are horizontal at floor height. Use the same expanded
// rectangles as slide(), with a millimetre tolerance for actors touching a face.
function clear(a,b,map,r){
  const dx=1/(b.x-a.x||1e-12),dz=1/(b.z-a.z||1e-12)
  const loX=Math.min(a.x,b.x)-r,hiX=Math.max(a.x,b.x)+r,loZ=Math.min(a.z,b.z)-r,hiZ=Math.max(a.z,b.z)+r
  for(const block of map.blocks){
    if(block.x+block.w<loX||block.x-block.w>hiX||block.z+block.d<loZ||block.z-block.d>hiZ)continue
    const x=block.x-a.x,z=block.z-a.z,w=block.w+r,d=block.d+r
    const x1=(x-w)*dx,x2=(x+w)*dx,z1=(z-d)*dz,z2=(z+d)*dz
    if(Math.max(0,Math.min(x1,x2),Math.min(z1,z2))<=Math.min(1,Math.max(x1,x2),Math.max(z1,z2)))return false
  }
  return true
}

// A player can hug a pillar more tightly than a monster can. Trace to the
// closest accessible point on the player's side, not into expanded cover.
function approach(p,map,r){
  const pad=r+.025
  const x=clamp(p.x,-map.w+pad,map.w-pad),z=clamp(p.z,-map.d+pad,map.d-pad)
  if(free(x,z,r,map))return x===p.x&&z===p.z?p:xyz(x,0,z)
  let best=null,distance=Infinity
  function consider(u,v){
    const d=(u-x)**2+(v-z)**2
    if(d<distance&&free(u,v,r,map)){
      distance=d;best=xyz(u,0,v)
    }
  }
  for(const b of map.blocks){
    if(Math.abs(b.x-x)>b.w+pad||Math.abs(b.z-z)>b.d+pad)continue
    for(const sign of [-1,1]){
      consider(b.x+sign*(b.w+pad),z)
      consider(x,b.z+sign*(b.d+pad))
    }
  }
  return best||p
}

// Visibility graph per body size. Avoid making every monster search an entire
// grid per tick. Obstacle corners form waypoints, smoothed by line-of-sight.
const graphs=new WeakMap()
function graph(map,r){
  if(!graphs.has(map))graphs.set(map,new Map())
  const cache=graphs.get(map)
  if(cache.has(r))return cache.get(r)
  const nodes=[]
  for(const b of map.blocks)for(const sx of [-1,1])for(const sz of [-1,1]){
    const pos=xyz(b.x+(b.w+r+.14)*sx,.22,b.z+(b.d+r+.14)*sz)
    if(free(pos.x,pos.z,r,map))nodes.push(pos)
  }
  const cost=nodes.map((a,i)=>Float64Array.from(nodes,(b,j)=>i===j?0:clear(a,b,map,r)?dist(a,b):Infinity))
  for(let k=0;k<nodes.length;k++)for(let i=0;i<nodes.length;i++){
    if(cost[i][k]===Infinity)continue
    const row=cost[i],via=cost[k],costK=row[k]
    for(let j=0;j<nodes.length;j++){
      const v=costK+via[j]
      if(v<row[j])row[j]=v
    }
  }
  const g={nodes,cost}
  cache.set(r,g);return g
}

// Cache all common body sizes during startup, before a player can join.
export function warmNavigation(map,radii){
  for(const r of new Set(radii))graph(map,r)
}
export function waypoint(a,b,map,r){
  const span=map.bridge
  if(span){
    const high=onBridge(map,a.x,a.z,a.base??a.y,r+.08)
    const seeking=onBridge(map,b.x,b.z,b.base??b.y,.37)
    if(high&&seeking)return xyz(clamp(b.x,span.x-span.w+.35,span.x+span.w-.35),span.y,b.z)
    if(high){
      // Step off the open side if the quarry retreats into the underpass.
      if(b.z>span.lo&&b.z<span.hi&&Math.abs(b.x-span.x)<span.w+r){
        const dx=b.x<span.x?-1:1
        return xyz(span.x+dx*(span.w+r+.9),span.y,b.z)
      }
      return b
    }
    if(seeking){
      const start=xyz(span.x,span.y,span.lo-r-.19),end=xyz(span.x,span.y,span.hi+r+.19)
      const entry=dist(a,start)+dist(start,b)<dist(a,end)+dist(end,b)?start:end
      if(dist(a,entry)<.62)return xyz(span.x,span.y,(span.lo+span.hi)/2)
      b=entry
    }
  }
  const dst=approach(b,map,r)
  if(clear(a,dst,map,r-.001))return dst
  const {nodes,cost}=graph(map,r)
  const end=nodes.map(v=>clear(v,dst,map,r-.001)?dist(v,dst):Infinity)
  const finish=[]
  for(let j=0;j<end.length;j++)if(end[j]<Infinity)finish.push(j)
  let value=Infinity,best=dst
  for(let i=0;i<nodes.length;i++){
    const v=nodes[i],initial=dist(a,v)
    if(initial<.075||initial+dist(v,dst)>value||!clear(a,v,map,r-.001))continue
    if(end[i]!==Infinity){best=v;value=initial+end[i];continue}
    let rest=Infinity
    for(const j of finish)rest=Math.min(rest,cost[i][j]+end[j])
    // A player can stand on top of a low wall. Walk up to its perimeter.
    if(rest===Infinity)rest=dist(v,dst)*1.16
    const len=initial+rest
    if(len<value){best=v;value=len}
  }
  return best
}
