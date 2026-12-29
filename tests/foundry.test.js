import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {maps,ground} from '../shared/maps.js'
import {EYE} from '../shared/rules.js'
import {Masonry} from '../src/scenery/craft.js'
import {foundry,foundryHorizon} from '../src/scenery/foundry.js'
import {detachRotors} from '../src/scenery/machinery.js'

const map=maps[2],{blocks}=map.district
const {shell,fine}=foundry(map),far=new Masonry()
foundryHorizon(far,map)

test('the caster keeps its industrial materials on low and uses only indexed district and skyline batches',()=>{
  const empty=new Masonry()
  for(const m of maps)if(m!==map){
    assert.equal(foundry(m),undefined)
    foundryHorizon(empty,m)
  }
  assert.equal(empty.coords.length,0)
  for(const b of [shell,fine,far]){
    const n=b.coords.length/3
    assert.ok(n>0&&n<65536)
    assert.equal(b.normals.length,n*3)
    assert.equal(b.tint.length,n*3)
    assert.equal(b.uv.length,n*4)
    assert.equal(b.triangles.length%3,0)
    assert.ok(b.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<n))
    for(const a of [b.coords,b.normals,b.tint,b.uv])assert.ok(a.every(Number.isFinite))
    for(let i=0;i<b.normals.length;i+=3){
      assert.ok(Math.abs(Math.hypot(b.normals[i],b.normals[i+1],b.normals[i+2])-1)<1e-5)
    }
  }
  const tiles=new Set()
  for(let i=2;i<shell.uv.length;i+=4)tiles.add(shell.uv[i])
  for(const tile of [25,26,27,28,29])assert.ok(tiles.has(tile),'missing tile '+tile)
  assert.ok((shell.triangles.length+far.triangles.length)/3<30000)
  assert.ok(fine.triangles.length/3<15000)
})

test('every low casting and moving spark stays on its collision footprint, including the dropped ore channel',()=>{
  for(const b of [shell,fine])for(let i=0;i<b.coords.length;i+=3){
    const x=b.coords[i],y=b.coords[i+1],z=b.coords[i+2],w=Math.abs(b.uv[i/3*4+3])
    if(y-ground(map,x,z)-.11*w>EYE+1.64)continue
    assert.ok(blocks.some(t=>Math.abs(x-t.x)+.49*w<=t.w+.12&&
      Math.abs(z-t.z)+.38*w<=t.d+.12&&y+.11*w<=t.top+.04),'outside hard cover at '+[x,y,z])
  }
})

test('skirts meet the actual ground on all four sloping edges and anvil tops can be landed on',()=>{
  const mat=new MeshBasicMaterial({side:DoubleSide})
  const mesh=shell.mesh(mat,'castings'),ray=new Raycaster()
  function probe(origin,dir,length,part){
    ray.set(origin,dir);ray.far=length
    assert.ok(ray.intersectObject(mesh,false).length,part+' gap at '+origin.toArray())
  }
  try{
    for(const t of blocks){
      for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const k of [-.79,0,.79]){
        const x=t.x+(nx+k*nz)*t.w,z=t.z+(nz+k*nx)*t.d
        probe(new Vector3(x+nx*.2,ground(map,x,z)+.035,z+nz*.2),new Vector3(-nx,0,-nz),.22,t.part)
      }
      if(t.district==='anvil')for(const k of [-.88,0,.88]){
        probe(new Vector3(t.x+t.w*k,t.top+.07,t.z+t.d*k),new Vector3(0,-1,0),.1,t.part)
      }
    }
  }finally{mesh.geometry.dispose();mat.dispose()}
})

test('the casting wheel rotates about its own hub above the route with a constant vertex buffer',()=>{
  const batch=foundry(map).shell,root=new Group(),skin=new MeshBasicMaterial()
  const t=blocks.find(q=>q.district==='furnace')
  const n=batch.triangles.length
  assert.equal(batch.rotors.length,1)
  const turn=detachRotors(batch,skin,root,null,true)
  assert.equal(root.children.length,1)
  const [wheel]=root.children,{geometry}=wheel
  try{
    assert.equal(geometry.index.count+batch.triangles.length,n)
    assert.ok(wheel.castShadow&&wheel.receiveShadow)
    assert.ok(Math.abs(wheel.position.x-t.x)<.01&&wheel.position.y>t.top)
    const source=geometry.attributes.position.array
    let r=0
    for(let i=0;i<source.length;i+=3)r=Math.max(r,Math.hypot(source[i],source[i+1]))
    assert.ok(r>3&&wheel.position.y-r>t.base+7)
    turn(0);const rest=wheel.quaternion.clone()
    turn(2);assert.ok(wheel.quaternion.angleTo(rest)>.3)
    turn(0);assert.ok(wheel.quaternion.angleTo(rest)<1e-7)
    assert.equal(source,geometry.attributes.position.array)
  }finally{geometry.dispose();skin.dispose()}
})

test('ore cranes extend the silhouettes in other districts and the throne wheel stays beyond the rim',()=>{
  const remaining=new Set([0,2,3])
  for(let i=0;i<shell.coords.length;i+=3){
    const x=shell.coords[i],y=shell.coords[i+1],z=shell.coords[i+2]
    if(y-ground(map,x,z)<7)continue
    for(const k of remaining){
      const p=map.points[k]
      if(Math.hypot(p.x-x,p.z-z)<19)remaining.delete(k)
    }
  }
  assert.equal(remaining.size,0)
  const ends=new Set()
  for(let i=0;i<far.coords.length;i+=3){
    const x=far.coords[i],z=far.coords[i+2]
    assert.ok(Math.abs(x)>map.w||z< -map.d)
    ends.add(z< -map.d?'north':x<0?'west':'east')
  }
  assert.equal(ends.size,3)
})
