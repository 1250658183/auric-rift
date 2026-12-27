import * as T from 'three'
import {guns} from '../shared/weapons.js'
import {affixPool,rarities,lootTuning} from '../shared/loot.js'
import {weapon,animateWeapon} from './armory/weapons.js'

const limit=4,scale=.9,noRaycast=()=>{}
const colors=[0xd8e5e5,0x9ce2bc,0xa7d4ff,0xf6c46b]
const uint=n=>Number.isSafeInteger(n)&&n>=0
const finiteGround=p=>!!p&&typeof p==='object'&&!Array.isArray(p)&&
  ['x','y','z'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=16384)
function valid(o,time){
  return uint(o?.id)&&o.id>0&&uint(o.gun)&&o.gun<guns.length&&
    uint(o.level)&&o.level<=lootTuning.maxLevel&&uint(o.rarity)&&o.rarity<rarities.length&&
    (o.affix===0||affixPool(o.gun,o.rarity).includes(o.affix))&&finiteGround(o.ground)&&
    Number.isFinite(o.expires)&&o.expires>time
}
function decorative(root){
  root.traverse(o=>{
    o.raycast=noRaycast
    o.castShadow=false;o.receiveShadow=false
    o.userData={decorative:true}
  })
}

// Private offers enter only through update. No gameplay targets, owner IDs,
// colliders, lights, particles or renderer hooks are registered by this view.
export class GroundLoot{
  #scene
  #pool=[]
  #active=new Map()
  #templates=new Map()
  #ring
  #pillar
  #quality
  #time=null
  #disposed=false
  constructor(scene){
    this.#scene=scene
    this.#ring=new T.RingGeometry(.64,.685,32)
    this.#pillar=new T.CylinderGeometry(.018,.038,.85,6)
    this.#quality=colors.map(color=>new T.MeshBasicMaterial({
      color,transparent:true,opacity:.64,depthWrite:false,side:T.DoubleSide
    }))
  }
  #template(id){
    if(this.#templates.has(id))return this.#templates.get(id)
    // The armory caches rigid catalog geometry and its bronze/glaze material.
    // Borrow only those parts; its private gauge, glow and optical allocations
    // are not needed for a grounded weapon and must not accumulate per offer.
    const g=weapon(id),parts=[],bounds=new T.Box3()
    try{
      animateWeapon(g,0,0,10,0,false)
      g.root.updateMatrixWorld(true)
      g.root.traverse(o=>{
        if(!o.isMesh||['charge','rotor','collimator','exit pupil'].includes(o.name))return
        const matrix=o.matrixWorld.clone(),geometry=o.geometry
        bounds.union(new T.Box3().setFromBufferAttribute(geometry.attributes.position).applyMatrix4(matrix))
        parts.push({geometry,matrix,name:o.name})
      })
      // Lay the actual model on its side, with the engraved cheek facing up.
      const orientation=new T.Matrix4().makeRotationZ(-Math.PI/2)
        .scale(new T.Vector3(scale,scale,scale))
      bounds.applyMatrix4(orientation)
      const center=bounds.getCenter(new T.Vector3())
      const template={parts,material:g.receiver.material,offset:new T.Vector3(-center.x,.065-bounds.min.y,-center.z)}
      this.#templates.set(id,template)
      return template
    }finally{
      g.root.getObjectByName('charge')?.geometry.dispose()
      for(const name of ['rotor','collimator','exit pupil'])g.root.getObjectByName(name)?.material.dispose()
      g.root.clear()
    }
  }
  #entry(){
    let entry=this.#pool.find(e=>!e.used)
    if(entry)return entry
    const root=new T.Group(),model=new T.Group()
    root.name='ground-loot';model.name='ground-weapon'
    model.rotation.z=-Math.PI/2;model.scale.setScalar(scale)
    const ring=new T.Mesh(this.#ring,this.#quality[0]),pillar=new T.Mesh(this.#pillar,this.#quality[0])
    ring.name='quality-ring';ring.rotation.x=-Math.PI/2;ring.position.y=.025
    pillar.name='quality-pillar';pillar.position.y=.46
    root.add(model,ring,pillar);decorative(root)
    entry={root,model,ring,pillar,meshes:[],gun:null,used:false}
    this.#pool.push(entry)
    return entry
  }
  #bind(entry,gun){
    if(entry.gun===gun)return
    const template=this.#template(gun)
    for(const [i,part] of template.parts.entries()){
      let mesh=entry.meshes[i]
      if(!mesh){
        mesh=new T.Mesh(part.geometry,template.material)
        mesh.matrixAutoUpdate=false;decorative(mesh)
        entry.meshes.push(mesh);entry.model.add(mesh)
      }
      mesh.name=part.name;mesh.geometry=part.geometry;mesh.material=template.material
      mesh.matrix.copy(part.matrix);mesh.matrixWorldNeedsUpdate=true;mesh.visible=true
    }
    for(let i=template.parts.length;i<entry.meshes.length;i++)entry.meshes[i].visible=false
    entry.model.position.copy(template.offset)
    entry.gun=gun
  }
  update(offers,time,active=true){
    if(this.#disposed)return
    if(!active||!Array.isArray(offers)||!Number.isFinite(time)||time<0){this.clear();return}
    // A backwards simulation clock is a scope transition, not a lifetime extension.
    if(this.#time!==null&&time<this.#time){this.clear();return}
    this.#time=time
    const wanted=new Map()
    // Bound both validation work and rendering even if the caller supplies bad input.
    for(const o of offers.slice(0,limit))if(valid(o,time)&&!wanted.has(o.id))wanted.set(o.id,o)
    for(const [id,entry] of this.#active)if(!wanted.has(id)){
      entry.root.removeFromParent();entry.used=false;this.#active.delete(id)
    }
    for(const [id,o] of wanted){
      let entry=this.#active.get(id)
      if(!entry){entry=this.#entry();entry.used=true;this.#active.set(id,entry)}
      if(entry.root.parent!==this.#scene)this.#scene.add(entry.root)
      this.#bind(entry,o.gun)
      entry.root.position.set(o.ground.x,o.ground.y,o.ground.z)
      entry.ring.material=entry.pillar.material=this.#quality[o.rarity]
    }
  }
  clear(){
    for(const entry of this.#active.values()){entry.root.removeFromParent();entry.used=false}
    this.#active.clear();this.#time=null
  }
  dispose(){
    if(this.#disposed)return
    this.clear();this.#disposed=true
    this.#ring.dispose();this.#pillar.dispose()
    for(const material of this.#quality)material.dispose()
    // Armory geometry/materials are borrowed and can still be used by arms/allies.
    for(const entry of this.#pool){entry.model.clear();entry.root.clear();entry.meshes.length=0}
    this.#pool.length=0;this.#templates.clear();this.#scene=null
  }
}
