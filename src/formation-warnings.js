import * as T from 'three'
import {maps} from '../shared/maps.js'
import {factions} from '../shared/factions.js'
import {ground,onBridge} from '../shared/terrain.js'
import {clamp} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {Strips} from './region-warnings.js'

// Both own their complete mark; keep them out of the generic red-disc FX.
export const formation=h=>h?.type==='formation'||h?.type==='relay'
const zoneOf=new Map(factions.flatMap((f,i)=>f.roles.map(role=>[role,i])))
const dyes=[[2.6,.22,.014],[.018,.31,2.15],[2.4,.036,.009],[.92,.099,2.4]]
const inks=[[2.5,1.65,.32],[.21,2.6,1.85],[2.5,.76,.046],[1.78,.78,2.65]]
const violet=[1.76,.065,2.25],pearl=[2.45,1.23,2.55]
const tau=Math.PI*2
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
const shapes=h=>h.r>0&&h.r<=30&&(h.shape==='disc'||
  (h.shape==='lane'&&valid(h.end))||(h.shape==='ring'&&h.inner>0&&h.inner<h.r))

// Distances are in units of the actual hit radius. Clamping to the finite
// axis (not its infinite line) preserves round caps even on very short lanes.
// No pigment, including the moving timing lines, enters a ring's safe centre.
const fragmentShader=`
  varying vec2 v;
  uniform float axis,hole,mode,charge,clock,linked,relay;
  uniform vec3 dye,ink;
  float pen(float d,float w,float aa){return 1.-smoothstep(w,w+aa,abs(d));}
  void main(){
    float d=length(vec2(v.x,v.y-clamp(v.y,0.,axis)));
    float aa=clamp(fwidth(d),.003,.048);
    if(d>1.||d<hole)discard;
    float k=(d-hole)/(1.-hole);
    float edge=pen(d-1.,.038,aa);
    if(hole>0.)edge+=pen(d-hole,.032,aa);
    float elapsed=pen(k-(.88-.78*charge),.022,aa);
    float phase=axis>0.?v.y*.46:atan(v.x,v.y+.00001)*1.59155;
    float wave=phase-clock*.83;
    float s=abs(fract(wave)-.5),motif;
    if(mode<.5){
      // Pointed golden fletching in the direction of travel.
      motif=pen(fract(wave+k*.32)-.5,.039,aa)*step(k,.62);
      motif+=step(.31,s)*step(k,.85)*step(.67+s*.22,k);
    }else if(mode<1.5){
      // Paired crests flowing back towards the lure.
      float crest=.49+.21*sin((phase+clock*.62)*6.283185);
      motif=pen(k-crest,.037,aa)+pen(k-crest-.137,.017,aa)*.7;
    }else if(mode<2.5){
      // Split furnace grates and a glowing centre rail.
      motif=step(.56+s*.52,k)*step(k,.85)*step(s,.29);
      motif+=pen(fract(wave*2.)-.5,.064,aa)*step(.18,k)*step(k,.39);
      motif+=pen(k,.064,aa);
    }else{
      // Hollow rotating prisms and tiny four-point stars.
      motif=pen(s*1.6+abs(k-.42)-.37,.029,aa);
      motif+=step(s*abs(k-.42),.006)*step(s,.145)*step(abs(k-.42),.22);
    }
    float seam=pen(k-.86,.018,aa);
    float rush=smoothstep(.6,1.,charge);
    float twin=linked*seam*step(.38,fract(phase*2.+clock));
    float lines=clamp(edge+motif*.64+elapsed*.88+seam*.27+twin,0.,1.);
    float light=clamp(.25*motif+elapsed+edge*rush+twin,0.,1.);
    vec3 col=mix(.38*dye,mix(dye,ink,light),lines);
    // Blue stone and flowing water share the lagoon floor. Give the tide
    // its own dark underpainting so safe gaps read against either surface.
    float wash=.21;
    if(mode==1.){
      col=mix(vec3(.01,.018,.16),col,max(.08,lines));
      wash=.37;
    }
    if(relay>0.){
      // A pearl-white second edge retracts along a lane or around a ring.
      // The violet outer boundary stays fixed even as the clock expires.
      float progress=axis>0.?(v.y+1.)/(axis+2.):fract(phase*.1);
      float rail=step(charge,progress)*pen(k-.84,.039,aa);
      lines=max(lines,rail);
      col=mix(vec3(.062,.004,.092),col,max(.06,lines));
      col=mix(col,vec3(2.35,1.19,2.),max(rail,edge*rush));
      wash=.36;
    }
    gl_FragColor=vec4(col,min(.97,wash+.14*rush+.72*lines));
    #include <colorspace_fragment>
  }`

function footprint(){
  const m=new T.Mesh(new T.PlaneGeometry(1,1,14,36),new T.ShaderMaterial({
    uniforms:{axis:{value:0},hole:{value:0},mode:{value:0},charge:{value:0},
      clock:{value:0},linked:{value:0},relay:{value:0},dye:{value:new T.Vector3()},ink:{value:new T.Vector3()}},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fragmentShader,
    vertexShader:`varying vec2 v;
      attribute vec2 localCoord;
      void main(){v=localCoord;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
  }))
  const n=m.geometry.attributes.position.count
  m.geometry.setAttribute('localCoord',new T.BufferAttribute(new Float32Array(n*2),2))
  m.raycast=()=>{};m.renderOrder=1;m.name='Formation footprint'
  return m
}

// A static lock is draped once. Reproject local coordinates after clipping
// to the bridge deck so the safe hole and both caps retain their true size.
function anchor(m,h,map){
  const end=h.shape==='lane'?h.end:h
  if(m.map===map&&m.position.equals(h)&&m.radius===h.r&&m.X===end.x&&m.Z===end.z)return
  m.position.copy(h);m.map=map;m.radius=h.r;m.X=end.x;m.Z=end.z
  const {position,uv,localCoord}=m.geometry.attributes
  const {x,y,z,r}=h,b=map.bridge,upper=onBridge(map,x,z,y)
  const len=Math.hypot(end.x-x,end.z-z),dx=len?(end.x-x)/len:0,dz=len?(end.z-z)/len:1
  m.material.uniforms.axis.value=len/r
  for(let i=0;i<position.count;i++){
    const across=(uv.getX(i)*2-1)*r,along=uv.getY(i)*(len+2*r)-r
    let X=x+across*dz+along*dx,Z=z-across*dx+along*dz
    if(upper){X=clamp(X,b.x-b.w,b.x+b.w);Z=clamp(Z,b.lo,b.hi)}
    position.setXYZ(i,X-x,(upper?b.y:ground(map,X,Z))-y+.069,Z-z)
    localCoord.setXY(i,((X-x)*dz-(Z-z)*dx)/r,((X-x)*dx+(Z-z)*dz)/r)
  }
  position.needsUpdate=true;localCoord.needsUpdate=true
  m.geometry.computeBoundingSphere()
}

// A high arch with travelling beads distinguishes the connection between
// two casters from a ground-level incoming shot. Keep the weak spots clear.
function tether(b,a,c,mode,t,u){
  const ay=a.y+(torsoHeight(a)||1),cy=c.y+(torsoHeight(c)||1)
  let x=a.x,y=ay,z=a.z
  for(let i=1;i<=28;i++){
    const k=i/28,q=Math.sin(k*Math.PI)
    const X=a.x+(c.x-a.x)*k,Y=ay+(cy-ay)*k+q*1.35,Z=a.z+(c.z-a.z)*k
    const light=Math.pow(.5+.5*Math.cos((3*k-t*1.76)*tau),6)
    b.ribbon(x,y,z,X,Y,Z,.052,.052,dyes[mode],.33+.13*u)
    b.ribbon(x,y,z,X,Y,Z,.012,.012,inks[mode],.68+.29*u)
    if(light>.24)b.ribbon(X,Y-.123*light,Z,X,Y+.123*light,Z,.048*light,.002,inks[mode],.97)
    x=X;y=Y;z=Z
  }
  // A pair of interlocked, camera-facing lozenges acts as a break point
  // symbol even when the arch is foreshortened by the camera.
  x=(a.x+c.x)/2;y=(ay+cy)/2+1.35;z=(a.z+c.z)/2
  const theta=Math.atan2(b.eye.x-x,b.eye.z-z),dx=Math.cos(theta),dz=-Math.sin(theta)
  for(const sign of [-1,1]){
    const offset=sign*(.119+.017*Math.sin(t*8))
    const cx=x+dx*offset,cz=z+dz*offset,r=.18+.056*u
    for(const side of [-1,1]){
      const X=cx+dx*side*r,Z=cz+dz*side*r
      for(const up of [-1,1]){
        const Y=y+up*r*1.24
        b.ribbon(X,y,Z,cx,Y,cz,.048,.039,dyes[mode],.85,.91)
        b.ribbon(X,y,Z,cx,Y,cz,.014,.018,inks[mode],.95,.99)
      }
    }
  }
}

function spines(b,h,mode,u,t,map,impact=false){
  const lane=h.shape==='lane',end=lane?h.end:h
  const color=h.type==='relay'?violet:dyes[mode],light=h.type==='relay'?pearl:inks[mode]
  const dx=end.x-h.x,dz=end.z-h.z,len=Math.hypot(dx,dz)
  const n=len?clamp(Math.ceil(len*1.4),10,40):20
  const upper=onBridge(map,h.x,h.z,h.y),bridge=map.bridge
  for(let i=0;i<n;i++){
    const k=(i+.5)/n,side=i%2?1:-1,a=k*tau+t*.23
    const radius=h.shape==='ring'&&i%2?h.inner:h.r
    const X=h.x+k*dx+radius*(len?side*dz/len:Math.cos(a))
    const Z=h.z+k*dz+radius*(len?-side*dx/len:Math.sin(a))
    if(upper&&(Math.abs(X-bridge.x)>bridge.w||Z<bridge.lo||Z>bridge.hi))continue
    const Y=(upper?bridge.y:ground(map,X,Z))+.07
    const pulse=.5+.5*Math.sin(t*6-i*1.7)
    const lift=impact?(1-u)*(.7+1.4*pulse):(.23+.4*u)*(.42+pulse)
    const w=impact?.126*(1-u):.049
    const bend=mode===0||mode===1?.46*lift:0
    const px=X+bend*(len?dx/len:Math.sin(a)),pz=Z+bend*(len?dz/len:-Math.cos(a))
    b.ribbon(X,Y,Z,px,Y+lift,pz,w,.004,color,impact?.96:.78,0)
    if(mode===1||mode===0&&i%2){
      const ex=X-.48*(px-X),ez=Z-.48*(pz-Z)
      b.ribbon(ex,Y,ez,px,Y+lift*.63,pz,w*.72,.007,light,.7,.19)
    }
    if(mode===3){
      const len=Math.hypot(b.eye.x-px,b.eye.z-pz)||1
      const i=(b.eye.z-pz)*w*1.56/len,j=(px-b.eye.x)*w*1.56/len
      b.ribbon(px-i,Y+lift*.81,pz-j,px+i,Y+lift*.81,pz+j,.012,.012,light,.94,.66)
    }
    if(mode===3||impact||h.partner!=null){
      b.ribbon(px,Y+lift*.81,pz,px,Y+lift*1.21,pz,w*.79,0,light,.94,.32)
    }
  }
  if(impact&&lane){
    b.ribbon(h.x,h.y+.29,h.z,end.x,end.y+.29,end.z,.12*(1-u),.055*(1-u),inks[mode],1-u)
  }
}

// Converging chevrons flank the active guard's torso. These are depth
// tested, and never pass through the weak point or across the reticle.
function relaySource(b,{x,y,z},u){
  const theta=Math.atan2(b.eye.x-x,b.eye.z-z),dx=Math.cos(theta),dz=-Math.sin(theta)
  for(const side of [-1,1])for(const sign of [-1,1]){
    const a=side*(1.29-.34*u),d=a+side*.35
    const X=x+dx*a,Z=z+dz*a,Y=y+sign*.45
    b.ribbon(x+dx*d,Y,z+dz*d,X,y,Z,.025,.088,violet,.45,.94)
    b.ribbon(x+dx*d,Y,z+dz*d,X,y,Z,.011,.023,pearl,.8,1)
  }
}

// Cancel is a cold, broken strand at chest height, never a damaging flash.
function sever(b,e,u){
  const a=e.source,c=e.target
  if(!a||!c)return
  for(let i=0;i<16;i++){
    const k=i/16,q=k+(1-u)*.052
    const y=a.y+(c.y-a.y)*k+1.35*Math.sin(k*Math.PI)-u*u*(1+i%3*.3)
    b.ribbon(a.x+(c.x-a.x)*k,y,a.z+(c.z-a.z)*k,
      a.x+(c.x-a.x)*q,y+.14,a.z+(c.z-a.z)*q,.028,.004,[.61,1.3,1.72],1-u)
  }
}

export class FormationWarnings{
  constructor(scene){
    this.scene=scene;this.batch=new Strips()
    this.batch.mesh.name='Formation signals'
    scene.add(this.batch.mesh)
    this.floors=[];this.pending=[];this.links=new Map()
  }
  event(e){
    if(this.disposed||!formation(e)||!zoneOf.has(e.role))return
    if(e.intent==='cancel'){
      const link=this.links.get(e.owner)
      if(!link||link.target.id!==e.partner)return
      this.links.delete(e.owner)
      this.pending.push({...link,cancel:true,age:0})
    }else if(e.intent==='impact'&&valid(e.pos)&&shapes(e)){
      this.pending.push({...e,...e.pos,age:0})
    }
    if(this.pending.length>24)this.pending.shift()
  }
  update(s,cam,dt,time){
    if(this.disposed)return
    const map=maps[s.zone]
    if(s.wait||s.phase!=='play'||!map){this.clear();return}
    const b=this.batch
    b.count=0;b.eye=cam.position;this.links.clear()
    let used=0
    for(const h of s.hazards??[]){
      const relay=h.type==='relay',mode=relay?h.aspect:zoneOf.get(h.role)
      if(!formation(h)||!dyes[mode]||!valid(h)||!shapes(h)||!(h.life>0&&h.span>0&&Number.isFinite(h.life+h.span)))continue
      if(relay&&(h.cancelled||!valid(h.from)))continue
      const u=clamp(1-h.life/h.span,0,1)
      // Grow only to the maximum number of simultaneous locks encountered.
      if(used===this.floors.length){
        const m=footprint()
        this.floors.push(m);this.scene.add(m)
      }
      const m=this.floors[used++],v=m.material.uniforms
      anchor(m,h,map)
      v.mode.value=mode;v.charge.value=u;v.clock.value=time
      v.hole.value=h.shape==='ring'?h.inner/h.r:0;v.linked.value=Number(h.partner!=null)
      v.relay.value=Number(relay)
      v.dye.value.fromArray(relay?violet:dyes[mode]);v.ink.value.fromArray(relay?pearl:inks[mode])
      m.visible=true
      if(relay)relaySource(b,h.from,u)
      if(h.partner!=null&&!this.links.has(h.owner)){
        const a=s.mobs?.find(e=>e.id===h.owner&&e.hp),c=s.mobs?.find(e=>e.id===h.partner&&e.hp)
        if(valid(a)&&valid(c)){
          tether(b,a,c,mode,time,u)
          this.links.set(h.owner,{source:{x:a.x,y:a.y+(torsoHeight(a)||1),z:a.z},
            target:{id:c.id,x:c.x,y:c.y+(torsoHeight(c)||1),z:c.z}})
        }
      }
      spines(b,h,mode,u,time,map)
    }
    for(;used<this.floors.length;used++)this.floors[used].visible=false
    for(let i=this.pending.length-1;i>=0;i--){
      const e=this.pending[i]
      if(!s.paused)e.age+=dt
      if(e.age>=.32){this.pending.splice(i,1);continue}
      if(e.cancel)sever(b,e,e.age/.32)
      else spines(b,e,zoneOf.get(e.role),e.age/.32,time,map,true)
    }
    b.finish()
  }
  clear(){
    this.links.clear();this.pending.length=0
    for(const m of this.floors)m.visible=false
    this.batch.count=0;this.batch.finish()
  }
  dispose(){
    if(this.disposed)return
    this.clear();this.disposed=true
    for(const m of [...this.floors,this.batch.mesh]){
      m.removeFromParent();m.geometry.dispose();m.material.dispose()
    }
  }
}
