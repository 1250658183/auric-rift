import * as T from 'three'
import {houndForm} from './beasts/hound.js'
import {guardForm} from './beasts/guard.js'
import {wingForm} from './beasts/wing.js'
import {rayForm} from './beasts/ray.js'
import {hawkForm} from './beasts/hawk.js'
import {titanForm} from './beasts/titan.js'
import {control} from './beasts/motion.js'
import {createGuardianForm} from './beasts/guardian-forms.js'
import {primeMetal,updateElementState} from './beasts/forge.js'
import {createRoleForm} from './beasts/role-forms.js'
import {guardians,rigPose} from '../shared/guardians.js'
import {addInsignia} from './beasts/insignia.js'
import {faunaForm} from './beasts/fauna.js'
import {controlFauna} from './beasts/fauna-motion.js'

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

// Keep authoritative weak-point ancestors live during the decorative hold.
function protectedRig(actor){
  const protectedBones=new Set()
  function protect(bone){
    while(bone?.isBone){protectedBones.add(bone);bone=bone.parent}
  }
  protect(actor.rig.focus);protect(actor.rig.head);protect(actor.rig.turret)
  if(actor.kind==='hawk')for(const name of ['thorax','elbow-1','elbow1','wrist-1','wrist1'])protect(actor.rig[name])
  return protectedBones
}
function visualPause(actor,protectedBones){
  const saved=actor.mesh.skeleton.bones.filter(b=>!protectedBones.has(b)).map(b=>({bone:b,p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3()}))
  let lastImpact=0,remaining=0
  return (pose,dt)=>{
    const impact=Number.isFinite(pose.impact)?T.MathUtils.clamp(pose.impact,0,1):0
    const onset=impact===1&&lastImpact<1
    lastImpact=impact
    if(pose.hitstopEnabled===false||['dead','spawn','stun'].includes(pose.phase)||(pose.hp??1)<=0){remaining=0;return false}
    remaining=Math.max(0,remaining-(Number.isFinite(dt)?Math.max(0,dt):0))
    if(onset){
      remaining=.038
      for(const {bone,p,q,s} of saved){p.copy(bone.position);q.copy(bone.quaternion);s.copy(bone.scale)}
      return false // Sample the impact frame, then hold subsequent visual poses.
    }
    if(!remaining)return false
    for(const {bone,p,q,s} of saved){bone.position.copy(p);bone.quaternion.copy(q);bone.scale.copy(s)}
    return true
  }
}

export function createMonster(kind,aspect,role,affix){
  const king=kind==='titan'&&aspect!==undefined?guardians[aspect]:null
  const size=king?.size||1
  if(king)kind=king.kind
  const species=king?null:faunaForm(kind,role)
  if(!species)warmMonster(kind)
  const actor=species??forms.get(kind)(),glow=corona()
  let form
  const ornament=!king&&!species&&(role||affix)?createRoleForm(actor,role,affix):null
  const protectedBones=protectedRig(actor),pause=visualPause(actor,protectedBones)
  const reactionBones=actor.mesh.skeleton.bones.filter(b=>['back','rump','chest','hips','thorax'].includes(b.name)&&!protectedBones.has(b))
  const impactDirection=new T.Vector3(),localImpact=new T.Vector3(),impactRotation=new T.Quaternion(),previousImpact=new T.Quaternion(),impactEuler=new T.Euler()
  let impactAge=1,impactStrength=0
  const insignia=king||kind==='titan'?null:addInsignia(actor,role,affix,glow)
  actor.root.scale.setScalar(size)
  if(king)glow.material.color.setHex(king.color)
  const width={hound:.43,guard:.379,wing:.911,ray:1.09,hawk:.697,titan:1.83}[kind]
  glow.name='Radiant lens'
  actor.rig.focus.add(glow)
  glow.position.z=-width*.035
  function update(pose,dt,time){
    impactRotation.copy(previousImpact).invert()
    for(const bone of reactionBones)bone.quaternion.premultiply(impactRotation)
    previousImpact.identity()
    let rigInput=pose
    if(king||pose.base!==undefined){
      rigInput={...(king?rigPose(pose):pose),x:pose.x/size,z:pose.z/size,y:(pose.y-(pose.base||0))/size,vx:pose.vx/size,vz:pose.vz/size}
    }
    if(species)controlFauna(actor,rigInput,dt,time)
    else control(actor,rigInput,dt,time)
    ornament?.poseRig(pose)
    const held=pause(pose,dt)
    updateElementState(actor,pose,dt,time)
    const {x,w}=actor.uniform.value
    glow.scale.setScalar(width*(1+.64*x))
    glow.material.opacity=Math.min(1,w*(.56+.63*x))
    actor.veil.value=T.MathUtils.damp(actor.veil.value,pose.cloaked?.61:0,12,dt)
    glow.visible=!pose.cloaked&&glow.material.opacity>.04&&actor.veil.value<.26
    ornament?.update(pose,time,held)
    insignia?.update(pose,time)
    // The form gets the real attack name, not the shared rig's pose alias.
    form?.update(pose,dt)
    impactAge=Math.min(1,impactAge+Math.max(0,Number.isFinite(dt)?dt:0))
    if(impactAge<.22&&!['dead','spawn'].includes(pose.phase)&&(pose.hp??1)>0){
      const strength=impactStrength*Math.sin(Math.PI*impactAge/.22)*(1-impactAge/.22)
      localImpact.copy(impactDirection).applyQuaternion(impactRotation.copy(actor.root.quaternion).invert())
      impactEuler.set(localImpact.z*strength,0,-localImpact.x*strength)
      previousImpact.setFromEuler(impactEuler)
      for(const bone of reactionBones)bone.quaternion.premultiply(previousImpact)
    }
  }
  update({phase:'move',x:0,y:0,z:0,yaw:0,vx:0,vz:0,progress:0,hp:1},1/60,0)
  actor.feet={};actor.phase=undefined;actor.gait=undefined
  if(king)form=createGuardianForm(actor,aspect)
  let disposed=false
  return {root:actor.root,react(e){
    const d=e?.direction
    if(disposed||e.kill||!d||![d.x,d.y,d.z].every(Number.isFinite)||Math.hypot(d.x,d.y,d.z)<.001)return
    impactDirection.set(d.x,d.y,d.z).normalize();impactAge=0
    impactStrength=e.stun?.18:e.crit?.15:.11
  },update(pose,dt,time){if(!disposed)update(pose,dt,time)},dispose(){
    if(disposed)return
    disposed=true;insignia?.dispose();ornament?.dispose();form?.dispose();glow.material.dispose();actor.dispose()
  }}
}
