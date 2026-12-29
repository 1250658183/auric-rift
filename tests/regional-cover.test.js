import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {Masonry} from '../src/scenery/craft.js'
import {regionalCover} from '../src/scenery/regional-cover.js'
import {cover} from '../src/scenery/temple.js'

const near=(a,b)=>Math.abs(a-b)<1e-5

test('regional masonry leaves the souk, the three district plans, trails, rocks and bridge supports to their own renderers',()=>{
  const batch=new Masonry()
  for(const {blocks,index} of maps)for(const q of blocks){
    if(index&&!q.district&&!q.flank&&!['rock','palm','abutment'].includes(q.type))continue
    assert.equal(regionalCover(batch,index,q),false)
  }
  assert.equal(batch.coords.length,0)
})

for(const map of maps.slice(1)){
  const {index,blocks,name}=map
  test(name+' dresses the approach, the central landmark and the final square within the static batch budget',()=>{
    const b=new Masonry(),used=blocks.filter(q=>regionalCover(b,index,q))
    assert.ok(blocks.slice(0,4).every(q=>used.includes(q)))
    assert.ok(used.some(q=>q.type==='monolith'))
    assert.ok(used.some(q=>q.h<1.6&&q.z>map.points[0].z-7))
    assert.ok(used.some(q=>q.type==='pier'&&q.z<map.points[4].z))
    assert.ok(used.length<blocks.length/2)
    const tiles=new Set()
    for(let j=2;j<b.uv.length;j+=4){
      const t=b.uv[j]
      if(t>=20)tiles.add(t)
      assert.equal(b.uv[j+1],0)
    }
    const first=20+(index-1)*5
    assert.ok(tiles.size>=4&&[...tiles].every(t=>t>=first&&t<first+5))
    assert.ok(b.triangles.length/3<35000)
    const all=new Masonry()
    cover(all,index,map)
    assert.ok(all.triangles.length/3<85000)
    assert.equal(all.uv.filter((t,i)=>i%4===2&&t===first).length,b.uv.filter((t,i)=>i%4===2&&t===first).length)
  })

  test(name+' facades fit the collision box, close downhill gaps and leave full-height landable tops',()=>{
    const material=new T.MeshBasicMaterial({side:T.DoubleSide})
    const ray=new T.Raycaster(),dir=new T.Vector3(),origin=new T.Vector3()
    for(const q of blocks){
      const b=new Masonry()
      if(!regionalCover(b,index,q))continue
      const {coords:p,normals:n,triangles:t}=b
      assert.ok([p,n,b.uv,b.tint].every(a=>a.every(Number.isFinite)))
      assert.ok(t.every(i=>Number.isInteger(i)&&i>=0&&i<p.length/3))
      const {x,z,w,d,h,base,top}=q
      for(let i=0;i<p.length;i+=3){
        assert.ok(Math.abs(p[i]-x)<=w+1e-6&&Math.abs(p[i+2]-z)<=d+1e-6)
        assert.ok(p[i+1]>=-2-1e-6&&p[i+1]<=top+1e-6)
        assert.ok(near(Math.hypot(n[i],n[i+1],n[i+2]),1))
      }
      const mesh=b.mesh(material,'cover')
      for(const s of [-1,1])for(const u of [-.97,0,.97]){
        origin.set(x+s*w*.97,top+1,z+u*d*.97)
        ray.set(origin,dir.set(0,-1,0))
        assert.ok(near(ray.intersectObject(mesh)[0]?.distance,1))
        for(const side of [false,true]){
          origin.set(x+(side?s*(w+1):u*w),base+.5*h,z+(side?u*d:s*(d+1)))
          ray.set(origin,dir.set(side?-s:0,0,side?0:-s))
          const face=ray.intersectObject(mesh)[0]?.distance
          assert.ok(face>=.99999&&face<=1.10001)
          const y=ground(map,origin.x+dir.x,origin.z+dir.z)+.01
          if(y<base){
            origin.y=y
            ray.set(origin,dir)
            assert.ok(near(ray.intersectObject(mesh)[0]?.distance,1))
          }
        }
      }
      mesh.geometry.dispose()
    }
    material.dispose()
  })
}
