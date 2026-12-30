import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {HiveFields} from '../src/hive-fields.js'
import {WeaponFields} from '../src/weapon-fields.js'
import {hiveTuning} from '../shared/hive.js'
import {EYE} from '../shared/rules.js'

const field=(mode,changes={})=>Object.freeze({id:22,gun:12,mode,life:.8,by:4,x:0,y:EYE,z:-10,
  r:hiveTuning[mode]?.radius??1,mob:11,pins:3,...changes})
const drill=field('drill')
const wire=field('wire',{x:-3,to:{x:3,y:EYE,z:-10},other:12})
function fixture(){
  const world=new T.Scene(),batch=new WeaponFields(world),fx=batch.hive
  const cam=new T.PerspectiveCamera(65,16/9,.05,180)
  cam.position.set(0,EYE,0)
  const p={id:4,x:0,y:0,z:0,yaw:0,pitch:0,hp:100,gun:0,loadout:[12,1,2],hive:'drill'}
  const state={phase:'play',mobs:[{id:11,kind:'guard',hp:120}],traces:[]}
  const map={w:100,d:100,blocks:[]}
  const draw=(traces,high=true,dt=.016,t=1)=>{
    state.traces=traces
    fx.draw(state,p,cam,dt,t,high,map)
    const n=fx.vertices,count=fx.indices
    assert.ok(n<=fx.capacity&&count<=fx.index.count)
    assert.equal(fx.mesh.visible,!!count)
    assert.equal(fx.mesh.geometry.drawRange.count,count)
    assert.ok(fx.index.array.subarray(0,count).every(i=>i<n))
    assert.ok(fx.pos.array.subarray(0,n*3).every(Number.isFinite))
    assert.ok(fx.rgba.array.subarray(0,n*4).every(Number.isFinite))
    return n
  }
  return {world,batch,fx,cam,p,state,map,draw}
}

test('drill stays on the projected hit sphere for moving normal and giant hosts; its open centre stays aimable',()=>{
  const {fx,cam,state,draw,world}=fixture()
  const v=new T.Vector3()
  assert.equal(fx.mesh.material.depthWrite,false)
  assert.equal(fx.mesh.material.depthTest,true)
  for(const high of [false,true])for(const kind of ['guard','titan'])for(const z of [-2,-11,-38]){
    state.mobs[0].kind=kind
    const mark=field('drill',{x:.3,z})
    const axis=new T.Vector3().copy(mark).sub(cam.position)
    const expected=Math.asin(mark.r/axis.length())
    assert.ok(draw([mark],high)>0)
    let minimum=Infinity
    for(let i=0;i<fx.vertices;i++){
      v.fromBufferAttribute(fx.pos,i).sub(cam.position)
      minimum=Math.min(minimum,axis.angleTo(v))
    }
    assert.ok(Math.abs(minimum-expected)<1e-5)
    assert.equal(new T.Raycaster(cam.position,axis.normalize()).intersectObjects(world.children).length,0)
  }
})

test('an armed drill is private and suppressed behind cover, after death, on switch, and when cloaked',()=>{
  const {draw,state,map,p}=fixture()
  assert.ok(draw([drill])>0)
  assert.equal(draw([field('drill',{by:2})]),0)
  assert.equal(draw([field('drill',{mob:0})]),0)
  state.mobs[0].cloaked=true;assert.equal(draw([drill]),0)
  state.mobs[0].cloaked=false
  state.mobs[0].hp=0;assert.equal(draw([drill]),0)
  state.mobs[0].hp=100
  p.gun=1;assert.equal(draw([drill]),0)
  p.gun=0;map.blocks.push({x:0,z:-9.7,w:2,d:.1,h:3})
  assert.equal(draw([drill]),0)
})

test('a wire remains at the locked coordinates, visible to allies on either quality setting',()=>{
  const {draw,fx,state,p}=fixture()
  p.hive='wire'
  for(const high of [false,true]){
    const count=draw([wire],high)
    assert.ok(count>0)
    const first=fx.pos.array.slice(0,count*3)
    for(let i=0;i<count;i++){
      const x=fx.pos.getX(i),y=fx.pos.getY(i),z=fx.pos.getZ(i)
      assert.ok(x>=wire.x-.45&&x<=wire.to.x+.45)
      assert.ok(Math.abs(y-wire.y)<=wire.r+.00001)
      assert.ok(Math.abs(z-wire.z)<=1.08)
    }
    state.mobs[0].x=18
    assert.equal(draw([wire],high),count)
    assert.deepEqual(fx.pos.array.slice(0,count*3),first)
    assert.ok(draw([{...wire,by:2}],high)>0)
    assert.equal(draw([{...wire,to:wire}],high),0)
    assert.equal(draw([{...wire,to:null}],high),0)
    assert.equal(draw([{...wire,life:0}],high),0)
  }
})

test('only the projected host choice gets a preview and unmodified recall keeps its original field',()=>{
  const {p,draw}=fixture()
  const a=field('sting',{x:-2}),b=field('sting',{id:23,x:2,mob:12})
  p.hive=undefined;assert.equal(draw([a,b]),0)
  p.hive='wire';assert.equal(draw([a]),0);assert.equal(draw([a,{...b,by:2}]),0)
  const ready=draw([a,b]);assert.ok(ready>0);assert.ok(ready<draw([wire]))
  p.hive='drill';assert.equal(draw([a,b]),0)
  assert.ok(draw([{...a,r:3}])>0)
})

test('contacts are bounded and cannot evict a live field, with no false burst on cancel or stale scene',()=>{
  const {p,fx,batch,draw,state}=fixture()
  const buffers=fx.attributes.map(a=>a.array)
  const event=intent=>fx.event({type:'hive',by:p.id,mode:'drill',intent,pos:drill},p.id)
  event('cancel');assert.equal(draw([]),0)
  for(const intent of ['set','hit','break','timeout']){
    event(intent);assert.ok(draw([])>0);assert.equal(draw([],true,.36),0)
  }
  for(let i=0;i<300;i++)event('break')
  assert.equal(fx.contacts.length,20)
  assert.ok(draw([drill,...Array(24).fill(wire)])>0)
  assert.ok(fx.attributes.every((a,i)=>a.array===buffers[i]))
  batch.clear();assert.equal(fx.mesh.visible,false);assert.equal(draw([]),0)
  state.phase='forge';assert.ok(draw([wire])>0)
  event('break');state.phase='won';assert.equal(draw([drill]),0)
  assert.equal(fx.contacts.length,0)
})
