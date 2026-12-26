import * as T from 'three'
import {houndForm} from './beasts/hound.js'
import {guardForm} from './beasts/guard.js'
import {wingForm} from './beasts/wing.js'
import {rayForm} from './beasts/ray.js'
import {hawkForm} from './beasts/hawk.js'
import {titanForm} from './beasts/titan.js'
import {control} from './beasts/motion.js'
import {primeMetal} from './beasts/forge.js'
import {guardians,rigPose} from '../shared/guardians.js'

// Dimensions, vulnerable centres and contact times live in beasts/targets.js.
// Root transform is owned by the scene. dt and time are in seconds. Calling
// dispose() releases only the skeleton + material belonging to this creature.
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

export function createMonster(kind,aspect){
  const king=kind==='titan'&&aspect!==undefined?guardians[aspect]:null
  const size=king?.size||1
  const key=king&&aspect!==3?'boss'+aspect:kind
  if(king)kind=king.kind
  if(key===kind)warmMonster(kind)
  else if(!forms.has(key))forms.set(key,builders[kind](true))
  const actor=forms.get(key)(),glow=corona()
  actor.root.scale.setScalar(size)
  if(king)glow.material.color.setHex(king.color)
  const width={hound:.43,guard:.379,wing:.911,ray:1.09,hawk:.697,titan:1.83}[kind]
  glow.name='Radiant lens'
  actor.rig.focus.add(glow)
  glow.position.z=-width*.035
  function update(pose,dt,time){
    if(king||pose.base!==undefined){
      pose={...(king?rigPose(pose):pose),x:pose.x/size,z:pose.z/size,y:(pose.y-(pose.base||0))/size,vx:pose.vx/size,vz:pose.vz/size}
    }
    control(actor,pose,dt,time)
    const {x,w}=actor.uniform.value
    glow.scale.setScalar(width*(1+.64*x))
    glow.material.opacity=Math.min(1,w*(.56+.63*x))
    glow.visible=glow.material.opacity>.04
  }
  update({phase:'move',x:0,y:0,z:0,yaw:0,vx:0,vz:0,progress:0,hp:1},1/60,0)
  actor.feet={};actor.phase=undefined;actor.gait=undefined
  return {root:actor.root,update,dispose(){glow.material.dispose();actor.dispose()}}
}
