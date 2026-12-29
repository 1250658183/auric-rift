import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {EYE} from '../shared/rules.js'
import {createArms} from '../src/arms.js'
import {weapon,visuals} from '../src/armory/weapons.js'
import {metal} from '../src/armory/forge.js'
import {workshop} from '../src/scenery/materials.js'
import {WeaponLight,shelter} from '../src/weapon-light.js'

function rig(zone=0,held=new T.Group()){
  const root=new T.Group(),env={root,...workshop(zone,root,true)}
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(),map=maps[zone]
  const light=new WeaponLight(scene,held)
  const move=(x,z,y=ground(map,x,z))=>cam.position.set(x,y+EYE,z)
  const step=(dt=1/60,basic=false)=>light.update(env,map,cam,dt,basic)
  move(0,map.d-4)
  return {env,map,scene,cam,light,move,step}
}
function patch(material){
  const shader={...T.ShaderLib.phong,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}

test('hand light uses the actual four world palettes, independently of world materials and camera offset',()=>{
  const colors=new Set()
  for(const {index} of maps){
    const {env,cam,scene,light,step}=rig(index)
    const {key,rim,sky,uniforms:u}=light
    const origin=env.light.position.clone(),ambient=env.root.children.find(o=>o.isHemisphereLight)
    const fill=ambient.color.clone(),under=ambient.groundColor.clone()
    env.light.target.position.copy(cam.position).round()
    env.light.position.add(env.light.target.position)
    step()
    assert.ok(key.position.distanceTo(origin.clone().normalize())<1e-8)
    assert.equal(light.shade,0)
    assert.ok(ambient.color.equals(fill)&&ambient.groundColor.equals(under))
    assert.notEqual(ambient,sky)
    assert.equal(scene.children.length,3)
    assert.ok([key,rim,sky].every(l=>l.parent===scene&&!l.castShadow))
    colors.add(u.handSky.value.getHex())
    if(index===1)assert.ok(sky.color.g>sky.color.r&&rim.color.b>rim.color.r)
    if(index===2)assert.ok(sky.color.r>sky.color.g&&u.handFloor.value.r>u.handFloor.value.b*3)
  }
  assert.equal(colors.size,4)
})

test('sun, horizon and rim rotate in camera space and damp a sudden turn without changing aim',()=>{
  const {env,cam,light,step}=rig(2)
  step()
  const start=light.key.position.clone(),rim=light.rim.position.clone()
  cam.rotation.set(.51,-2.8,.012,'YXZ')
  const q=cam.quaternion.clone(),inv=q.clone().invert()
  const final=env.light.position.clone().normalize().applyQuaternion(inv)
  step()
  assert.ok(light.key.position.distanceTo(start)>.01&&light.key.position.distanceTo(final)>.1)
  for(let i=0;i<60;i++)step()
  assert.ok(light.key.position.distanceTo(final)<1e-6)
  assert.ok(light.rim.position.distanceTo(rim.applyQuaternion(inv))<1e-6)
  assert.ok(light.sky.position.distanceTo(new T.Vector3(0,1,0).applyQuaternion(inv))<1e-6)
  assert.ok(cam.quaternion.equals(q))
})

test('actual gate throws a directional shadow, with identical elapsed-time adaptation at 30/60/120 Hz',()=>{
  for(const hz of [30,60,120]){
    const {map,light,step,move}=rig()
    step()
    const {x,z}=map.bazaar.gate[0],sun=light.sun.clone(),direct=light.key.intensity
    move(x-sun.x*6,z-sun.z*6)
    for(let i=0;i<hz/10;i++)step(1/hz)
    assert.ok(Math.abs(light.shade-(1-Math.exp(-1)))<1e-7)
    assert.equal(light.shelter,0)
    assert.ok(light.key.intensity<direct*.55)
    move(0,map.d-4)
    step(1/hz)
    assert.ok(light.shade>.4&&light.shade<.63)
    for(let i=0;i<hz;i++)step(1/hz)
    assert.ok(light.shade<.001)
  }
})

test('shop, doors, bridge and upper deck differ even with the low quality single-sample fallback',()=>{
  const {map,cam,move,step,light}=rig()
  const {shop,doors}=map.bazaar
  move(shop.x,shop.z)
  step(1/60,true)
  assert.equal(light.shelter,1)
  assert.ok(light.shade>=.86)
  assert.equal(light.uniforms.handFine.value,0)
  assert.equal(shelter(map,{...shop,y:shop.top+1}),0)
  const edge=shelter(map,doors.front)
  assert.ok(edge>0&&edge<1)
  for(const m of maps){
    const b=m.bridge,z=(b.lo+b.hi)/2
    cam.position.set(b.x,ground(m,b.x,z)+EYE,z)
    assert.equal(shelter(m,cam.position),1)
    cam.position.y=b.y+EYE
    assert.equal(shelter(m,cam.position),0)
  }
})

test('adaptive quality fades the fine reflection and knurling without replacing the material program',()=>{
  const {light,step}=rig()
  const {material,uniforms:{handFine}}=light,version=material.version
  step()
  assert.equal(handFine.value,1)
  step(1/60,true)
  assert.ok(handFine.value>.8&&handFine.value<1)
  for(let i=0;i<40;i++)step(1/60,true)
  assert.ok(handFine.value<.005)
  step()
  assert.ok(handFine.value>.005&&handFine.value<.2)
  assert.equal(light.material,material)
  assert.equal(material.version,version)
})

test('all held rigs reuse one shader and atlas, without modifying cached world instances, optics or muzzle',()=>{
  const arms=createArms(),worldGun=weapon(12),{light,step}=rig(1,arms.root)
  const shared=metal(),original=shared.onBeforeCompile,worldRotor=worldGun.rotor.material
  const near=patch(light.material),far=patch(shared)
  assert.equal(near.uniforms.scars.value,far.uniforms.scars.value)
  assert.equal(light.material.map,shared.map)
  assert.notEqual(light.material.customProgramCacheKey(),shared.customProgramCacheKey())
  assert.doesNotMatch(far.fragmentShader,/handSky/)
  assert.match(near.fragmentShader,/handSky/)
  assert.match(near.fragmentShader,/if\(vFinish.y>.0\)outgoingLight=diffuseColor.rgb\*vFinish.y/)
  for(const {id,count,family} of visuals){
    arms.update({catalog:id,gun:family,ammo:count,hero:0,ads:1},1/60,1)
    const get=name=>arms.root.getObjectByName('gun'+id).getObjectByName(name)
    const muzzle=arms.muzzle.clone(),lens=get('collimator').material
    const charge=get('charge').geometry.drawRange.count
    const rotor=get('rotor').material,glow=rotor.emissive.clone()
    step()
    step(1/60,true)
    assert.equal(get('receiver').material,light.material)
    assert.equal(rotor.onBeforeCompile,light.material.onBeforeCompile)
    assert.ok(rotor.emissive.equals(glow))
    assert.equal(get('collimator').material,lens)
    assert.equal(get('charge').geometry.drawRange.count,charge)
    assert.ok(arms.muzzle.equals(muzzle))
  }
  assert.equal(arms.root.getObjectByName('trigger').material,light.material)
  assert.equal(worldRotor.onBeforeCompile,original)
  assert.equal(worldGun.receiver.material,shared)
  assert.equal(weapon(12).receiver.material,shared)
  assert.equal(shared.onBeforeCompile,original)
})
