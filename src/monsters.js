import * as T from 'three'
import {houndForm} from './beasts/hound.js'
import {guardForm} from './beasts/guard.js'
import {wingForm} from './beasts/wing.js'
import {rayForm} from './beasts/ray.js'
import {hawkForm} from './beasts/hawk.js'
import {titanForm} from './beasts/titan.js'
import {control} from './beasts/motion.js'
import {createGuardianForm} from './beasts/guardian-forms.js'
import {primeMetal} from './beasts/forge.js'
import {guardians,rigPose} from '../shared/guardians.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'

// Dimensions, vulnerable centres and contact times live in beasts/targets.js.
// Root transform is owned by the scene. dt and time are in seconds. The stock
// skins and lens texture are shared; each creature owns its additional form.
const builders={hound:houndForm,guard:guardForm,wing:wingForm,ray:rayForm,hawk:hawkForm,titan:titanForm}
const forms=new Map()
export function warmMonster(kind){
  if(!Object.hasOwn(builders,kind))throw new RangeError('Unknown monster: '+kind)
  primeMetal()
  if(!forms.has(kind))forms.set(kind,builders[kind]())
}

let haze
function corona(){
  if(!haze){
    const n=64,bytes=new Uint8Array(n*n*4)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const r=Math.hypot((x+.5)*2/n-1,(y+.5)*2/n-1)
      const start=(y*n+x)*4
      const glow=Math.max(0,1-r)
      bytes.set([255,235,159,255*glow**2.51],start)
    }
    haze=new T.DataTexture(bytes,n,n,T.RGBAFormat)
    haze.magFilter=haze.minFilter=T.LinearFilter
    haze.needsUpdate=true
  }
  const m=new T.SpriteMaterial({
    map:haze,color:0xff4c17,blending:T.AdditiveBlending,transparent:true,
    depthWrite:false,toneMapped:false
  })
  return new T.Sprite(m)
}

const formsAccent={
  bulwark:[['chest','facet',0,.01,-.26,.79,.71,.18],['pauldron-1','plate',-.17,.13,0,.38,.23,.42],['pauldron1','plate',.17,.13,0,.38,.23,.42]],
  mender:[['thorax','canister',-.38,.26,.34,.18,.66,.18],['thorax','canister',.38,.26,.34,.18,.66,.18]],
  runner:[['rump','blade',-.29,.25,.05,.23,.52,.47],['rump','blade',.29,.25,.05,.23,.52,.47]],
  weaver:[['thorax','coil',0,-.34,.12,.48,.48,.48],['thorax','coil',0,-.47,.12,.35,.35,.35]],
  spotter:[['thorax','mast',0,.55,.21,.17,.86,.17],['thorax','facet',0,.96,.21,.35,.34,.29]],
  jammer:[['thorax','mast',-.56,.17,-.43,.2,.67,.23],['thorax','mast',.56,.17,-.43,.2,.67,.23]],
  stalker:[['head','blade',-.29,.14,.09,.14,.56,.76],['head','blade',.29,.14,.09,.14,.56,.76]]
}
const accents=new Map()
function shape(name){
  if(!accents.has(name))accents.set(name,name==='plate'?new T.BoxGeometry(1,1,1):name==='coil'?new T.TorusGeometry(.95,.12,5,14):
    name==='mast'?new T.ConeGeometry(.65,1,4):name==='canister'?new T.CylinderGeometry(.54,.66,1,6):new T.OctahedronGeometry(.67))
  return accents.get(name)
}
function dress(actor,role,affix){
  const body=actor.rig.chest?'chest':actor.rig.thorax?'thorax':'rump'
  const chips=affix&&{
    plated:[body,'plate',0,.25,-.12,.74,.31,.6],skirmisher:[body,'blade',0,.38,.27,.24,.38,.87],
    volatile:[body,'canister',0,.41,.26,.39,.55,.39]
  }[affix]
  const materials=[],pieces=[]
  function add(parts,color){
    const metal=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.2,metalness:.59,roughness:.36})
    materials.push(metal)
    for(const [bone,key,x,y,z,sx,sy,sz] of parts){
      const mesh=new T.Mesh(shape(key),metal)
      mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz)
      if(key==='coil')mesh.rotation.x=Math.PI*.5
      if(role==='jammer'&&key==='mast')mesh.rotation.z=-Math.sign(x)*.46
      actor.rig[bone].add(mesh);pieces.push(mesh)
    }
  }
  if(role)add(formsAccent[role],enemyRoles[role].color)
  if(chips)add([chips],enemyAffixes[affix].color)
  return {
    update(pose,time){
      for(const material of materials)material.emissiveIntensity=pose.phase==='wind'?.36+.76*pose.progress:.19+.08*Math.sin(time*3)
      for(const mesh of pieces)mesh.visible=!pose.cloaked&&(pose.hp>0||pose.phase==='dead'&&pose.progress<.48)
    },dispose(){for(const material of materials)material.dispose()}
  }
}

export function createMonster(kind,aspect,role,affix){
  const king=kind==='titan'&&aspect!==undefined?guardians[aspect]:null
  const size=king?.size||1
  if(king)kind=king.kind
  warmMonster(kind)
  const actor=forms.get(kind)(),glow=corona()
  let form
  const ornament=(role||affix)&&dress(actor,role,affix)
  if(role)glow.material.color.setHex(enemyRoles[role].color)
  actor.root.scale.setScalar(size)
  if(king)glow.material.color.setHex(king.color)
  const width={hound:.43,guard:.379,wing:.911,ray:1.09,hawk:.697,titan:1.83}[kind]
  glow.name='Radiant lens'
  actor.rig.focus.add(glow)
  glow.position.z=-width*.035
  function update(pose,dt,time){
    let rigInput=pose
    if(king||pose.base!==undefined){
      rigInput={...(king?rigPose(pose):pose),x:pose.x/size,z:pose.z/size,y:(pose.y-(pose.base||0))/size,vx:pose.vx/size,vz:pose.vz/size}
    }
    control(actor,rigInput,dt,time)
    const {x,w}=actor.uniform.value
    glow.scale.setScalar(width*(1+.64*x))
    glow.material.opacity=Math.min(1,w*(.56+.63*x))
    actor.veil.value=T.MathUtils.damp(actor.veil.value,pose.cloaked?.61:0,12,dt)
    glow.visible=glow.material.opacity>.04&&actor.veil.value<.26
    ornament?.update?.(pose,time)
    // The form gets the real attack name, not the shared rig's pose alias.
    form?.update(pose,dt)
  }
  update({phase:'move',x:0,y:0,z:0,yaw:0,vx:0,vz:0,progress:0,hp:1},1/60,0)
  actor.feet={};actor.phase=undefined;actor.gait=undefined
  if(king)form=createGuardianForm(actor,aspect)
  return {root:actor.root,update,dispose(){ornament?.dispose?.();form?.dispose();glow.material.dispose();actor.dispose()}}
}
