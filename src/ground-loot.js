import * as T from 'three'
import {guns} from '../shared/weapons.js'
import {affixPool,rarities,lootTuning} from '../shared/loot.js'
import {weapon,animateWeapon} from './armory/weapons.js'
import {boons} from '../shared/rules.js'
import {FieldCard} from './field-card.js'
import {scrollDrop} from './scroll-drop.js'

const limit=4,noRaycast=()=>{}
const colors=[0xd8e5e5,0x9ce2bc,0xa7d4ff,0xf6c46b]
const scrollLimit=12
export function toss(t){
  // First rebound retains 30% of the flight time and ~9% of the energy.
  if(t<0||t>=.62)return 0
  if(t<.47)return (1-t/.47)*(1.06+2.16*t/.47)
  const u=(t-.47)/.15
  return .49*u*(1-u)
}
const uint=n=>Number.isSafeInteger(n)&&n>=0
const finiteGround=p=>!!p&&typeof p==='object'&&!Array.isArray(p)&&
  ['x','y','z'].every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=16384)
function valid(o,time){
  return uint(o?.id)&&o.id>0&&uint(o.gun)&&o.gun<guns.length&&
    uint(o.level)&&o.level<=lootTuning.maxLevel&&uint(o.rarity)&&o.rarity<rarities.length&&
    (o.affix===0||affixPool(o.gun,o.rarity).includes(o.affix))&&finiteGround(o.ground)&&
    Number.isFinite(o.expires)&&o.expires>time
}
// One indexed draw for a broken double halo with eight compass points.
function aureole(){
  const pos=[],idx=[]
  const vertex=(a,r)=>pos.push(r*Math.cos(a),r*Math.sin(a),0)
  for(let sector=0;sector<8;sector++){
    const theta=sector*Math.PI/4
    for(let j=0;j<6;j++){
      const a=theta+.074+j*.106,b=a+.106,n=pos.length/3
      vertex(a,.618);vertex(a,.647);vertex(b,.647);vertex(b,.618)
      vertex(a,.682);vertex(a,.691);vertex(b,.691);vertex(b,.682)
      idx.push(n,n+1,n+2,n,n+2,n+3,n+4,n+5,n+6,n+4,n+6,n+7)
    }
    const n=pos.length/3
    vertex(theta,.555);vertex(theta-.046,.64);vertex(theta,sector%2?.714:.773);vertex(theta+.046,.64)
    idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  shape.setIndex(idx)
  return shape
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
  #field=new FieldCard()
  #pins=[]
  #scrolls=[]
  #paper=[]
  #landed=false
  #owner
  get target(){return this.#field.target?.item}
  present(game,now){
    this.#owner=game.me
    this.#field.present(game,now,this.#pins)
    if(this.#landed)game.audio?.action('step')
    this.#landed=false
  }
  interact(game,action){return this.#field.interact(game,action)}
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
    this.#ring=aureole()
    this.#pillar=new T.LatheGeometry([[0,-.425],[.032,-.22],[.012,.285],[.064,.345],[0,.425]].map(([r,y])=>new T.Vector2(r,y)),5)
    this.#quality=[...colors,0xff6047,0x44f8cc].map(color=>new T.MeshBasicMaterial({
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
      const scale=id===6?1.8:id===9?1:.9 // Small hand-held talismans need a readable footprint.
      const orientation=new T.Matrix4().makeRotationZ(-Math.PI/2)
        .scale(new T.Vector3(scale,scale,scale))
      bounds.applyMatrix4(orientation)
      const center=bounds.getCenter(new T.Vector3())
      const template={parts,scale,material:g.receiver.material,offset:new T.Vector3(-center.x,.065-bounds.min.y,-center.z)}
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
    model.rotation.z=-Math.PI/2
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
    entry.model.position.copy(template.offset);entry.model.scale.setScalar(template.scale)
    entry.gun=gun
  }
  #scrollModels(drops,time){
    let i=0
    for(const item of drops||[]){
      if(i>=scrollLimit)break
      if(item?.kind!=='relic'||!(item.life>0)||!finiteGround(item)||!uint(item.id)||!uint(item.boon)||!boons[item.boon])continue
      const cursed=boons[item.boon].kind==='relic',key=Number(cursed)
      const source=this.#paper[key]??=scrollDrop(cursed)
      let entry=this.#scrolls[i++]
      if(!entry){
        const root=new T.Group(),model=source.clone(),ring=new T.Mesh(this.#ring,this.#quality[4])
        root.name='scroll-drop';ring.rotation.x=-Math.PI/2;ring.scale.setScalar(.62);ring.position.y=.035
        root.add(model,ring);decorative(root)
        entry={root,model,ring,pin:new T.Vector3()}
        this.#scrolls.push(entry)
      }
      const {root,model,ring,pin}=entry
      if(root.parent!==this.#scene)this.#scene.add(root)
      root.position.copy(item)
      model.name=source.name;model.geometry=source.geometry
      model.position.y=.7+.06*Math.sin(time*2.8+item.id)
      const player=this.#owner
      const yaw=player?Math.atan2(player.x-item.x,player.z-item.z):0
      model.rotation.set(-.34,yaw+.26*Math.sin(time*1.55+item.id),.13,'YXZ')
      ring.rotation.z=time*.26
      ring.material=this.#quality[cursed?4:5]
      pin.copy(root.position);pin.y+=model.position.y
      this.#pins.push({item,pin})
    }
    for(;i<this.#scrolls.length;i++)this.#scrolls[i].root.removeFromParent()
  }
  update(offers,time,active=true,drops=[],clock=performance.now()*.001){
    if(this.#disposed)return
    if(!active||!Array.isArray(offers)||!Number.isFinite(time)||time<0){this.clear();return}
    // A backwards simulation clock is a scope transition, not a lifetime extension.
    if(this.#time!==null&&time<this.#time){this.clear();return}
    this.#time=time
    this.#pins.length=0
    this.#scrollModels(drops,clock)
    const wanted=new Map()
    // Bound both validation work and rendering even if the caller supplies bad input.
    const count=Math.min(limit+2,offers.length)
    // Two slots beyond the four private ones are reserved for squad shares.
    let bonus=0
    for(let i=0;i<count;i++)if(offers[i]?.sharedBy)bonus++
    for(const o of offers.slice(0,limit+Math.min(2,bonus)))if(valid(o,time)&&!wanted.has(o.id))wanted.set(o.id,o)
    for(const [id,entry] of this.#active)if(!wanted.has(id)){
      entry.root.removeFromParent();entry.used=false;this.#active.delete(id)
    }
    for(const [id,o] of wanted){
      let entry=this.#active.get(id)
      if(!entry){
        entry=this.#entry();entry.used=true;this.#active.set(id,entry)
        // The authoritative lifetime starts at 75s. Joining late, reconnecting,
        // or seeing an old shared weapon must not replay the original toss.
        entry.thrown=o.dropped&&o.expires-time>74.35?clock-Math.max(0,75-o.expires+time):null
        const from=this.#owner
        entry.launch=entry.thrown!==null&&from&&(!o.sharedBy||o.sharedBy===from.id)?
          {x:from.x,z:from.z}:null
        entry.pin??=new T.Vector3()
        entry.landed=false
      }
      if(entry.root.parent!==this.#scene)this.#scene.add(entry.root)
      this.#bind(entry,o.gun)
      entry.root.position.set(o.ground.x,o.ground.y,o.ground.z)
      // Paired rewards share a server anchor. Fan them apart visually so the
      // crosshair can reach both, but never mutate or submit visual coordinates.
      const same=[]
      for(const other of wanted.values())if(entry.root.position.distanceToSquared(other.ground)<.03)same.push(other)
      if(same.length>1){
        const a=2*Math.PI*same.indexOf(o)/same.length
        entry.root.position.x+=.46*Math.cos(a);entry.root.position.z+=.46*Math.sin(a)
      }
      // Only presentation uses the render clock. The forge deliberately
      // pauses the simulation clock, including private offer expiry.
      const age=entry.thrown===null?1:clock-entry.thrown
      const height=toss(age)
      if(entry.thrown!==null&&!entry.landed&&age>=.47){entry.landed=true;this.#landed=true}
      // Rotate the weapon, never its ground ring. The throw moves away from
      // its former owner and rocks once at impact.
      entry.model.position.copy(this.#template(o.gun).offset)
      if(entry.launch&&age<.47){
        const reverse=.56*Math.max(0,1-age/.47)
        entry.model.position.x+=(entry.launch.x-entry.root.position.x)*reverse
        entry.model.position.z+=(entry.launch.z-entry.root.position.z)*reverse
      }
      entry.model.position.y+=height
      entry.model.rotation.x=height*.36
      entry.model.rotation.y=height*1.25
      entry.ring.material=entry.pillar.material=this.#quality[o.rarity]
      entry.ring.rotation.z=clock*.15
      entry.pillar.scale.y=1+.12*Math.sin(clock*3+o.id)
      entry.pin.copy(entry.root.position);entry.pin.y+=.32+height
      this.#pins.push({item:o,pin:entry.pin})
    }
  }
  clear(){
    for(const entry of this.#active.values()){entry.root.removeFromParent();entry.used=false}
    for(const {root} of this.#scrolls)root.removeFromParent()
    this.#pins.length=0;this.#field.clear();this.#landed=false;this.#owner=null
    this.#active.clear();this.#time=null
  }
  dispose(){
    if(this.#disposed)return
    this.clear();this.#disposed=true
    this.#field.dispose()
    for(const model of this.#paper)model?.geometry.dispose()
    this.#scrolls.length=0;this.#paper.length=0
    this.#ring.dispose();this.#pillar.dispose()
    for(const material of this.#quality)material.dispose()
    // Armory geometry/materials are borrowed and can still be used by arms/allies.
    for(const entry of this.#pool){entry.model.clear();entry.root.clear();entry.meshes.length=0}
    this.#pool.length=0;this.#templates.clear();this.#scene=null
  }
}
