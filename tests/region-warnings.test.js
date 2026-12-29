import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {RegionalWarnings,regional} from '../src/region-warnings.js'
import {maps} from '../shared/maps.js'
import {ground} from '../shared/terrain.js'
import {forecastHazards} from '../src/dodge.js'
import {tideDefense} from '../server/regional.js'

function field(){
  const scene=new T.Scene(),view=new RegionalWarnings(scene)
  const cam=new T.PerspectiveCamera(72,1,.1,100)
  cam.position.set(0,3,114)
  const state={zone:0,phase:'play',mobs:[],hazards:[]}
  const player={id:1,x:0,y:0,z:120}
  const update=(dt=1/60,t=1)=>view.update(state,cam,dt,t,player)
  const count=()=>scene.children.filter(e=>e.visible).length
  return {scene,view,update,player,state,count}
}
function mark(role,changes={}){
  return Object.freeze({type:'regional',role,id:3,owner:8,to:1,x:0,y:0,z:109,r:2.65,life:.65,span:1.3,...changes})
}

test('all regional roles have distinct windup geometry, hot colours and immutable footprint coordinates',()=>{
  const {scene,view,update,state,count}=field()
  const paths=new Set(),inks=new Set()
  for(const role of ['sapper','smith','oracle','conch']){
    state.hazards=Object.freeze([mark(role)])
    update()
    assert.equal(count(),2)
    const {p,c,mesh}=view.batch
    const u=view.floors[0].material.uniforms
    assert.equal(u.progress.value,.5)
    inks.add(u.dye.value.toArray().join())
    paths.add(mesh.geometry.drawRange.count)
    assert.ok(p.array.every(Number.isFinite)&&c.array.every(Number.isFinite))
    assert.ok(mesh.geometry.drawRange.count>0)
    assert.ok(view.floors[0].geometry.attributes.position.array.every(Number.isFinite))
    assert.equal(mesh.material.depthWrite,false)
    assert.equal(mesh.material.depthTest,true)
  }
  assert.equal(paths.size,4);assert.equal(inks.size,4)
  scene.updateMatrixWorld(true)
  assert.equal(new T.Raycaster(new T.Vector3(0,5,109),new T.Vector3(0,-1,0)).intersectObjects(scene.children,true).length,0)
})

test('three die strikes keep separate countdowns, remain anchored and immediately disappear when cancelled',()=>{
  const {view,update,state,count}=field()
  const anchors=[1.14,1.45,1.76].map((span,i)=>mark('smith',{span,id:i+1,x:i*4,life:span-.52}))
  state.hazards=forecastHazards(anchors,.14)
  update()
  assert.equal(count(),4)
  const stamps=view.floors.map(mesh=>mesh.geometry.attributes.position.version)
  for(const [i,mesh] of view.floors.entries()){
    assert.equal(mesh.position.x,4*i)
    assert.ok(Math.abs(mesh.material.uniforms.progress.value-.66/anchors[i].span)<1e-6)
  }
  for(let i=0;i<100;i++)update(1/60,i/60)
  assert.deepEqual(stamps,view.floors.map(mesh=>mesh.geometry.attributes.position.version))
  state.hazards=forecastHazards(anchors.slice(1),.2);update()
  assert.equal(count(),3);assert.equal(view.floors[0].position.x,4)
  state.hazards=[];update()
  assert.equal(count(),0)
})

test('bridge height respects both the upper deck edge and road underneath',()=>{
  const {view,state,update}=field()
  const map=maps[0],b=map.bridge,x=b.x+b.w-.2,z=(b.lo+b.hi)/2
  state.hazards=[mark('sapper',{x,y:b.y,z})];update()
  const attr=view.floors[0].geometry.attributes.position
  for(let i=0;i<attr.count;i++){
    assert.ok(Math.abs(x+attr.getX(i)-b.x)<=b.w+1e-5)
    assert.ok(Math.abs(attr.getY(i)-.06)<1e-5)
  }
  const y=ground(map,x,z)
  state.hazards=[mark('sapper',{x,y,z})];update()
  for(let i=0;i<attr.count;i++){
    const floor=ground(map,x+attr.getX(i),z+attr.getZ(i))
    assert.ok(Math.abs(y+attr.getY(i)-floor-.06)<1e-5)
  }
})

test('wards light only eligible allies for attackers outside; entering drops tethers without hiding the boundary',()=>{
  const {view,state,update,player,count}=field()
  const h=mark('conch',{r:7.8})
  const caster={...h,id:8,kind:'wing',base:0,y:1.7,hp:10}
  const ally={kind:'guard',id:9,x:2,y:0,base:0,z:109,hp:1}
  state.hazards=[h];state.mobs=[caster]
  update()
  const bare=view.batch.count
  for(const conditions of [{post:1},{kind:'titan'},{role:'conch'},{base:3},{hp:0},{bounty:3},{link:true},{x:9},{}]){
    const target={...ally,...conditions}
    state.mobs=[caster,target]
    const room={map:maps[0],danger:[h],enemies:state.mobs}
    update()
    assert.equal(view.batch.count>bare,tideDefense(room,player,target)<1)
  }
  assert.ok(view.batch.count>bare)
  player.z=110;update()
  assert.equal(count(),2)
  assert.equal(view.batch.count,bare)
})

test('a single nominated rider sees the full oracle cue; malformed, stale and legacy attacks never draw',()=>{
  const {view,state,update,player,count}=field()
  state.hazards=[mark('oracle')];update()
  assert.ok(view.batch.count>120)
  player.id=4;update()
  assert.ok(view.batch.count<12)
  assert.ok(view.floors[0].material.uniforms.weight.value<1)
  assert.equal(regional({role:'sapper',type:'feather'}),false)
  state.hazards=[mark('constructor'),mark('oracle',{x:NaN}),mark('smith',{span:Infinity}),
    mark('sapper',{life:0}),mark('conch',{r:-1}),mark('sapper',{type:'brand'})]
  update();assert.equal(count(),0)
})

test('one batch stays bounded on repeated contacts, survives pauses and releases geometry exactly once',()=>{
  const {view,state,update,scene,count}=field()
  const emit=()=>view.event({type:'regional',role:'smith',pos:{x:0,y:0,z:109},owner:8,r:2.3})
  for(let i=0;i<50;i++)emit()
  assert.equal(view.pending.length,6)
  state.hazards=Array(12).fill(mark('conch',{r:7.8}))
  update()
  assert.equal(count(),4);assert.ok(view.batch.count<=view.batch.p.count)
  const {mesh}=view.batch,buffer=view.batch.p.array
  state.hazards=[];state.paused=true;update(1)
  assert.equal(count(),1);assert.equal(view.pending.length,6)
  state.paused=false;update(.41);assert.equal(count(),0)
  emit();state.wait=true;update();assert.equal(count(),0)
  state.wait=false;update();assert.equal(count(),0)
  emit();update()
  assert.equal(buffer,view.batch.p.array)
  const other=new T.Group();scene.add(other)
  let freed=0
  mesh.geometry.addEventListener('dispose',()=>freed++)
  view.dispose();view.dispose();emit();update()
  assert.equal(freed,1);assert.deepEqual(scene.children,[other])
})

test('a gaze locked precisely on the eye does not fill the sights with an opaque column',()=>{
  const {view,state,update}=field()
  state.hazards=[mark('oracle',{z:114})]
  update()
  const {p,c,count}=view.batch
  let masked=0,perimeter=0
  for(let i=0;i<count;i++){
    const d=Math.hypot(p.getX(i),p.getZ(i)-114)
    if(d<.3){assert.equal(c.getW(i),0);masked++}
    if(d>2&&c.getW(i)>.8)perimeter++
  }
  assert.ok(masked>0&&perimeter>0)
})
