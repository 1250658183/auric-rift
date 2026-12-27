import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {guns} from '../shared/rules.js'

// fx.js creates CanvasTexture gradients at module evaluation, without a GPU.
let gradients=0
const previousDocument=globalThis.document
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas')
  return {width:0,height:0,getContext(){return {createRadialGradient(){gradients++;return {addColorStop(){}}},fillRect(){}}}}
}}
const {Effects,TRANSIENT_CAPS}=await import('../src/fx.js')
const {CompositeFX,RibbonPool,TraceHistory,FX_CAPS,contactSurface,muzzleFamily}=await import('../src/fx-composite.js')
if(previousDocument===undefined)delete globalThis.document
else globalThis.document=previousDocument

const color=0xff6738,pos={x:0,y:1,z:0},end={x:4,y:2,z:-8}
const camera=()=>{const cam=new T.PerspectiveCamera(75,1,.1,240);cam.position.set(0,3,9);cam.updateMatrixWorld();return cam}
const create=()=>{const world=new T.Scene(),hands=new T.Group(),fx=new Effects(world,hands);fx.zone=0;return {fx,world,hands,cam:camera()}}
const scene=()=>({zone:0,time:0,wait:false,expedition:{markers:[]},mobs:[],players:[],hazards:[],traces:[],shots:[],drops:[],travel:[]})
const player=()=>({id:1,x:0,y:ground(maps[0],0,0),z:0,hero:0,hp:100,ads:0})
function tick(fx,cam,dt=.016,t=.016,high=true,state=scene()){fx.draw(state,player(),cam,dt,t,high)}
const alive=a=>a.filter(f=>f.active)
function geometryIds(...roots){const ids=new Set();for(const root of roots)root.traverse(o=>{if(o.geometry)ids.add(o.geometry.uuid)});return [...ids].sort()}
function finiteBatch(batch){
  const array=batch.mesh.instanceMatrix.array
  assert.ok(Array.from(array.subarray(0,batch.mesh.count*16)).every(Number.isFinite))
  assert.ok(batch.mesh.count<=batch.max)
}
function finiteRibbon(pool){
  assert.ok(Array.from(pool.positions.array.subarray(0,pool.vertices*3)).every(Number.isFinite))
  assert.ok(Array.from(pool.alpha.array.subarray(0,pool.vertices)).every(Number.isFinite))
  assert.ok(pool.pathCount<=pool.paths);assert.ok(pool.vertices<=pool.paths*pool.points*2)
}

test('mock DOM loads both top-level gradients without browser or GPU',()=>{assert.equal(gradients,2)})

test('all transient insertion paths remain bounded; sparks cannot exhaust rays/rings',()=>{
  const {fx,cam}=create()
  fx.spark(pos,color,1e6,1e6)
  for(let i=0;i<1200;i++){
    fx.ray(pos,end,color,.02,.1,0);fx.shock(pos,color);fx.hitRing(pos,color,1,.2,true)
    fx.fragments(pos,color,12,2,.3)
    fx.event({type:'shatter',pos},1)
    fx.event({type:'meteor',...pos,r:3},1)
    fx.event({type:'blast',pos,r:3,discipline:'ultimate'},1)
    fx.event({type:'ember',pos,r:2},1)
    fx.event({type:'bolt',from:pos,to:end,hero:0},1)
  }
  assert.equal(fx.entries.length,640)
  for(const [type,cap] of Object.entries(TRANSIENT_CAPS)){
    assert.equal(fx.entries.filter(e=>e.type===type).length,cap)
    assert.equal(fx.entryCounts[type],cap)
  }
  assert.equal(alive(fx.composite.bursts).length,24)
  tick(fx,cam)
  for(const batch of fx.batches)finiteBatch(batch)
  for(const pool of Object.values(fx.composite.layers))finiteBatch(pool)
  finiteRibbon(fx.rayRibbons)
  for(let i=1;i<=20;i++)tick(fx,cam,.14,i*.14)
  assert.equal(fx.entries.length,0)
  assert.ok(Object.values(fx.entryCounts).every(n=>n===0))
  assert.ok(fx.ray(pos,end,color))
})

test('clear hides everything immediately and reuses all geometry, buffers and slots',()=>{
  const {fx,cam,world,hands}=create(),state=scene()
  state.hazards=[{type:'nova',x:0,y:player().y,z:0,r:3,life:.5,span:1}]
  tick(fx,cam,.016,.016,true,state) // Warm the authoritative warning, not event geometry.
  const ids=geometryIds(world,hands),slots=[...fx.composite.bursts,...fx.composite.decals,...fx.composite.puffs]
  const buffers=[fx.trailRibbons.positions.array,fx.rayRibbons.positions.array]
  for(let round=0;round<12;round++){
    fx.event({type:'blast',pos:{x:0,y:player().y,z:0},r:3},1);fx.fire(5)
    fx.muzzle(.016,new T.Vector3(.2,-.18,-.9),0);tick(fx,cam,.016,round+.02,true,state)
    fx.clear()
    assert.equal(fx.entries.length,0);assert.equal(fx.traceHistory.live.size,0)
    assert.equal(fx.fireTime,0);assert.equal(fx.lamp.intensity,0);assert.equal(fx.flash.visible,false)
    for(const layer of [...Object.values(fx.composite.layers),...Object.values(fx.composite.local)]){
      assert.equal(layer.mesh.count,0);assert.equal(layer.mesh.visible,false)
    }
    assert.ok(fx.marks.every(m=>!m.visible));assert.ok(fx.batches.every(b=>b.mesh.count===0&&!b.mesh.visible))
    assert.equal(fx.trailRibbons.mesh.geometry.drawRange.count,0)
    assert.equal(fx.rayRibbons.mesh.geometry.drawRange.count,0)
    assert.deepEqual(geometryIds(world,hands),ids)
  }
  assert.deepEqual([...fx.composite.bursts,...fx.composite.decals,...fx.composite.puffs],slots)
  assert.equal(fx.trailRibbons.positions.array,buffers[0]);assert.equal(fx.rayRibbons.positions.array,buffers[1])
})

test('composite bursts have flash, true 3D lobes, drifting alpha smoke and grounded residue',()=>{
  const fx=new CompositeFX(new T.Scene(),new T.Group()),map=maps[0],p={x:0,y:ground(map,0,0),z:0}
  fx.burst(p,'blast',3,color,undefined,map);fx.draw(.016,.016,true)
  for(const name of ['core','fire','energy','smoke','decal'])assert.ok(fx.layers[name].mesh.count>0,name)
  assert.equal(fx.layers.fire.mesh.geometry.type,'LatheGeometry')
  assert.equal(fx.layers.energy.mesh.geometry.type,'SphereGeometry')
  assert.equal(fx.layers.smoke.mesh.material.blending,T.NormalBlending)
  assert.equal(fx.layers.smoke.mesh.material.depthWrite,false)
  assert.ok(fx.layers.fire.mesh.material.vertexShader.includes('p.xz'))
  const matrix=new T.Matrix4();fx.layers.smoke.mesh.getMatrixAt(0,matrix);const before=new T.Vector3().setFromMatrixPosition(matrix)
  fx.draw(.14,.156,true);fx.layers.smoke.mesh.getMatrixAt(0,matrix)
  assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(before)>.05)
  assert.equal(fx.layers.core.mesh.count,0)
  assert.ok(fx.layers.smoke.params.getZ(0)>0&&fx.layers.smoke.params.getZ(0)<.24)
  for(let i=0;i<40;i++)fx.draw(.14,.3+i*.14,true)
  assert.equal(alive(fx.bursts).length,0);assert.equal(alive(fx.decals).length,0)
})

test('blast, meteor, ember, ultimate and named fusions differ structurally on both presets',()=>{
  function signature(kind,high){
    const fx=new CompositeFX(new T.Scene(),new T.Group())
    fx.burst(pos,kind,3);fx.draw(.016,.016,high)
    const counts=Object.fromEntries(Object.entries(fx.layers).map(([k,v])=>[k,v.mesh.count]))
    const transforms=Object.fromEntries(Object.entries(fx.layers).filter(([,v])=>v.mesh.count).map(([k,v])=>[k,Array.from(v.mesh.instanceMatrix.array.subarray(0,16))]))
    for(const layer of Object.values(fx.layers))finiteBatch(layer)
    return {counts,transforms}
  }
  for(const high of [true,false]){
    const sig=Object.fromEntries(['blast','meteor','ember','ultimate','flashover','overload','shatter'].map(k=>[k,signature(k,high)]))
    assert.equal(new Set(Object.values(sig).map(s=>JSON.stringify(s))).size,7)
    for(const s of Object.values(sig)){assert.ok(s.counts.core>0);assert.ok(s.counts.smoke>0);assert.ok(s.counts.energy>0)}
    assert.equal(sig.overload.counts.fire,0);assert.ok(sig.overload.counts.crystal>0)
    assert.equal(sig.shatter.counts.fire,0);assert.ok(sig.shatter.counts.crystal>0)
    assert.ok(sig.ultimate.counts.fire>0&&sig.ultimate.counts.crystal>0)
    assert.notDeepEqual(sig.meteor.transforms.fire,sig.ember.transforms.fire)
  }
  assert.ok(signature('blast',false).counts.fire<signature('blast',true).counts.fire)
})

test('kill and interrupt priority survives shield/armor accents and fusion composites',()=>{
  for(const layer of ['shield','armor'])for(const extra of [{kill:true,reaction:'overload'},{stun:true,reaction:'shatter'},
    {reaction:'flashover'},{reaction:'overload'},{reaction:'shatter'}]){
    const {fx}=create();fx.hit({pos,layer,broken:true,...extra})
    assert.ok(fx.entries.some(e=>e.type==='hitRing'))
    if(extra.kill||extra.stun)assert.equal(alive(fx.composite.bursts).length,0)
    else assert.equal(alive(fx.composite.bursts)[0].kind,extra.reaction)
    assert.ok(fx.entries.some(e=>e.type==='shard'))
  }
})

test('surface marks honor normals, actual triangle slope, bridge layer, bounds and cap',()=>{
  const map={w:8,d:8,terrain:new Float32Array(17*17).fill(2),blocks:[],bridge:{x:0,w:2,lo:-3,hi:3,y:8}}
  const fx=new CompositeFX(new T.Scene(),new T.Group())
  assert.equal(fx.surfaceMark({x:0,y:5,z:0},undefined,{map}),false)
  assert.equal(fx.surfaceMark({x:9,y:2,z:0},undefined,{map}),false)
  assert.equal(fx.surfaceMark(pos,{x:0,y:0,z:0},{map}),false)
  assert.ok(fx.surfaceMark({x:0,y:2,z:0},undefined,{map}));assert.ok(Math.abs(fx.decals[0].p.y-2.018)<1e-6)
  assert.ok(fx.surfaceMark({x:0,y:8,z:0},undefined,{map}));assert.ok(Math.abs(fx.decals[1].p.y-8.018)<1e-6)
  assert.equal(fx.surfaceMark({x:1.99,y:8,z:0},undefined,{map,r:.8}),false)
  assert.ok(fx.surfaceMark({x:2,y:4,z:0},{x:-1,y:0,z:0},{map,r:.3}))
  assert.ok(new T.Vector3(0,0,1).applyQuaternion(fx.decals[2].q).distanceTo(new T.Vector3(-1,0,0))<1e-6)
  assert.equal(fx.decals[2].p.x,1.982)
  for(let i=0;i<2000;i++)fx.surfaceMark({x:0,y:2,z:0},undefined,{map})
  assert.equal(alive(fx.decals).length,FX_CAPS.decals)
  for(let i=0;i<17;i++)for(let j=0;j<17;j++)map.terrain[i*17+j]=2+(j-8)*.2+(i-8)*.1
  map.bridge=null
  const hit=contactSurface({x:.2,y:2.09,z:.5},map)
  assert.ok(hit);assert.ok(hit.n.distanceTo(new T.Vector3(-.2,1,-.1).normalize())<1e-6)
  assert.equal(contactSurface({x:.2,y:3,z:.5},map),null)
})

test('muzzle families use exact hands-local barrel, multilateral geometry and micro-smoke; ADS stays dim',()=>{
  const {fx}=create(),barrel=new T.Vector3(.2,-.17,-.91),seen=new Set()
  for(const g of guns){
    fx.clear();fx.fire(g.id);fx.muzzle(.016,barrel,0)
    assert.ok(fx.flash.position.equals(barrel));assert.ok(fx.lamp.position.equals(barrel))
    assert.ok(fx.composite.puffs[0].p.equals(barrel))
    const local=fx.composite.local
    const count=local.fire.mesh.count+local.energy.mesh.count
    assert.ok(count>=2);assert.equal(local.smoke.mesh.count,1)
    seen.add(muzzleFamily(g))
    for(const pool of Object.values(local))finiteBatch(pool)
    fx.fire(g.id);fx.muzzle(.016,barrel,1)
    assert.ok(fx.flash.material.opacity<.04);assert.ok(fx.lamp.intensity<.25)
  }
  assert.equal(seen.size,7)
  for(let i=0;i<1000;i++)fx.fire(5)
  fx.muzzle(.016,barrel,0)
  assert.equal(alive(fx.composite.puffs).length,8)
  for(let i=0;i<20;i++)fx.muzzle(.016,barrel,0)
  assert.equal(fx.composite.local.smoke.mesh.count,0)
})

test('optional shotTrace ADS helper and styled rays remain finite, short-cored and independently bounded',()=>{
  const {fx,cam}=create()
  assert.equal(fx.shotTrace(pos,end,0,{ads:1}),false)
  assert.ok(fx.shotTrace(pos,end,0,{ads:1,adsTracers:true}))
  assert.ok(fx.shotTrace(pos,end,2))
  for(const bad of [{x:NaN,y:0,z:0},{x:Infinity,y:0,z:0},{x:1e300,y:0,z:0}])assert.equal(fx.ray(pos,bad,color),false)
  assert.equal(fx.ray(pos,end,color,.02,0),false)
  tick(fx,cam)
  assert.equal(fx.rayRibbons.pathCount,2);finiteRibbon(fx.rayRibbons);finiteBatch(fx.transientRays)
  assert.ok(fx.transientRays.mesh.count>=4)
  fx.clear();fx.event({type:'bolt',from:pos,to:end,gun:11,hero:0,mode:'tether'},1)
  assert.equal(fx.entries.length,1);assert.equal(fx.entries[0].style,'ribbon');assert.equal(fx.entries[0].color,guns[11].color)
  fx.event({type:'bolt',from:pos,to:end,hero:2,discipline:'ultimate'},1)
  assert.equal(alive(fx.composite.bursts)[0].kind,'ultimate')
  const map=maps[0],deckPoint={x:0,y:ground(map,0,0),z:0}
  assert.ok(fx.impactMiss(pos,deckPoint,guns[0]));assert.equal(fx.impactMiss(pos,{x:0,y:deckPoint.y+3,z:0},guns[0]),false)
})

test('connected ribbon join centers coincide with supplied history, including camera-parallel sections',()=>{
  const pool=new RibbonPool(new T.Scene()),cam=camera(),history=[new T.Vector3(0,0,0),new T.Vector3(1,2,-1),new T.Vector3(4,2,-3)]
  pool.begin();assert.ok(pool.put(history,3,cam,.1,color));pool.flush();finiteRibbon(pool)
  assert.equal(pool.indices,12)
  for(let j=0;j<3;j++)for(const [axis,key] of [[0,'x'],[1,'y'],[2,'z']]){
    const a=pool.positions.array[j*6+axis],b=pool.positions.array[j*6+3+axis]
    assert.ok(Math.abs((a+b)/2-history[j][key])<1e-6)
  }
  pool.begin();assert.ok(pool.put([cam.position.clone(),cam.position.clone().add(new T.Vector3(0,1,0))],2,cam,.1,color));finiteRibbon(pool)
})

test('moving trace histories are sampled, finite, bounded, stale/teleport-safe and clearable',()=>{
  const history=new TraceHistory(),all=Array.from({length:1100},(_,id)=>({id,gun:9,mode:'return',x:0,y:1,z:0}))
  history.begin(0,all)
  for(const d of all)history.sample(d,0)
  assert.equal(history.live.size,96)
  const d=all[0]
  for(let j=1;j<=100;j++){d.x=j*.04;history.begin(j*.01,all);history.sample(d,j*.01)}
  const f=history.live.get(0);assert.equal(f.count,16);assert.equal(f.p[f.count-1].x,4)
  d.x=40;history.sample(d,1.01);assert.equal(f.count,1)
  d.x=41;history.sample(d,2);assert.equal(f.count,1)
  d.history=[{x:0,y:1,z:0},{x:1,y:2,z:-1},{x:2,y:1,z:-2}];d.x=2;d.y=1;d.z=-2
  history.sample(d,2.01);assert.equal(f.count,3);assert.ok(f.p[1].equals(new T.Vector3(1,2,-1)))
  history.begin(2.02,[]);assert.equal(history.live.size,0)
  history.clear();assert.ok(history.slots.every(f=>f.count===0&&f.id===null))
})

test('fresh burst cores and short-lived shot traces survive a long first-frame hitch',()=>{
  const {fx,cam}=create()
  fx.burst(pos,'blast',3,color);fx.ray(pos,end,color,.02,.065,'ribbon')
  tick(fx,cam,.14,.14,false)
  assert.equal(fx.composite.layers.core.mesh.count,1)
  assert.equal(fx.rayRibbons.pathCount,1)
  tick(fx,cam,.14,.28,false)
  assert.equal(fx.composite.layers.core.mesh.count,0);assert.equal(fx.rayRibbons.pathCount,0)
})

test('low preset lowers muzzle decoration without removing distinct fire/electric silhouettes',()=>{
  const {fx,cam}=create(),barrel=new T.Vector3(.2,-.2,-1)
  fx.fire(1);fx.muzzle(.016,barrel,0);const high=fx.composite.local.fire.mesh.count
  fx.clear();tick(fx,cam,.016,.016,false);fx.fire(1);fx.muzzle(.016,barrel,0)
  assert.ok(fx.composite.local.fire.mesh.count<high);assert.ok(fx.composite.local.fire.mesh.count>=3)
  fx.fire(4);fx.muzzle(.016,barrel,0)
  assert.equal(fx.composite.local.fire.mesh.count,0);assert.ok(fx.composite.local.energy.mesh.count>=2)
})

test('draw preserves all 96 moving gameplay traces at low quality, alongside warning meshes and event spam',()=>{
  const {fx,cam}=create(),state=scene(),p=player()
  state.traces=Array.from({length:96},(_,id)=>({id,gun:9,mode:'return',x:id%8,y:p.y+1,z:Math.floor(id/8)*.2,
    history:[{x:id%8-.2,y:p.y+.9,z:Math.floor(id/8)*.2},{x:id%8-.1,y:p.y+1,z:Math.floor(id/8)*.2}]}))
  state.hazards=[{type:'nova',x:0,y:p.y,z:0,r:3,life:.5,span:1}]
  for(let i=0;i<1000;i++){fx.ray(pos,end,color,.03,.1,0);fx.spark(pos,color,32)}
  tick(fx,cam,.016,.016,false,state)
  assert.equal(fx.trailRibbons.pathCount,96);assert.equal(fx.traceHeads.mesh.count,96)
  assert.ok(fx.marks.some(m=>m.visible));finiteRibbon(fx.trailRibbons)
  const ids=geometryIds(fx.world)
  for(let i=1;i<20;i++){for(const d of state.traces)d.x+=.01;tick(fx,cam,.016,.016+i*.016,false,state)}
  assert.deepEqual(geometryIds(fx.world),ids)
  assert.equal(fx.trailRibbons.pathCount,96);assert.equal(fx.traceHistory.live.size,96)
})
