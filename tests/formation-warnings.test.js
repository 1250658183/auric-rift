import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {FormationWarnings} from '../src/formation-warnings.js'
import {factions,inFormation} from '../shared/factions.js'
import {ground} from '../shared/terrain.js'
import {maps} from '../shared/maps.js'

function setup(){
  const scene=new T.Scene(),view=new FormationWarnings(scene)
  const cam=new T.PerspectiveCamera(68,1,.1,100)
  cam.position.set(0,3,114)
  const state={zone:0,phase:'play',mobs:[],hazards:[]}
  const update=(dt=1/60,t=1)=>view.update(state,cam,dt,t)
  return {scene,view,state,update}
}
const mark=changes=>Object.freeze({type:'formation',role:'banner',shape:'lane',id:7,owner:8,
  x:0,y:0,z:109,r:1.25,end:{x:8,y:0,z:103},life:.5,span:1,...changes})

test('formation coordinates reproduce server capsule, end caps, zero-length lane, disc and annulus',()=>{
  const {view,state,update}=setup()
  for(const h of [mark(),mark({end:{x:0,y:0,z:109}}),mark({shape:'disc',role:'dial'}),
    mark({shape:'ring',role:'jelly',inner:2.2,r:5.5})]){
    state.hazards=[h];update()
    const mesh=view.floors[0],v=mesh.material.uniforms
    const {position,localCoord}=mesh.geometry.attributes
    assert.equal(v.charge.value,.5)
    for(let i=0;i<position.count;i++){
      const x=h.x+position.getX(i),z=h.z+position.getZ(i)
      assert.ok(Math.abs(position.getY(i)+h.y-.069-ground(maps[0],x,z))<1e-5)
      const a=localCoord.getX(i),b=localCoord.getY(i)
      const d=Math.hypot(a,b-Math.max(0,Math.min(v.axis.value,b)))
      if(Math.abs(d-1)<1e-5||Math.abs(d-v.hole.value)<1e-5)continue
      assert.equal(d<1&&d>v.hole.value,inFormation(h,{x,z}))
    }
  }
})

test('all twelve attacks use stable terrain anchors, four palettes and one shared vertical batch',()=>{
  const {view,state,scene,update}=setup()
  const dyes=new Set()
  for(const f of factions)for(const role of f.roles.slice(1)){
    state.hazards=[mark({role})]
    update()
    const m=view.floors[0],v=m.material.uniforms
    dyes.add(v.dye.value.toArray().join())
    assert.equal(v.mode.value,factions.indexOf(f))
    assert.equal(m.material.depthWrite,false)
    assert.equal(m.material.depthTest,true)
    assert.equal(view.batch.mesh.visible,true)
    const version=m.geometry.attributes.position.version
    update()
    assert.equal(m.geometry.attributes.position.version,version)
    assert.ok(view.batch.p.array.every(Number.isFinite)&&view.batch.c.array.every(Number.isFinite))
  }
  assert.equal(dyes.size,4);assert.equal(scene.children.length,2)
  view.dispose();assert.equal(scene.children.length,0)
})

test('a multi-hit combo shares one tether, breaks once, and does not emit a strike on cancel',()=>{
  const {view,state,update}=setup()
  state.mobs=[{id:8,kind:'wing',hp:150,x:0,y:1.7,z:109},{id:9,kind:'guard',hp:220,x:8,y:0,z:109}]
  const h=mark({role:'bellows',shape:'disc',partner:9})
  state.hazards=[h,mark({...h,id:10,x:4,span:1.5})];update()
  assert.equal(view.links.size,1)
  assert.equal(view.floors[0].material.uniforms.linked.value,1)
  assert.notEqual(view.floors[0].material.uniforms.charge.value,view.floors[1].material.uniforms.charge.value)
  for(const a of state.hazards)view.event({...a,intent:'cancel',pos:a})
  state.hazards=[];update()
  assert.equal(view.pending.length,1);assert.equal(view.pending[0].cancel,true)
  assert.ok(view.floors.every(m=>!m.visible))
  state.paused=true;update(.4)
  assert.equal(view.batch.mesh.visible,true)
  state.paused=false;update(.4)
  assert.equal(view.batch.mesh.visible,false)
  view.event({...h,intent:'impact',pos:h});update()
  assert.equal(view.batch.mesh.visible,true)
  state.wait=true;update()
  assert.equal(view.batch.mesh.visible,false);assert.equal(view.pending.length,0)
})

test('invalid and stale locks are inert, deck clipping never stretches to the lower road',()=>{
  const {view,state,update}=setup()
  state.hazards=[mark({role:'unknown'}),mark({life:0}),mark({type:'regional'}),mark({shape:'ring'}),
    mark({r:NaN}),mark({end:null}),mark({span:Infinity})]
  update();assert.equal(view.floors.length,0)
  const b=maps[0].bridge
  state.hazards=[mark({shape:'disc',x:b.x+b.w-.1,y:b.y,z:(b.lo+b.hi)/2})];update()
  const mesh=view.floors[0],position=mesh.geometry.attributes.position
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(position.getY(i)-.069)<1e-5)
    assert.ok(position.getX(i)<=.10001)
  }
})

test('many simultaneous casts reuse floor meshes and keep contact geometry camera-safe',()=>{
  const {view,state,scene,update}=setup()
  const h=mark({x:-1.25,z:114.35,end:{x:-1.25,y:0,z:107.35}})
  state.hazards=Array.from({length:18},(_,i)=>mark({...h,id:i+1}))
  update()
  const floors=view.floors.slice()
  assert.equal(floors.length,state.hazards.length)
  for(let i=0;i<100;i++){
    view.event({...h,pos:h,intent:'impact'})
    update(.001)
  }
  assert.deepEqual(view.floors,floors)
  assert.equal(view.pending.length,24)
  const b=view.batch
  assert.ok(b.count>0&&b.count<=b.p.count)
  assert.ok(b.mesh.geometry.drawRange.count<=b.mesh.geometry.index.count)
  assert.ok(b.p.array.every(Number.isFinite)&&b.c.array.every(Number.isFinite))
  let near=0
  for(let i=0;i<b.count;i++){
    if(Math.hypot(b.p.getX(i),b.p.getZ(i)-114)>.31)continue
    near++;assert.equal(b.c.getW(i),0)
  }
  assert.ok(near>0)
  scene.updateMatrixWorld()
  assert.equal(new T.Raycaster(new T.Vector3(0,4,112),new T.Vector3(0,-1,0)).intersectObjects(scene.children,true).length,0)
  view.clear()
  assert.ok(scene.children.every(m=>!m.visible))
})
