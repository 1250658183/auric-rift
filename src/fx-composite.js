import * as T from 'three'
import {ground} from '../shared/terrain.js'

export const FX_CAPS=Object.freeze({bursts:24,decals:48,muzzleSmoke:8,traces:96,history:16})
export const finitePoint=p=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1e5
const TAU=Math.PI*2,up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1)
const layouts=Object.freeze({
  blast:{fire:5,energy:1,crystal:0,smoke:4,span:.9,color:0xff6738},
  meteor:{fire:5,energy:2,crystal:0,smoke:4,span:1.05,color:0xff963d},
  ember:{fire:6,energy:1,crystal:0,smoke:3,span:.76,color:0xff4d25},
  ultimate:{fire:3,energy:3,crystal:4,smoke:4,span:1.15,color:0xffce69},
  flashover:{fire:4,energy:2,crystal:0,smoke:3,span:.84,color:0xffad68},
  overload:{fire:0,energy:4,crystal:3,smoke:3,span:.88,color:0xb7adff},
  shatter:{fire:0,energy:2,crystal:6,smoke:3,span:.95,color:0xb5f5ff}
})
export function muzzleFamily(g){
  return ({scatter:'scatter',pierce:'rail',charge:'rail',ricochet:'rail',lob:'cannon',mine:'cannon',
    chain:'electric',tether:'electric',homing:'guided',return:'blade',
    sting:'guided',sentry:'cannon',longbow:'rail',fan:'electric',brand:'rail',twin:'auto'})[g?.primary]??'auto'
}

// Closed 3D shells, not camera-facing flame cards. Alpha is per instance;
// analytic turbulence stays local to the mesh (no scene-copy/distortion pass).
class LayerPool{
  constructor(root,geometry,max,kind){
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
      blending:kind==='smoke'||kind==='decal'?T.NormalBlending:T.AdditiveBlending,
      side:kind==='decal'?T.DoubleSide:T.FrontSide,uniforms:{clock:{value:0}},
      vertexShader:`attribute vec4 fxParams;uniform float clock;
        varying vec3 localP,N,V,tint;varying vec4 life;
        void main(){
          vec3 p=position;localP=p;life=fxParams;tint=instanceColor;
          ${kind==='fire'?'p.xz*=1.+.13*sin(p.y*11.+clock*24.+life.w);p.x+=.065*p.y*p.y*sin(clock*19.+life.w);':''}
          vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
          mat3 basis=mat3(instanceMatrix);
          vec3 n=normal/max(vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])),vec3(.000001));
          N=normalize(normalMatrix*basis*n);V=-mv.xyz;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`varying vec3 localP,N,V,tint;varying vec4 life;uniform float clock;
        void main(){
          float grain=.5+.5*sin(localP.x*17.+sin(localP.z*13.+life.w)*2.+localP.y*19.-clock*6.);
          float rim=pow(1.-abs(dot(normalize(N),normalize(V))),2.);
          vec3 c=tint;float alpha=life.z;
          ${kind==='smoke'?`c*=.65+.28*grain;alpha*=pow(1.-rim,.7)*(.62+.38*grain);`:kind==='decal'?`
            float r=length(localP.xy)*2.;float edge=1.-smoothstep(.65+.13*grain,1.,r);
            float crack=pow(.5+.5*sin(atan(localP.y,localP.x)*13.+r*17.+life.w),18.);
            c*=.42+.42*crack+.16*grain;alpha*=edge*(.86-.22*crack);`:`
            c*=.5+.4*grain+rim*.8;
            ${kind==='fire'?'c=mix(vec3(1.6,.95,.28),c,smoothstep(0.,.6,localP.y));alpha*=1.-smoothstep(.6,1.,localP.y);':''}
            alpha*=.38+.52*rim+.1*grain;`}
          gl_FragColor=vec4(c,alpha);
          #include <colorspace_fragment>
        }`
    })
    this.mesh=new T.InstancedMesh(geometry,material,max)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.params=new T.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('fxParams',this.params)
    // Allocate instanceColor before the first shader compile, including warm-up.
    this.mesh.setColorAt(0,new T.Color(0xffffff));this.mesh.count=0
    this.mesh.frustumCulled=false;this.mesh.visible=false
    this.mesh.name=`fx-${kind}`;this.mesh.renderOrder=kind==='decal'?-1:kind==='smoke'?1:0
    root.add(this.mesh);this.max=max;this.kind=kind
    this.tmp=new T.Object3D();this.color=new T.Color()
  }
  begin(t){this.mesh.count=0;this.mesh.material.uniforms.clock.value=t}
  put(p,x,y,z,color,alpha,age=0,seed=0,q=null){
    const i=this.mesh.count
    if(i>=this.max||alpha<=0||!finitePoint(p))return false
    this.tmp.position.copy(p);this.tmp.scale.set(x,y,z)
    q?this.tmp.quaternion.copy(q):this.tmp.quaternion.identity()
    this.tmp.updateMatrix();this.mesh.setMatrixAt(i,this.tmp.matrix)
    this.mesh.setColorAt(i,this.color.set(color));this.params.setXYZW(i,age,0,alpha,seed)
    this.mesh.count++;return true
  }
  flush(){
    this.mesh.visible=this.mesh.count>0
    if(this.mesh.count){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor.needsUpdate=true;this.params.needsUpdate=true}
  }
  clear(){this.begin(0);this.flush()}
}
const shell=()=>new T.SphereGeometry(.5,12,8)
const flame=()=>new T.LatheGeometry([[0,0],[.22,.06],[.31,.23],[.24,.43],[.14,.69],[.035,.9],[0,1]].map(([x,y])=>new T.Vector2(x,y)),9)

// Server hitscan ends at a collision slab. Accept only a front-facing
// endpoint on the actual face, clipping residue to the nearest edge.
export function blockContact(from,to,map){
  if(!map?.blocks||!finitePoint(from)||!finitePoint(to))return
  for(const b of map.blocks){
    const dx=to.x-b.x,dz=to.z-b.z,w=b.w-Math.abs(dx),d=b.d-Math.abs(dz)
    const top=(b.top??b.h)-to.y,bottom=to.y+2
    if(w<-.003||d<-.003||top<-.003||bottom<0)continue
    if(w<.003&&dx*(from.x-to.x)>0)return {normal:{x:Math.sign(dx),y:0,z:0},r:Math.min(d,top,bottom)}
    if(d<.003&&dz*(from.z-to.z)>0)return {normal:{x:0,y:0,z:Math.sign(dz)},r:Math.min(w,top,bottom)}
    if(top<.003&&from.y>to.y)return {normal:up,r:Math.min(w,d)}
  }
}

// A missing normal is only inferred at the *contacted* terrain triangle/deck.
// An airborne point is never projected down; blocks require an explicit normal.
export function contactSurface(p,map,normal){
  if(!finitePoint(p))return null
  if(normal!==undefined){
    if(!finitePoint(normal)||Math.hypot(normal.x,normal.y,normal.z)<1e-6)return null
    return {p:new T.Vector3(p.x,p.y,p.z),n:new T.Vector3(normal.x,normal.y,normal.z).normalize(),upper:false}
  }
  if(!map||Math.abs(p.x)>=map.w||Math.abs(p.z)>=map.d)return null
  const bridge=map.bridge,inBridge=bridge&&Math.abs(p.x-bridge.x)<bridge.w&&p.z>bridge.lo&&p.z<bridge.hi
  if(inBridge&&Math.abs(p.y-bridge.y)<=.12)return {p:new T.Vector3(p.x,bridge.y,p.z),n:up.clone(),upper:true}
  const y=ground(map,p.x,p.z)
  if(Math.abs(p.y-y)>.12)return null
  if(map.blocks?.some(b=>Math.abs(p.x-b.x)<b.w&&Math.abs(p.z-b.z)<b.d&&p.y<(b.top??b.h)-.12))return null
  let dx=0,dz=0
  if(map.terrain){
    const width=map.w*2+1,u=Math.min(2*map.w-.000001,map.w+p.x),v=Math.min(2*map.d-.000001,map.d+p.z)
    const col=Math.floor(u),row=Math.floor(v),i=row*width+col,f=map.terrain
    if(u-col+v-row<=1){dx=f[i+1]-f[i];dz=f[i+width]-f[i]}
    else{dx=f[i+width+1]-f[i+width];dz=f[i+width+1]-f[i+1]}
  }
  return {p:new T.Vector3(p.x,y,p.z),n:new T.Vector3(-dx,1,-dz).normalize(),upper:false}
}

export class CompositeFX{
  constructor(world,hands){
    this.layers={core:new LayerPool(world,shell(),24,'core'),fire:new LayerPool(world,flame(),144,'fire'),
      energy:new LayerPool(world,shell(),96,'energy'),crystal:new LayerPool(world,new T.OctahedronGeometry(.5),144,'crystal'),
      smoke:new LayerPool(world,shell(),96,'smoke'),decal:new LayerPool(world,new T.PlaneGeometry(),48,'decal')}
    this.local={fire:new LayerPool(hands,flame(),6,'fire'),energy:new LayerPool(hands,shell(),6,'energy'),
      crystal:new LayerPool(hands,new T.OctahedronGeometry(.5),6,'crystal'),smoke:new LayerPool(hands,shell(),8,'smoke')}
    this.bursts=Array.from({length:24},()=>({active:false,p:new T.Vector3()}))
    this.decals=Array.from({length:48},()=>({active:false,p:new T.Vector3(),q:new T.Quaternion()}))
    this.puffs=Array.from({length:8},()=>({active:false,pending:false,p:new T.Vector3()}))
    this.burstCursor=this.decalCursor=this.puffCursor=0;this.clock=0;this.high=true
    this.p=new T.Vector3();this.q=new T.Quaternion();this.axis=new T.Vector3()
  }
  burst(pos,kind='blast',r=3,color,normal,map){
    if(!finitePoint(pos)||!Number.isFinite(r)||r<=0)return false
    const spec=layouts[kind]??layouts.blast,f=this.bursts[this.burstCursor++%24]
    Object.assign(f,{active:true,fresh:true,kind:layouts[kind]?kind:'blast',spec,r:Math.min(7,Math.max(.35,r)),color:color??spec.color,age:0,seed:(this.burstCursor*.618)%1*TAU})
    f.p.copy(pos);this.surfaceMark(pos,normal,{map,r:Math.min(.75,r*.19),kind,color})
    return true
  }
  surfaceMark(pos,normal,{map,r=.25,kind='blast',color=0x74513a,span=3.2}={}){
    if(!Number.isFinite(r)||r<=0||!Number.isFinite(span)||span<=0)return false
    const hit=contactSurface(pos,map,normal)
    if(!hit)return false
    r=Math.min(.8,r)
    const b=map?.bridge
    if(b&&hit.n.y>.9&&Math.abs(hit.p.y-b.y)<=.12&&Math.abs(hit.p.x-b.x)<b.w&&hit.p.z>b.lo&&hit.p.z<b.hi){
      r=Math.min(r,b.w-Math.abs(hit.p.x-b.x),hit.p.z-b.lo,b.hi-hit.p.z)
    }
    if(r<.025)return false
    const f=this.decals[this.decalCursor++%48]
    f.p.copy(hit.p).addScaledVector(hit.n,.018);f.q.setFromUnitVectors(front,hit.n)
    Object.assign(f,{active:true,age:0,span:Math.min(5,span),r,seed:this.decalCursor*2.4,
      color:kind==='overload'||kind==='shatter'?color:0x624334})
    return true
  }
  fire(g){
    const f=this.puffs[this.puffCursor++%8]
    Object.assign(f,{active:true,pending:true,age:0,family:muzzleFamily(g),seed:this.puffCursor*2.4})
    this.primary=g.primary;this.family=muzzleFamily(g);this.color=g.color;this.fireSpan=g.model===1?.092:.066;this.fireAge=0
  }
  muzzle(dt,pos,ads=0){
    dt=Number.isFinite(dt)?Math.max(0,Math.min(.14,dt)):0
    ads=Number.isFinite(ads)?Math.max(0,Math.min(1,ads)):0
    for(const layer of Object.values(this.local))layer.begin(this.clock)
    if(!finitePoint(pos)){for(const layer of Object.values(this.local))layer.flush();return}
    const {p,q,axis,local}=this,k=Math.max(0,1-(this.fireAge??1)/(this.fireSpan??.066)),reduce=1-.67*ads
    const family=this.family??'auto',radius=(family==='scatter'?.09:.054)*reduce
    const total=({auto:3,scatter:5,cannon:4,electric:4,guided:3,rail:2,blade:3})[family]
    const n=this.high?total:Math.min(total,family==='scatter'||family==='cannon'?3:2)
    for(let i=0;i<n&&k>0;i++){
      const a=i*TAU/n+(family==='rail'?Math.PI/2:.3)
      const fan=this.primary==='fan'
      const x=fan?2*i/(n-1)-1:Math.cos(a),y=fan?-.33*x*x:Math.sin(a)
      p.copy(pos);p.x+=x*radius;p.y+=y*radius;p.z-=.018
      axis.set(x*(family==='scatter'?.72:.38),y*(family==='scatter'?.72:.38),-1).normalize();q.setFromUnitVectors(up,axis)
      const alpha=k*(.7-.38*ads),len=({auto:.25,scatter:.32,cannon:.38,electric:.2,guided:.19,rail:.42,blade:.24})[family]*reduce
      if(['auto','scatter','cannon'].includes(family))local.fire.put(p,.17*reduce,len,.17*reduce,this.color,alpha,0,i,q)
      else{
        const bow=this.primary==='longbow'
        local.energy.put(p,(bow?.017:.045)*reduce,bow?len*.57:len,.055*reduce,this.color,alpha,0,i,q)
        if(family==='rail'||family==='blade')local.crystal.put(p,.047*reduce,len*.65,.035*reduce,this.color,alpha,0,i,q)
      }
    }
    if(this.primary==='longbow'&&this.fireAge<.18){
      const age=this.fireAge/.18
      for(let i=0;i<(this.high?4:2);i++){
        const phi=i*TAU*.25+.72,rad=(.04+age*.15)*reduce
        axis.set(Math.sin(phi),Math.cos(phi),-.78).normalize()
        q.setFromUnitVectors(up,axis)
        p.copy(pos).addScaledVector(axis,rad)
        local.crystal.put(p,.026*reduce,.12*reduce,.028*reduce,this.color,(1-age)*reduce,age,i,q)
      }
    }
    this.fireAge=(this.fireAge??1)+dt
    for(const f of this.puffs)if(f.active){
      if(f.pending){f.p.copy(pos);f.pending=false}
      f.age+=dt
      if(f.age>=.24){f.active=false;continue}
      const u=f.age/.24,s=.043+u*.095
      p.copy(f.p);p.x+=Math.sin(f.seed)*u*.055;p.y+=u*.095;p.z-=u*.11
      local.smoke.put(p,s,s*.72,s,0x9b9686,(1-u)*(.12-.085*ads),u,f.seed)
    }
    for(const layer of Object.values(local))layer.flush()
  }
  draw(dt,t,high=true){
    dt=Number.isFinite(dt)?Math.max(0,Math.min(.14,dt)):0
    this.clock=Number.isFinite(t)?t:this.clock+dt;this.high=high
    for(const layer of Object.values(this.layers))layer.begin(this.clock)
    const {p,q,axis,layers}=this
    for(const f of this.bursts)if(f.active){
      f.age+=dt
      const u=f.age/f.spec.span
      if(u>=1){f.active=false;continue}
      const grow=.19+Math.sin(Math.min(1,u*2.3)*Math.PI/2)*.7,fade=(1-u)**2,r=f.r,color=f.color
      const core=f.fresh?1:Math.max(0,1-f.age/.13);f.fresh=false
      layers.core.put(f.p,r*.43*(1-core*.5),r*.43*(1-core*.5),r*.43*(1-core*.5),0xffefd0,core*.8,u,f.seed)
      for(const kind of ['fire','energy','crystal','smoke']){
        const total=f.spec[kind],n=high?total:Math.min(total,kind==='crystal'?3:2)
        for(let j=0;j<n;j++){
          const a=f.seed+j*TAU/n,cs=Math.cos(a),sn=Math.sin(a),smoke=kind==='smoke'
          const spread=r*grow*(smoke?.4:kind==='crystal'?.45:.25)
          p.copy(f.p);p.x+=cs*spread;p.z+=sn*spread
          p.y+=smoke?r*(.08+u*.6):f.kind==='meteor'?j*r*.12:r*.09
          if(smoke){
            p.x+=u*r*.22;p.z+=Math.sin(f.seed)*u*r*.19
            const s=r*(.24+u*.51)
            layers.smoke.put(p,s,s*(f.kind==='ember'?.43:.82),s,
              f.kind==='shatter'?0x9daab0:f.kind==='overload'?0x777483:0x716152,fade*.24,u,a)
          }else if(kind==='fire'){
            const flat=f.kind==='ember',vertical=f.kind==='meteor'
            axis.set(cs*(flat?1:vertical?.16:.52),flat?.23:1,sn*(flat?1:vertical?.16:.52)).normalize()
            q.setFromUnitVectors(up,axis)
            layers.fire.put(p,r*grow*.72,r*grow*(vertical?1.42:flat?.72:.96),r*grow*.72,color,fade*.8,u,a,q)
          }else if(kind==='energy'){
            axis.set(cs,.42,sn).normalize();q.setFromUnitVectors(up,axis)
            const spindle=f.kind==='overload'
            layers.energy.put(p,r*grow*(spindle?.32:1.02),r*grow*(spindle?1.26:.68),r*grow*.7,color,fade*.34,u,a,q)
          }else{
            axis.set(cs,.55+(j%2)*.55,sn).normalize();q.setFromUnitVectors(up,axis)
            layers.crystal.put(p,r*grow*.23,r*grow*(f.kind==='shatter'?1.18:.76),r*grow*.18,color,fade*.72,u,a,q)
          }
        }
      }
    }
    for(const f of this.decals)if(f.active){
      f.age+=dt
      if(f.age>=f.span){f.active=false;continue}
      const fade=Math.min(1,(f.span-f.age)/.65)
      layers.decal.put(f.p,f.r*2,f.r*2,1,f.color,.46*fade,f.age/f.span,f.seed,f.q)
    }
    for(const layer of Object.values(layers))layer.flush()
  }
  clear(){
    for(const f of [...this.bursts,...this.decals,...this.puffs]){f.active=false;f.age=0;if('fresh'in f)f.fresh=false;if('pending'in f)f.pending=false}
    for(const layer of [...Object.values(this.layers),...Object.values(this.local)])layer.clear()
    this.burstCursor=this.decalCursor=this.puffCursor=0;this.fireAge=1;this.family=this.primary=null;this.clock=0
  }
}

// One connected indexed strip per history, with shared join vertices. These
// are real bounded history ribbons; the legacy BoxGeometry lines remain lines.
export class RibbonPool{
  constructor(root,paths=96,points=16){
    this.paths=paths;this.points=points;this.vertices=0;this.indices=0;this.pathCount=0
    const geometry=new T.BufferGeometry(),count=paths*points*2
    this.positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    this.colors=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    this.alpha=new T.BufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage)
    this.index=new T.BufferAttribute(new Uint16Array(paths*(points-1)*6),1).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position',this.positions);geometry.setAttribute('color',this.colors);geometry.setAttribute('opacity',this.alpha);geometry.setIndex(this.index);geometry.setDrawRange(0,0)
    this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:`attribute vec3 color;attribute float opacity;varying vec3 tint;varying float alpha;
        void main(){tint=color;alpha=opacity;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 tint;varying float alpha;void main(){gl_FragColor=vec4(tint,alpha);
        #include <colorspace_fragment>
      }`
    }))
    this.mesh.name='fx-history-ribbons';this.mesh.frustumCulled=false;this.mesh.visible=false;root.add(this.mesh)
    this.tangent=new T.Vector3();this.view=new T.Vector3();this.side=new T.Vector3();this.lastSide=new T.Vector3();this.color=new T.Color()
  }
  begin(){this.vertices=this.indices=this.pathCount=0}
  put(history,count,cam,width,color,opacity=1){
    if(this.pathCount>=this.paths||!Number.isInteger(count)||count<2||count>history.length||!Number.isFinite(width)||width<=0||!Number.isFinite(opacity))return false
    const n=Math.min(count,this.points),start=count-n,base=this.vertices
    for(let j=start;j<count;j++)if(!finitePoint(history[j]))return false
    this.color.set(color);this.lastSide.set(0,0,0)
    for(let j=0;j<n;j++){
      const p=history[start+j],prev=history[start+Math.max(0,j-1)],next=history[start+Math.min(n-1,j+1)]
      this.tangent.subVectors(next,prev)
      if(this.tangent.lengthSq()<1e-10)this.tangent.set(0,1,0)
      this.view.subVectors(cam.position,p);this.side.crossVectors(this.tangent,this.view)
      if(this.side.lengthSq()<1e-10)this.side.set(1,0,0).applyQuaternion(cam.quaternion)
      this.side.normalize()
      if(j&&this.side.dot(this.lastSide)<0)this.side.negate()
      this.lastSide.copy(this.side)
      const u=j/(n-1),w=width*(.12+.88*u)*.5
      for(const sign of [-1,1]){
        const i=this.vertices++
        this.positions.setXYZ(i,p.x+sign*this.side.x*w,p.y+sign*this.side.y*w,p.z+sign*this.side.z*w)
        this.colors.setXYZ(i,this.color.r,this.color.g,this.color.b);this.alpha.setX(i,opacity*(.08+.92*u))
      }
      if(j){
        const a=base+(j-1)*2,b=a+2,k=this.indices,index=this.index.array
        index[k]=a;index[k+1]=b;index[k+2]=a+1;index[k+3]=a+1;index[k+4]=b;index[k+5]=b+1;this.indices+=6
      }
    }
    this.pathCount++;return true
  }
  flush(){
    this.mesh.geometry.setDrawRange(0,this.indices);this.mesh.visible=this.indices>0
    if(this.indices)for(const attr of [this.positions,this.colors,this.alpha,this.index])attr.needsUpdate=true
  }
  clear(){this.begin();this.flush()}
}
const movingModes=new Set(['lob','homing','return','mine','stagger-bolt','flak'])
export class TraceHistory{
  constructor(){
    this.slots=Array.from({length:96},()=>({id:null,count:0,seen:0,p:Array.from({length:16},()=>new T.Vector3()),times:new Float64Array(16)}))
    this.live=new Map();this.frame=0;this.time=0
  }
  begin(t,traces){
    if(t<this.time)this.clear()
    this.time=t;this.frame++
    const ids=new Set(traces.filter(d=>movingModes.has(d.mode)&&!d.r).map(d=>d.id))
    for(const [id,f] of this.live)if(!ids.has(id)){this.live.delete(id);f.id=null;f.count=0}
  }
  sample(d,t){
    if(!movingModes.has(d.mode)||d.r||!finitePoint(d)||!Number.isFinite(d.id))return null
    let f=this.live.get(d.id)
    if(!f){
      f=this.slots.find(f=>f.id===null)
      if(!f)return null
      f.id=d.id;f.count=0;this.live.set(d.id,f)
    }
    f.seen=this.frame
    // Optional supplied history is chronological, in world coordinates. Never
    // synthesize points from velocity, gravity, random offsets or target hints.
    if(Array.isArray(d.history)){
      f.count=0
      for(let i=Math.max(0,d.history.length-15);i<d.history.length;i++){
        const p=d.history[i]
        if(!finitePoint(p)){f.count=0;continue}
        if(f.count&&f.p[f.count-1].distanceToSquared(p)>144)f.count=0
        f.p[f.count].copy(p);f.times[f.count++]=t
      }
    }else{
      if(f.count&&t-f.times[f.count-1]>.24)f.count=0
      while(f.count>1&&t-f.times[1]>.24){for(let i=1;i<f.count;i++){f.p[i-1].copy(f.p[i]);f.times[i-1]=f.times[i]}f.count--}
    }
    if(f.count&&f.p[f.count-1].distanceToSquared(d)>144)f.count=0
    if(!f.count||f.p[f.count-1].distanceToSquared(d)>1e-8){
      if(f.count===16){for(let i=1;i<16;i++){f.p[i-1].copy(f.p[i]);f.times[i-1]=f.times[i]}f.count--}
      f.p[f.count].copy(d);f.times[f.count++]=t
    }
    return f
  }
  clear(){for(const f of this.slots){f.id=null;f.count=0}this.live.clear();this.frame=0;this.time=0}
}
