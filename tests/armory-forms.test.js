import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Box3} from 'three'
import {createArms} from '../src/armory/first-person.js'
import {guns} from '../shared/weapons.js'

function rig(id,extra={}){
  const arms=createArms()
  const pose={catalog:id,hero:0,gun:guns[id].model,aspect:16/9,ammo:guns[id].mag,capacity:guns[id].mag,fire:0,...extra}
  let clock=0
  function step(fields={},frames=1){
    Object.assign(pose,fields)
    for(let frame=0;frame<frames;frame++)arms.update(pose,1/60,clock+=1/60)
    arms.root.updateMatrixWorld(true)
  }
  step()
  const gun=arms.root.getObjectByName('gun'+id)
  return {arms,step,gun,part:name=>gun.getObjectByName(name)}
}

test('the moon blade travels through a right-to-left slashing arc and recovers before the next throw',()=>{
  const {arms,step,gun}=rig(9)
  const before=arms.muzzle.clone()
  assert.ok(before.x>.15&&before.y>.35)
  assert.equal(arms.root.getObjectByName('support').visible,false)
  const hand=gun.position.clone()
  step({fire:1},11)
  assert.ok(arms.muzzle.x<-.5&&arms.muzzle.y<-.25)
  assert.ok(hand.x-gun.position.x>.3)
  step({},31)
  assert.ok(arms.muzzle.distanceTo(before)<.02)
  step({reload:.41})
  assert.equal(arms.root.getObjectByName('support').visible,true)
})

test('casting uses one open palm and counter-rotating satellites, then restores the normal grip on swap',()=>{
  const {arms,part,step}=rig(6)
  const trigger=arms.root.getObjectByName('trigger'),support=arms.root.getObjectByName('support')
  const hand=trigger.geometry,rotation=part('barrel').rotation.z
  assert.equal(support.visible,false)
  step({},18)
  assert.ok(part('barrel').rotation.z>rotation&&part('bolt').rotation.z<0)
  const start=trigger.position.z
  step({fire:1},5)
  assert.ok(trigger.position.z<start-.055)
  assert.ok(part('barrel').scale.x>1.18)
  step({catalog:0})
  assert.notEqual(trigger.geometry,hand)
  assert.ok(support.visible)
  step({catalog:6})
  assert.equal(trigger.geometry,hand)
})

test('scope gauge and contracting bow follow true weapon charge without disturbing the center',()=>{
  const {part,step}=rig(3,{ads:1})
  const glass=part('collimator')
  for(const wind of [.35,.65,1,0]){
    step({wind})
    const center=glass.getWorldPosition(new Vector3())
    assert.ok(Math.hypot(center.x,center.y)<1e-6)
    assert.equal(glass.material.uniforms.tension.value,wind)
    assert.ok(Math.abs(part('bolt').scale.x-(1-.34*wind))<1e-6)
  }
})

test('beam forks separate on fire and vent only calls out the last two usable charges',()=>{
  const {part,step}=rig(11,{ammo:3,color:'#aaef5e'})
  const light=part('rotor').material.emissive
  const span=()=>part('barrel').position.x-part('bolt').position.x
  const initial=span()
  assert.ok(light.g>light.r)
  step({fire:1,ammo:2})
  assert.ok(span()>initial+.04)
  assert.ok(light.r>light.g)
  step({ammo:1})
  assert.ok(light.r>light.g)
  step({ammo:0},20)
  assert.ok(light.g>light.r)
  assert.ok(span()>initial,'empty chamber locks the jaws open')
  step({ammo:10})
  assert.ok(Math.abs(span()-initial)<1e-6)
})

test('shotgun feeds a round shell while launcher rotates its complete jacket and cracks at the hinge',()=>{
  const shotgun=rig(1),launcher=rig(5)
  const shell=new Box3().setFromBufferAttribute(shotgun.part('mag').geometry.attributes.position).getSize(new Vector3())
  assert.ok(shell.z>1.8*shell.x&&Math.abs(shell.x-shell.y)<1e-3)
  shotgun.step({reload:.48})
  assert.ok(shotgun.part('mag').position.y<-.46)
  launcher.step({fire:1})
  assert.ok(launcher.part('barrel').rotation.z>.25)
  launcher.step({reload:.42},25)
  assert.equal(launcher.part('barrel').rotation.z,0)
  assert.ok(launcher.part('barrel').rotation.x<-.64)
})

test('single-shell reload holds the stock steady across shells and lets an interrupting shot recover instantly',()=>{
  const {gun,step}=rig(1,{ammo:1})
  step({reload:.7},14)
  const roll=gun.rotation.z
  step({reload:.05,ammo:2})
  assert.ok(Math.abs(gun.rotation.z-roll)<.02)
  step({reload:0,fire:1})
  assert.ok(Math.abs(gun.rotation.z)<.16)
})
