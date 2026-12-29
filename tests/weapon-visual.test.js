import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {guns} from '../shared/weapons.js'
import {weapon,visuals,animateWeapon} from '../src/armory/weapons.js'
import {createArms} from '../src/armory/first-person.js'
import {swing} from '../src/armory/forge.js'

const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,`${a} != ${b}`)
const mesh=(g,name)=>g.root.getObjectByName(name)
const visibleGun=arms=>arms.root.children.find(o=>o.visible&&o.name.startsWith('gun'))
const pose=(id,extra={})=>({catalog:id,gun:guns[id].model,fire:0,ammo:guns[id].mag,capacity:guns[id].mag,hero:0,aspect:1.78,...extra})
function geometrySignature(part){
  const hash=createHash('sha256')
  part.traverse(o=>{
    if(!o.isMesh)return
    for(const attr of [o.geometry.attributes.position,o.geometry.index]){
      hash.update(Buffer.from(attr.array.buffer,attr.array.byteOffset,attr.array.byteLength))
    }
  })
  return hash.digest('hex')
}
function state(g){
  return [g.barrel,g.bolt,g.mag,g.hatch].filter(Boolean).map(o=>[...o.position.toArray(),...o.rotation.toArray().slice(0,3),...o.scale.toArray(),o.visible])
}
function countDraws(root){let count=0;root.traverse(o=>{if(o.isMesh)count++});return count}
function centerHits(arms){
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1),.01,8)
  arms.root.updateMatrixWorld(true)
  const opaque=[]
  arms.root.traverse(o=>{
    if(!o.isMesh||o.material.transparent||o.material.colorWrite===false)return
    for(let p=o;p;p=p.parent)if(!p.visible)return
    opaque.push(o)
  })
  const hits=[]
  for(const x of [-.012,0,.012])for(const y of [-.012,0,.012]){
    ray.ray.direction.set(x,y,-1).normalize()
    hits.push(...ray.intersectObjects(opaque,false))
  }
  return hits
}

test('18 catalog receivers and mechanisms differ by positions/indices, not just dye',()=>{
  const receivers=new Set(),assemblies=new Set()
  for(const s of visuals){
    const g=weapon(s.id)
    assert.equal(s.family,guns[s.id].model)
    assert.equal(s.count,guns[s.id].mag)
    assert.equal(g.root.userData.catalog,s.id)
    assert.equal(g.root.userData.structure,s.structure)
    assert.ok(mesh(g,'receiver').geometry.attributes.position.count>2000)
    receivers.add(geometrySignature(mesh(g,'receiver')))
    assemblies.add(['barrel','bolt','mag'].map(name=>geometrySignature(mesh(g,name))).join(':'))
    g.root.traverse(o=>{
      if(!o.isMesh)return
      for(const v of o.geometry.attributes.position.array)assert.ok(Number.isFinite(v))
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
      assert.ok(o.geometry.boundingSphere.radius>0)
    })
  }
  assert.equal(visuals.length,18)
  assert.equal(guns.length,visuals.length)
  assert.equal(receivers.size,visuals.length)
  assert.equal(assemblies.size,visuals.length)
  const priority=[2,3,5,9,10,11]
  assert.equal(new Set(priority.map(i=>visuals[i].structure)).size,6)
  assert.equal(new Set(priority.map(i=>visuals[i].action)).size,6)
  assert.equal(new Set(priority.map(i=>visuals[i].feed)).size,6)
  assert.equal(new Set(priority.map(i=>[visuals[i].sight,visuals[i].muzzle,visuals[i].support,visuals[i].mass].join(':'))).size,6)
})

test('priority silhouettes include a long truss, broad charge cradle and horizontal disc deck',()=>{
  const size=id=>new T.Box3().setFromObject(mesh(weapon(id),'receiver')).getSize(new T.Vector3())
  assert.ok(size(2).z>1.25)
  assert.ok(size(3).x>size(2).x)
  assert.ok(size(9).x>.29)
  assert.ok(size(10).x>.22)
  assert.ok(mesh(weapon(5),'mortar-tube'))
  assert.ok(mesh(weapon(10),'mine-tray'))
  assert.notEqual(geometrySignature(mesh(weapon(11),'bolt')),geometrySignature(mesh(weapon(0),'bolt')))
})

test('catalog10 has a low asymmetric open cradle, exposed flat payload and non-tubular muzzle',()=>{
  const g=weapon(10)
  animateWeapon(g,0,0,10,0,false)
  g.root.updateMatrixWorld(true)
  const bounds=(part,accept=()=>true)=>{
    const box=new T.Box3(),position=part.geometry.attributes.position,p=new T.Vector3()
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j)
      if(accept(p))box.expandByPoint(p)
    }
    assert.ok(!box.isEmpty())
    return box
  }
  const fore=bounds(g.receiver,p=>p.z<-.38&&p.z>-.615),size=fore.getSize(new T.Vector3())
  assert.ok(size.x>.3&&size.y<.11,'wide, low fore-end rather than a solid receiver box')
  assert.ok(fore.min.x<-.17&&fore.max.x<.14&&fore.max.y<.02)
  const facing=bounds(g.receiver,p=>p.x<-.145&&p.z<-.4&&p.z>-.6)
  const far=bounds(g.receiver,p=>p.x>.095&&p.z<-.4&&p.z>-.6)
  assert.ok(facing.max.y<-.058&&far.max.y>0,'lower camera-side guide exposes the deck')
  const barrel=bounds(g.barrel).getSize(new T.Vector3())
  const mortar=new T.Box3().setFromObject(mesh(weapon(5),'mortar-tube')).getSize(new T.Vector3())
  assert.ok(barrel.x>.21&&barrel.x>3.6*barrel.y&&barrel.y<mortar.y*.3)
  const payload=bounds(g.mag),flat=payload.getSize(new T.Vector3())
  assert.ok(flat.x>.22&&flat.y<.042&&flat.x>5.5*flat.y)
  assert.ok(payload.min.x<-.16&&payload.max.x<.08,'flat payload extends outboard of the receiver and hand')
  const tray=bounds(mesh(g,'mine-tray')).getSize(new T.Vector3())
  assert.ok(tray.x>.28&&tray.y<.03)
  for(const x of [-.12,-.06,0])for(const z of [-.455,-.42,-.39]){
    const ray=new T.Raycaster(new T.Vector3(x,.06,z),new T.Vector3(0,-1,0),0,.3)
    const hit=ray.intersectObjects([g.receiver,g.barrel,g.mag,mesh(g,'mine-tray')],false)[0]
    assert.ok(hit?.object===g.mag,`open deck at ${x},${z}: ${hit?.object.name}`)
  }
})

test('catalog10 camera rays see the payload and low guide in hip pose without blocking ADS',()=>{
  for(const aspect of [.45,.75,1.78,2.4]){
    const arms=createArms()
    arms.update(pose(10,{aspect,motion:0}),1/60,0)
    const gun=visibleGun(arms),mag=gun.getObjectByName('mag'),receiver=gun.getObjectByName('receiver')
    arms.root.updateMatrixWorld(true)
    const opaque=[]
    arms.root.traverse(o=>{
      if(!o.isMesh||o.material.transparent||o.material.colorWrite===false)return
      for(let p=o;p;p=p.parent)if(!p.visible)return
      opaque.push(o)
    })
    const cameraHit=(part,local)=>{
      const target=part.localToWorld(new T.Vector3(...local))
      const ray=new T.Raycaster(new T.Vector3(),target.normalize(),.01,8)
      const hit=ray.intersectObjects(opaque,false)[0]
      const at=hit?gun.worldToLocal(hit.point.clone()).toArray().map(v=>v.toFixed(4)).join(','):'no hit'
      assert.ok(hit?.object===part,`aspect=${aspect} ${part.name}: ${hit?.object.name} at ${at}`)
      return gun.worldToLocal(hit.point.clone())
    }
    for(const z of [-.025,.025])cameraHit(mag,[-.13,.018,z])
    const guide=cameraHit(receiver,[-.182,-.073,-.505])
    assert.ok(guide.x<-.145&&guide.y<-.04&&guide.z<-.39,'hit is the outboard guide, not the rear receiver')
    const support=arms.root.getObjectByName('support'),trigger=arms.root.getObjectByName('trigger')
    assert.ok(support.position.distanceTo(gun.localToWorld(new T.Vector3(0,-.075,-.464)))<1e-6)
    assert.ok(trigger.position.distanceTo(gun.localToWorld(new T.Vector3(0,.001,.004)))<1e-6)
    assert.ok(arms.muzzle.distanceTo(gun.localToWorld(new T.Vector3(0,0,-.741)))<1e-6)
    if(aspect===1.78){
      for(const [a,b] of gun.position.toArray().map((v,j)=>[v,[.281,-.301,-.521][j]]))near(a,b)
      for(const [a,b] of gun.rotation.toArray().slice(0,3).map((v,j)=>[v,[.088,.147,-.092][j]]))near(a,b)
    }
    arms.update(pose(10,{ads:1,aspect,motion:0}),1/60,0)
    assert.equal(centerHits(arms).length,0,`clear central ADS opening at aspect=${aspect}`)
    const sight=gun.getObjectByName('collimator').getWorldPosition(new T.Vector3())
    near(sight.x,0);near(sight.y,0);near(sight.z,-.399)
    near(arms.muzzle.x,0);near(arms.muzzle.y,-.157);near(arms.muzzle.z,-1.181)
  }
})

test('catalog10 keeps exact feed and trap-door transforms with one cached mesh per part',()=>{
  const g=weapon(10),other=weapon(10)
  assert.deepEqual(g.barrelRest.toArray(),[0,0,0])
  assert.deepEqual(g.boltRest.toArray(),[0,-.07,-.319])
  assert.deepEqual(g.muzzleLocal.toArray(),[0,0,-.741])
  assert.equal(g.bolt.children.length,1)
  assert.equal(g.bolt.children[0].name,'mine-tray')
  assert.equal(countDraws(g.root),8)
  for(const name of ['receiver','barrel','mine-tray','mag','hatch']){
    assert.equal(mesh(g,name).geometry,mesh(other,name).geometry)
    assert.equal(mesh(g,name).material,g.receiver.material)
  }
  for(const empty of [false,true])for(const r of [0,.245,.49,.84,1]){
    animateWeapon(g,r,.3,10,.4,empty)
    const open=swing(.065,.245,.724,.94,r),extract=swing(.221,.475,.515,.72,r)
    const chamber=empty?swing(.776,.859,.87,.935,r):0,locked=empty&&r===0?1:0,gate=Math.max(open,.3*locked)
    assert.deepEqual(g.bolt.position.toArray(),[0,-.07,-.319])
    near(g.bolt.rotation.x,-1.03*open);near(g.bolt.rotation.y,0);near(g.bolt.rotation.z,0)
    near(g.hatch.rotation.x,0);near(g.hatch.rotation.y,1.1*gate);near(g.hatch.rotation.z,-.66*gate-.29*chamber)
    const expected=new T.Vector3(-.047*extract,-.017-.21*extract,-.09+.067*extract)
      .applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(-1.03*open,0,0)))
      .add(new T.Vector3(0,-.07,-.319))
    assert.ok(g.mag.position.distanceTo(expected)<1e-6)
    near(g.mag.rotation.x,-1.03*open);near(g.mag.rotation.y,0);near(g.mag.rotation.z,-.23*extract)
    assert.equal(g.mag.visible,!(empty&&r>.475&&r<.515))
    near(g.barrel.position.x,0);near(g.barrel.position.y,0);near(g.barrel.position.z,.0153)
    assert.deepEqual(g.rotor.position.toArray(),[-.096,0,-.176])
  }
})

test('static geometry is shared, mutable gauges/glow are isolated, and draw budgets stay small',()=>{
  for(const s of visuals){
    const a=weapon(s.id),b=weapon(s.id)
    for(const name of ['receiver','rotor','mag'])assert.equal(mesh(a,name).geometry,mesh(b,name).geometry)
    assert.notEqual(mesh(a,'charge').geometry,mesh(b,'charge').geometry)
    assert.notEqual(a.rotor.material,b.rotor.material)
    assert.equal(a.rotor.material.onBeforeCompile,mesh(a,'receiver').material.onBeforeCompile)
    a.gauge(0,s.count);b.gauge(s.count,s.count)
    assert.ok(mesh(a,'charge').geometry.drawRange.count<mesh(b,'charge').geometry.drawRange.count)
    assert.ok(countDraws(a.root)<=(s.id<2?7:s.id===2?8:9))
  }
})

test('six priority reloads articulate their actual feed and chamber parts',()=>{
  for(const id of [2,3,5,9,10,11]){
    const g=weapon(id)
    animateWeapon(g,0,0,10,0,false)
    const resting=state(g)
    animateWeapon(g,.4,0,10,0,false)
    assert.notDeepEqual(state(g),resting)
    if(id===2)assert.ok(g.hatch.rotation.y>1&&g.bolt.position.z-g.boltRest.z>.07)
    if(id===3)assert.ok(g.hatch.rotation.x>1&&g.mag.position.y>.15&&g.bolt.scale.x>1.3)
    if(id===5)assert.ok(g.barrel.rotation.x<-.6&&g.mag.position.z>g.spec.mag)
    if(id===9)assert.ok(g.hatch.rotation.y>1&&g.mag.position.x<-.09)
    if(id===10)assert.ok(g.bolt.rotation.x<-.9&&g.mag.position.y<-.1)
    if(id===11)assert.ok(g.mag.position.x<-.24&&g.mag.rotation.y>.9)
    animateWeapon(g,1,0,10,0,false)
    assert.deepEqual(state(g),resting)
  }
})

test('empty and tactical reloads have distinct chamber/round states without changing progress',()=>{
  for(const s of visuals){
    const g=weapon(s.id)
    animateWeapon(g,.84,0,10,0,false);const tactical=state(g)
    animateWeapon(g,.84,0,10,0,true)
    assert.notDeepEqual(state(g),tactical,`${s.id} dry charging stroke`)
    animateWeapon(g,.49,0,10,0,false);assert.equal(g.mag.visible,true)
    animateWeapon(g,.49,0,10,0,true);assert.equal(g.mag.visible,false)
    animateWeapon(g,1,0,10,0,true);assert.equal(g.mag.visible,true)
  }
})

test('extra catalogs are lazy, preserve same-family swaps, and support legacy gun-only poses',()=>{
  const arms=createArms()
  const models=()=>arms.root.children.filter(o=>o.name.startsWith('gun'))
  assert.equal(models().length,3)
  arms.update(pose(2),1/60,0);assert.equal(visibleGun(arms).name,'gun2')
  arms.update(pose(3,{swap:.4}),1/60,.1);assert.equal(visibleGun(arms).name,'gun2')
  assert.equal(models().length,3)
  arms.update(pose(3,{swap:.96}),1/60,.2);assert.equal(visibleGun(arms).name,'gun3')
  arms.update(pose(3,{swap:.4}),1/60,.3);assert.equal(visibleGun(arms).name,'gun3')
  assert.equal(models().length,4)
  arms.update({gun:1,fire:0},1/60,.4);assert.equal(visibleGun(arms).name,'gun1')
  arms.update({gun:0,catalog:99,fire:0},1/60,.5);assert.equal(visibleGun(arms).name,'gun0')
  arms.update({gun:-1,catalog:NaN,fire:0},1/60,.6);assert.equal(visibleGun(arms).name,'gun0')
  arms.reset();arms.update(pose(11),1/60,.7);assert.equal(visibleGun(arms).name,'gun11')
})

test('all 18 ADS lenses center exactly and muzzle follows the real barrel, including its hinge',()=>{
  for(const s of visuals){
    const arms=createArms()
    for(const aspect of [.35,.45,.5625,.75,1,1.78,2.4]){
      arms.update(pose(s.id,{ads:1,aspect}),1/60,0)
      const gun=visibleGun(arms),lens=gun.getObjectByName('collimator')
      gun.updateMatrixWorld(true)
      const sight=lens.getWorldPosition(new T.Vector3())
      near(sight.x,0);near(sight.y,0)
      near(arms.muzzle.x,0);near(arms.muzzle.y,-s.sight)
      near(arms.muzzle.z,s.z+s.muzzle)
    }
    arms.update(pose(s.id,{ads:1,fire:1}),1/60,.1)
    const gun=visibleGun(arms),barrel=gun.getObjectByName('barrel')
    const local=new T.Vector3(0,s.id===5?.035:0,s.muzzle-(s.id===5?-.315:0))
    gun.updateMatrixWorld(true)
    assert.ok(arms.muzzle.distanceTo(barrel.localToWorld(local))<1e-6)
    const sight=gun.getObjectByName('collimator').getWorldPosition(new T.Vector3())
    near(sight.x,0);near(sight.y,0)
    if(s.id===5){
      arms.update(pose(5,{reload:.4,reloadEmpty:true}),1/60,.2)
      const hinge=visibleGun(arms).getObjectByName('barrel')
      arms.root.updateMatrixWorld(true)
      assert.ok(arms.muzzle.distanceTo(hinge.localToWorld(new T.Vector3(0,.035,s.muzzle+.315)))<1e-6)
      assert.ok(hinge.rotation.x<-.6)
    }
  }
})

test('narrow-screen hip-fire and reload geometry leave the center crosshair unobstructed',()=>{
  for(const s of visuals){
    const arms=createArms()
    for(const aspect of [.35,.45,.5625,.75,1,1.78]){
      for(const reload of [0,.2,.4,.65,.85,1]){
        arms.update(pose(s.id,{aspect,reload}),1/60,0)
        const hits=centerHits(arms)
        assert.equal(hits.length,0,`${s.id} aspect=${aspect} reload=${reload}: ${hits.map(h=>h.object.name).join(',')}`)
      }
    }
  }
})

test('every support hand grasps the fore-end and follows its catalog payload during reload',()=>{
  for(const s of visuals){
    const arms=createArms()
    arms.update(pose(s.id),1/60,0)
    const gun=visibleGun(arms),support=arms.root.getObjectByName('support'),trigger=arms.root.getObjectByName('trigger')
    arms.root.updateMatrixWorld(true)
    if(s.id===17){
      const offhand=gun.getObjectByName('bolt')
      for(const reload of [0,.4,.78]){
        arms.update(pose(s.id,{reload}),1/60,reload)
        arms.root.updateMatrixWorld(true)
        assert.ok(support.position.distanceTo(offhand.localToWorld(new T.Vector3(0,.001,.004)))<1e-6)
        assert.ok(trigger.position.distanceTo(gun.localToWorld(new T.Vector3(0,.001,.004)))<1e-6)
      }
      continue
    }
    const hold=new T.Vector3(s.action==='pump'?-.028:0,s.supportY??(s.action==='pump'?-.01:0),s.support)
    assert.ok(support.position.distanceTo(gun.localToWorld(hold))<1e-6)
    const firingGrip=s.id===14?new T.Vector3(.039,.098,s.mag+.046):new T.Vector3(0,.001,.004)
    assert.ok(trigger.position.distanceTo(gun.localToWorld(firingGrip))<1e-6)
    arms.update(pose(s.id,{reload:.4}),1/60,.1)
    arms.root.updateMatrixWorld(true)
    const mag=gun.getObjectByName('mag')
    if(s.id===14){
      assert.ok(support.position.distanceTo(gun.localToWorld(new T.Vector3(0,s.supportY,s.support)))<1e-6,'left hand stays on the bow')
      assert.ok(trigger.position.distanceTo(mag.localToWorld(new T.Vector3(.039,.058,.046)))<1e-6,'right hand nocks the next arrow')
    }else assert.ok(support.position.distanceTo(mag.localToWorld(new T.Vector3(...s.magGrip)))<1e-6)
  }
})

test('wind/zero-ammo/gauge updates remain finite and reuse materials and geometry over frames',()=>{
  for(const s of visuals){
    const arms=createArms()
    arms.update(pose(s.id),1/60,0)
    const gun=visibleGun(arms),resources=[]
    gun.traverse(o=>{if(o.isMesh)resources.push([o,o.geometry,o.material])})
    const payload=pose(s.id,{ammo:0,capacity:23,wind:1,color:'#aaef5e',reloadEmpty:true,aspect:.45})
    for(let j=0;j<45;j++){
      payload.reload=j/44;payload.fire=Math.floor(j/8);payload.ads=j/44
      arms.update(payload,j===20?.3:1/60,j/60)
      gun.traverse(o=>{
        assert.ok([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()].every(Number.isFinite))
      })
      assert.ok(arms.muzzle.toArray().every(Number.isFinite))
      assert.equal(payload.capacity,23)
      near(payload.reload,j/44)
    }
    for(const [o,geometry,material] of resources){assert.equal(o.geometry,geometry);assert.equal(o.material,material)}
    const glow=gun.getObjectByName('rotor').material.emissive
    assert.ok(glow.g>0&&glow.g>glow.r)
    assert.equal(gun.getObjectByName('charge').geometry.drawRange.count,84)
    if(s.id===3){
      const g=weapon(3);animateWeapon(g,0,0,10,0,false);const closed=state(g)
      animateWeapon(g,0,0,10,1,false);assert.notDeepEqual(state(g),closed)
    }
  }
})

test('open sights on the six expansion rigs retain a clear central ray even at full draw',()=>{
  const arms=createArms()
  for(const id of [12,13,14,15,16,17]){
    for(const aspect of [.35,1.78]){
      for(const wind of [0,.5,1]){
        arms.update(pose(id,{ads:1,wind,aspect}),1/60,0)
        assert.equal(centerHits(arms).length,0,'clear bore for catalog '+id)
      }
    }
  }
})
