import {at,PI,TAU,dice,shade,scarlet,lazuli,bronze,gold,bone,black,turquoise,ash,amber,celadon,limestone} from './craft.js'
import {canopy,standard} from './temple.js'
import {deck} from '../../shared/terrain.js'
import {hangingBell} from './bells.js'
import {waymarks,watershed} from './causeway.js'

const rope=shade(bronze,.56),indigo=[9,0xc8f3ff,1.47],plum=[2,0xb874ef],ruby=shade(scarlet,2.38)
const lava=[11,0xffffff],water=[10,0xffffff],fire=[8,0xff5517,2],lilac=[8,0xc396ff,2.06]
const both=[-1,1]

// A pair of existing solid structures carries each span. The legs continue
// above the parapets to keep cloth, walkways and counterweights clear of jumps.
function span(b,map,a,c,style){
  const dx=c.x-a.x,dz=c.z-a.z,len=Math.hypot(dx,dz)
  const co=dx/len,sn=dz/len,yaw=-Math.atan2(dz,dx)
  const arch=style==='water',iron=style==='iron'
  const sag=arch||iron?0:len*.081
  const at=(t,h=0,q=0)=>[a.x+t*dx-q*sn,base+h-4*sag*t*(1-t),a.z+t*dz+q*co]
  let base=Math.max(a.top,c.top)+.24
  for(let j=0;j<=24;j++){
    const t=j/24,[x,,z]=at(t)
    const floor=deck(map,x,z,Infinity,style==='cloth'?3.8:1.67)
    base=Math.max(base,floor+sag+6.35+(arch?4.2:iron?2.1:0))
  }
  const wood=iron?black:arch?bone:bronze
  for(const p of [a,c]){
    const rise=base-p.top
    b.drum(wood,p.x,p.top+rise*.5-.26,p.z,.92,rise+.67,8,.74)
    b.drum(lazuli,p.x,base-.53,p.z,.97,.83,8)
    b.drum(gold,p.x,base-.26,p.z,1.01,.19,8)
    b.drum(wood,p.x,base+.28,p.z,1.07,.81,8)
    b.drum(gold,p.x,base+.74,p.z,.98,.1,8)
  }
  if(style==='cloth'){
    canopy(b,at(0,.45),at(1,.45),4.31,sag*1.15,dx>0?ruby:indigo)
    canopy(b,at(0,.08,-2.8),at(1,.08,-2.8),1.08,sag*1.24,dx>0?indigo:ruby)
    for(const k of [0,1])b.strut(rope,at(k,.46,-3.52),at(k,.46,2.41),.1)
    for(let i=0;i<9;i++){
      const t=(i+.5)/9
      b.face(i%2?indigo:ruby,at(t-.05,.43,2.14),at(t+.05,.43,2.14),at(t,-.92,2.28),
        null,1,1.3,undefined,0,.57)
    }
    return
  }
  const count=Math.ceil(len/(arch?1.6:iron?2.9:.78))
  for(let j=0;j<count;j++){
    const t=(j+.5)/count,w=len/count
    if(arch){
      b.block(bone,...at(t),w+.03,1.22,2.5,yaw,.08)
      b.block(water,...at(t,.66),w+.01,.12,2.12,yaw)
      for(const s of both){
        const depth=3.91*(1-Math.sqrt(1-(2*t-1)**2))
        b.block(turquoise,...at(t,.32,1.29*s),w,.41,.23,yaw)
        b.block(gold,...at(t,.56,1.29*s),w,.1,.32,yaw)
        b.block(bone,...at(t,-.61-.5*depth,s*.81),w,depth+.21,.75,yaw)
        b.strut(gold,at(j/count,-.6-3.91*(1-Math.sqrt(1-(2*j/count-1)**2)),1.23*s),
          at((j+1)/count,-.6-3.91*(1-Math.sqrt(1-(2*(j+1)/count-1)**2)),1.23*s),.115,.115,5,false)
      }
    }else if(iron){
      b.block(black,...at(t),w+.04,.57,2.75,yaw)
      for(const s of both){
        const u=j/count,v=(j+1)/count
        b.strut(ash,at(u,1.54,s),at(v,.21,s),.178,.178,5,false)
        b.strut(bronze,at(u,.21,s),at(v,1.54,s),.14,.14,5,false)
        b.strut(gold,at(u,1.54,s),at(v,1.54,s),.17,.17,5,false)
        b.strut(fire,at(u,-.29,s),at(v,-.29,s),.083,.083,5,false)
      }
      if(j%3===1){
        const [x,y,z]=at(t)
        for(const s of both)b.strut(rope,at(t,-.32,s*.93),at(t,-1.6,s*.41),.06)
        b.drum(bronze,x,y-2,z,.63,.8,8,1.3)
        b.drum(fire,x,y-1.59,z,.84,.17,8)
        b.drum(gold,x,y-2.14,z,.77,.14,8)
      }
    }else{
      b.block(j%2?bronze:rope,...at(t),w*.961,.18,2.37,yaw,.029)
      for(const s of both){
        b.strut(rope,at(j/count,1.05,s*1.12),at((j+1)/count,1.05,s*1.12),.073,.073,5,false)
        b.strut(rope,at(j/count,-.14,s),at((j+1)/count,-.14,s),.079,.079,5,false)
        if(j%2===0)b.strut(gold,at(t,-.18,s),at(t,1.18,s*1.12),.063,.059,5,false)
      }
    }
  }
}

function spire(b,t,index,j){
  const {x,z,w,d,top:h}=t,k=Math.min(w,d)
  const stone=[limestone,bone,ash,black][index],trim=[lazuli,turquoise,bronze,lazuli][index]
  const energy=[amber,celadon,fire,lilac][index]
  const short=t.h<4.9
  if(index===2){
    for(const s of (k>2?both:[0])){
      const u=x+s*w*.43,v=z+.17*d*s,h2=2.1+(s+1)*1.41+(j%3)*.52,r=k*.44
      b.drum(black,u,h+h2*.49,v,r,h2,8,.76)
      for(const [f,c] of [[.2,bronze],[.7,gold],[.92,fire],[1,bronze]])b.drum(c,u,h+h2*f,v,r*(1-.21*f),.22,8)
      b.drum(lava,u,h+h2+.11,v,r*.64,.06,8)
    }
    return
  }
  const balcony=k*.93,raise=short?Math.max(2.06,5.63-t.h):k*1.2
  const lip=t.h<5.2?.04:.44
  b.block(stone,x,h+.16,z,2*w+lip,.39,2*d+lip,0,.19)
  b.block(gold,x,h+.37,z,2*w+lip+.09,.09,2*d+lip+.09,0,.23)
  if(j%3===0||short){
    for(const s of both)for(const v of both){
      const u=x+s*w*.78,r=z+v*d*.78
      b.drum(stone,u,h+.39+raise*.5,r,.192,raise,7,.85)
      b.drum(gold,u,h+raise+.31,r,.24,.23,7)
    }
    b.block(trim,x,h+raise+.6,z,2*w+.38,.51,2*d+.38,0,.16,.93)
    b.block(gold,x,h+raise+.91,z,2*w+.27,.15,2*d+.27,0,.12)
    b.drum(energy,x,h+raise+.05,z,.25,.82,8,.68)
    if(short)for(const s of both)standard(b,x+s*w*.72,h+raise+.46,z+d+.25,.71,1.94,0,index===1?indigo:ruby,2)
  }
  const y=h+(j%3===0||short?raise+.98:.41)
  if(j%3!==2||short){
    b.profile(trim,x,y,z,[[0,balcony],[.28,balcony*1.03],[k*.55,balcony*.96],[k*.81,k*.7],[k*1.08,k*.23],[k*1.23,.08]],12)
    b.drum(gold,x,y+.29,z,balcony*1.06,.14,12)
    b.drum(gold,x,y+k*1.29,z,.18,.87,8,.05)
  }
}

// Each route has a different skyline and an unmistakable central silhouette.
export function districts(b,map){
  const {blocks,index}=map,random=dice(125+index)
  const supports=blocks.filter(p=>p.type==='ruin'||p.type==='pier'||p.type==='monolith')
  const near=([u,v])=>{
    v+=v<map.pass.slice?-map.pass.half:map.pass.half
    return supports.reduce((a,t)=>Math.hypot(t.x-u,t.z-v)<Math.hypot(a.x-u,a.z-v)?t:a)
  }
  // The three new precincts retired the old span anchors at site one.
  // Do not retarget those spans to the next closest pillar across a launch.
  const links=[
    [[[-13,49],[-18,27],'cloth'],[[-39,42],[-18,27],'cloth'],[[13,43],[27,34],'bridge'],
      [[27,34],[39,5],'bridge'],[[-24,-14],[-10,4],'cloth']],
    [[[-10,-12],[12,-12],'water'],[[-10,-12],[-17,-20],'water'],[[42,30],[20,20],'water'],
      [[-42,22],[-14,29],'cloth']],
    [[[26,52],[42,57],'iron'],
      [[-31,18],[-10,30],'iron'],[[12,-1],[42,6],'iron'],[[11,-53],[42,-46],'iron']],
    [[[-44,24],[-9,31],'cloth'],[[19,6],[44,32],'bridge'],[[-18,-16],[-44,-29],'cloth']]
  ][index]
  const used=new Set()
  for(const t of map.pass.routes){
    const style=[['cloth','bridge'],['water','water'],['iron','iron'],['bridge','cloth']][index][t.high?0:1]
    span(b,map,t.gate[0],t.gate[1],style)
    waymarks(b,map,t)
    watershed(b,map,t)
  }
  for(const t of map.trails){
    const style=[['cloth','bridge'],['water','cloth'],['iron','iron'],['bridge','cloth']][index][t.high?0:1]
    span(b,map,t.gate[0],t.gate[1],style)
    hangingBell(b,t,index)
  }
  for(const [u,v,style] of links){
    const a=near(u),c=near(v)
    if(a===c)continue
    span(b,map,a,c,style)
    used.add(a);used.add(c)
  }
  for(const [j,t] of blocks.entries()){
    if(t.type==='ruin'&&!used.has(t))spire(b,t,index,j)
    if(t.type!=='monolith')continue
    const {x,z,w,top:h}=t
    const beam=[amber,celadon,fire,lilac][index]
    const r=w*1.32
    const y=h+.46
    for(let j=0;j<8;j++){
      const a=j*PI/4
      b.arc(j%2?gold:lazuli,x,y,z,r,r+.63,.84,a+.047,a+.742,10)
      b.arc(beam,x,y,z,r-.24,r-.09,.76,a+.081,a+.697,8)
      b.strut(gold,at(x,y,z,r+.37,a),at(x,y,z,r+1.4+random()*.95,a),.24,.029,5)
    }
    if(index===3){
      for(const s of both){
        const q=x+s*7.4
        b.strut(gold,[x,h-1,z],[q,h+2,z],.21,.14)
        standard(b,q,h+2,z,2.27,9.67,0,plum,1)
      }
    }
  }
}
