import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Camp} from '../src/camp.js'

const sites=Object.freeze(['blessing','peddler','smithy'].map((kind,i)=>
  Object.freeze({kind,x:3*i,y:.75,z:-4,yaw:.47})))
const draws=root=>{
  const out=[]
  root.traverseVisible(child=>{if(child.isMesh||child.isSprite)out.push(child)})
  return out
}

test('forge projections are lazy, bounded, share stable geometry and never block targeting',()=>{
  const scene=new T.Scene(),camp=new Camp(scene)
  camp.update(null,10)
  assert.equal(scene.children.length,0)
  camp.update(sites,11)
  const roots=[...scene.children],parts=draws(scene)
  assert.equal(roots.length,3)
  assert.ok(parts.length<=24,'bounded batches across all three stations')
  for(const [i,root] of roots.entries()){
    assert.deepEqual(root.position.toArray(),[sites[i].x,sites[i].y,sites[i].z])
    assert.equal(root.rotation.y,sites[i].yaw)
    assert.ok(draws(root).length>=2)
    for(const mesh of draws(root)){
      if(mesh.isSprite)continue
      for(const attrib of Object.values(mesh.geometry.attributes))assert.ok(attrib.array.every(Number.isFinite))
    }
  }
  scene.updateMatrixWorld(true)
  const aim=new T.Raycaster(new T.Vector3(0,1.95,1),new T.Vector3(0,0,-1))
  assert.equal(aim.intersectObjects(roots,true).length,0)
  const geometry=parts.map(part=>part.geometry)
  for(let i=0;i<240;i++)camp.update(sites,11+i/60)
  assert.deepEqual(draws(scene),parts)
  for(const [i,part] of parts.entries())assert.equal(part.geometry,geometry[i])
  camp.update([sites[0],sites[0],null,{...sites[1],z:NaN},{...sites[2],kind:'constructor'}],20)
  assert.deepEqual(scene.children.filter(child=>child.visible),[roots[0]])
  camp.update(null,30)
  assert.equal(draws(scene).length,0)
  camp.update(sites,40)
  assert.deepEqual(scene.children,roots)
  camp.dispose()
  camp.update(sites,41)
  assert.equal(scene.children.length,0)
})

test('lantern descends, merchant turns, and the smith emits one impact cue per stroke',()=>{
  const scene=new T.Scene(),camp=new Camp(scene)
  assert.equal(camp.update(sites,10),false)
  const lantern=scene.getObjectByName('Dawn lantern'),head=scene.getObjectByName('Kingfisher')
  const arm=scene.getObjectByName('Tempering stroke'),sparks=scene.getObjectByName('Hot iron')
  const start=lantern.position.y,angle=head.rotation.y,idle=sparks.count
  camp.update(sites,11.39)
  assert.ok(start-lantern.position.y>1)
  assert.notEqual(head.rotation.y,angle)
  assert.ok(arm.rotation.x<-1)
  assert.equal(camp.update(sites,11.89),true)
  assert.ok(sparks.count>idle)
  assert.ok(sparks.instanceMatrix.array.every(Number.isFinite))
  assert.equal(camp.update(sites,11.91),false)
  camp.update(sites,12.51)
  assert.equal(sparks.count,idle)
  assert.equal(camp.update(sites,13.75),true)
  camp.update(null,20)
  assert.equal(camp.update(sites,30),false)
  assert.equal(sparks.count,idle)
  assert.ok(lantern.position.y>3)
  camp.dispose()
})

test('the two stalls materialize once at their feet, then reset for the next clearing',()=>{
  const scene=new T.Scene(),camp=new Camp(scene)
  camp.update(sites,1)
  const stalls=scene.children.slice(1)
  for(const [t,scale] of [[1,.01],[1.24,.505],[1.5,1],[3,1]]){
    camp.update(sites,t)
    for(const [i,root] of stalls.entries()){
      assert.ok(root.scale.toArray().every(n=>Math.abs(n-scale)<1e-5))
      assert.equal(root.position.y,sites[i+1].y)
    }
    assert.equal(scene.children[0].scale.y,1)
  }
  camp.update(null,4)
  camp.update(sites,5)
  assert.ok(stalls.every(o=>o.scale.y<.02))
  camp.dispose()
})

test('walking through a hologram cannot blind the player or replay the arrival',()=>{
  const scene=new T.Scene(),camp=new Camp(scene)
  camp.update(sites,1)
  const lantern=scene.getObjectByName('Dawn lantern')
  camp.update(sites,2,{x:0,y:2.35,z:-4})
  assert.equal(scene.children[0].visible,false)
  assert.equal(scene.children[1].visible,true)
  camp.update(sites,2.2,{x:1.1,y:2.35,z:-4})
  assert.equal(scene.children[0].visible,true)
  assert.ok(lantern.position.y<1.4)
  camp.dispose()
})
