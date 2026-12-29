// Legacy A/B/C/D replay adapters. Current builds bake detail directly into
// the catalogue caches. Only the explicit offline baseline can be upgraded.
import {detailRigs} from '../src/detail-rigs.js'
import {Forge as Armourer} from '../src/armory/forge.js'
import {comb,cyclone,shutter,seal,pin} from '../src/armory/detail.js'
import {Forge as Tailor} from '../src/beasts/forge.js'
import {species} from '../src/beasts/sand-cast.js'
import {dressBanner} from '../src/beasts/detail.js'

const native={update(){},dispose(){}}
function cast(make){
  const b=new Armourer()
  make(b)
  return b.mesh().geometry
}

const attached=new WeakMap()
function install(root,changes,update=()=>{},release=geometry=>geometry.dispose()){
  const previous=changes.map(([mesh])=>mesh.geometry)
  for(const [mesh,geometry] of changes)mesh.geometry=geometry
  const instance={
    update(...args){if(attached.get(root)===instance)update(...args)},
    dispose(){
      if(attached.get(root)!==instance)return
      attached.delete(root)
      changes.forEach(([mesh,geometry],i)=>{
        if(mesh.geometry===geometry)mesh.geometry=previous[i]
        release(geometry)
      })
    }
  }
  attached.set(root,instance)
  return instance
}

export function enhanceHive(arms){
  const root=arms.root.getObjectByName('gun12')
  if(!root)throw new Error('Equip Hive (catalog 12) before installing the study rig')
  if(attached.has(root))return attached.get(root)
  if(detailRigs)return native
  const b=new Armourer()
  comb(b)
  const counts=[b.index.length]
  for(let j=0;j<24;j++){
    pin(b,j)
    counts.push(b.index.length)
  }
  const geometry=b.mesh().geometry
  geometry.setDrawRange(0,counts[24])
  const get=name=>root.getObjectByName(name)
  const changes=[[get('receiver'),geometry],[get('mag'),cast(cyclone)],[get('hatch'),cast(shutter)],[get('rotor'),cast(seal)]]
  return install(root,changes,(ammo,capacity=24)=>{
    if(!Number.isFinite(ammo)||!Number.isFinite(capacity)||capacity<=0)return
    // An unmodified cassette consumes one socket per shot. A capacity
    // upgrade displays the same 24 sockets as a proportional gauge.
    const n=Math.min(24,Math.max(0,Math.ceil(24*ammo/capacity)))
    geometry.setDrawRange(0,counts[n])
  })
}

// Each enemy retains its own material, hit reaction and bone palette. The
// additional indexed surface can serve every live flag bearer in the wave.
let bannerSurface,bannerUsers=0
function releaseBanner(){
  if(--bannerUsers===0){
    bannerSurface.dispose()
    bannerSurface=undefined
  }
}
export function enhanceBanner(enemy){
  if(detailRigs)return native
  const root=enemy.root
  if(attached.has(root))return attached.get(root)
  const mesh=root.children.find(child=>child.isSkinnedMesh)
  if(root.name!=='banner'||!mesh)throw new Error('Expected a banner guard')
  if(!bannerSurface){
    const f=new Tailor()
    species.banner.build(f)
    dressBanner(f)
    if(f.nodes.length!==mesh.skeleton.bones.length||
      f.nodes.some((node,i)=>mesh.skeleton.bones[i].name!==node.name))throw new Error('Banner rig mismatch')
    bannerSurface=f.geometry('banner · regalia')
  }
  bannerUsers++
  return install(root,[[mesh,bannerSurface]],undefined,releaseBanner)
}
