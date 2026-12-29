import * as T from 'three'
import {wall} from '../shared/rules.js'
import {metal,handMetal} from './armory/forge.js'

const white=new T.Color(0xffffff)
const fade=d=>T.MathUtils.smoothstep(d,-.35,1.12)

// Skylight is also occluded immediately below the bridge and within the
// market stall. Keep the opening soft and ignore the footprint when airborne.
export function shelter(map,{x,y,z}){
  const b=map.bridge,s=map.bazaar?.shop
  const bridge=b?fade(Math.min(b.w-Math.abs(x-b.x),z-b.lo,b.hi-z,b.y-y)):0
  const shop=s?fade(Math.min(s.w-Math.abs(x-s.x),s.d-Math.abs(z-s.z),s.top-y)):0
  return Math.max(bridge,shop)
}

// CPU lighting probe for the independent view-space scene. No shadow pass,
// readback or scene traversal on camera movement. Directional positions in
// the world follow the camera, so subtract the light's target before use.
export class WeaponLight{
  constructor(scene,root){
    this.root=root
    this.key=new T.DirectionalLight()
    this.rim=new T.DirectionalLight()
    this.sky=new T.HemisphereLight()
    scene.add(this.key,this.rim,this.sky)
    this.sun=new T.Vector3()
    this.view=new T.Quaternion()
    this.inverse=new T.Quaternion()
    this.probe=new T.Vector3()
    this.palette=new T.Color()
    this.uniforms={
      handSky:{value:new T.Color()},handFloor:{value:new T.Color()},handGlint:{value:new T.Color()},
      handSun:{value:this.key.position},handUp:{value:this.sky.position},handFine:{value:1}
    }
    this.material=handMetal(this.uniforms)
    this.count=0
    this.shade=this.shelter=0
    this.bind=o=>{
      if(o.material===metal())o.material=this.material
      // The rotor has its own emissive colour, already cloned by weapon().
      else if(o.name==='rotor'&&o.material?.onBeforeCompile===metal().onBeforeCompile)
        o.material.onBeforeCompile=this.material.onBeforeCompile
    }
  }
  update(env,map,cam,dt,basic){
    const {root,key,rim,sky,sun,view,uniforms:u}=this
    // Weapon switches only append to root. Visit each rig once, including
    // lazily-created weapons.
    while(this.count<root.children.length)root.children[this.count++].traverse(this.bind)
    const first=env!==this.env
    if(first){
      this.env=env
      this.fill=env.root.children.find(o=>o.isHemisphereLight)
      view.copy(cam.quaternion)
    }
    const elapsed=Math.min(.08,Math.max(0,dt))
    view.slerp(cam.quaternion,1-Math.exp(-elapsed*29))
    this.inverse.copy(view).invert()
    sun.subVectors(env.light.position,env.light.target.position).normalize()
    const p=this.probe.copy(cam.position)
    p.y-=.23
    const inside=shelter(map,p)
    // One central sample plus two shoulder samples across the penumbra.
    // Low quality uses one ray and no fine material work, without recompiling.
    let dark=wall(p,sun,map,0,58)<58?1:0
    if(!basic){
      dark*=.5
      p.x+=sun.z*.34;p.z-=sun.x*.34
      if(wall(p,sun,map,0,58)<58)dark+=.25
      p.x-=sun.z*.68;p.z+=sun.x*.68
      if(wall(p,sun,map,0,58)<58)dark+=.25
    }
    const blend=first?1:1-Math.exp(-elapsed*10)
    this.shelter+=blend*(inside-this.shelter)
    this.shade+=blend*(Math.max(dark,inside*.86)-this.shade)
    const shade=this.shade,roof=this.shelter,fill=this.fill
    const colors=env.sky.material.uniforms
    const cold=this.palette.copy(fill.color).lerp(colors.uSkyTint.value,.36)
    key.position.copy(sun).applyQuaternion(this.inverse)
    sky.position.set(0,1,0).applyQuaternion(this.inverse)
    rim.position.set(-sun.x+.38*sun.z,.62,-sun.z-.38*sun.x).normalize().applyQuaternion(this.inverse)
    key.color.copy(env.light.color).lerp(white,.12).lerp(cold,.56*shade)
    key.intensity=env.light.intensity*(.84-.74*shade)
    rim.color.copy(cold).lerp(white,.12).lerp(fill.groundColor,.29*roof)
    rim.intensity=1.44-.46*shade-.18*roof
    sky.color.copy(cold).lerp(white,.24)
    sky.groundColor.copy(fill.groundColor).lerp(colors.uFloor.value,.22).lerp(white,.14)
    sky.intensity=fill.intensity*(1.31-.31*shade-.22*roof)
    u.handSky.value.copy(cold).lerp(white,.15).multiplyScalar(1.09-.33*shade-.28*roof)
    u.handFloor.value.copy(fill.groundColor).lerp(colors.uHorizon.value,.24).multiplyScalar(.92-.39*shade)
    u.handGlint.value.copy(key.color).multiplyScalar(1.09-.96*shade)
    const fine=basic?0:1
    u.handFine.value+=blend*(fine-u.handFine.value)
  }
}
