import {arsenal as guns} from '../shared/weapons.js'
import {branch} from '../shared/forks.js'
import * as T from 'three'
import {WeaponFields,turretBody} from './weapon-fields.js'
import {Ballistics,HandTrail} from './ballistics.js'
import {moves,clamp,dist,angle,point,heroes,line,arcPoint} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {maps,ground} from '../shared/maps.js'
import {openHunt} from '../shared/bells.js'
import {deck,onBridge,acrossDeck} from '../shared/terrain.js'
import {guardian,socket,salvo} from '../shared/guardians.js'
import {createSun,corona} from './corona.js'
import {createWheel,drawWheel} from './forgewheel.js'
import {featherPoint} from '../shared/feather.js'
import {makePrism,drawPrism,cutEffect} from './prism.js'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'
import {expeditionColors,expeditionMarkers,expeditionTuning} from '../shared/expedition.js'
import {CompositeFX,RibbonPool,TraceHistory,finitePoint,blockContact} from './fx-composite.js'

export const TRANSIENT_CAPS=Object.freeze({ray:192,wave:40,hitRing:56,lensBurst:8,shard:96,spark:248})

const pi=Math.PI, rand=Math.random
const up=new T.Vector3(0,1,0),v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
const GLOW=0xffb646,FIRE=0xff4426,AQUA=0x5dfff5,WARD=0xb962ff
const LUCKY=0xffa9e8,FLASHOVER=0xffad68,OVERLOAD=0xb7adff,SHATTER=0xb5f5ff
const elementTint=new Map([['shock',0x929eff],['ember',0xff6c35],['frost',0x8fdcff]])
const PARTICLE_CAP=640
const NEW=(p)=>new T.Vector3(p.x,p.y,p.z)
class Batch{
  constructor(root,geometry,material,max){
    const mesh=this.mesh=new T.InstancedMesh(geometry,material,max)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.count=0;root.add(mesh)
    this.tmp=new T.Object3D();this.color=new T.Color();this.max=max
  }
  put(pos,x,y,z,color,k=1,rotation=null){
    const i=this.mesh.count
    if(i>=this.max)return
    const tmp=this.tmp
    tmp.position.copy(pos)
    tmp.scale.set(x,y,z)
    rotation?tmp.quaternion.copy(rotation):tmp.quaternion.identity()
    tmp.updateMatrix()
    this.mesh.setMatrixAt(i,tmp.matrix)
    this.mesh.setColorAt(i,this.color.set(color).multiplyScalar(k))
    this.mesh.count++
  }
  flush(){
    this.mesh.visible=!!this.mesh.count
    if(this.mesh.count){
      this.mesh.instanceMatrix.needsUpdate=true
      this.mesh.instanceColor.needsUpdate=true
    }
  }
}
// A radial texture is used for actual light scattering and a separate soft
// contact shadow. These remain inexpensive even on the low preset.
function gradient(stops){
  const cvs=document.createElement('canvas');cvs.width=cvs.height=128
  const ctx=cvs.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [t,c] of stops)g.addColorStop(t,c)
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(cvs)
}
const flat=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-pi/2)
const spinAxis=new T.Vector3(.63,.38,.91).normalize(),rotation=new T.Quaternion()
const dir=new T.Quaternion()
const flare=gradient([[0,'#fff'],[.12,'#ffffffae'],[.28,'#ffffff51'],[.61,'#ffffff17'],[1,'#ffffff00']])
const shadow=gradient([[0,'#000d'],[.4,'#0008'],[.8,'#0002'],[1,'#0000']])
const additive={transparent:true,blending:T.AdditiveBlending,depthWrite:false}
function warning(){
  const u={kind:{value:0},bounds:{value:new T.Vector4()},height:{value:new T.Vector2()},arc:{value:pi},t:{value:0}}
  const m=new T.Mesh(new T.PlaneGeometry(2,2,20,32),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,
    vertexShader:`varying vec2 p;varying vec3 world;
    void main(){p=position.xy;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    varying vec2 p;varying vec3 world;uniform float kind,arc,t;uniform vec4 bounds;uniform vec2 height;
    void main(){
      if(abs(world.y-height.x)>height.y||world.x<bounds.x||world.x>bounds.y||world.z<bounds.z||world.z>bounds.w)discard;
      float d=length(p);
      float side=abs(atan(p.x,p.y));
      float edge=0.,lines=0.;
      if(kind>0.){
        float x=abs(p.x);
        float y=p.y*.5+.5;
        d=max(x,abs(p.y));
        edge=step(.92,x)+step(.95,abs(p.y));
        lines=step(.84,fract(y*3.6+x*.61-t*2.5))*(1.-step(.54,x));
      }else{
        if(side>arc)discard;
        edge=step(.963,d)+step(arc-.022,side)*step(arc,3.13);
        lines=step(.978,fract(d*2.4-t))+.32*step(.975,fract(side*5.))*step(.76,d);
      }
      if(d>1.)discard;
      float pulse=.5+.5*cos(t*22.);
      vec3 base=mix(vec3(1.,.029,.004),vec3(1.5,.30,.013),pulse*.27);
      vec3 c=mix(base,vec3(2.,.67,.09),clamp(edge+lines*.81,0.,1.));
      float alpha=.175+.1*pulse+.5*edge+.36*lines+.136*t;
      if(kind<0.){
        vec3 tint=kind< -1.5?vec3(.48,.26,1.):vec3(1.4,.26,.036);
        c=mix(tint*.46,tint,clamp(edge+lines,0.,1.));
        alpha=.08+.045*pulse+.68*edge+.42*lines;
      }
      if(kind>1.5){
        float lock=step(2.5,kind);
        vec3 shade=mix(vec3(.32,.033,.72),vec3(1.4,.015,.067),lock);
        float ticks=step(.81,fract(abs(p.x)*2.6+abs(fract(p.y*6.)-.5)*.55-t*4.));
        c=mix(shade,mix(vec3(1.12,.53,1.7),vec3(2.,.75,.13),lock),clamp(edge+ticks*.4,0.,1.));
        alpha=.139+.21*lock+.19*ticks+.47*edge+lock*pulse*.061;
      }
      gl_FragColor=vec4(c,min(1.,alpha));
      #include <colorspace_fragment>
    }`
  }))
  m.renderOrder=2;m.frustumCulled=false
  return m
}
export class Effects{
  constructor(world,hands){
    this.world=world;this.entries=[];this.marks=[]
    this.entryCounts=Object.fromEntries(Object.keys(TRANSIENT_CAPS).map(k=>[k,0]))
    this.composite=new CompositeFX(world,hands)
    this.ballistics=new Ballistics(world)
    this.fields=new WeaponFields(world)
    this.turrets=new Batch(world,turretBody(),new T.MeshBasicMaterial({vertexColors:true}),8)
    this.handTrail=new HandTrail(hands)
    this.cores=new Batch(world,new T.SphereGeometry(1,14,10),new T.MeshBasicMaterial({color:0x16091f}),96)
    this.trailRibbons=new RibbonPool(world)
    this.rayRibbons=new RibbonPool(world,TRANSIENT_CAPS.ray,2)
    this.traceHistory=new TraceHistory()
    this.traceHeads=new Batch(world,new T.IcosahedronGeometry(1),new T.MeshBasicMaterial(additive),192)
    // Decorative event lines never consume the authoritative danger-line batch.
    this.transientRays=new Batch(world,new T.BoxGeometry(),new T.MeshBasicMaterial(additive),640)
    this.rayHead=new T.Vector3();this.rayTail=new T.Vector3();this.rayDirection=new T.Vector3()
    this.rayPoints=[this.rayTail,this.rayHead]
    this.sun=createSun();world.add(this.sun)
    this.wheel=createWheel();world.add(this.wheel)
    this.lenses=Array.from({length:4},()=>makePrism());world.add(...this.lenses)
    this.rays=new Batch(world,new T.BoxGeometry(),new T.MeshBasicMaterial(additive),960)
    this.stars=new Batch(world,new T.IcosahedronGeometry(1),new T.MeshBasicMaterial(),180)
    this.halos=new Batch(world,new T.PlaneGeometry(),new T.MeshBasicMaterial({...additive,map:flare}),256)
    this.rings=new Batch(world,new T.RingGeometry(.966,1,64),new T.MeshBasicMaterial({...additive,side:T.DoubleSide}),110)
    this.shade=new Batch(world,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,opacity:.66}),50)
    this.shade.mesh.renderOrder=-2
    this.batches=[this.rays,this.stars,this.halos,this.rings,this.shade,this.transientRays,this.traceHeads,this.cores,this.turrets]
    this.flash=new T.Sprite(new T.SpriteMaterial({...additive,map:flare,color:AQUA,depthTest:false}))
    this.flash.renderOrder=5
    this.lamp=new T.PointLight(AQUA,0,1.46,1.6)
    hands.add(this.flash,this.lamp);this.fireTime=0
    this.motes=Array.from({length:92},()=>[rand()*44-22,rand()*7,rand()*49-24.5])
  }
  setBarrel(pos,ads,adsTracers,gun){
    this.ballistics.setBarrel(pos,ads,adsTracers,gun)
  }
  clear(){
    this.fields.clear();this.ballistics.clear();this.handTrail.clear();this.firingGun=null
    this.entries.length=0;this.fireTime=0;this.fireColor=null
    for(const type of Object.keys(this.entryCounts))this.entryCounts[type]=0
    this.composite.clear();this.traceHistory.clear();this.trailRibbons.clear();this.rayRibbons.clear()
    this.flash.visible=false;this.flash.material.opacity=0;this.lamp.intensity=0
    for(const batch of this.batches){batch.mesh.count=0;batch.flush()}
    this.sun.visible=this.wheel.visible=false;this.shadeSpots=null
    for(const m of this.lenses)m.visible=false
    // The forge loading pass warms both materials. Discard the previous fight's geometry.
    this.wheel.userData.base.set(1,1,-1,-1)
    this.wheel.userData.upper.set(1,1,-1,-1)
    for(const m of this.marks)m.visible=false
  }
  insert(entry){
    const cap=TRANSIENT_CAPS[entry.type]
    if(!cap||this.entryCounts[entry.type]>=cap||this.entries.length>=PARTICLE_CAP)return false
    this.entries.push(entry);this.entryCounts[entry.type]++;return true
  }
  spark(pos,color,count=12,power=1){
    if(!finitePoint(pos)||!Number.isFinite(count)||!Number.isFinite(power))return
    count=Math.min(count,TRANSIENT_CAPS.spark-this.entryCounts.spark);power=clamp(power,0,6)
    for(let j=0;j<count;j++){
      const r=rand()*pi*2,s=(1+rand()*5)*power
      this.insert({type:'spark',p:NEW(pos),vel:new T.Vector3(s*Math.cos(r),(.21+rand())*s,s*Math.sin(r)),color:j%3?color:0xfff3bd,time:0,span:.18+rand()*.34})
    }
  }
  // The sixth argument may be a catalog id or {weapon,style}. Legacy boss
  // lines keep their original shape; styled shots gain a core/head + strip.
  ray(from,to,color,size=.023,span=.077,style){
    if(!finitePoint(from)||!finitePoint(to)||!Number.isFinite(size)||size<=0||!Number.isFinite(span)||span<=0)return false
    const opts=typeof style==='number'?{weapon:style}:typeof style==='string'?{style}:style??{},g=guns[opts.weapon]
    const mode=opts.mode??g?.primary
    // Keep one continuous, moving filament per shooter. A pulse refreshes
    // the endpoint rather than leaving a fan of overlapping trails.
    if(mode==='tether'&&opts.owner!=null){
      const live=this.entries.find(f=>f.type==='ray'&&f.mode==='tether'&&f.owner===opts.owner)
      if(live){
        live.a.copy(from);live.b.copy(to);live.time=0
        live.heat=opts.heat;live.vent=opts.vent??live.vent;return true
      }
    }
    return this.insert({type:'ray',weapon:g?.id,mode,hand:opts.hand,owner:opts.owner,local:!!opts.local,heat:opts.heat,charge:opts.charge,vent:opts.vent,a:NEW(from),b:NEW(to),color,size:Math.min(.6,size),time:0,span:Math.min(.65,span),
      style:opts.style??(g?(g.model===2||g.primary==='tether'?'ribbon':'core-head'):null)})
  }
  // Integration helper for main's optional opts.adsTracers. Uses the caller's
  // exact barrel/world endpoint; it cannot bypass a renderer-side ADS gate.
  shotTrace(from,to,weapon,{ads=0,adsTracers=false,style}={}){
    const g=typeof weapon==='number'?guns[weapon]:weapon
    if(!g||ads>=.86&&!adsTracers)return false
    return this.ray(from,to,g.color,g.model===2?.048:.018,g.model===2?.16:.065,{weapon:g.id,style})
  }
  surfaceMark(pos,normal,options={}){
    return this.composite.surfaceMark(pos,normal,{map:maps[this.zone],...options})
  }
  impactMiss(from,to,g,normal){
    const gun=typeof g==='number'?guns[g]:g
    if(!gun||!finitePoint(from)||!finitePoint(to))return false
    this.spark(to,gun.color,4,.62)
    const face=normal===undefined?blockContact(from,to,maps[this.zone]):null
    const r=Math.min(face?.r??1,gun.model===1?.28:.14)
    return this.surfaceMark(to,face?.normal??normal,{r,color:gun.color,kind:gun.element==='shock'?'overload':'blast',span:2.7})
  }
  burst(pos,kind,r,color,normal){
    return this.composite.burst(pos,kind,r,color,normal,maps[this.zone])
  }
  shock(pos,color,r=3,span=.4){
    if(!finitePoint(pos)||!Number.isFinite(r)||r<=0||!Number.isFinite(span)||span<=0)return false
    const added=this.insert({type:'wave',p:NEW(pos),color,r:Math.min(60,r),time:0,span:Math.min(1.5,span)})
    this.spark(pos,color,13);return added
  }
  beam(from,to,color){
    const end=NEW(to)
    let prev=NEW(from)
    for(let i=1;i<=9;i++){
      const next=NEW(from).lerp(end,i/9)
      if(i<9){next.y+=rand()*.52-.26;next.x+=rand()*.78-.39;next.z+=rand()*.65-.325}
      this.ray(prev,next,color,.046,.195);prev=next
    }
  }
  hitRing(pos,color,r,span,double=false){
    if(!finitePoint(pos)||!Number.isFinite(r)||r<=0||!Number.isFinite(span)||span<=0)return false
    return this.insert({type:'hitRing',p:NEW(pos),color,r:Math.min(60,r),time:0,span:Math.min(1.5,span),double})
  }
  fragments(pos,color,count,power,span){
    if(!finitePoint(pos)||![count,power,span].every(Number.isFinite)||span<=0)return
    count=Math.min(count,TRANSIENT_CAPS.shard-this.entryCounts.shard);power=clamp(power,0,6)
    for(let j=0;j<count;j++){
      const a=(j+rand())*2*pi/count,s=(1.2+rand()*1.4)*power
      const vel=new T.Vector3(Math.cos(a)*s,(.45+rand())*s,Math.sin(a)*s)
      this.insert({type:'shard',p:NEW(pos),vel,a,color,time:0,span:Math.min(1.5,span+rand()*.08)})
    }
  }
  hit(e){
    const {pos}=e
    if(e.kill){
      this.spark(pos,0xff9777,23,1.7)
      this.shock(pos,0xff9777,1.24,.32)
    }else if(e.stun){
      this.spark(pos,AQUA,11,1.25)
      this.shock(pos,AQUA,1.8,.38)
    }else if(e.reaction==='flashover'){
      this.hitRing(pos,FLASHOVER,1.22,.27)
      this.burst(pos,'flashover',1.25,FLASHOVER,e.normal)
      this.spark(pos,FLASHOVER,13,1.5)
    }else if(e.reaction==='overload'){
      this.burst(pos,'overload',1.18,OVERLOAD,e.normal)
      for(let j=0;j<4&&this.entries.length+2<=PARTICLE_CAP;j++){
        const a=j*pi/2+rand()*.62,s=Math.sin(a),c=Math.cos(a)
        const bend={x:pos.x+.37*s,y:pos.y+(j%2?.25:-.25),z:pos.z+.37*c}
        const end={x:pos.x+.71*s+.16*c,y:pos.y+.06,z:pos.z+.71*c-.16*s}
        this.ray(pos,bend,OVERLOAD,.053,.12)
        this.ray(bend,end,OVERLOAD,.037,.16)
      }
      this.spark(pos,OVERLOAD,5,1.2)
    }else if(e.reaction==='shatter'){
      this.burst(pos,'shatter',1.14,SHATTER,e.normal)
      this.fragments(pos,SHATTER,7,1.7,.23)
      this.spark(pos,SHATTER,5,1.08)
    }else if(e.lucky===true){
      if(this.entries.length+2<=PARTICLE_CAP){
        this.ray(point(pos,-.33),point(pos,.43),LUCKY,.066,.15)
        this.ray({x:pos.x-.27,y:pos.y+.06,z:pos.z-.27},{x:pos.x+.27,y:pos.y+.06,z:pos.z+.27},LUCKY,.047,.12)
      }
      this.spark(pos,LUCKY,10,1.12)
    }else{
      this.spark(pos,e.crit?GLOW:(elementTint.get(e.element)??FIRE),e.crit?9:6,e.crit?1.13:.92)
    }
    if(!e.kill&&!e.stun&&!e.reaction&&e.source==='gun'){
      if(e.weapon===1)this.burst(pos,'ember',.86,0xff5e1b)
      if(e.weapon===9&&finitePoint(pos)){
        const side=finitePoint(e.direction)?NEW(e.direction).cross(up).normalize():a.set(1,0,0)
        const x=NEW(pos).addScaledVector(side,-.87);x.y-=.31
        const y=NEW(pos).addScaledVector(side,.87);y.y+=.31
        this.ray(x,y,0x87ffd6,.1,.17,{weapon:9,mode:'blade-rain'})
      }
      if(e.weapon===6)this.fragments(pos,0x65e8ff,5,1,.2)
    }
    // The first contacted layer is a small accent, not a second damage tier.
    if(e.layer==='shield'){
      this.hitRing(pos,0x5be4ff,e.broken?1.04:.61,e.broken?.27:.16,true)
      if(e.broken)this.fragments(pos,0x97ecff,8,1.4,.24)
    }else if(e.layer==='armor'){
      this.fragments(pos,0xd6a279,e.broken?8:3,e.broken?1.5:1,e.broken?.24:.12)
      if(e.broken)this.hitRing(pos,0xe4bc94,.83,.22)
    }
  }
  event(e,id){
    if(e.type==='fork'){
      const path=branch(e.weapon,e.branch)
      if(!path||!finitePoint(e.pos))return
      const color=parseInt(path.color.slice(1),16),own=e.by===id
      if(finitePoint(e.to)&&own)this.ray(e.pos,e.to,color,.024,.14)
      this.spark(e.to??e.pos,color,own?7:2,own?.83:.45)
    }else if(e.type==='hive')this.fields.hive.event(e,id)
    else if(e.type==='hit')this.hit(e)
    else if(e.type==='shot'){
      const g=guns[e.weapon??e.gun]
      if(g&&e.to&&!e.projectile){
        const style={weapon:g.id,mode:e.mode??(e.alt?g.alt.mode:g.primary),owner:e.by,
          local:e.by===id,hand:e.hand,charge:e.charge,heat:e.heat,vent:e.vent}
        if(e.by!==id||g.id>2&&g.primary!=='hitscan'||e.alt){
          const span=g.id===14?.23:g.id>=12?.142:style.mode==='tether'?.23:style.mode==='charge'?.16+.13*clamp(e.charge||0,0,1):.077
          this.ray(e.from,e.to,g.color,e.alt?.064:g.model===2?.054:.031,span,style)
        }
        if((style.mode==='fan'||style.mode==='volley')&&Array.isArray(e.pellets)){
          for(const pellet of e.pellets.slice(0,4))this.ray(e.from,pellet,g.color,.05,g.id===14?.21:.154,style)
        }
        if(g.primary==='scatter'&&!e.alt&&Array.isArray(e.pellets)){
          for(const point of e.pellets.slice(0,5)){
            this.ray(e.from,point,0xff7224,.046,.135,style)
            if(finitePoint(point)&&finitePoint(e.from)&&NEW(point).distanceTo(e.from)<23)this.spark(point,0xff9524,2,.68)
          }
        }
      }
      if(g&&e.to&&!e.hit&&!e.projectile)this.impactMiss(e.from,e.to,g,e.normal)
    }else if(e.type==='confluence'&&finitePoint(e.pos)&&(e.label==='风影 · 留形'||e.label==='紧膛 · 回声')){
      this.insert({type:'hitRing',p:NEW(e.pos),color:e.label==='风影 · 留形'?0x7ffff3:0xffbd72,
        r:.46,time:0,span:.8,echo:true})
    }else if(e.type==='hunt'){
      this.shock(e.pos,GLOW,6,.68)
      this.spark(e.pos,GLOW,36,2.1)
    }else if(e.type==='launch')this.shock(e.pos,AQUA,2.26,.36)
    else if(e.type==='unbound')this.shock(e.pos,WARD,6)
    else if(e.type==='ability'){
      const color=heroes[e.hero].color
      if(e.discipline==='tactic'){
        this.hitRing(e.pos,color,e.hero===1?2.1:1.2,.31,true)
        if(e.hero===1)this.shock(e.pos,color,3.6,.36)
        else this.fragments(e.pos,color,e.hero===2?9:5,.9,.27)
      }else if(e.discipline==='ultimate'){
        this.burst(e.pos,'ultimate',3.3,color,e.normal)
        this.hitRing(e.pos,color,2.1,.45,true)
        if(e.hero===0)this.shock(e.pos,color,5,.46)
      }else this.shock(e.pos,color,e.hero===1?11:4)
    }else if(e.type==='bolt'){
      const g=guns[e.weapon??e.gun],color=e.mode&&g?g.color:heroes[e.hero].color
      if(e.discipline==='ultimate')this.burst(e.to,'ultimate',1.8,color,e.normal)
      if(e.mode&&g){
        const tether=e.mode==='tether'
        this.ray(e.from,e.to,color,g.model===2?.048:.035,tether?.23:.19,
          {weapon:g.id,mode:e.mode,owner:e.by,heat:e.heat,vent:e.vent,local:e.by===id&&tether})
        if(tether&&Number.isFinite(e.heat))this.burst(e.to,'overload',.48+.4*clamp(e.heat||0,0,1),color)
        if(e.mode==='sentry'){
          this.spark(e.from,0xffb955,4,.51)
          this.burst(e.to,'ember',.62,color)
        }
        if(e.mode==='swarm')this.hitRing(e.to,color,.66,.26,true)
        if(e.mode==='frost-wire')this.fragments(e.to,0x8bffff,4,.61,.23)
        if(e.mode==='blade-rain')this.fragments(e.to,color,4,1.33,.17)
      }
      else if(e.discipline==='tactic'){
        this.ray(e.from,e.to,color,.044,.19)
        this.hitRing(e.to,color,.92,.43,true)
      }else if(e.discipline==='ultimate'&&e.hero===2){
        this.ray(e.from,e.to,color,.094,.23)
        this.ray(e.from,e.to,0xffefda,.028,.17)
        this.fragments(e.to,color,13,1.6,.28)
      }else{
        this.beam(e.from,e.to,color)
        if(e.discipline==='ultimate')this.hitRing(e.to,color,1.34,.32,true)
      }
    }else if(e.type==='squad'){
      const color=enemyRoles[e.role].color,repair=e.role==='mender'
      this.ray(e.from,e.to,color,repair?.071:.031,.29)
      this.hitRing(e.to,color,repair?1.1:.83,.5,true)
      if(repair)this.spark(e.to,color,8,.72)
    }else if(e.type==='expedition'&&e.pos){
      const color=expeditionColors[['wind','mist','pulse','cache'][e.zone]]
      if(e.intent==='recorded')this.shock(e.pos,color,2.5,.57)
      else if(e.intent==='armed')this.hitRing(point(e.pos,.9),color,1.24,.48,true)
      else if(e.intent==='failed'&&e.zone===2)this.shock(e.pos,FIRE,expeditionTuning.blast,.46)
    }else if(e.type==='sunline')cutEffect(this,e,maps[this.zone??3])
    else if(e.type==='chip'||e.type==='shatter'){
      const broken=e.type==='shatter'
      this.spark(e.pos,AQUA,broken?23:7,broken?2.4:1.5)
      // A severed shutter sends warm fragments spinning out of the crystal.
      // The last hit explodes at the suspended core, above the ground lane.
      const shards=broken?16:5
      for(let j=0;j<shards&&this.entryCounts.shard<TRANSIENT_CAPS.shard;j++){
        const a=(j+rand())*2*pi/shards,r=3.5+rand()*6
        const vel=new T.Vector3(Math.cos(a)*r,(rand()-.37)*13,Math.sin(a)*r)
        const p=NEW(e.pos).addScaledVector(vel,.077)
        this.insert({type:'shard',p,vel,a,color:broken&&j%3?AQUA:GLOW,
          time:0,span:(broken?.41:.19)+rand()*.19})
      }
      if(broken)this.insert({type:'lensBurst',p:NEW(e.pos),span:.29,time:0})
    }
    else if(e.type==='lance'){
      const color=e.role==='jammer'?enemyRoles.jammer.color:0xff2652
      this.ray(e.from,e.to,color,.21,.22)
      this.ray(e.from,e.to,0xfff6c1,.078,.12)
      this.spark(e.from,color,13,.63)
      this.spark(e.to,color,22,1.2)
      this.shock(e.to,color,1.45,.19)
    }else if(e.type==='meteor'){
      this.ray({x:e.x+1,y:e.y+20,z:e.z-1},e,0xff9437,.46,.24)
      this.burst(e,'meteor',e.r,0xff9437,e.normal)
      this.shock(point(e,.15),FIRE,e.r)
    }else if(e.type==='eruption'){
      for(let d=0;d<Math.min(96,e.len);d+=1.15){
        const x=e.x+Math.sin(e.yaw)*d,z=e.z-Math.cos(e.yaw)*d
        const map=maps[this.zone],y=ground(map,x,z)
        const pos={x,y,z}
        this.ray(pos,point(pos,1.43+rand()*3.7),FIRE,e.r*.46,.32)
        if(onBridge(map,x,z,Infinity)){
          const high={x,y:map.bridge.y,z}
          this.ray(high,point(high,2.87),FIRE,e.r*.46,.32)
        }
        if(d%4<1.15)this.spark(point(pos,.4),GLOW,7)
      }
    }else if(e.type==='intercept'||e.type==='orb'){
      this.shock(e.pos,e.type==='intercept'?AQUA:FIRE,1.46)
      if(e.mode==='bulwark'){
        this.burst(e.pos,'overload',1.14,0x6effd6)
        this.hitRing(e.pos,0x64ffe1,1.1,.3,true)
      }
      if(e.mode==='return'){
        this.hitRing(e.pos,0xc1ffde,1.34,.28,true)
        this.fragments(e.pos,0x6affe1,10,1.43,.24)
      }
    }else if(e.type==='brandBurst'){
      this.shock(e.pos,WARD,e.r,.28)
    }else if(e.type==='sunburst'){
      this.burst(e.pos,'ultimate',6,FIRE,e.normal)
      this.shock(e.pos,FIRE,8,.46)
      for(const q of e.beams){
        this.ray(e.pos,q,0xff8b18,.34,.29)
        this.ray(e.pos,q,0xffffb1,.127,.31)
        this.spark(q,GLOW,19,.83)
      }
      for(let j=0;j<36;j++){
        const a=j*pi/18
        const x=e.pos.x+Math.cos(a)*(11+j%5),z=e.pos.z+Math.sin(a)*(11+j%5)
        this.ray(e.pos,{x,y:ground(maps[this.zone],x,z),z},FIRE,.076,.25)
      }
    }else if(e.type==='ember'){
      this.burst(e.pos,'ember',e.r,FIRE,e.normal)
      this.shock(e.pos,FIRE,e.r,.24)
      this.spark(e.pos,GLOW,23,1.22)
      for(let i=0;i<8;i++){
        const a=pi*i/4
        this.ray(e.pos,{x:e.pos.x+Math.sin(a)*1.57,y:e.pos.y+.83+i%3*.31,z:e.pos.z+Math.cos(a)*1.57},FIRE,.049,.19)
      }
    }else if(e.type==='wheel'){
      this.burst(e.pos,'meteor',4.2,FIRE,e.normal)
      this.shock(e.pos,FIRE,5.7,.54)
      this.spark(e.pos,GLOW,44,1.46)
    }else if(e.type==='eclipsed'||e.type==='quenched'){
      this.shock(e.pos,AQUA,4.5,.45)
      this.spark(e.pos,AQUA,26)
    }else if(e.type==='pulse'){
      this.spark(e.pos,GLOW,44,1.7)
    }else if(e.type==='blast'){
      if(e.mode==='whiteout'){
        const frost=point(e.pos,-1.2)
        this.burst(frost,'shatter',2.2,0x74ccff)
        this.shock(frost,0x8cefff,e.r,.42)
        return
      }
      if(e.mode==='brand'){
        this.burst(e.pos,'flashover',e.r,0xff4977)
        this.shock(e.pos,0xff5580,e.r,.29)
        return
      }
      if(e.mode==='charge'){
        this.burst(e.pos,'shatter',e.r,0x67baff,e.normal)
        this.shock(e.pos,0xb6f2ff,e.r,.32)
        this.hitRing(e.pos,0x438fff,e.r*.7,.26,true)
        return
      }
      if(e.mode==='sigil'){
        this.burst(e.pos,'shatter',e.r,0x65e8ff,e.normal)
        this.hitRing(e.pos,0xbdfeff,e.r,.28,true)
        this.fragments(e.pos,0x7bf8ff,14,2,.3)
        return
      }
      this.burst(e.pos,e.discipline==='ultimate'?'ultimate':'blast',e.r,FIRE,e.normal)
      this.shock(e.pos,FIRE,e.r,e.discipline==='ultimate'?.56:.4)
      if(e.discipline==='ultimate')this.hitRing(e.pos,GLOW,3.1,.33,true)
    }else if(e.type==='swing'){
      const m=moves[e.action]
      const origin=new T.Vector3(e.x,(e.y||0)+.15,e.z)
      this.spark(origin,GLOW,e.action==='slam'?45:12)
      if(e.action==='slam')this.shock(origin,GLOW,m.r,.28)
      if(e.action==='leap')this.shock(origin,GLOW,m.r,.32)
      if(e.action==='sweep'||e.action==='slash'||e.action==='rush'){
        const l=e.action==='slash'?2.95:e.action==='rush'?5.25:7.3
        for(let i=-12;i<12;i++){
          const f=e.yaw+i*.111,g=f+.111
          this.ray(a.set(Math.sin(f)*l,.82+i*.03,-Math.cos(f)*l).add(origin),b.set(Math.sin(g)*l,.85+i*.03,-Math.cos(g)*l).add(origin),0xff752f,.11,.18)
        }
      }
    }
  }
  fire(weapon){
    const g=guns[weapon]
    if(!g)return
    this.firingGun=g.id;this.handTrail.fire()
    this.fireTime=g.model===1?.092:.066;this.fireColor=g.color;this.composite.fire(g)
  }
  muzzle(dt,pos,ads=0){
    dt=Number.isFinite(dt)?clamp(dt,0,.14):0;ads=Number.isFinite(ads)?clamp(ads,0,1):0
    const k=clamp(this.fireTime/.07,0,1)
    this.fireTime=Math.max(0,this.fireTime-dt)
    if(this.ballistics.ready&&this.firingGun!==this.ballistics.gun)this.handTrail.clear()
    else this.handTrail.draw(pos,dt,this.firingGun,this.fireColor,ads)
    this.flash.visible=k>0&&finitePoint(pos)&&this.firingGun!==9&&this.firingGun!==6&&this.firingGun!==14
    if(!finitePoint(pos)){this.lamp.intensity=0;this.composite.muzzle(dt,pos,ads);return}
    this.flash.position.copy(pos);this.lamp.position.copy(pos)
    this.lamp.color.set(this.fireColor||AQUA)
    this.lamp.intensity=.84*k*(1-.72*ads)
    this.flash.material.color.copy(this.lamp.color)
    this.flash.material.opacity=k*.72*(1-.96*ads)
    this.flash.scale.set(.31,.24,1).multiplyScalar((.62+.42*k)*(1-.6*ads))
    this.composite.muzzle(dt,pos,ads)
  }
  line(start,end,width,color,k,batch=this.rays){
    if(!finitePoint(start)||!finitePoint(end)||!Number.isFinite(width)||!Number.isFinite(k))return
    a.subVectors(end,start)
    const len=a.length()
    if(len<.001)return
    dir.setFromUnitVectors(up,a.normalize())
    batch.put(v.lerpVectors(start,end,.5),width,len,width,color,k,dir)
  }
  drawRay(f,fade,cam,t,high){
    if(this.ballistics.ray(f,fade,t,cam,high))return
    const batch=this.transientRays,width=f.size*(.33+.67*fade)
    if(!f.style){this.line(f.a,f.b,width,f.color,2.65*fade,batch);return}
    const {rayHead:head,rayTail:tail,rayDirection:d}=this
    d.subVectors(f.b,f.a);const len=d.length()
    if(len<.001)return
    d.multiplyScalar(1/len)
    // Hitscan has no authoritative flight history: this is a tapered straight
    // presentation strip, not a simulated curved projectile ribbon.
    head.copy(f.b)
    tail.copy(head).addScaledVector(d,-Math.min(len,f.style==='ribbon'?len:5))
    this.line(tail,head,width*.48,0xffeed5,1.8*fade,batch)
    this.line(head,b.copy(head).addScaledVector(d,-Math.min(.2,len)),width*1.7,f.color,2*fade,batch)
    tail.copy(f.a)
    this.rayRibbons.put(this.rayPoints,2,cam,width*1.8,f.color,.55*fade)
  }
  drawTrace(d,cam,t,high,color){
    const f=this.traceHistory.sample(d,t)
    const fade=clamp(cam.position.distanceTo(d)*.37,.14,1)
    this.ballistics.projectile(d,f,color,t,fade,high)
    if(d.mode==='lob')this.cores.put(d,.29*fade,.29*fade,.29*fade,0xffffff)
    if(!f||f.count<2)return
    if(d.mode==='lob'){
      const smoke=this.composite.layers.smoke
      for(let i=0;i<f.count-1;i+=high?2:4){
        const u=i/(f.count-1),r=.68-.32*u
        v.copy(f.p[i]);v.y+=(1-u)*.21
        smoke.put(v,r,r,r,0x9b7165,u*.31,1-u,i+d.id)
      }
      smoke.flush()
    }
    // Low quality keeps every path and its true history, not fewer projectiles.
    this.trailRibbons.put(f.p,f.count,cam,d.mode==='return'?.19:d.mode==='lob'?.29:.085,color,high?.66:.42)
  }
  draw(state,p,cam,dt,t,high){
    dt=Number.isFinite(dt)?clamp(dt,0,.14):0;t=Number.isFinite(t)?t:0
    this.fields.begin();this.ballistics.begin();this.trailRibbons.begin();this.rayRibbons.begin()
    this.traceHistory.begin(t,state.traces||[])
    this.composite.draw(dt,t,high)
    const map=maps[this.zone=state.zone],floor=(x,z,h=p.y)=>deck(map,x,z,h)
    for(const batch of this.batches)batch.mesh.count=0
    const glow=(pos,size,color,k)=>this.halos.put(pos,size,size,1,color,k,cam.quaternion)
    const circle=(pos,r,color,k)=>this.rings.put(pos,r,r,r,color,k,flat)
    this.sun.visible=!!state.wait&&state.zone===3
    this.wheel.visible=!!state.wait&&state.zone===2
    let lensIndex=0
    for(const m of this.lenses)m.visible=false
    if(state.wait&&state.zone===3){
      this.lenses[0].visible=true
      this.lenses[0].position.set(0,-120,0)
    }
    if(this.sun.visible)this.sun.position.set(0,-120,0)
    let count=0
    const bridge=map.bridge
    const warn=(x,z,rad,t,arc=pi,yaw=0,len=0,y=0,range=500,upper=false,style=0)=>{
      let mark=this.marks[count++]
      if(!mark){mark=warning();this.marks.push(mark);this.world.add(mark)}
      mark.visible=true
      mark.position.set(x,.055,z);mark.rotation.set(-pi/2,-yaw,0,'YXZ')
      if(len){mark.position.x+=Math.sin(yaw)*len*.5;mark.position.z-=Math.cos(yaw)*len*.5}
      mark.scale.set(rad,len?len*.5:rad,1)
      // Separate passes for the terrain and the flat deck. A single draped
      // mesh stretches across the gap and hides incoming shots underneath.
      const pos=mark.geometry.getAttribute('position')
      const cs=Math.cos(yaw),sn=Math.sin(yaw)
      for(let i=0;i<pos.count;i++){
        const dx=pos.getX(i)*mark.scale.x,dy=pos.getY(i)*mark.scale.y
        pos.setZ(i,upper?bridge.y:ground(map,mark.position.x+cs*dx+sn*dy,mark.position.z+sn*dx-cs*dy))
      }
      pos.needsUpdate=true
      const u=mark.material.uniforms
      u.kind.value=style||(len?1:0);u.t.value=t;u.arc.value=arc
      u.height.value.set(y+.055,range)
      if(upper){
        u.bounds.value.set(bridge.x-bridge.w,bridge.x+bridge.w,bridge.lo,bridge.hi)
      }else{
        u.bounds.value.set(-map.w,map.w,-map.d,map.d)
        const dx=rad+(len?Math.abs(sn)*len*.5:0),dz=rad+(len?Math.abs(cs)*len*.5:0)
        if(bridge&&Math.abs(y-bridge.y)<=range&&Math.abs(mark.position.x-bridge.x)<=bridge.w+dx
          &&mark.position.z+dz>=bridge.lo&&mark.position.z-dz<=bridge.hi)warn(x,z,rad,t,arc,yaw,len,y,range,true,style)
      }
    }
    for(const m of state.expedition.markers){
      if(dist(p,m)>68)continue
      const spec=expeditionMarkers[m.id],color=expeditionColors[spec.kind]
      const dim=m.state==='ready'||m.state==='armed'?1:.43
      const pulse=.67+.23*Math.sin(t*(m.state==='armed'?10:3.4))
      const origin=point(m,.096)
      circle(origin,1.05,color,dim*1.3)
      glow(point(m,.85),2.2,color,dim*pulse*(spec.kind==='cache'?.46:1))
      if(spec.kind==='wind'){
        const direction=spec.flowZ
        this.line(origin,point(m,2.77),.081,0xb99b62,.9)
        let last=point(m,2.51)
        for(let i=1;i<=6;i++){
          const a=i/6,end={x:m.x+.11*Math.sin(t*5-i*.5)*a,y:m.y+2.51-a*.39+.12*Math.sin(t*4-i*.65)*a,z:m.z+direction*a*1.63}
          this.line(last,end,.104,color,.9+(.3-a*.3)*pulse)
          this.line(point(last,-.16),point(end,-.16),.078,color,dim*.83)
          last=end
        }
      }else if(spec.kind==='mist'){
        this.line(origin,point(m,1.52),.19,0x83a593,.86)
        for(let i=0;i<3;i++)circle(point(m,.86+i*.24),.47-i*.057,color,dim*(i===1?1.57:.94))
        this.stars.put(point(m,1.52),.22,.29,.22,color,dim*1.9)
      }else if(spec.kind==='pulse'){
        const head=point(m,1.07)
        this.line(origin,head,.29,0xce926b,.84)
        this.rings.put(head,.49,.49,1,color,dim*1.73,cam.quaternion)
        this.stars.put(head,.24,.24,.24,color,dim*1.85)
        if(m.state==='armed'&&m.by===p.id){
          const progress=clamp(1-(m.until-state.time)/expeditionTuning.fuse,0,1)
          warn(m.x,m.z,spec.radius,progress,pi,0,0,m.y,expeditionTuning.blastHeight,false,-1)
        }
      }else{
        // Hollow silhouettes keep approaching enemies in sight. The
        // hourglass, moving spark and sealed reliquary share one palette.
        const echo=m.id==='star-echo',latch=m.id==='star-latch',d=dist(p,m)
        // Once lit, keep the reticle clear for the credited kill.
        const fighting=latch&&m.state==='armed'
        const head=point(m,echo?1.13+.13*Math.sin(t*4):fighting?.49:latch?.95:.66)
        const near=clamp((d-.48)*.85,0,1),lit=dim*near*(fighting?.39:1)
        rotation.setFromAxisAngle(spinAxis,t*1.42)
        if(near>0){
          this.stars.put(head,.084*near,.14*near,.084*near,0xffe5ad,1,rotation)
          if(echo){
            for(let i=0;i<4;i++){
              const phi=t*1.8+i*pi/2
              const corner={x:m.x+.28*Math.cos(phi),y:head.y,z:m.z+.28*Math.sin(phi)}
              this.line(point(head,.55),corner,.023,color,lit)
              this.line(corner,point(head,-.55),.023,color,lit)
            }
          }else{
            const high=point(head,latch?.38:.22),low=point(head,latch?-.38:-.32)
            const r=latch?.27:.44
            circle(high,r,0xffc678,lit);circle(low,r,color,lit)
            for(let i=0;i<6;i++){
              const phi=i*pi/3+(latch?t*.63:0)
              const x=r*Math.cos(phi),z=r*Math.sin(phi)
              const top={x:m.x+x,y:high.y,z:m.z+z}
              const foot={x:m.x+(latch?-x:x),y:low.y,z:m.z+(latch?-z:z)}
              this.line(top,foot,.025,color,lit)
              if(!latch)this.line(top,point(head,.41),.023,0xffc678,lit)
            }
          }
        }
        // Only the rider who can use this step gets a tracking beacon.
        // Keep the last few metres clear of rays through the camera.
        if(m.state==='ready'&&(m.by===undefined||m.by===p.id)&&d>3){
          const tip=point(m,3.46+.16*Math.cos(t*3))
          this.line(head,tip,.037,color,.47)
          this.stars.put(tip,.22,.41,.22,color,1.34,rotation)
          this.rings.put(tip,.48,.48,1,color,1.13,cam.quaternion)
        }
      }
    }
    if(openHunt(state))for(const trail of map.trails){
      const q=trail.bell
      if(dist(p,q)>74)continue
      const color=trail.high?GLOW:AQUA
      const u=.72+.21*Math.sin(t*4)
      for(const face of [-1,1]){
        v.set(q.x,q.y,q.z+1.18*face)
        this.stars.put(v,.28,.28,.28,color,1.7)
        glow(v,1.92,color,u)
      }
      for(let i=0;i<7;i++){
        const a=t*1.53+i*.8976
        v.set(q.x+1.59*Math.cos(a),q.y+.29*Math.sin(a*2),q.z+1.59*Math.sin(a))
        this.stars.put(v,.055,.096,.055,color,2.1)
      }
    }
    for(const site of state.travel||[]){
      if(site===4&&state.mobs.some(m=>m.post===4&&m.hp))continue
      const pt=map.points[site],color=site===4?FIRE:GLOW
      const h=13.8+.55*Math.sin(t*2)
      this.rays.put(v.set(pt.x,pt.y+h*.5,pt.z),.136,h,.136,color,2.15)
      glow(v.set(pt.x,pt.y+4,pt.z),4.82,color,1.42)
      for(let i=0;i<4;i++){
        const y=(t*.68+.25*i)%1
        circle(v.set(pt.x,pt.y+.1+y*2.15,pt.z),2.7-y*1.49,color,1.85*(1-y))
      }
    }
    for(const pad of map.pads){
      const d=dist(pad,p)
      if(d>54&&p.flight!==pad.site)continue
      const {x,y,z}=pad,away=clamp((cam.position.distanceTo(pad)-2.4)*.32,0,1)
      // Draft rising from the rim. Fade it inside the ring so the player
      // can sight a weapon without any particle passing through the lens.
      if(away>.01){
        for(let j=0;j<3;j++){
          const u=(j/3+t*.57)%1,h=.29+u*2.32
          circle(v.set(x,y+h,z),1.72-.84*u,AQUA,away*1.24*(1-u))
        }
        glow(v.set(x,y+.83,z),3.14,AQUA,.79*away)
        for(let j=0;j<(high?18:8);j++){
          const u=(j*.618+t*.52)%1,phi=j*2.4+t+u,r=1.6-u*.74
          const X=x+Math.cos(phi)*r,Z=z+Math.sin(phi)*r
          const dy=.14+u*3.06
          const size=.042*away*Math.sin(pi*u)
          this.rays.put(v.set(X,ground(map,X,Z)+dy,Z),size,.12+u*.21,size,j%3?AQUA:GLOW,2.34)
        }
      }
      if(d<13&&!p.flight&&!p.ads){
        const goal=map.pads[pad.to-1]
        for(let i=0;i<7;i++){
          const u=(i+(t*2.65)%1)/7,pos=arcPoint(pad,goal,.03+u*.14)
          const s=.085*Math.sin(pi*u)*clamp((13-d)*.24,0,1)
          if(s<.002||cam.position.distanceToSquared(pos)<3)continue
          this.stars.put(pos,s,s,s,AQUA,2.38)
          glow(pos,8*s,AQUA,1.62)
        }
      }
    }
    const king=state.mobs.find(e=>e.kind==='titan'&&e.hp&&e.ward)
    const core=king&&weak(king)
    for(const m of state.mobs){
      if(!m.hp)continue
      this.ballistics.sigils(m,p,cam,t)
      const size=({guard:2.25,wing:1.9,ray:3.45,hound:2.35,hawk:2.68,titan:6.4})[m.kind]
      const base=m.base??floor(m.x,m.z)
      if(!m.cloaked)this.shade.put(v.set(m.x,base+.036,m.z),size,size,1,0,1,flat)
      if(m.phase==='spawn'){
        v.set(m.x,base+.08,m.z);circle(v,size*(1-m.progress)*.61,GLOW,2)
        glow(v,size,GLOW,.54)
      }
      if(m.elite){
        v.set(m.x,base+.062,m.z);circle(v,1.14,enemyAffixes[m.affix]?.color??GLOW,.88)
      }
      if(m.post===4){
        const pin=weak(m),c=m.exposed?FIRE:GLOW
        const pulse=.5+.5*Math.sin(t*(4+13*m.watch))
        glow(pin,1.01+.24*pulse,c,.39+.14*pulse)
        circle(v.set(m.x,base+.1,m.z),2.24+.28*pulse,c,.94)
      }else if(m.post&&state.travel?.includes(m.post)){
        const y=base+2.61+.073*Math.sin(t*4+m.seed)
        this.stars.put(v.set(m.x,y,m.z),.112,.19,.112,GLOW,1.84)
        glow(v,.66,GLOW,.57)
      }
      if(m.link&&core){
        const pin=weak(m)
        let old=pin
        glow(pin,1.14,WARD,.73)
        for(let i=1;i<=16;i++){
          const u=i/16
          const end={x:pin.x+(core.x-pin.x)*u,z:pin.z+(core.z-pin.z)*u,
            y:pin.y+(core.y-pin.y)*u+Math.sin(pi*u)*(1.53+.13*Math.sin(t*6+u*4))}
          // The attack flows from the guardian to the guard. Leave the
          // guardian's own weak point unobstructed for a direct finish.
          const pulse=Math.max(0,Math.cos((u*2+t*1.14)*2*pi))**4
          this.line(old,end,.025+.042*pulse,WARD,1.25+pulse*1.52)
          if(pulse>.35&&i<15)glow(end,.86,WARD,pulse*1.32)
          old=end
        }
      }
      if(m.action==='leap'&&m.landing){
        const q=m.landing,atk=moves.leap
        const u=m.phase==='wind'?m.progress*.56:.56+.44*Math.min(1,m.progress/atk.contact)
        warn(q.x,q.z,atk.r,u,atk.arc,m.yaw,0,q.y,5.2)
        // Keep the locked footprint on the ground until the contact frame.
        // Converging sparks are visible above grass and against bright sand.
        for(const k of [-1,0,1]){
          const theta=m.yaw+k*1.41,d=atk.r*(1.25-.23*u)
          const x=q.x+Math.sin(theta)*d,z=q.z-Math.cos(theta)*d
          const y=floor(x,z,q.y)+.11
          this.line(v.set(x,y,z),b.set(x,y+.24+.88*(1-u),z),.063,GLOW,1.94)
          glow(v,.83,FIRE,1.41)
        }
      }
      if(m.phase==='wind'){
        const atk=moves[m.action]
        if(m.action==='strafe'){
          const q=weak(m),s=m.progress
          glow(q,.72+1.26*s,0xff651a,.87+s)
          const radius=.39+1.52*(1-s)
          this.rings.put(q,radius,radius,1,0xffba52,1.38,cam.quaternion)
        }
        if(m.action==='eclipse')corona(this,map,m,p,cam,t,glow,circle)
        if(m.beam){
          const {locked,from,to}=m.beam,start=locked?from:weak(m)
          const color=m.role==='jammer'?(locked?0xf466ed:enemyRoles.jammer.color):locked?0xff1539:0xfc7322
          this.line(start,to,locked?.037:.024,color,locked?1.93:1.43)
          const phase=m.progress*4.5
          for(let j=0;j<7;j++){
            const u=(j+phase%1)/7
            const dot=v.set(start.x+(to.x-start.x)*u,start.y+(to.y-start.y)*u,start.z+(to.z-start.z)*u)
            if(dot.distanceToSquared(cam.position)>6.25)glow(dot,locked?.56:.38,color,1.08)
          }
          glow(start,1.32+1.35*m.progress,color,locked?1.16:.81)
          this.rings.put(start,.97+.13*Math.sin(t*10),.97+.13*Math.sin(t*10),1,color,1.32,cam.quaternion)
          glow(to,1.04,color,1.93)
        }
        if(m.action==='leap'){
          if(!m.landing){
            const x=m.x+Math.sin(m.yaw)*m.reach,z=m.z-Math.cos(m.yaw)*m.reach
            warn(x,z,atk.r,m.progress*.56,atk.arc,m.yaw,0,base,5.2)
          }
        }else if(['slash','pounce','rush'].includes(m.action)){
          // A pull can move the actor after commitment. Anchor both the
          // approach and the landing arc to the server's first lock.
          const reach=m.reach||0,dx=Math.sin(m.yaw)*reach,dz=-Math.cos(m.yaw)*reach
          const end=m.committed&&m.lockedEnd
          const x=end?end.x-dx:m.x,z=end?end.z-dz:m.z
          warn(x,z,m.kind==='titan'?atk.r*.74:atk.r*.46,m.progress,pi,m.yaw,reach+atk.r,base,4.5)
          if(m.kind==='titan'||m.committed)warn(x+dx,z+dz,atk.r,m.progress,atk.arc,m.yaw,0,base,4.5)
        }
        else if(atk.r)warn(m.x,m.z,atk.r,m.progress,atk.arc,m.yaw,0,base,4.5)
        else if(m.action==='nova')warn(m.x,m.z,3.5+5*m.progress,m.progress)
        glow(v.set(m.x,m.y+size*.57,m.z),size*1.05,enemyRoles[m.role]?.color??FIRE,.36+.26*m.progress)
      }
      if(m.kind==='titan'&&m.action==='seek'&&(m.phase==='wind'||m.phase==='strike')){
        const pin=weak(m)
        for(let i=0;i<salvo.length;i++){
          if(m.phase==='strike'&&m.progress>=salvo[i])continue
          const pos=socket(m,pin,i)
          if(!line(pin,pos,map,.16))continue
          const k=m.phase==='wind'?clamp((m.progress-i*.11)*1.26,0,1):1
          const power=k*(.83+.11*Math.sin(t*13-i))
          const u=.366*power
          const gold=m.aspect===1&&i===1
          this.stars.put(pos,u,u,u,0xffde74,1.75)
          this.rings.put(pos,u+.179,u+.179,1,gold?0xffe23d:0xff784b,1.74*k,cam.quaternion)
          if(gold)this.rings.put(pos,u+.43,u+.43,1,0xffd544,1.74*k,cam.quaternion)
          glow(pos,1.85,gold?GLOW:FIRE,power*1.46)
          this.line(pos,pin,.023,gold?GLOW:FIRE,k*1.32)
        }
      }
    }
    for(const q of state.players)if(q.online&&q.id!==p.id){
      const y=floor(q.x,q.z,q.y),size=clamp(2-(q.y-y)*.21,0,2)
      if(size>.1)this.shade.put(v.set(q.x,y+.04,q.z),size,size,1,0,1,flat)
      if(!q.flight||!q.hp||cam.position.distanceToSquared(q)<7)continue
      // Finite ribbons trailing each shoulder, following the actual vertical
      // acceleration over the last tenth of a second.
      const color=heroes[q.hero].color
      for(const side of [-1,1]){
        const x=q.x+.26*side*Math.cos(q.yaw),z=q.z+.26*side*Math.sin(q.yaw)
        let last={x,y:q.y+1.35,z}
        glow(last,.54,color,1.43)
        for(let j=1;j<=5;j++){
          const dt=j*.022,back={x:x-q.vx*dt,y:last.y,z:z-q.vz*dt}
          back.y=q.y+1.35-dt*(q.vy+12*dt)
          if(cam.position.distanceToSquared(back)<1.1)break
          this.line(last,back,.007*(6-j),color,(6-j)*.46)
          last=back
        }
      }
    }
    for(const m of state.hazards){
      if(m.type==='feather'){
        const u=1-m.life/m.span,head=featherPoint(m,u)
        const k=clamp(cam.position.distanceTo(head)*.26,.2,1)
        const color=enemyRoles[m.role]?.color??enemyAffixes[m.role]?.color??FIRE
        warn(m.x,m.z,m.r,u,pi,0,0,m.y,3.2,false,m.role==='weaver'?-2:m.role?-1:0)
        const x=m.x,z=m.z
        const core=v.set(x,m.y+.18,z)
        circle(core,.36+.96*(1-u),GLOW,1.66)
        glow(core,.84,color,1.78)
        this.stars.put(head,.152,.152,.152,0xffe2a1,3.16)
        glow(head,1.67,color,2.02*k)
        const a=Math.atan2(m.z-m.from.z,m.x-m.from.x),dx=Math.sin(a),dz=-Math.cos(a)
        let last=head
        for(let j=0;j<5;j++){
          const f=featherPoint(m,u-(j+1)*.026)
          this.line(last,f,.091-.014*j,j<2?GLOW:FIRE,2.91-j*.43)
          if(j<3)for(const side of [-1,1]){
            this.line(last,{x:f.x+side*dx*.177,z:f.z+side*dz*.177,y:f.y+.055},.033,FIRE,2.26-j*.43)
          }
          last=f
        }
      }else if(m.type==='prism'){
        if(m.facets&&lensIndex<4)drawPrism(this.lenses[lensIndex++],m,map,p,t,this,glow,circle,warn)
      }else if(m.type==='wheel'){
        drawWheel(this.wheel,m,map,t,this,glow,circle)
      }else if(m.type==='wave'){
        const n=clamp(Math.ceil(m.r*3),48,196)
        for(let i=0;i<n;i++){
          const a=i*pi*2/n,b=(i+1)*pi*2/n
          const x=m.x+Math.sin(a)*m.r,z=m.z-Math.cos(a)*m.r
          if(Math.abs(x)>map.w+2||Math.abs(z)>map.d+2||Math.hypot(x-p.x,z-p.z)>46)continue
          const X=m.x+Math.sin(b)*m.r,Z=m.z-Math.cos(b)*m.r
          const ripple=(here,there)=>{
            this.line(here,there,.34,FIRE,2.7)
            this.line(point(here,.244),point(there,.244),.073,GLOW,4.3)
            if(i%2===0)glow(here,2.27,FIRE,2.36)
          }
          ripple({x,y:ground(map,x,z)+.26,z},{x:X,y:ground(map,X,Z)+.26,z:Z})
          const high=acrossDeck(bridge,x,z,X,Z,.26)
          if(high)ripple(...high)
        }
      }else if(m.type==='brand'){
        const owner=m.owner===p.id?p:m
        const inside=state.hazards.some(q=>q.type==='brand'&&q.owner!==m.owner&&Math.abs(owner.y-q.y)<4.4&&dist(owner,q.owner===p.id?p:q)<m.r)
        const color=inside?FIRE:AQUA
        for(let i=0;i<44;i++){
          const dot=a=>{
            const x=owner.x+Math.sin(a)*m.r,z=owner.z+Math.cos(a)*m.r
            return {x,z,y:ground(map,x,z)+.15}
          }
          const a=(i/44)*pi*2+t*.49
          const here=dot(a),next=dot(a+.126)
          const arc=(a,b)=>{
            if(Math.abs(m.y-a.y+.15)>=4.4)return
            this.line(a,b,inside?.141:.078,color,inside?2.4:1.24)
            if(inside&&i%5===0)glow(a,1.27,color,1.97)
          }
          arc(here,next)
          const high=acrossDeck(bridge,here.x,here.z,next.x,next.z,.15)
          if(high)arc(...high)
        }
      }else if(m.type==='echo'){
        const k=m.life/m.span
        circle(v.set(m.x,m.y+.15,m.z),.53+4.35*k,GLOW,2.15)
        glow(v.set(m.x,m.y+.28,m.z),4.74,FIRE,1.72-k)
      }else if(m.type==='line')warn(m.x,m.z,m.r,1-m.life/m.span,pi,m.yaw,m.len)
      else{
        warn(m.x,m.z,m.r,1-m.life/(m.span||1.22),pi,0,0,m.y,4.5)
        if(m.reply){
          for(let j=0;j<8;j++){
            const theta=pi*j*.25
            const x=m.x+m.r*Math.sin(theta),z=m.z+m.r*Math.cos(theta)
            const y=deck(map,x,z,m.y,.37)+.12
            const top={x,y:y+.57+m.life*.52,z}
            this.line({x,y,z},top,.05,FIRE,1.84)
            this.stars.put(top,.067,.124,.067,GLOW,1.79)
          }
          const beam={x:m.x,y:m.y+1.55+(m.life/m.span)*10.1,z:m.z}
          this.line(beam,point(beam,4.7),.17,GLOW,2)
          glow(beam,1.78,FIRE,1.2)
        }
      }
    }
    for(let i=count;i<this.marks.length;i++)this.marks[i].visible=false
    this.fields.hive.draw(state,p,cam,dt,t,high,map)
    for(const d of state.traces||[]){
      if(dist(d,p)>76)continue
      if(!finitePoint(d)||!guns[d.gun])continue
      if(d.gun>=12){
        this.fields.field(d,p,cam,t,high,this.turrets)
        continue
      }
      const color=guns[d.gun].color,field=d.mode==='ember-patch'||d.mode==='mine'&&d.r
      if(!field)this.drawTrace(d,cam,t,high,color)
      if(field){
        const pulse=.64+.28*Math.sin(t*8+d.id)
        circle(v.set(d.x,d.y+.046,d.z),d.r,color,1.34*pulse)
        circle(v.set(d.x,d.y+.082,d.z),d.r*(.63+.23*pulse),color,.64)
        glow(v,d.r*1.12,color,.55*pulse)
        if(d.mode==='mine')this.stars.put(v,.20,.13,.20,color,2.2)
      }else{
        const fade=clamp(cam.position.distanceTo(d)*.32,.13,1),size=(d.mode==='return'?.11:d.mode==='homing'?.061:.13)*fade
        rotation.setFromAxisAngle(spinAxis,t*(d.mode==='return'?19:7)+d.id)
        this.traceHeads.put(d,size,d.mode==='return'?size*.28:size,size,color,2.5,rotation)
        glow(d,1.86*fade,color,(d.mode==='homing'||d.mode==='lob'?.75:1.7)*fade)
      }
    }
    for(const d of state.shots){
      if(d.seek){
        const gold=d.cutoff
        this.stars.put(d,.38,.38,.38,0xffefb2,2.27)
        this.rings.put(d,.5,.5,1,gold?0xffed55:0xff542b,3.21,cam.quaternion)
        if(gold)this.rings.put(d,.74,.74,1,0xffd942,2.17,cam.quaternion)
        glow(d,2.53,gold?0xffb505:0xff2817,2.26*clamp(cam.position.distanceTo(d)*.27,.16,1))
        this.line(d,b.set(d.x-d.vx*.16,d.y-d.vy*.16,d.z-d.vz*.16),.19,gold?0xffb32b:0xff5532,2.18)
        continue
      }
      const fade=clamp(cam.position.distanceTo(d)*.36,.12,1),radius=.137*fade
      this.stars.put(d,radius,radius,radius,0xffed84,3.7)
      glow(d,1.42*fade,0xff4e13,2.2*fade)
      this.line(d,b.set(d.x-d.vx*.07,d.y-d.vy*.07,d.z-d.vz*.07),.098,FIRE,1.6)
    }
    for(const d of state.drops){
      if(d.kind==='relic')continue
      if(d.kind==='ammo'){
        const h=d.y+.48+.055*Math.sin(t*3+d.id)
        dir.setFromEuler(new T.Euler(0,t*1.5,0))
        for(let j=-1;j<=1;j++){
          const x=d.x+j*.132*Math.cos(t*1.5),z=d.z-j*.132*Math.sin(t*1.5)
          this.rays.put(v.set(x,h,z),.096,.26,.096,0xffae36,1.8,dir)
          this.rays.put(v.set(x,h+.17,z),.055,.08,.055,0xffed99,1.6,dir)
        }
        glow(v.set(d.x,h,d.z),1.22,0xff8a19,.74)
        circle(v.set(d.x,d.y+.065,d.z),.36,0xffbf5e,1.1)
        continue
      }
      if(d.kind==='spring'){
        const h=d.y+1.08+Math.sin(t*3)*.11
        v.set(d.x,h,d.z)
        glow(v,3.17,AQUA,1.36)
        dir.setFromEuler(new T.Euler(.78,t*1.6,.78))
        this.rays.put(v,.4,.4,.4,AQUA,2.12,dir)
        for(let j=0;j<3;j++){
          const a=t*1.61+j*pi*2/3
          const x=d.x+.79*Math.cos(a),z=d.z+.79*Math.sin(a)
          this.stars.put(v.set(x,h+.31*Math.sin(a*2),z),.09,.09,.09,GLOW,1.87)
          const fade=(j/3+t*.48)%1
          circle(v.set(d.x,d.y+.097+fade*1.4,d.z),1.34-fade*.6,AQUA,1.22*(1-fade))
        }
        continue
      }
      const core=d.kind==='core',color=core?GLOW:0x28ffc4
      const y=d.y+.63+Math.sin(3*t+d.id)*.105
      const pos=v.set(d.x,y,d.z)
      glow(pos,core?2.4:1.56,color,.86)
      if(core){
        dir.setFromEuler(new T.Euler(.41,t*1.3,.67))
        this.rays.put(pos,.34,.34,.34,color,2.5,dir)
        this.rays.put(v.set(d.x,d.y+1.5,d.z),.053,3,.053,color,1.46)
      }else{
        this.rays.put(pos,.097,.43,.086,color,1.55,cam.quaternion)
        this.rays.put(pos,.43,.097,.086,color,1.55,cam.quaternion)
      }
      circle(v.set(d.x,d.y+.07,d.z),.62,color,1.56)
    }
    if(high)for(const [x,y,z] of this.motes){
      v.set(x+1.7*Math.sin(y+t*.74),(8+y-t*.31%8)%8,z+Math.sin(x+t))
      if(v.distanceToSquared(cam.position)>6)glow(v,.15+.053*Math.cos(y+t),0xffca6b,.65)
    }
    this.entries=this.entries.filter(f=>{
      const u=f.time/f.span,fade=1-u
      if(fade<=0)return false
      f.time+=dt // New event traces still get a visible frame after a long hitch.
      if(f.type==='ray')this.drawRay(f,fade,cam,t,high)
      if(f.type==='hitRing'){
        if(f.echo){
          // Illuminate the echo's actual firing point without occupying the
          // crosshair of a player still standing at the reload origin.
          const k=clamp((cam.position.distanceTo(f.p)-.7)*1.5,0,1)*Math.min(1,fade*4)
          if(k>0){
            const r=f.r*(.9+.1*Math.sin(t*18))
            rotation.setFromAxisAngle(spinAxis,t*4)
            this.stars.put(f.p,.12*k,.28*k,.12*k,f.color,1.6*k,rotation)
            this.rings.put(f.p,r,r,1,f.color,1.5*k,cam.quaternion)
            for(let i=0;i<3;i++){
              const phi=i*2*pi/3+t*5
              v.set(r*Math.cos(phi),r*Math.sin(phi),0).applyQuaternion(cam.quaternion).add(f.p)
              this.stars.put(v,.06*k,.06*k,.06*k,f.color,2*k)
            }
            glow(f.p,1.2,f.color,k)
          }
          return true
        }
        const r=f.r*(1-.6*fade*fade)
        this.rings.put(f.p,r,r,1,f.color,2.5*fade,cam.quaternion)
        if(f.double)this.rings.put(f.p,r*.74,r*.74,1,f.color,1.8*fade,cam.quaternion)
        else if(high)glow(f.p,r*2.65,f.color,1.16*fade*fade)
      }
      if(f.type==='lensBurst'){
        const r=.46+(1-fade*fade)*1.68
        this.rings.put(f.p,r,r,1,AQUA,2.5*fade,cam.quaternion)
        glow(f.p,r*2.68,AQUA,1.78*fade*fade)
      }
      if(f.type==='shard'){
        f.vel.y-=dt*19.7;f.p.addScaledVector(f.vel,dt)
        if(f.p.y<floor(f.p.x,f.p.z,f.p.y))return false
        rotation.setFromAxisAngle(spinAxis,f.a+f.time*20)
        this.stars.put(f.p,.067*fade,.231*fade,.052*fade,f.color,1.35,rotation)
        if(high&&u<.59)glow(f.p,.47,f.color,.63*fade)
      }
      if(f.type==='spark'){
        f.vel.y-=dt*14.5;f.p.addScaledVector(f.vel,dt)
        const h=floor(f.p.x,f.p.z,f.p.y)+.05
        if(f.p.y<h){f.p.y=h;f.vel.y=Math.abs(f.vel.y)*.33}
        this.line(f.p,b.copy(f.p).addScaledVector(f.vel,-.03*fade),.027*fade,f.color,3.25*fade,this.transientRays)
        if(high&&u<.57)glow(f.p,.28,f.color,.79*fade)
      }
      if(f.type==='wave'){
        circle(v.set(f.p.x,floor(f.p.x,f.p.z,f.p.y)+.083,f.p.z),f.r*(1-fade*fade),f.color,2.6*fade)
        glow(f.p,f.r+1,f.color,1.22*fade*fade)
      }
      return true
    })
    for(const type of Object.keys(this.entryCounts))this.entryCounts[type]=0
    for(const f of this.entries)this.entryCounts[f.type]++
    this.fields.flush();this.ballistics.flush();this.trailRibbons.flush();this.rayRibbons.flush()
    for(const batch of this.batches)batch.flush()
  }
}
