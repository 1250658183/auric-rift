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

test('蜂巢 indexes one hex chamber per shot, then rotates the nest out on reload',()=>{
  const {step,part}=rig(12)
  step({fire:1})
  assert.ok(part('barrel').rotation.z>1)
  step({},16)
  assert.equal(part('barrel').rotation.z,0)
  const seated=part('mag').position.clone()
  step({reload:.48})
  assert.ok(part('mag').position.x<seated.x-.18)
  assert.ok(part('mag').rotation.y< -1)
  step({reload:1})
  assert.ok(part('mag').position.distanceTo(seated)<1e-6)
})

test('烽灯 lifts the lantern clear of its latched cage, rotating around fixed hinge pins',()=>{
  const {part,step}=rig(13)
  const hinge=part('hatch').position.clone()
  const capsule=part('mag').position.clone()
  step({reload:.45})
  assert.ok(part('hatch').position.equals(hinge))
  assert.ok(part('hatch').rotation.x>.55)
  assert.ok(part('mag').position.y>capsule.y+.14)
  step({reload:0,fire:1,alt:true},7)
  assert.ok(part('bolt').rotation.x<-.36)
  assert.ok(part('bolt').scale.x>1)
  assert.ok(part('mag').position.equals(capsule))
})

test('弦月 keeps both string tips anchored while the hand and nock follow the draw',()=>{
  const {arms,step,part}=rig(14)
  const string=part('bolt'),arrow=part('mag'),hand=arms.root.getObjectByName('trigger')
  for(const wind of [0,.25,.52,.81,1]){
    step({wind,ads:wind})
    for(const sign of [-1,1]){
      const tip=string.localToWorld(new Vector3(.085,sign*.55,-.232))
      const limb=string.parent.localToWorld(new Vector3(.085,sign*.55,-.232))
      assert.ok(tip.distanceTo(limb)<1e-6)
    }
    assert.ok(arrow.getWorldPosition(new Vector3()).distanceTo(string.localToWorld(new Vector3(0,.04,0)))<1e-6)
    assert.ok(hand.position.distanceTo(arrow.localToWorld(new Vector3(.039,.058,.046)))<1e-6)
    assert.equal(part('collimator').material.uniforms.tension.value,wind)
  }
  step({wind:0,fire:1})
  assert.equal(arrow.visible,false)
  step({},10)
  assert.equal(arrow.visible,true)
})

test('风墙 deploys both fan leaves together, opens wider on V and folds for the tablet',()=>{
  const {step,part}=rig(15)
  const left=part('bolt'),right=part('hatch')
  const rest=left.scale.x
  step({fire:1},7)
  const primary=left.scale.x
  assert.ok(primary>rest)
  step({fire:2,alt:true},7)
  assert.ok(left.scale.x>primary+.5)
  assert.equal(right.scale.x,left.scale.x)
  assert.equal(right.rotation.z,-left.rotation.z)
  step({reload:.4,alt:false},36)
  assert.ok(left.scale.x<rest*.4&&right.scale.x===left.scale.x)
})

test('蚀刻 stamps the rail forward with a delayed strike, then rolls the head on V',()=>{
  const {step,part}=rig(16)
  const shuttle=part('bolt')
  step({fire:1})
  const start=shuttle.position.z
  step({},7)
  assert.ok(start-shuttle.position.z>.22)
  step({},33)
  assert.ok(Math.abs(shuttle.position.z)<1e-6)
  step({fire:2,alt:true},7)
  assert.ok(shuttle.rotation.z>1.4)
})

test('双汐 alternates physical emitters with the shot serial and restores support grip on swap',()=>{
  const {arms,step,part}=rig(17)
  const support=arms.root.getObjectByName('support')
  const mirrored=support.geometry
  for(const fire of [1,2,3,4,8,9]){
    step({fire})
    const emitter=part(fire%2?'barrel':'bolt')
    assert.ok(arms.muzzle.distanceTo(emitter.localToWorld(new Vector3(0,0,-.48)))<1e-6)
    assert.equal(Math.sign(arms.muzzle.x),fire%2?1:-1)
    assert.equal(support.scale.x,-1)
  }
  step({catalog:0})
  assert.notEqual(support.geometry,mirrored)
  assert.equal(support.scale.x,1)
})
