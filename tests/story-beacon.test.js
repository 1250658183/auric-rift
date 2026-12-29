import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {StoryBeacon} from '../src/story-beacon.js'
import {beasts} from '../shared/rules.js'

const target={kind:'guard',x:0,y:0,z:-14,id:45,hp:270,phase:'move'}
const frame={phase:'play',time:33,story:{id:0,mark:45,until:43,progress:0},mobs:[{...target,id:44,x:3},target]}
function view(){
  const scene=new T.Scene(),beacon=new StoryBeacon(scene),cam=new T.PerspectiveCamera(74,16/9,.05,280)
  cam.position.set(0,1.6,0)
  cam.updateMatrixWorld()
  return {scene,beacon,cam}
}

function extent(root,cam){
  const p=new T.Vector3(),box=new T.Box3()
  root.updateMatrixWorld(true)
  root.traverseVisible(o=>{
    if(!o.isMesh)return
    const vertices=o.geometry.attributes.position
    for(let i=0;i<vertices.count;i++)
      box.expandByPoint(p.fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld).project(cam))
  })
  return box
}

test('only a live, visible marked courier in combat carries the lantern',()=>{
  const {beacon,cam,scene}=view()
  const root=scene.children[0]
  assert.ok(!root.visible)
  for(const invalid of [
    {story:null},{story:{id:3,mark:45}},{story:{id:0,mark:0}},{story:{id:2,mark:87}},
    {phase:'forge'},{wait:true},{mobs:[]},
    ...[{hp:0},{cloaked:true},{phase:'dead'},{kind:'unknown'},{z:5},{x:NaN}]
      .map(fields=>({mobs:[{...target,...fields}]}))
  ]){
    beacon.update(frame,cam,0)
    assert.ok(root.visible)
    assert.equal(root.position.x,target.x)
    beacon.update({...frame,...invalid},cam,1)
    assert.ok(!root.visible)
  }
  beacon.update({...frame,story:{id:2,mark:45,until:0}},cam,2)
  assert.ok(root.visible,'untimed story remains marked')
  beacon.clear()
  assert.ok(!root.visible)
  beacon.dispose()
})

test('screen size is stable through zoom, elevation and distance, above both health and squad labels',()=>{
  const {beacon,cam}=view()
  for(const [d,angle,fov] of [[4,0,74],[36,.44,36],[96,-.8,92]]){
    const e={...target,y:Math.sin(angle)*d,z:-Math.cos(angle)*d}
    cam.fov=fov
    cam.lookAt(e.x,e.y+1.6,e.z)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    for(const focus of [false,true]){
      const s={...frame,mobs:[e],signals:focus?[{mob:target.id}]:[]}
      beacon.update(s,cam,1.5)
      const anchor=new T.Vector3(e.x,e.y+beasts.guard.h+(focus?.94:.24),e.z).project(cam)
      const box=extent(beacon.root,cam)
      assert.ok(box.min.y>anchor.y+.065,'pointer must clear the projected label')
      const width=box.max.x-box.min.x
      assert.ok(width>.055&&width<.072,'beacon stays readable without filling the screen')
      assert.ok(Math.abs((box.min.x+box.max.x)*.5-anchor.x)<.006)
    }
  }
  beacon.dispose()
})

test('three emblems reuse a single bounded, depth-tested, decorative rig across animation and resets',()=>{
  const {beacon,cam,scene}=view(),root=beacon.root
  const geometry=root.children.map(o=>o.geometry),seen=new Set()
  for(let i=0;i<90;i++){
    const story={...frame.story,id:i%3}
    beacon.update({...frame,story},cam,i/24)
    const visible=root.children.filter(o=>o.visible)
    assert.equal(visible.length,3)
    const seal=visible.find(o=>o.name.startsWith('Seal '))
    seen.add(seal.geometry)
    assert.ok(visible.every(o=>o.material.depthTest&&o.material.fog===false))
    if(i%12===11)beacon.clear()
  }
  assert.equal(seen.size,3)
  root.children.forEach((o,i)=>assert.equal(o.geometry,geometry[i]))
  beacon.update(frame,cam,0)
  const y=beacon.arrow.position.y
  beacon.update(frame,cam,.51)
  assert.notEqual(beacon.arrow.position.y,y)
  root.updateMatrixWorld(true)
  const ray=new T.Raycaster(cam.position,root.position.clone().sub(cam.position).normalize())
  assert.deepEqual(ray.intersectObject(root,true),[])
  let releases=0
  for(const g of geometry)g.addEventListener('dispose',()=>releases++)
  beacon.dispose()
  beacon.dispose()
  beacon.update(frame,cam,1)
  assert.equal(scene.children.length,0)
  assert.equal(releases,geometry.length)
  assert.ok(!root.visible)
})
