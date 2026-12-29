import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {arcPoint,EYE} from '../shared/rules.js'
import {Masonry} from '../src/scenery/craft.js'
import {bazaar,marketCover} from '../src/scenery/bazaar.js'

const m=maps[0],{blocks,doors,gate}=m.bazaar
const {shell,fine}=bazaar(m)
const cover=new Masonry()
for(const t of blocks)marketCover(cover,t)
const batches=[cover,shell,fine]

test('market detail batches share the scenery format and leave the other regions unchanged',()=>{
  for(const map of maps.slice(1))assert.equal(bazaar(map),undefined)
  const tiles=new Set()
  for(const b of batches){
    const n=b.coords.length/3
    assert.equal(b.uv.length,4*n)
    for(const attr of [b.normals,b.tint,b.coords,b.uv])assert.ok(attr.every(Number.isFinite))
    assert.ok(b.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<n))
    for(let i=2;i<b.uv.length;i+=4)tiles.add(b.uv[i])
  }
  for(let tile=14;tile<=19;tile++)assert.ok(tiles.has(tile))
  const basic=new Set()
  for(let i=2;i<shell.uv.length;i+=4)basic.add(shell.uv[i])
  for(const tile of [8,14,15,16,17,18,19])assert.ok(basic.has(tile),'low quality needs tile '+tile)
  // Main silhouettes survive the low preset. Fine surfaces can be culled
  // as a single batch, with no separately lit mesh for every jar or lamp.
  assert.ok(shell.triangles.length/3<38000)
  assert.ok(fine.triangles.length/3<23000)
  assert.ok(cover.triangles.length/3<26000)
})

test('low decorations cannot enter a walkable aisle and the counters match their collision tops',()=>{
  for(const b of batches)for(let i=0;i<b.coords.length;i+=3){
    const x=b.coords[i],y=b.coords[i+1],z=b.coords[i+2],weight=Math.abs(b.uv[4*i/3+3])
    if(y-.11*weight-ground(m,x,z)>EYE+1.64)continue
    const solid=blocks.some(t=>Math.abs(x-t.x)+.49*weight<=t.w+.12&&
      Math.abs(z-t.z)+.38*weight<=t.d+.12&&y<=t.top+.04)
    assert.ok(solid,'outside the real cover at '+[x,y,z])
  }
  for(const t of blocks){
    const b=new Masonry()
    marketCover(b,t)
    let peak=-Infinity
    for(let i=1;i<b.coords.length;i+=3)peak=Math.max(peak,b.coords[i])
    assert.ok(Math.abs(peak-t.top)<.04,t.part+' top '+peak+' vs '+t.top)
  }
})

test('gate and shop openings leave full-height firing and jumping lanes in both quality presets',()=>{
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  const meshes=batches.map(b=>b.mesh(material,'west'))
  const [a,c]=gate
  const lanes=[
    ...Object.entries(doors).map(([name,t])=>[name,t,name==='side']),
    ['gate',{x:(a.x+c.x)/2,z:a.z,width:Math.abs(c.x-a.x)-a.w-c.w},false]
  ]
  try{
    for(const [name,{x,z,width},side] of lanes){
      for(const u of [-.43,-.23,0,.23,.43])for(const y of [.35,EYE,EYE+1.55]){
        const i=x+(side?0:u*width),j=z+(side?u*width:0)
        const p=new T.Vector3(i,ground(m,i,j)+y,j)
        const direction=new T.Vector3(+side,0,+!side)
        const ray=new T.Raycaster(p.addScaledVector(direction,-1.54),direction,0,3.08)
        assert.equal(ray.intersectObjects(meshes,false).length,0,name+' blocked at '+[u,y])
      }
    }
  }finally{
    for(const o of meshes)o.geometry.dispose()
    material.dispose()
  }
})

test('the wind route clears the architecture and animated fabric at quarter-tick intervals',()=>{
  const [a,c]=m.pads,arc=[]
  assert.equal(a.ticks,c.ticks) // The two directions share the same parabola.
  for(let i=0;i<=4*a.ticks;i++)arc.push(arcPoint(a,c,i/(4*a.ticks)))
  for(const {coords:v,triangles:idx,uv} of batches){
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2]
      const sway=Math.max(Math.abs(uv[a*4+3]),Math.abs(uv[b*4+3]),Math.abs(uv[c*4+3]))
      const top=Math.max(v[a*3+1],v[b*3+1],v[c*3+1])+.11*sway
      const x0=Math.min(v[a*3],v[b*3],v[c*3])-.49*sway,x1=Math.max(v[a*3],v[b*3],v[c*3])+.49*sway
      const z0=Math.min(v[a*3+2],v[b*3+2],v[c*3+2])-.38*sway,z1=Math.max(v[a*3+2],v[b*3+2],v[c*3+2])+.38*sway
      for(const p of arc){
        if(p.y+EYE>top+.82)continue
        const dx=Math.max(x0-p.x,0,p.x-x1),dz=Math.max(z0-p.z,0,p.z-z1)
        assert.ok(dx*dx+dz*dz>3.25**2,'wind path blocked near '+[p.x,p.y,p.z])
      }
    }
  }
})
