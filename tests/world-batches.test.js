import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial} from 'three'
import {Masonry} from '../src/scenery/craft.js'
import {createWorld} from '../src/world.js'

test('packed scenery preserves triangles, quads, brush weights and the exact WebGL upload across buffer growth',()=>{
  const packed=new Masonry({packed:true}),reference=new Masonry()
  const material=new MeshBasicMaterial()
  for(const batch of [packed,reference]){
    for(let i=0;i<20000;i++){
      const x=i/17
      batch.face([i%35,0x3fa2ba,1.12],[x,0,0],[x+1,0,0],[x+1,.7,.1],i%2?[x,.7,.1]:null,
        1.094,.78,[.015,.027,.95,.98],.154,-.27)
    }
    // World placement happens before rounding positions for the GPU.
    for(let j=0;j<batch.coords.length;j+=3)batch.coords[j]+=Math.sin(batch.coords[j+1])*.17
  }
  const a=packed.mesh(material,'packed').geometry,b=reference.mesh(material,'legacy').geometry
  assert.ok(a.index.array instanceof Uint32Array)
  assert.deepEqual(a.index.array,b.index.array)
  assert.deepEqual(a.boundingSphere,b.boundingSphere)
  for(const [name,attr] of Object.entries(b.attributes)){
    const data=a.attributes[name].array
    assert.deepEqual(data,attr.array,name)
    assert.equal(data.buffer.byteLength,data.byteLength,'spare capacity retained in '+name)
  }
  a.dispose();b.dispose();material.dispose()
})

test('the final court releases shared materials, rotors and world geometry once after a quality switch',()=>{
  const scene=new Group(),world=createWorld(3)
  scene.add(world.root)
  world.setQuality(false);world.setQuality(true)
  const freed=new Map()
  world.root.traverse(obj=>{
    for(const resource of [obj.geometry,obj.material,obj.customDepthMaterial]){
      if(!resource||freed.has(resource))continue
      freed.set(resource,0)
      resource.addEventListener('dispose',()=>freed.set(resource,freed.get(resource)+1))
    }
  })
  assert.ok(freed.size>10)
  world.dispose()
  assert.equal(scene.children.length,0)
  assert.equal(world.root.children.length,0)
  for(const [resource,count] of freed)assert.equal(count,1,resource.name||resource.type)
})
