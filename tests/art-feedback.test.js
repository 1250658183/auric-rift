import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,PerspectiveCamera} from 'three'
import {createMonster} from '../src/monsters.js'
import {Feedback,feedbackSound} from './art-feedback.js'

const pos={x:0,y:1.34,z:-8}
const hit={type:'hit',mob:2,by:1,pos,d:33,weapon:12,source:'gun',activation:'1:0:0:4'}
const mark={id:9,by:1,gun:12,mode:'sting',life:1,r:3,...pos}
const swarm={type:'bolt',mode:'swarm',serial:5,by:1,gun:12,from:{...pos,y:1.84},to:pos}
const empty={traces:[],mobs:[]}
function stage(){
  const world=new Scene(),cam=new PerspectiveCamera(72,16/9,.05,280),actors=new Map(),opt={}
  cam.position.set(0,1.34,0)
  return {world,cam,actors,opt}
}
function valid(ink){
  assert.ok(ink.vertices>0&&ink.vertices<=ink.capacity)
  assert.ok(ink.indices>0&&ink.indices<=ink.index.array.length)
  assert.ok(ink.index.array.subarray(0,ink.indices).every(n=>n<ink.vertices))
  assert.ok(ink.pos.array.subarray(0,ink.vertices*3).every(Number.isFinite))
  assert.ok(ink.rgba.array.subarray(0,ink.vertices*4).every(Number.isFinite))
}
function audio(){
  const starts=[]
  const ctx={sampleRate:48000,createBuffer(_channel,n){
    const samples=new Float32Array(n)
    return {getChannelData:()=>samples}
  },createBufferSource(){
    return {connect(){},start(t){starts.push({time:t,data:this.buffer.getChannelData(0)})}}
  }}
  return {ctx,starts}
}
test('study has no extra hit signal before acceptance, including misses and foreign events',()=>{
  const r=stage(),f=new Feedback(r),{ctx,starts}=audio()
  for(const e of [{...hit,type:'shot',hit:true},{...hit,type:'shot',hit:false},{...hit,d:0},
    {...hit,by:7},{...swarm,by:7},{...hit,pos:undefined},{...hit,weapon:11},{...hit,source:'arc'}]){
    f.event(e,1,empty,1)
    assert.equal(feedbackSound(ctx,null,e,1,1),false)
  }
  f.update({traces:[{...mark,by:7}]},1.04,.04)
  assert.equal(starts.length,0);assert.equal(f.ink.vertices,0)
  assert.equal(f.effects.length,0)
  f.dispose();assert.equal(r.world.children.length,0)
})

test('study pins follow the local trace, never the magazine, and release through accepted bolt routes',()=>{
  const r=stage(),f=new Feedback(r)
  const frames={traces:[mark,{...mark,id:10,by:7}],players:[{id:1,ammo:[24]}]}
  f.event(hit,1,frames,0)
  f.update(frames,.01,.01)
  valid(f.ink)
  assert.deepEqual([...f.pins.keys()],[9])
  assert.equal(f.pins.get(9).seated.length,3)
  f.update({...frames,traces:[{...mark,r:7,x:1}]},.2,.19)
  assert.equal(f.pins.get(9).seated.length,6)
  assert.equal(f.pins.get(9).pos.x,1)
  const {ctx,starts}=audio()
  for(let i=0;i<6;i++){
    const target={...hit,activation:'1:0:0:5'}
    for(const e of [swarm,target]){
      f.event(e,1,empty,.25)
      assert.equal(feedbackSound(ctx,null,e,1,.25),true)
    }
  }
  assert.equal(starts.length,1)
  assert.equal(f.effects.length,6)
  assert.ok(f.effects.every(h=>h.kind==='return'))
  for(let i=0;i<22;i++){
    f.update(empty,.25+i/60,1/60)
    valid(f.ink)
    assert.equal(f.pins.size,0)
  }
  f.update(empty,.8,.2);assert.equal(f.ink.vertices,0)
  f.dispose()
})

test('decorative reaction preserves the real focus and root through the world pass, disabled hitstop and cleanup',()=>{
  const r=stage(),a=createMonster('guard',undefined,'banner')
  r.actors.set(2,a)
  const pose={kind:'guard',role:'banner',action:'banner',phase:'wind',progress:.45,
    x:0,y:0,z:-8,vx:0,vz:0,base:0,yaw:Math.PI,seed:0,hp:1}
  a.update(pose,1/60,.5)
  a.root.position.set(0,0,-8);a.root.rotation.y=-Math.PI
  const bone=name=>a.root.getObjectByName(name)
  const eye=()=>bone('focus').getWorldPosition(new Vector3())
  const anchor=eye(),chest=bone('chest').quaternion.clone()
  const draw=()=>{
    assert.ok(eye().distanceTo(anchor)<1e-8)
    assert.deepEqual(a.root.position.toArray(),[0,0,-8])
    return chest.angleTo(bone('chest').quaternion)
  }
  const stock=()=>true
  r.post={draw};r.fx={event:stock,fields:{field:stock}}
  const f=new Feedback(r),deltas=[]
  assert.equal(r.fx.fields.field(mark,{id:1}),undefined)
  assert.equal(r.fx.fields.field(mark,{id:7}),true)
  assert.equal(r.fx.event(swarm,1),undefined);assert.equal(r.fx.event(swarm,7),true)
  for(const extra of [{},{crit:true},{crit:true,stun:true}]){
    f.clear();f.event({...hit,...extra},1,empty,0)
    f.update(empty,.09,.09)
    deltas.push(r.post.draw())
    valid(f.ink)
    assert.ok(chest.equals(bone('chest').quaternion))
  }
  assert.ok(deltas[0]>0&&deltas[1]>deltas[0]&&deltas[2]>deltas[1])
  r.opt.hitstop=false
  assert.ok(r.post.draw()<1e-6)
  f.dispose();a.dispose()
  assert.equal(r.post.draw,draw)
  assert.equal(r.fx.event,stock)
  assert.equal(r.fx.fields.field,stock)
})
test('different outcomes have bounded deterministic sound envelopes on the supplied clock',()=>{
  const outcomes=[hit,{...hit,crit:true},{...hit,crit:true,stun:true},swarm]
  const sizes=new Set()
  for(const event of outcomes){
    const samples=[]
    for(let pass=0;pass<2;pass++){
      const {ctx,starts}=audio()
      assert.equal(feedbackSound(ctx,null,event,1,.75),true)
      assert.equal(starts.length,1);assert.equal(starts[0].time,.75)
      const {data}=starts[0]
      assert.ok(data.every(n=>Math.abs(n)<.9))
      assert.ok(data.some(n=>Math.abs(n)>.1))
      assert.equal(data[0],0);assert.equal(data.at(-1),0)
      sizes.add(data.length)
      samples.push(data)
    }
    assert.deepEqual(...samples)
  }
  assert.equal(sizes.size,4)
})
test('crowded near-camera frames are bounded, with no view motion or retained geometry after expiry',()=>{
  const r=stage(),f=new Feedback(r),cam=r.cam
  r.opt={shake:0,cameraMotion:0}
  const home=cam.position.clone(),rotation=cam.quaternion.clone()
  for(let j=0;j<40;j++){
    const e={...hit,mob:j+2,stun:true}
    f.event(e,1,empty,0)
    for(const id of [2,3,4])f.event({...e,by:id},1,empty,0)
  }
  assert.equal(f.effects.length,24)
  f.update(empty,.052,.052)
  valid(f.ink)
  assert.equal(r.world.children.length,1)
  assert.ok(cam.position.equals(home)&&cam.quaternion.equals(rotation))
  cam.position.copy(pos);cam.position.z+=.4
  f.update(empty,.09,.038)
  assert.equal(f.ink.vertices,0)
  cam.position.copy(home)
  f.update(empty,.81,.05)
  assert.equal(f.effects.length,0)
  assert.equal(f.ink.mesh.visible,false)
  f.dispose()
})
