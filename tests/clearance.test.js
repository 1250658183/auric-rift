import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {arcPoint,EYE} from '../shared/rules.js'
import {Masonry,dice} from '../src/scenery/craft.js'
import {skyline} from '../src/scenery/skyline.js'
import {landmarks} from '../src/scenery/wonders.js'
import {cover,northernGate} from '../src/scenery/temple.js'
import {districts} from '../src/scenery/districts.js'
import {crossing} from '../src/scenery/crossing.js'
import {greenery} from '../src/scenery/oasis.js'

// Real indexed scenery and the maximum vertex displacement from materials.js.
// Rasterize the upper bound of each triangle into a one metre occupancy grid.
// Include decorative spans above the walkable floor and underneath the arc.
function heights(m){
  const {index}=m
  const fixed=new Masonry(),slope=new Masonry(),far=new Masonry(),plants=new Masonry()
  skyline(far,slope,index,m,dice(7217+index))
  landmarks(new T.Group(),slope,index,m,{skin:null})
  northernGate(slope,index,m)
  cover(fixed,index,m);districts(fixed,m);crossing(fixed,m)
  greenery(plants,new Masonry(),index,m,dice(315+index))
  const w=m.w*2+1,field=new Float32Array(w*(2*m.d+1))
  const cell=(x,z)=>x+m.w+w*(z+m.d)
  for(const batch of [fixed,slope,plants,far]){
    const {coords:c,triangles:t,uv}=batch
    if(batch===slope||batch===plants){
      for(let j=0;j<c.length;j+=3)c[j+1]+=ground(m,c[j],c[j+2])
    }
    for(let j=0;j<t.length;j+=3){
      const a=t[j]*3,b=t[j+1]*3,d=t[j+2]*3
      const wind=Math.max(Math.abs(uv[t[j]*4+3]),Math.abs(uv[t[j+1]*4+3]),Math.abs(uv[t[j+2]*4+3]))
      const top=Math.max(c[a+1],c[b+1],c[d+1])+.11*wind
      const x0=Math.max(-m.w,Math.round(Math.min(c[a],c[b],c[d])-.49*wind))
      const x1=Math.min(m.w,Math.round(Math.max(c[a],c[b],c[d])+.49*wind))
      const z0=Math.max(-m.d,Math.round(Math.min(c[a+2],c[b+2],c[d+2])-.38*wind))
      const z1=Math.min(m.d,Math.round(Math.max(c[a+2],c[b+2],c[d+2])+.38*wind))
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const k=cell(x,z)
        if(field[k]<top)field[k]=top
      }
    }
  }
  return ({x,z},r)=>{
    let peak=0
    for(let j=Math.floor(z-r);j<=Math.ceil(z+r);j++)for(let i=Math.floor(x-r);i<=Math.ceil(x+r);i++){
      if((x-i)**2+(z-j)**2<(r+Math.SQRT1_2)**2)peak=Math.max(peak,field[cell(i,j)])
    }
    return peak
  }
}

for(const m of maps)test(m.name+' keeps the air route above the scenery and animated foliage',()=>{
  const [p,q]=m.pads,top=heights(m)
  for(let i=0;i<=p.ticks*2;i++){
    const sample=arcPoint(p,q,i/(2*p.ticks))
    const gap=sample.y+EYE-top(sample,2.45)
    assert.ok(gap>.82,'insufficient headroom at '+i/2+' steps: '+gap)
  }
})
