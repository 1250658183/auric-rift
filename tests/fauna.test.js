import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {enemyRoles} from '../shared/enemy-roles.js'
import {target} from '../shared/target.js'
import {createMonster} from '../src/monsters.js'

const roster={
  sapper:['hound','burrow','pincer1','tail5','hip-1:3','sting'],
  conch:['wing','tide','shell','operculum1','feel7:3'],
  smith:['guard','anvil','anvil','stack-1','strut1'],
  oracle:['ray','omen','sector11','orbit2','planet2']
}
function actor(role,affix){
  const [kind,action]=roster[role]
  const beast=createMonster(kind,undefined,role,affix)
  const {root}=beast,mesh=root.children[0]
  const get=name=>root.getObjectByName(name)
  function pose(phase='move',progress=0,extra={},time=0){
    const p={kind,action,role,phase,progress,elite:!!affix,hp:1,seed:182,
      x:0,y:0,z:0,base:0,vx:0,vz:0,yaw:0,...extra}
    root.position.set(p.x,p.y,p.z);root.rotation.y=-p.yaw
    beast.update(p,1/60,time)
    root.updateMatrixWorld(true)
    return p
  }
  return {...beast,mesh,get,pose}
}

function bounds(a,name){
  const g=a.mesh.geometry
  const k=a.mesh.skeleton.bones.indexOf(a.get(name))
  const box=new T.Box3(),v=new T.Vector3()
  for(let i=0;i<g.attributes.position.count;i++){
    if(g.attributes.skinIndex.getX(i)===k)box.expandByPoint(a.mesh.getVertexPosition(i,v))
  }
  return box
}

test('regional skins replace all four stock armatures and share no rendered geometry with their family',()=>{
  const unique=new Set()
  for(const [role,[family,action,...names]] of Object.entries(roster)){
    assert.equal(enemyRoles[role].family,family)
    assert.equal(enemyRoles[role].action,action)
    const a=actor(role),b=actor(role),base=createMonster(family)
    const {geometry:g,skeleton}=a.mesh
    unique.add(g)
    assert.notEqual(g,base.root.children[0].geometry)
    assert.equal(g,b.mesh.geometry)
    assert.notEqual(skeleton,b.mesh.skeleton)
    assert.notEqual(a.mesh.material,b.mesh.material)
    const skins=[]
    a.root.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
    assert.deepEqual(skins,[a.mesh])
    assert.ok(g.index.count/3<20000)
    assert.equal(g.groups.length,0)
    for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
    for(const name of names){
      assert.ok(a.get(name)?.isBone)
      assert.ok(!bounds(a,name).isEmpty())
    }
    let releases=0
    a.mesh.material.addEventListener('dispose',()=>releases++)
    a.dispose();a.dispose();assert.equal(releases,1)
    b.pose('strike',.11)
    assert.ok(b.mesh.skeleton.bones.every(j=>j.matrixWorld.elements.every(Number.isFinite)))
    b.dispose();base.dispose()
  }
  assert.equal(unique.size,4)
})

test('weapon holds, impact reactions, stun and spawn leave all regional eyes on the server weak sphere',()=>{
  for(const role of Object.keys(roster)){
    const a=actor(role,'cinder')
    for(const phase of ['spawn','move','wind','strike','recover','stun']){
      a.react({direction:{x:1,y:.1,z:-.2},crit:true})
      for(let i=0;i<=26;i++){
        const t=i/26,y=role==='conch'?1.7:role==='oracle'?2.46:0
        const p=a.pose(phase,t,{x:14,z:-9,y:y+3,base:3,side:i%2?-1:1,
          impact:i%6===0?1:0,vx:4,yaw:t*3,element:'shock'},t)
        const w=target(p).weak,point=new T.Vector3(w.x,w.y,w.z)
        assert.ok(a.get('focus').getWorldPosition(new T.Vector3()).distanceTo(point)<1e-7)
        assert.ok(a.get('Radiant lens').getWorldPosition(new T.Vector3()).distanceTo(point)<w.r)
        assert.ok(a.mesh.skeleton.bones.every(j=>j.matrixWorld.elements.every(Number.isFinite)))
      }
    }
    assert.ok(a.get('Orbit · cinder').visible)
    a.pose('dead',.67,{hp:0})
    assert.equal(a.get('Orbit · cinder').visible,false)
    a.dispose()
  }
})

test('a frontal ray sees the actual luminous eye through wind-up, impact and release',()=>{
  const origin=new T.Vector3(),ray=new T.Raycaster(origin,new T.Vector3(0,0,1))
  for(const role of Object.keys(roster)){
    const a=actor(role)
    for(const phase of ['move','wind','strike','recover'])for(const t of [0,.04,.08,.12,.26,.4,.55,.8,.95,1]){
      a.pose(phase,t,{seed:0},3*t)
      a.get('focus').getWorldPosition(ray.ray.origin)
      ray.ray.origin.z-=8
      const [first]=ray.intersectObject(a.mesh,false)
      assert.ok(first)
      const k=a.mesh.geometry.attributes.skinIndex.getX(first.face.a)
      assert.equal(a.mesh.skeleton.bones[k].name,'focus',role+' '+phase+' '+t)
    }
    a.dispose()
  }
})

test('the scorpion sinks while its spine stays exposed, strikes with both claws and the tail then unfolds',()=>{
  const a=actor('sapper')
  a.pose('wind',1)
  const dorsum=bounds(a,'back'),sting=a.get('sting').getWorldPosition(new T.Vector3())
  assert.ok(dorsum.min.y<0&&dorsum.max.y>.3)
  assert.ok(a.get('focus').position.y>.6)
  const spread=a.get('pincer1').rotation.y
  a.pose('strike',.12)
  assert.ok(bounds(a,'back').min.y>0)
  assert.ok(a.get('sting').getWorldPosition(new T.Vector3()).z<sting.z-.9)
  assert.ok(a.get('pincer1').rotation.y<spread-.6)
  assert.equal(a.get('pincer1').rotation.y,-a.get('pincer-1').rotation.y)
  a.dispose()
})

test('the conch spreads its fans on tide, the hammer meets the floor, the three orbits align for omen',()=>{
  const a=actor('conch'),b=actor('smith'),c=actor('oracle')
  a.pose('wind',1)
  const closed=bounds(a,'operculum1').max.x
  a.pose('strike',.1)
  assert.ok(bounds(a,'operculum1').max.x>closed+.3)
  b.pose('wind',1)
  assert.ok(bounds(b,'anvil').min.y>2)
  b.pose('strike',.08)
  const hammer=bounds(b,'anvil')
  assert.ok(Math.abs(hammer.min.y)<.025&&hammer.max.z<-1)
  c.pose('wind',1)
  for(let j=0;j<3;j++){
    const b=c.get('orbit'+j)
    assert.equal(Math.abs(b.rotation.x)+Math.abs(b.rotation.y),0)
  }
  c.pose('strike',.08)
  assert.ok(c.get('planet2').scale.x>1.7)
  a.dispose();b.dispose();c.dispose()
})

test('a kill during a special attack keeps the last articulation through the first collapse frame',()=>{
  for(const role of Object.keys(roster)){
    const a=actor(role)
    a.pose('wind',.86)
    const joints=a.mesh.skeleton.bones.map(b=>b.matrixWorld.clone())
    a.pose('dead',0,{hp:0},.05)
    for(const [i,b] of a.mesh.skeleton.bones.entries())assert.ok(b.matrixWorld.equals(joints[i]),role+' '+b.name)
    a.pose('dead',.71,{hp:0},.48)
    assert.ok(a.get('base').scale.y<.3)
    a.dispose()
  }
})
