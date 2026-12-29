import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createArms,createAlly} from '../src/arms.js'
import {tracks} from '../src/armory/weapons.js'

function verifyGeometry(root,drawLimit,triangleLimit){
  let draws=0,triangles=0
  root.traverseVisible(o=>{
    if(!o.isMesh)return
    const g=o.geometry
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),o.name)
    assert.ok(g.index.array.every(x=>x<g.attributes.position.count),o.name)
    draws++
    triangles+=g.index.count/3
  })
  assert.ok(draws>0&&draws<=drawLimit,draws+' draws')
  assert.ok(triangles>0&&triangles<=triangleLimit,triangles+' triangles')
}

test('3D sights remain centered under turn, stride, air, strafe and recoil',()=>{
  const hands=createArms()
  for(const [gun,spec] of tracks.entries()){
    const receiver=hands.root.getObjectByName('gun'+gun)
    const lens=receiver.getObjectByName('collimator')
    const barrel=receiver.getObjectByName('barrel')
    for(const aspect of [.67,1,16/9,21/9]){
      const camera=new T.PerspectiveCamera(62,aspect,.01,8)
      for(let j=0;j<35;j++){
        const p={gun,aspect,fire:Math.floor(j/8),hero:gun,ads:1,move:1,air:true,vy:3,strafe:-1,dx:3,dy:-2,stride:j/10}
        hands.update(p,1/60,j/60)
        const center=lens.getWorldPosition(new T.Vector3()).project(camera)
        assert.ok(Math.hypot(center.x,center.y)<1e-6)
        assert.ok(center.z>0&&center.z<1)
        const muzzle=barrel.localToWorld(new T.Vector3(0,0,spec.muzzle))
        assert.ok(muzzle.distanceTo(hands.muzzle)<1e-6)
      }
    }
    for(let j=0;j<60;j++)hands.update({gun,fire:4,hero:gun,ads:1},1/60,j/60)
    assert.ok(barrel.position.z<1e-6)
    verifyGeometry(hands.root,12,45000)
  }
})

test('magazine, pump action, ejection timing and live ammo display follow the gun',()=>{
  const hands=createArms()
  const cases=()=>hands.root.children.filter(o=>o.name==='ejecta'&&o.visible).length
  for(const [gun,spec] of tracks.entries()){
    const receiver=hands.root.getObjectByName('gun'+gun)
    const mag=receiver.getObjectByName('mag')
    const panel=receiver.getObjectByName('charge').geometry
    const p={gun,fire:0,ammo:0,capacity:spec.count*2}
    hands.update(p,1/60,0)
    const digits=panel.drawRange.count
    assert.equal(digits,14*6)
    assert.ok(panel.attributes.color.getX(0)>panel.attributes.color.getY(0))
    p.ammo=spec.count
    hands.update({...p,reload:.5},1/60,0)
    assert.ok(mag.position.y<-.4)
    assert.ok(panel.drawRange.count>digits&&panel.drawRange.count<panel.index.count)
    p.capacity=spec.count
    hands.update(p,1/60,0)
    assert.equal(panel.drawRange.count,panel.index.count)
    assert.ok(mag.position.y>-.1)
    p.fire++
    for(let j=1;j<=60;j++){
      hands.update(p,1/60,j/60)
      if(j===1)assert.ok(receiver.getObjectByName('barrel').position.z>.01)
      if(j===4)assert.equal(cases(),gun===0?1:0)
      if(j===12){
        assert.equal(cases(),gun===2?0:1)
        if(gun===1)assert.ok(receiver.getObjectByName('bolt').position.z>.1)
      }
    }
    assert.equal(cases(),0)
  }
})

test('swap conceals the outgoing weapon before selecting the incoming one',()=>{
  const a=createArms()
  for(const [gun,swap,visible] of [[0,0,0],[2,.4,0],[2,.88,0],[2,1,2],[2,.3,2],[2,0,2]]){
    a.update({gun,swap},1/60,0)
    const guns=a.root.children.filter(n=>n.name.startsWith('gun')&&n.visible)
    assert.deepEqual(guns.map(n=>n.name),['gun'+visible])
  }
})

test('ally rigs share geometry, keep independent cloth poses and kneel on the ground',()=>{
  for(const hero of [0,1,2]){
    const a=createAlly(hero),b=createAlly(hero)
    const scarf=a.root.getObjectByName('scarf'),other=b.root.getObjectByName('scarf')
    assert.equal(scarf.geometry,other.geometry)
    assert.notEqual(scarf.morphTargetInfluences,other.morphTargetInfluences)
    const grip=a.root.getObjectByName('grip')
    for(const pitch of [-1,0,.98]){
      a.update({gun:hero,pitch},1/60,0)
      grip.updateWorldMatrix(true,false)
      const ray=new T.Vector3(0,0,-1).transformDirection(grip.matrixWorld)
      assert.ok(Math.abs(Math.atan2(ray.y,-ray.z)-pitch)<1e-5)
    }
    for(const vy of [-32,0,32]){
      a.update({gun:hero,pitch:-.36,air:true,flight:1,move:1,vy,forward:.68,strafe:.6},1/60,.42)
      a.root.updateMatrixWorld(true)
      const ray=new T.Vector3(0,0,-1).transformDirection(grip.matrixWorld)
      assert.ok(Math.abs(Math.atan2(ray.y,-ray.z)+.36)<1e-5)
      assert.ok(new T.Box3().setFromObject(a.root,true).min.y>.01)
    }
    for(const down of [false,true]){
      for(let j=0;j<90;j++)a.update({gun:hero,down},1/60,j/60)
      a.root.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(a.root,true)
      assert.ok(Math.abs(bounds.min.y)<.015)
      assert.ok(down?bounds.max.y<1.7:bounds.max.y>1.8&&bounds.max.y<2.2)
    }
    verifyGeometry(a.root,19,25000)
  }
})

test('expansion rigs are lazy and fit the existing visible arm geometry budget',()=>{
  const a=createArms()
  const loaded=()=>a.root.children.filter(part=>part.name.startsWith('gun'))
  assert.equal(loaded().length,3)
  for(let catalog=12;catalog<=17;catalog++){
    for(const ads of [0,1]){
      a.update({catalog,ads,hero:1,ammo:2,aspect:16/9},1/60,1)
      assert.equal(loaded().filter(part=>part.visible).length,1)
      verifyGeometry(a.root,12,45000)
    }
    assert.equal(loaded().length,catalog-8)
  }
})
