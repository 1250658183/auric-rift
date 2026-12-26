// Height field in metres. The ground mesh and CPU movement use exactly the
// same grid and diagonal. No camera-only hills or invisible stairs.
const limit=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
function ease(x){x=limit(x);return x*x*(3-2*x)}
function profile(path,u){
  for(let i=1;i<path.length;i++){
    const [end,h]=path[i]
    if(u<=end){
      const [a,b]=path[i-1]
      return b+(h-b)*ease((u-a)/(end-a))
    }
  }
  return path.at(-1)[1]
}
export function ground(map,x,z){
  const field=map.terrain
  if(!field)return 0
  const width=map.w*2+1
  const u=limit(map.w+x,0,2*map.w-.000001),v=limit(map.d+z,0,2*map.d-.000001)
  const col=Math.floor(u),row=Math.floor(v),i=row*width+col,a=u-col,b=v-row
  if(a+b<=1)return field[i]*(1-a-b)+field[i+1]*a+field[i+width]*b
  return field[i+width+1]*(a+b-1)+field[i+width]*(1-a)+field[i+1]*(1-b)
}
// Pass the actor's foot height to select one of two navigable layers.
// Ground remains the continuous surface underneath the centre of the span.
export function onBridge(map,x,z,y,r=0){
  const b=map.bridge
  return !!b&&y>=b.y-.045&&Math.abs(x-b.x)<=b.w+r&&z>=b.lo-r&&z<=b.hi+r
}
// Clip a shockwave chord to the rectangular upper surface, even when both
// endpoints of a long chord lie outside opposite sides of the bridge.
export function acrossDeck(b,x,z,X,Z,h=0){
  if(!b||Math.min(z,Z)>b.hi||Math.max(z,Z)<b.lo||Math.min(x,X)>b.x+b.w||Math.max(x,X)<b.x-b.w)return
  const dx=X-x,dz=Z-z
  let l=0,r=1
  if(dx){
    const a=(b.x-b.w-x)/dx,c=(b.x+b.w-x)/dx
    l=Math.max(l,Math.min(a,c));r=Math.min(r,Math.max(a,c))
  }
  if(dz){
    const a=(b.lo-z)/dz,c=(b.hi-z)/dz
    l=Math.max(l,Math.min(a,c));r=Math.min(r,Math.max(a,c))
  }
  if(r-l<1e-6)return
  const end=t=>({x:x+t*dx,y:b.y+h,z:z+t*dz})
  return [end(l),end(r)]
}
export function deck(map,x,z,y,r=0){
  return onBridge(map,x,z,y,r)?map.bridge.y:ground(map,x,z)
}
export function generateTerrain(map,path){
  const {w,d,index,blocks}=map,cols=w*2+1
  const h=new Float32Array(cols*(d*2+1))
  for(let row=0;row<=2*d;row++){
    const u=1-row/(2*d),main=profile(path,u)
    const fade=ease((u-.125)/.14)*ease((.81-u)/.156)
    const v=row-d
    for(let col=0;col<cols;col++){
      const x=col-w
      // Off-centre terraces, spine and flanking paths. A flat first slope
      // anchors the starting landmark, a wide plateau hosts each guardian.
      const split=Math.sin(.047*v+index*1.76)
      const lateral=map.cross*split*Math.sin(.052*x)+.83*Math.sin(.103*x+.064*v)
      const side=Math.sign(x)
      const shore=w-Math.abs(x)
      const bend=side*index+.074*v+.8*side
      const lip=10+4.3*Math.cos(bend)+1.2*Math.sin(.25*v)
      const outside=ease((lip-shore)/lip)*(2.5+2.35*Math.sin(bend*1.57))
      const fold=ease((Math.abs(x)-w*.43)/(w*.53))
      const ridges=fold*(1.4*Math.cos(.14*x-.102*v)+.67*Math.sin(.24*v+.21*x))
      const basin=ease((u-.04)/.12)*ease((.96-u)/.15)
      h[row*cols+col]=Math.max(0,main+fade*(lateral+ridges)+basin*outside)
    }
  }
  map.terrain=h
  // Fit the masonry rather than levelling whole regions of the landscape.
  for(const b of blocks){
    b.base=ground(map,b.x,b.z)
    for(let z=Math.floor(b.z-b.d-4);z<=Math.ceil(b.z+b.d+4);z++)
    for(let x=Math.floor(b.x-b.w-4);x<=Math.ceil(b.x+b.w+4);x++){
      if(z<-d||z>d||x<-w||x>w)continue
      const k=(z+d)*cols+x+w
      const out=Math.max(0,Math.abs(x-b.x)-b.w-.75,Math.abs(z-b.z)-b.d-.75)
      h[k]+=(b.base-h[k])*(1-ease(out/3.35))
    }
  }
  // Shape a pair of walk-on approaches and keep a continuous valley below
  // the open part of the deck. No automatic launch or teleporter is needed.
  const bridge=map.bridge
  if(bridge){
    const {x:cx,w:half,lo,hi,y,bank}=bridge
    for(let z=-d;z<=d;z++)for(let x=-w;x<=w;x++){
      const k=(z+d)*cols+x+w,side=Math.abs(x-cx)-half
      const end=Math.min(Math.abs(z-lo),Math.abs(z-hi))
      const apron=Math.max(0,side-1.14,end-1.14)
      const below=Math.max(0,side-.84,lo+bank-z,z-hi+bank)
      h[k]=Math.min(y-5.81+.4*below,Math.max(y-.405*apron,h[k]))
      const groove=Math.max(side,end)
      if(groove<1.15)h[k]=y
    }
    map.terrain=h
  }
  // Bound the gradient at changes between a terrace and the open ridge.
  for(let pass=0;pass<3;pass++){
    for(let i=0;i<h.length;i++){
      if(i>=cols)h[i]=Math.min(h[i],h[i-cols]+.412)
      if(i%cols)h[i]=Math.min(h[i],h[i-1]+.412)
    }
    for(let i=h.length-1;i>=0;i--){
      if(i+cols<h.length)h[i]=Math.min(h[i],h[i+cols]+.412)
      if((i+1)%cols)h[i]=Math.min(h[i],h[i+1]+.412)
    }
  }
  for(const b of blocks){
    b.base=ground(map,b.x,b.z)
    b.top=b.base+b.h
  }
  map.peak=Math.max(...h)
  for(const p of map.points)p.y=ground(map,p.x,p.z)
  return map
}
// Conservative ray marching against a slope-limited field. Binary refinement
// is needed only on a ground hit. Most checks never enter the inner loop.
export function earthRay(o,d,map,max=240){
  if(!map.terrain)return d.y<0?-o.y/d.y:Infinity
  let end=Math.min(max,240)
  if(d.y>=0&&o.y>map.peak||d.y<0&&o.y+d.y*end>map.peak)return Infinity
  if(d.y>0)end=Math.min(end,(map.peak-o.y)/d.y)
  if(d.x)end=Math.min(end,((d.x>0?map.w:-map.w)-o.x)/d.x)
  if(d.z)end=Math.min(end,((d.z>0?map.d:-map.d)-o.z)/d.z)
  const bound=Math.max(.01,.598*Math.hypot(d.x,d.z)-d.y)
  let t=0,prev=0
  const gap=t=>o.y+t*d.y-ground(map,o.x+d.x*t,o.z+d.z*t)
  while(t<=end){
    const height=gap(t)
    if(height<.001){
      for(let j=0;j<5;j++){const m=(prev+t)*.5;if(gap(m)<.001)t=m;else prev=m}
      return t
    }
    prev=t
    if(t===end)break
    t=Math.min(end,t+Math.max(.23,height/bound))
  }
  return Infinity
}
