import {Overlay} from '../src/overlay.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createMonster} from '../src/monsters.js'
import {target} from '../shared/target.js'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'

const regions=[['stalker','spotter'],['bulwark','mender'],['runner','weaver'],['jammer','guard']]
function creature(key,affix){
  const kind=enemyRoles[key].family,role=kind===key?undefined:key
  const a=createMonster(kind,undefined,role,affix)
  const get=name=>a.root.getObjectByName(name)
  const sample=(extra={},t=0)=>{
    const y=kind==='wing'?4.3:kind==='ray'?5.46:3
    const p={kind,role,x:1,y,z:7,base:3,yaw:.36,hp:1,action:enemyRoles[key].action,
      vx:0,vz:0,phase:'move',progress:0,elite:!!affix,affix,...extra}
    a.root.position.set(p.x,p.y,p.z)
    a.root.rotation.y=-p.yaw
    a.update(p,1/60,t)
    a.root.updateMatrixWorld(true)
    return p
  }
  return {...a,get,sample}
}
function pigment(a){
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
  a.root.children[0].material.onBeforeCompile(shader)
  return shader.uniforms.heraldry.value
}
function checkMesh(m){
  assert.ok(m.isMesh&&m.userData.decorative)
  assert.ok(m.geometry.index.count>0&&m.geometry.index.count<6000,'bounded rigid batch')
  assert.equal(m.geometry.groups.length,0)
  for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
  assert.ok(m.matrixWorld.elements.every(Number.isFinite))
}
test('body livery separates base infantry, shield, medic, sniper, spotter and fire runner on the shared skin',()=>{
  const colors=new Set()
  for(const key of ['guard','bulwark','mender','ray','spotter','runner']){
    const a=creature(key),v=pigment(a)
    assert.ok(v.w>0)
    colors.add(new T.Color(v.x,v.y,v.z).getHex())
    if(key==='mender')assert.ok(v.y>v.z*3&&v.y>v.x*5)
    if(key==='bulwark')assert.ok(v.z>.95&&v.x>.5&&v.y>.65)
    if(key==='ray')assert.ok(v.x>.95&&v.z>.4&&v.y<.1)
    if(key==='runner')assert.ok(v.x>.95&&v.y<.1&&v.z<.1)
    a.dispose()
  }
  assert.equal(colors.size,6)
  const ordinary=creature('hound'),courier=creature('hound'),before=pigment(ordinary).clone()
  assert.equal(ordinary.root.children[0].geometry,courier.root.children[0].geometry)
  courier.sample({bounty:17})
  assert.notDeepEqual(pigment(courier),before)
  assert.deepEqual(pigment(ordinary),before)
  checkMesh(courier.get('Mantle · bounty'))
  checkMesh(courier.get('Orbit · bounty'))
  courier.dispose();ordinary.dispose()
})
test('each regional pair deploys a unique animated mantle, preserving authoritative weak points and cloak',()=>{
  const geometries=new Set(),v=new T.Vector3()
  for(const [biome,keys] of regions.entries())for(const key of keys){
    const a=creature(key),name='Mantle · '+key
    a.sample({biome:(biome+1)%4})
    assert.equal(a.get(name),undefined)
    a.sample({biome})
    const mark=a.get(name)
    checkMesh(mark)
    geometries.add(mark.geometry)
    const initial=mark.quaternion.clone()
    for(const phase of ['spawn','move','wind','strike','recover','stun']){
      const p=a.sample({phase,progress:.78,biome},.36),w=target(p).weak
      assert.ok(a.get('focus').getWorldPosition(v).distanceTo(new T.Vector3(w.x,w.y,w.z))<1e-7)
    }
    assert.ok(initial.angleTo(mark.quaternion)>.005)
    a.sample({biome,cloaked:true})
    assert.equal(mark.visible,false)
    a.sample({biome})
    assert.equal(mark.visible,true)
    a.sample({biome,hp:0,phase:'dead'})
    assert.equal(mark.visible,false)
    a.dispose();a.dispose()
    assert.equal(mark.parent,null)
  }
  assert.equal(geometries.size,8)
})
test('eight elite glyphs have distinct paths and bounded shared geometry with independent animated transforms',()=>{
  const paths=new Set()
  for(const affix of Object.keys(enemyAffixes)){
    const a=creature('guard',affix),b=creature('guard',affix),name='Orbit · '+affix
    a.sample();b.sample()
    const orbit=a.get(name),peer=b.get(name)
    checkMesh(orbit)
    assert.equal(orbit.geometry,peer.geometry)
    paths.add(orbit.geometry.attributes.position.array.toString())
    a.sample({},.23)
    assert.ok(orbit.quaternion.angleTo(peer.quaternion)>.2)
    a.sample({cloaked:true})
    assert.equal(orbit.visible,false)
    assert.equal(peer.visible,true)
    a.dispose();b.dispose()
  }
  assert.equal(paths.size,8)
})
test('flying arrival grows from deck height, retires once, and a sniper ring narrows at lock',()=>{
  const a=creature('jammer')
  a.sample({phase:'spawn',progress:.04})
  const gate=a.get('Rift arrival'),ring=a.get('Sight · jammer'),start=gate.scale.y,wide=ring.scale.x
  checkMesh(gate);checkMesh(ring)
  let released=0
  gate.material.addEventListener('dispose',()=>released++)
  a.sample({phase:'spawn',progress:.61})
  assert.ok(gate.scale.y>start+3)
  assert.ok(Math.abs(gate.getWorldPosition(new T.Vector3()).y-3.098)<1e-6)
  a.sample({phase:'wind',progress:.99},1)
  assert.ok(ring.scale.x<wide*.8)
  assert.equal(gate.parent,null)
  a.sample({cloaked:true})
  assert.equal(ring.visible,false)
  a.dispose()
  assert.equal(released,1)
})
test('unhurt treasure courier shows the ten-second countdown before and after leaving the viewport',()=>{
  const labels=[]
  const ctx=new Proxy({fillText(value){labels.push([value,this.fillStyle])},measureText(value){return {width:value.length*12}}},{
    get:(o,k)=>o[k]??(()=>{})
  })
  const ui=new Overlay({getContext:()=>ctx})
  ui.w=1280;ui.h=720;ui.radar=()=>{}
  const cam=new T.PerspectiveCamera(70,16/9,.05,250)
  cam.position.set(0,21.59,0);cam.updateMatrixWorld()
  const p={id:1,x:0,y:20,z:0,yaw:0,hp:100,gun:0,vx:0,vz:0,swap:0}
  const e={id:2,kind:'hound',x:2,y:20,z:-9,yaw:0,max:100,hp:100,phase:'spawn',bounty:11.2}
  const state={time:0,zone:0,mobs:[e],players:[p],hazards:[],shots:[],drops:[],total:6,fallen:0}
  ui.draw(state,p,cam,1,1/60,0,{})
  assert.deepEqual(labels,[['鎏金信使 · 10s','#ffd686']])
  e.phase='move';e.z=9
  state.time=8.8
  ui.draw(state,p,cam,1,1/60,0,{})
  assert.deepEqual(labels[1],['鎏金信使 · 3s','#ffd686'])
  delete e.bounty
  ui.draw(state,p,cam,1,1/60,0,{})
  assert.equal(labels.length,2)
})
