import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {enemyRoles} from '../shared/enemy-roles.js'
import {factions} from '../shared/factions.js'
import {target} from '../shared/target.js'
import {createMonster} from '../src/monsters.js'
import {warmFauna} from '../src/beasts/fauna.js'

const signatures={
  kestrel:['wing1','bolt-1','bow1'],jackal:['back','jaw','tail2'],banner:['pole','banner0','sabre'],
  angler:['lure','jaw','tail2'],crab:['chitin','cleaver1','nipper1'],jelly:['bell','ripple','ribbon3:2'],
  kiln:['barrel1','cradle-1','ram1'],bellows:['mantle1','fan-1','nozzle'],wheelhound:['saw1','saw-1','muzzle'],
  prismid:['splitter-1','gem2','sail1'],dial:['pendulum','hour','minute'],warden:['sword','chest','boot-1']
}
function build(role,affix){
  const {family:kind,action}=enemyRoles[role]
  const a=createMonster(kind,undefined,role,affix)
  const {root}=a,mesh=root.children[0]
  function sample(phase='move',progress=0,override={},time=.81){
    const p={kind,role,action,phase,progress,x:0,y:0,z:0,vx:0,vz:0,base:0,yaw:0,seed:0,hp:1,elite:!!affix,...override}
    root.position.set(p.x,p.y,p.z)
    root.rotation.y=-p.yaw
    a.update(p,1/60,time)
    root.updateMatrixWorld(true)
    return p
  }
  return {...a,mesh,sample,get:name=>root.getObjectByName(name)}
}

test('the 12 faction roles register independent skinned meshes, private rigs and bounded shared geometry',()=>{
  const keys=factions.flatMap(f=>f.roles.slice(1))
  assert.deepEqual(keys.sort(),Object.keys(signatures).sort())
  const shapes=new Set()
  for(const key of keys){
    warmFauna(key)
    const a=build(key)
    warmFauna(key)
    const b=build(key),base=createMonster(enemyRoles[key].family)
    assert.equal(a.root.name,key)
    assert.equal(enemyRoles[key].action,key)
    const {geometry:g,skeleton}=a.mesh
    assert.notEqual(g,base.root.children[0].geometry)
    assert.equal(g,b.mesh.geometry)
    assert.notEqual(skeleton,b.mesh.skeleton)
    assert.notEqual(a.mesh.material,b.mesh.material)
    assert.ok(g.index.count/3<30000,key+' triangle budget')
    assert.ok(skeleton.bones.length<=72,key+' bone budget')
    assert.equal(g.groups.length,0)
    for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),key)
    const skins=[]
    a.root.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
    assert.equal(skins.length,1,key)
    shapes.add(g)
    a.dispose();a.dispose()
    b.sample('wind',.5)
    assert.ok(b.mesh.skeleton.bones.every(n=>n.matrixWorld.elements.every(Number.isFinite)))
    b.dispose();base.dispose()
  }
  assert.equal(shapes.size,12)
})

for(const [role,names] of Object.entries(signatures)){
  test(role+' articulates its own anatomy, exposes its real eye and keeps authoritative impact coordinates',()=>{
    const a=build(role,'cinder')
    try{
      const eye=a.get('focus'),bones=a.mesh.skeleton.bones
      const bind=a.mesh.geometry.attributes.skinIndex
      const ray=new T.Raycaster(),direction=new T.Vector3(0,0,1)
      const parts=names.map(n=>{const b=a.get(n);assert.ok(b?.isBone,role+' · '+n);return b})
      // Compare *local* transforms at constant wall time: bobbing the whole
      // body, or playing the same idle cycle through a cast, cannot pass.
      a.sample('wind',1)
      const ready=parts.map(b=>b.matrix.clone())
      a.sample('strike',role==='jackal'||role==='wheelhound'?.58:.12)
      const changed=parts.filter((b,i)=>b.matrix.elements.some((x,j)=>Math.abs(x-ready[i].elements[j])>.04))
      assert.ok(changed.length>=2,role+' must articulate at impact')
      for(const phase of ['move','wind','strike','recover'])for(const t of [0,.08,.12,.25,.5,.58,.82,1]){
        a.sample(phase,t)
        eye.getWorldPosition(ray.ray.origin)
        ray.ray.origin.z-=9;ray.ray.direction.copy(direction)
        const [hit]=ray.intersectObject(a.mesh,false)
        assert.ok(hit,role+' visible mesh')
        const part=bones[bind.getX(hit.face.a)]
        assert.equal(part.name,'focus',role+' · '+phase+' '+t+' obstructed by '+part.name)
      }
      for(const phase of ['spawn','wind','strike','recover','stun']){
        a.react({direction:{x:1,y:.12,z:-.2}})
        for(let i=0;i<=20;i++){
          const t=i/20,kind=enemyRoles[role].family
          const p=a.sample(phase,t,{x:2,y:3+(kind==='wing'?1.7:kind==='ray'?2.46:0),z:-13,
            base:3,vx:4,vz:1,seed:115,side:i%2?1:-1,yaw:t*6,element:'ember',impact:i%6===0?1:0},t)
          const w=target(p).weak,center=new T.Vector3(w.x,w.y,w.z)
          assert.ok(eye.getWorldPosition(new T.Vector3()).distanceTo(center)<1e-7)
          assert.ok(a.get('Radiant lens').getWorldPosition(new T.Vector3()).distanceTo(center)<w.r)
          assert.ok(bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
        }
      }
      assert.ok(a.get('Orbit · cinder').visible)
      a.sample('dead',.65,{hp:0})
      assert.equal(a.get('Orbit · cinder').visible,false)
    }finally{a.dispose()}
  })
}
