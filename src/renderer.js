import {Feedback} from './detail-feedback.js'
import * as T from 'three'
import {createWorld,warmWorldAssets} from './world.js'
import {createArms,createAlly} from './arms.js'
import {WeaponLight} from './weapon-light.js'
import {warmFauna} from './beasts/fauna.js'
import {factions} from '../shared/factions.js'
import {createMonster,warmMonster} from './monsters.js'
import {Cinema} from './cinema.js'
import {Effects} from './fx.js'
import {Overlay} from './overlay.js'
import {EYE,mix,clamp,guns,aim,tip,point,diff,loadTime,cap} from '../shared/rules.js'
import {equippedGun} from '../shared/weapons.js'
import {dashCue} from '../shared/disciplines.js'
import {between,cast,target} from '../shared/target.js'
import {maps} from '../shared/maps.js'
import {bellHit,nearbyBell} from '../shared/bells.js'
import {deck} from '../shared/terrain.js'
import {scale} from '../shared/guardians.js'
import {Timeline,correctCamera,relaxCamera,footing} from './motion.js'
import {adsFov} from './aiming.js'
import {forecastHazards} from './dodge.js'
import {firstLens} from '../shared/prism.js'
import {Camp} from './camp.js'
import {GroundLoot} from './ground-loot.js'
import {FormationWarnings,formation} from './formation-warnings.js'
import {RegionalWarnings,regional} from './region-warnings.js'
import {StoryBeacon} from './story-beacon.js'

let preloading
export const warm=()=>preloading??=(async()=>{
  const world=warmWorldAssets()
  for(const kind of ['hound','guard','wing','ray','titan','hawk']){
    await new Promise(done=>setTimeout(done,55))
    warmMonster(kind)
  }
  await world
})()
const smooth=(a,b,dt,k)=>mix(a,b,1-Math.exp(-dt*k))
const vec=new T.Vector3()
function pose(p,prior,dt,view){
  const speed=Math.hypot(p.vx,p.vz)
  // vx/vz include intent against walls for enemy lead prediction. Only
  // actual travel should move the view and accumulate walking cadence.
  const gait=prior&&!p.air?Math.min(speed,Math.hypot(p.x-prior.x,p.z-prior.z)/dt):speed
  const x=p.vx*Math.cos(p.yaw)+p.vz*Math.sin(p.yaw),gun=equippedGun(p)
  return {
    gun:gun.model,catalog:gun.id,ammo:p.ammo[p.gun],capacity:cap(p),hero:p.hero,recoil:gun.recoil*(p.lastAlt?1.32:1),color:gun.color,wind:p.weaponCharge,alt:!!p.lastAlt,
    reloadEmpty:!!p.reload&&(prior?.reload&&prior.catalog===gun.id?prior.reloadEmpty:!p.ammo[p.gun]),
    ads:smooth(prior?.ads||0,p.ads&&!p.swap&&!p.reload?1:0,dt,22),
    fire:p.shots,reload:p.reload?1-p.reload/(p.reloadSpan||loadTime(p)):0,swap:Math.sin(Math.PI*p.swap/.225),
    x:p.x,z:p.z,move:smooth(prior?.move||0,p.hp?Math.min(1,gait/7):0,dt,15),
    stride:(prior?.stride||0)+(p.air?0:dt*gait),
    strafe:clamp(x/7,-1,1),vy:p.vy,air:p.air,land:p.land/.22,dash:dashCue(p),
    flight:smooth(prior?.flight||0,p.flight?1:0,dt,p.flight?14:23),
    forward:(p.vx*Math.sin(p.yaw)-p.vz*Math.cos(p.yaw))/Math.max(1,speed),
    dx:prior?clamp(diff(prior.yaw,p.yaw)/dt,-7,7):0,
    dy:prior?clamp((p.pitch-prior.pitch)/dt,-6,6):0,
    aspect:view.cam.aspect,motion:view.opt.cameraMotion??.72,down:!p.hp,pitch:p.pitch,yaw:p.yaw
  }
}
export class Renderer{
  constructor(canvas,overlay,opt){
    const r=this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
    r.autoClear=false;r.shadowMap.type=T.PCFSoftShadowMap
    this.post=new Cinema(r)
    this.ui=new Overlay(overlay)
    this.world=new T.Scene()
    this.hands=new T.Scene()
    this.cam=new T.PerspectiveCamera(72,1,.05,280)
    this.eye=new T.PerspectiveCamera(62,1,.01,8)
    this.arms=createArms()
    this.hands.add(this.arms.root)
    this.weaponLight=new WeaponLight(this.hands,this.arms.root)
    this.fx=new Effects(this.world,this.hands)
    this.loot=new GroundLoot(this.world)
    this.formation=new FormationWarnings(this.world)
    this.regional=new RegionalWarnings(this.world)
    this.storyBeacon=new StoryBeacon(this.world)
    this.camp=new Camp(this.world)
    this.actors=new Map()
    // Only the offline A/B/C/D capture harness opts out of live feedback.
    if(typeof __ART_STUDY__==='undefined'||!__ART_STUDY__)this.feedback=new Feedback(this)
    this.resize(opt)
    this.bob=0;this.kick=0;this.dash=0;this.roll=0;this.lastStride=0
    this.eyeHeight=EYE
    this.aimTick=0
    this.offset=new T.Vector3()
    this.samples=[]
    this.stream=new Timeline()
  }
  resize(opt){
    const w=innerWidth||1,h=innerHeight||1
    this.opt=opt
    this.post.size(w,h,opt.quality)
    this.env?.setQuality(!this.post.basic)
    this.cam.aspect=this.eye.aspect=w/h
    this.eye.updateProjectionMatrix()
    this.ui.resize(w,h)
  }
  reset(zone){
    this.feedback?.clear()
    this.fx.zone=zone
    if(this.zone!==zone){
      this.env?.dispose()
      for(const role of factions[zone].roles)warmFauna(role)
      this.env=createWorld(zone,!this.post.basic)
      this.world.fog=this.env.fog
      this.world.add(this.env.root)
      this.zone=zone
    }
    for(const a of this.actors.values()){
      a.root.removeFromParent();a.dispose?.()
    }
    this.actors.clear();this.fx.clear();this.loot.clear();this.regional.clear();this.formation.clear();this.storyBeacon.clear();this.ui.reset();this.arms.reset();this.tracer=null
    this.samples=[];this.last=null;this.here=null;this.aimTick=0;this.stream.clear()
    this.offset.set(0,0,0);this.kick=0;this.dash=0;this.roll=0;this.eyeHeight=EYE
  }
  push(s){
    // A large gap cannot be interpolated usefully. Never draw the previous
    // pose across a wall or through an attack that has already ended.
    if(this.samples.length&&s.t-this.samples.at(-1).s.t>15){
      this.samples.length=0;this.aimTick=s.t;this.stream.clear()
    }
    if(this.samples.at(-1)?.s.t===s.t)this.samples.pop()
    if(s.paused||s.wait)this.stream.clear()
    else this.stream.push(s.t,performance.now())
    this.samples.push({s})
    if(this.samples.length>8)this.samples.shift()
  }
  // First draw can upload the armour atlas and compile skinning and depth
  // programs. Submit it behind the camera during the loading barrier. The
  // first guard then reuses the very same skeleton, geometry and material.
  primeGuard(){
    if(this.primed)return
    this.primed=true
    const a=this.firstGuard=createMonster('guard')
    a.root.position.copy(this.cam.position)
    a.root.position.y-=42
    a.root.position.z+=24
    a.root.traverse(o=>{o.frustumCulled=false})
    this.world.add(a.root)
    return a
  }
  makeActor(e){
    if(!e.kind)return createAlly(e.hero)
    if(e.kind==='guard'&&!e.role&&!e.affix&&this.firstGuard){
      const a=this.firstGuard
      this.firstGuard=null
      return a
    }
    return createMonster(e.kind,e.aspect,e.role,e.affix)
  }
  interpolate(state){
    const latest=this.samples.at(-1)
    if(state.phase==='forge'||!latest||this.samples.length<2||state.wait||state.paused){this.aimTick=state.t;return state}
    this.aimTick=Math.max(this.aimTick,this.stream.at(performance.now(),this.samples[0].s.t))
    const index=this.samples.findIndex(s=>s.s.t>=this.aimTick)
    if(index<=0)return this.samples[0].s
    const a=this.samples[index-1].s,b=this.samples[index].s
    const u=clamp((this.aimTick-a.t)/Math.max(1,b.t-a.t),0,1)
    const mobs=b.mobs.map(e=>between(a.mobs.find(m=>m.id===e.id),e,u))
    const players=b.players.map(e=>between(a.players.find(m=>m.id===e.id),e,u))
    const shots=b.shots.map(e=>{
      const f=a.shots.find(m=>m.id===e.id)
      return !f?e:{...e,x:mix(f.x,e.x,u),y:mix(f.y,e.y,u),z:mix(f.z,e.z,u)}
    })
    const hazards=state.hazards.map(h=>{
      if(h.type!=='brand')return h
      const f=a.hazards.find(q=>q.id===h.id),g=b.hazards.find(q=>q.id===h.id)
      return f&&g?{...h,x:mix(f.x,g.x,u),z:mix(f.z,g.z,u)}:h
    })
    const traces=b.traces.map(e=>{
      const f=a.traces.find(m=>m.id===e.id)
      // Needle targets move on the same timeline as the host's torso.
      const follows=e.mode==='drill'||e.mode==='sting'&&e.mob!=null&&b.players.some(p=>p.id===e.by&&p.hive)
      return !f||e.r&&!follows?e:{...e,x:mix(f.x,e.x,u),y:mix(f.y,e.y,u),z:mix(f.z,e.z,u)}
    })
    return {...b,mobs,players,shots,hazards,traces}
  }
  reconcile(before,after){
    correctCamera(this.offset,before,after)
  }
  confirmShot(gun,alt){
    this.kick=Math.min(this.kick+.6*gun.recoil*(alt?1.3:1),1.45)
    this.fx.fire(gun.id)
  }
  predict(p,gun,alt){
    this.confirmShot(gun,alt)
    if(alt||gun.id>2&&gun.primary!=='hitscan')return
    const d=aim(p.yaw,p.pitch)
    const hit=cast(point(p,EYE),d,maps[this.zone],(this.last?.mobs||[]).filter(e=>e.hp).map(target))
    const lens=this.last&&firstLens(this.last.hazards,point(p,EYE),d,hit.length)
    if(lens){hit.length=lens.distance;hit.id=lens.h.id;hit.critical=false}
    const route=this.last&&nearbyBell(maps[this.zone],this.last,p)
    const gong=route&&bellHit(point(p,EYE),d,route.bell,hit.length)
    if(gong){hit.length=gong;hit.id=-1;hit.critical=false}
    const targetPoint=tip(point(p,EYE),d,hit.length)
    this.tracer={targetPoint,gun:gun.id}
    this.ui.shoot()
  }
  event(e,id){
    if(!this.feedback?.event(e,id))this.fx.event(e,id)
    this.ui.event(e,id)
    this.regional.event(e)
    this.formation.event(e)
    if(e.type==='hit'){
      const a=this.actors.get(e.mob)
      if(a){a.impact=1;a.react?.(e);if(e.kill&&e.direction)a.deathDirection=new T.Vector3(e.direction.x,e.direction.y,e.direction.z)}
    }
    if(e.type==='hurt'&&e.id===id)this.roll=Math.random()<.5?-.028:.028
  }
  frame(state,p,dt,time,ping=0){
    const {world,cam,eye,hands,renderer:r,fx,post,env}=this
    let s=this.interpolate(state)
    // A downed rider has no more commands to predict. Use the same continuous
    // trajectory seen by teammates until the body comes to rest.
    if(!p.hp){
      const body=s.players.find(q=>q.id===p.id)
      if(body&&!body.hp&&(body.air||p.air))p={...p,x:body.x,y:body.y,z:body.z}
    }
    if(!state.paused&&!state.wait&&state.hazards.length&&this.stream.time!==undefined){
      const elapsed=Math.max(0,performance.now()-this.stream.time)+ping*.5
      s={...s,hazards:forecastHazards(s.hazards,elapsed/1000)}
    }
    this.last=s
    if(post.adapt(dt))env.setQuality(!post.basic)
    relaxCamera(this.offset,p,dt)
    const stance=footing(p,this.here?.stance,dt)
    const local=this.here=pose(p,this.here,Math.max(.001,dt),this)
    local.stance=stance
    const ads=local.ads
    const seen=new Set()
    for(const e of [...s.mobs,...s.players]){
      if(e.id===p.id||e.online===false)continue
      let a=this.actors.get(e.id)
      if(!a){
        a=this.makeActor(e)
        this.actors.set(e.id,a);world.add(a.root)
      }
      seen.add(e.id)
      a.root.position.set(e.x,e.y,e.z);a.root.rotation.y=-e.yaw
      if(e.kind){
        const k=scale(e),map=maps[this.zone]
        const base=deck(map,e.x,e.z,e.base,.64)
        const slope=(x,z)=>clamp((deck(map,x*k,z*k,base,.35)-base)/k,-.18,.18)
        a.update({...e,base,slope,stage:s.bossStage||undefined,hp:e.hp/e.max,impact:a.impact||0,hitstopEnabled:this.opt.hitstop!==false},dt,time)
        a.impact=Math.max(0,(a.impact||0)-dt*(e.kind==='titan'?16:9.6))
        if(e.phase==='dead'&&a.deathDirection){
          const drift=.48*(1-Math.exp(-7*clamp(e.progress,0,1)))
          a.root.position.x+=a.deathDirection.x*drift
          a.root.position.z+=a.deathDirection.z*drift
        }
      }else{
        a.pose=pose(e,a.pose,Math.max(.001,dt),this)
        a.update(a.pose,dt,time)
        // A friendly passing through the player's capsule must not blind them.
        a.root.visible=Math.hypot(e.x-p.x,e.z-p.z)>.81||Math.abs(e.y-p.y)>2.1
      }
    }
    for(const [id,a] of this.actors)if(!seen.has(id)){
      a.root.removeFromParent();a.dispose?.();this.actors.delete(id)
    }
    this.eyeHeight=smooth(this.eyeHeight,p.hp?EYE:.64,dt,11)
    this.dash=smooth(this.dash,p.boost>0?1:0,dt,p.boost>0?26:11)
    this.kick*=Math.exp(-dt*18);this.roll*=Math.exp(-dt*12)
    const motion=this.opt.cameraMotion??.72,shake=this.opt.shake
    const pitch=p.pitch
    const tilt=(this.roll*shake-.014*local.strafe*(1+this.dash+stance.wall*1.75)*motion)*(1-ads*.78)
    const landing=stance.drop*motion*(1-.72*ads)
    const stride=Math.sin(local.stride*3.98)*.008*local.move*(1-ads)*motion
    cam.position.set(p.x,p.y+this.eyeHeight-landing+stride,p.z).add(this.offset)
    if(p.flight||p.padCD>.32){
      const floor=deck(maps[this.zone],cam.position.x,cam.position.z,p.y)
      cam.position.y=Math.max(cam.position.y,floor+this.eyeHeight-.42)
    }
    cam.rotation.set(pitch,-p.yaw,tilt,'YXZ')
    cam.fov=adsFov(this.opt.fov,equippedGun(p).zoom,ads,cam.aspect)+motion*(this.dash*7.8+(local.flight*4.4+stance.wall*3.2)*(1-ads))+shake*this.kick*1.08
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.arms.update(local,dt,time)
    const projected=vec.copy(this.arms.muzzle).project(eye)
    projected.z=.959
    projected.unproject(cam)
    this.fx.setBarrel(projected,ads,this.opt.adsTracers,equippedGun(p).id)
    if(this.tracer){
      const {targetPoint,gun}=this.tracer
      if(cam.position.distanceTo(targetPoint)>3)this.fx.shotTrace(projected,targetPoint,gun,{ads,adsTracers:this.opt.adsTracers})
      this.tracer=null
    }
    env.update(dt,time,cam,s)
    this.weaponLight.update(env,maps[this.zone],cam,dt,post.basic)
    this.loot.update(this.lootOffers??[],state.time,!state.wait,state.drops)
    this.hammer=this.camp.update(state.phase==='forge'?p.stations:null,time,cam.position)
    // Generic FX treats unknown hazards as red strikes. A tide ward is
    // safe to enter, and each regional attack owns its complete footprint.
    this.regional.update(s,cam,dt,time,p)
    this.formation.update(s,cam,dt,time,p)
    this.storyBeacon.update(s,cam,time)
    const standard=s.hazards.some(h=>regional(h)||formation(h))?{...s,hazards:s.hazards.filter(h=>!regional(h)&&!formation(h))}:s
    fx.draw(standard,p,cam,dt,time,!post.basic)
    this.ui.shelters=fx.sun.visible&&!state.wait?fx.shadeSpots?.spots:null
    fx.muzzle(dt,this.arms.muzzle,ads)
    const prime=state.wait&&this.primeGuard()
    // Temporary reactions may move only the rendered bones. Keep the
    // next interpolation sample and the world-to-reticle transform clean.
    this.feedback?.update(s,time,dt,p.id)
    try{post.draw(world,cam,env,this.zone)}finally{this.feedback?.restore()}
    if(prime){
      prime.root.removeFromParent()
      prime.root.traverse(o=>{o.frustumCulled=true})
    }
    if(p.hp){r.clearDepth();r.render(hands,eye)}
    this.ui.draw(s,p,cam,ads,dt,time,this.opt)
  }
}
