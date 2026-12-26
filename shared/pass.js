// Insert a second watershed between the ridge and the final arena.
// Translate the two older halves rigidly so neither vaults nor wind jumps
// change shape. The new ground is part of the same metre-resolution field.
import {ground} from './terrain.js'

const passes=[
  [-37,36, 1,26,21,'鸣沙断层','金帆岗','流沙沟'],
  [-47,40,-1,28,25,'双瀑海湾','云瀑崖','镜湖滩'],
  [-50,38,-1,24,23,'沉炉裂口','铁砧脊','冷灰道'],
  [-52,43, 1,31,21,'长夜天堑','月冠岭','星屑溪']
]
const bound=(value,lo,hi)=>Math.min(hi,Math.max(lo,value))
const grade=.397,seam=.412
export const noticeTime=hard=>hard?1.85:2.38
export const watchRange=83,firstShotRange=32
export function passRoad(m,p){
  const a=m.pass
  if(!a||p.z>a.entry+4||p.z<a.exit-6)return
  for(const road of a.routes){
    for(let i=1;i<road.path.length;i++){
      const [x,z]=road.path[i-1],[u,v]=road.path[i]
      const t=bound(((p.x-x)*(u-x)+(p.z-z)*(v-z))/((u-x)**2+(v-z)**2),0,1)
      if(Math.hypot(p.x-x-(u-x)*t,p.z-z-(v-z)*t)<7.35)return road
    }
  }
}
export function stretch(m){
  const {index,w,d,terrain:before,blocks,spawns,points,bridge}=m
  const [slice,half,side,up,down,name,high,low]=passes[index]
  const size=2*half,cols=2*w+1,entry=slice+half,exit=slice-half
  const offset=z=>z+(z<slice?-half:half)
  const table=new Float32Array((2*d+size+1)*cols)
  const first=(slice+d)*cols,last=first+cols*size
  table.set(before.subarray(0,first+cols));table.set(before.subarray(first),last)
  // The ends agree exactly with existing terrain. Profile a flat crown at
  // each road, then slope the bank toward the lower route.
  const at=(x,i)=>last-i*cols+x+w
  const bend=t=>Math.sin(t*Math.PI*2)*[5,-7,4,-6][index]
  for(let i=1;i<size;i++){
    const lip=Math.min(i,size-i),z=entry-i,tilt=bend(i/size)
    for(let x=-w;x<=w;x++){
      const id=at(x,i),a=table[at(x,0)],u=x*side
      const ridge=up+tilt,gully=-down+tilt*.53
      const reach=half*grade-1.33
      const h=bound((u-gully-2)/(ridge-gully-4),0,1)
      const crown=a+(reach+Math.min(a-.42,reach))*h-Math.min(a-.42,reach)
      const shoulder=Math.max(0,u-ridge-4,-u+gully-4)
      const desired=crown+shoulder*(u>0?-.145:.24)+.67*Math.sin(x*.25+z*.28)
      const limit=Math.max(0,lip-2)*grade
      table[id]=bound(desired,Math.max(.31,a-limit),a+limit)
    }
  }
  // Slope ceiling is shared with earthRay. Clamp each sample to the
  // intersection of the two unchanged ends and the neighbouring samples.
  for(let pass=0;pass<2;pass++){
    for(let i=1;i<size;i++)for(let x=-w;x<=w;x++){
      const k=at(x,i)
      table[k]=Math.min(table[k],table[k+cols]+seam,x===-w?Infinity:table[k-1]+seam)
    }
    for(let i=size-1;i>0;i--)for(let x=w;x>=-w;x--){
      const k=at(x,i)
      table[k]=Math.min(table[k],table[k-cols]+seam,x===w?Infinity:table[k+1]+seam)
    }
  }
  m.d+=half;m.terrain=table
  const pass=m.pass={slice,half,entry,exit,size,side,name}
  for(const p of [...blocks,...points,...spawns,...m.pads])p.z=offset(p.z)
  bridge.lo+=half;bridge.hi+=half
  // A broad lookout on the shoulder is useful even before the pass is
  // open. Max of two slope-bounded surfaces preserves the ray-march bound.
  const lookout=points[3],rise=[2.36,3.06,4.55,5.08][index]
  for(let z=-m.d;z<=m.d;z++)for(let x=-w;x<=w;x++){
    const d=Math.sqrt((x-lookout.x)**2+(z-lookout.z)**2+7.84)-2.8
    const k=(z+m.d)*cols+x+w
    const cap=lookout.y+rise-grade*d
    const corner=Math.max(0,1.22-Math.abs(table[k]-cap))
    const under=Math.max(0,Math.abs(x-bridge.x)-bridge.w-.84,bridge.lo+bridge.bank-z,z-bridge.hi+bridge.bank)
    table[k]=Math.min(bridge.y-5.81+.4*under,Math.max(table[k],cap)+corner*corner/4.88)
  }
  for(const b of blocks)if(b.type!=='abutment'){
    if(b.type==='pier'&&Math.hypot(b.x-lookout.x,b.z-lookout.z)<14)b.lookout=true
    b.base=ground(m,b.x,b.z)
    b.top=b.base+b.h
  }
  for(const p of [...points,...spawns,...m.pads])p.y=ground(m,p.x,p.z)
  for(const t of m.trails){
    t.z+=half;t.bell.z+=half
    for(const p of t.path)p[1]+=half
    if(!index){
      const end=t.high?-11.72:-18
      t.path.at(-1)[1]=end
      t.path.at(-2)[1]=end
    }
  }
  const lane=(high,name)=>{
    const at=t=>side*(high?up+bend(t):-down+bend(t)*.53)
    const path=[[points[3].x,points[3].z]]
    // Approach the old piers from their open corners. Waypoints are
    // metre-space art direction, never a movement or targeting constraint.
    const [lead,tail]=[
      [[[],[[6.4,-85.75]]],[[],[[-4.4,-85.75]]]],
      [[[],[[-15.2,-101]]],[[[17.4,-2.3]],[[12.92,-87.3],[9.2,-101]]]],
      [[[[-16.35,-7.3]],[[-8.2,-106]]],[[],[[9.4,-101.75]]]],
      [[[],[[12.2,-114]]],[[[-5.35,-8.7]],[[-5.42,-109.75]]]]
    ][index][high?0:1]
    path.push(...lead)
    for(let k=1;k<=7;k++)path.push([at(k/8),entry-k*size/8])
    path.push(...tail)
    path.push([points[4].x,points[4].z])
    const x=at(.5),z=slice
    return {name,high,path,x,z,y:ground(m,x,z)}
  }
  pass.routes=[lane(true,high),lane(false,low)]
  // Two rider-height roads make a loop around the exposed axis. Coordinate
  // offsets below are in the direction of the cliff, not world east.
  function lodge(u,t,w,d,h,type='rock'){
    const x=u*side,z=entry-t*size,base=ground(m,x,z)
    const q={x,z,w,d,h,base,top:base+h,type,flank:true,pass:true}
    blocks.push(q)
    return q
  }
  for(const r of pass.routes){
    const n=r.high?1:-1
    const [px,pz]=[
      [[12,-10],[-13,-11]],[[-10,-15],[20,-16]],
      [[-18,-16],[6,-19]],[[13,-14],[-9,-19]]
    ][index][r.high?0:1]
    r.mast=lodge(px*side,(entry-pz)/size,.84,.84,Math.max(8.4,lookout.y+6.6-ground(m,px,pz)),'pier')
    const x=t=>r.high?up+bend(t):-down+bend(t)*.53
    const t=r.high?.375:.625
    r.gate=[-1,1].map(dir=>lodge(x(t)+dir*6.2,t,1.28,1.28,r.high?8.8:11.2,'pier'))
    const i=r.high?.625:.25
    lodge(x(i)+n*8.7,i,2.62,4.15,r.high?5.5:12.3,r.high&&index!==1?'ruin':'rock')
    if(!r.high)for(const y of [.33,.78])lodge(x(y)+7.65,y,1.8,2.68,y<.5?6.2:5.4,'ruin')
    lodge(x(t)+n*18.3,t,3.6,6.7,r.high?11.3:16.21)
    lodge((w-8.55)*n,.5-n*.184,5.6,7.32,16.72)
    lodge((w-15)*n,.5+n*.246,3.97,5.37,13.42,index===0?'rock':'ruin')
  }
  lodge([.5,0,-2,.5][index],.475,3.78,5.43,[15,18.6,13.4,21.5][index],index===0?'rock':'monolith')
  lodge(-3.7,.234,1.28,2.01,4.63,'ruin')
  lodge(6.7,.749,1.4,1.63,8.5,'pier')
  if(index===3)lodge(28,.81,1.63,1.63,10.3,'pier')
  for(let t of [.22,.47,.72])for(let j=-3;j<=3;j++){
    const x=j*18+3*Math.sin(j*4+t),z=entry-size*t
    if(blocks.every(q=>Math.abs(x-q.x)>q.w+2.6||Math.abs(z-q.z)>q.d+2.6))
      spawns.push({x,z,y:ground(m,x,z)})
  }
  for(const y of table)if(y>m.peak)m.peak=y
  return m
}
