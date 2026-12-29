import * as T from 'three'
import {maps} from '../shared/maps.js'
import {ground,onBridge} from '../shared/terrain.js'
import {clamp,line,point} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'

const tau=2*Math.PI,cos=Math.cos,sin=Math.sin
const modes={sapper:0,conch:1,smith:2,oracle:3}
const colors=[[2.3,.28,.018],[.035,1.78,1.35],[2.65,.062,.013],[1.04,.13,2.65]]
const cores=[[2.4,1.65,.39],[.56,2.6,2.8],[3,1.02,.11],[2.45,.69,2.26]]
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
const radius=r=>Number.isFinite(r)&&r>0&&r<=12
const inert=()=>{}
const capacity=3 // Three simultaneous hammer strikes, or a single regional cast.

// The outer rim is always the damage radius. The fine inner clock fills
// clockwise and closes at impact. Conch counts down instead, as a live ward.
const fragmentShader=`
  varying vec2 v;
  uniform float mode,progress,clock,weight;
  uniform vec3 dye,ink;
  float stroke(float d,float w,float aa){return 1.-smoothstep(w,w+aa,abs(d));}
  void main(){
    float d=length(v),aa=clamp(fwidth(d),.001,.032);
    if(d>1.)discard;
    float a=atan(v.x,v.y+.000001),turn=fract(a*.159154943+.5);
    float edge=stroke(1.-d,.019,aa);
    float rim=stroke(d-.912,.012,aa)*step(turn,progress);
    float ticks=step(.68,fract(turn*32.))*stroke(d-.958,.026,aa);
    float sigil=0.,rays=0.,fill=.16,shine=.7;
    if(mode<.5){
      // Scorpion. Spinning barbs and branching fissures converge on the sting.
      float barb=abs(fract(turn*12.+clock*.31)-.5);
      sigil=step(.656+.51*barb,d)*step(d,.86)*step(barb,.28);
      float crack=fract(turn*7.+.062*sin(d*23.)+.078*sin(d*16.+a*3.)+.028*sin(52.*d));
      rays=(1.-smoothstep(.016,.031+aa,abs(crack-.5)))*smoothstep(.28,.78,d);
      sigil+=stroke(d-(.68-.52*progress),.011,aa)*.73;
      rays+=stroke(d,.075,aa);
    }else if(mode<1.5){
      // Scalloped water and inward chevrons indicate a penetrable defence.
      float ripple=fract(d*2.+clock*.52+.054*sin(8.*a));
      float arrow=abs(fract(turn*16.)-.5);
      rays=stroke(ripple-.5,.017,aa)*.52;
      sigil=stroke(d-.79-arrow*.22,.009,aa)*step(arrow,.28);
      sigil+=stroke(d-.29-.036*cos(a*6.+clock),.006,aa);
      fill=.064;shine=.47;
    }else if(mode<2.5){
      // Forge. Nested square dies close on the centre before each blow.
      vec2 p=abs(v);
      float q=max(p.x,p.y),teeth=abs(fract(turn*16.)-.5);
      sigil=stroke(q-.49,.018,aa)*step(.18,min(p.x,p.y));
      sigil+=stroke(q-(.42-.32*progress),.013,aa);
      rays=step(.69+.24*teeth,d)*step(d,.862)*step(teeth,.245);
      rays+=stroke(min(p.x,p.y),.012,aa)*smoothstep(.54,.78,d);
      fill=.19;
    }else{
      // Astrolabe. Two independent stellar axes around a dark central pupil.
      float star=abs(fract(turn*8.+clock*.42)-.5);
      float orbit=abs(fract(turn*4.-clock*.26)-.5);
      sigil=stroke(d-.46,.013,aa)+stroke(d-.25,.021,aa);
      rays=stroke(d-.62,.008,aa)+step(star,.18)*step(star*1.64,abs(.52-d))*step(.25,d)*step(d,.864);
      rays+=step(orbit,.038)*step(.6,d)*step(d,.85);
      fill=.26+.45*step(d,.23);
    }
    float pulse=mode==1.?0.:smoothstep(.53,1.,progress)*(.48+.52*cos(clock*24.));
    float line=clamp(sigil+rim+edge+rays+ticks,0.,1.);
    float intensity=clamp(rim+sigil*.63+rays*.54+ticks*.62+.8*pulse,0.,1.);
    vec3 color=mix(dye,ink,intensity);
    vec3 bg=mode==0.?vec3(.52,.012,.001):dye*.45;
    if(mode==3.&&d<.23)bg=vec3(.028,.004,.08);
    float alpha=clamp(fill+.14*pulse+shine*line+.15*edge,.0,.97);
    gl_FragColor=vec4(mix(bg,color,line),alpha*weight);
    #include <colorspace_fragment>
  }
`

function floorMesh(){
  const u={mode:{value:0},progress:{value:0},clock:{value:0},weight:{value:1},dye:{value:new T.Vector3()},ink:{value:new T.Vector3()}}
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2,24,24),new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fragmentShader,
    vertexShader:`varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
  }))
  mesh.name='Regional footprint';mesh.raycast=inert;mesh.visible=false;mesh.renderOrder=1
  return mesh
}

// Rebuild the drape only when the anchor changes. Do not stretch triangles
// over a bridge lip onto the road below. The lower road remains continuous.
function anchor(mesh,h,map){
  const b=map.bridge,upper=onBridge(map,h.x,h.z,h.y)
  const {position,uv}=mesh.geometry.attributes
  const loc=mesh.position
  if(loc.x===h.x&&loc.y===h.y&&loc.z===h.z&&mesh.radius===h.r&&mesh.map===map)return
  mesh.radius=h.r;mesh.map=map;loc.set(h.x,h.y,h.z)
  for(let i=0;i<position.count;i++){
    const x=h.x+h.r*(uv.getX(i)*2-1),z=h.z+h.r*(uv.getY(i)*2-1)
    const X=upper?clamp(x,b.x-b.w,b.x+b.w):x,Z=upper?clamp(z,b.lo,b.hi):z
    const y=upper?b.y:ground(map,X,Z)
    position.setXYZ(i,X-h.x,y-h.y+.06,Z-h.z)
  }
  position.needsUpdate=true
  mesh.geometry.computeBoundingSphere()
}

// One bounded dynamic geometry holds every vertical cue and impact. Vertex
// colours carry both linear HDR luminance and the near-camera fade.
const maxQuads=1260
export class Strips{
  constructor(){
    const g=new T.BufferGeometry(),n=maxQuads*4
    this.p=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
    this.c=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage)
    const indices=new Uint16Array(maxQuads*6)
    for(let i=0;i<maxQuads;i++){
      const a=4*i;indices.set([a,a+1,a+2,a,a+2,a+3],i*6)
    }
    g.setAttribute('position',this.p);g.setAttribute('color',this.c)
    g.setIndex(new T.BufferAttribute(indices,1));g.setDrawRange(0,0)
    this.mesh=new T.Mesh(g,new T.MeshBasicMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,fog:false,
      forceSinglePass:true
    }))
    this.mesh.renderOrder=2;this.mesh.frustumCulled=false;this.mesh.name='Regional windup'
    this.mesh.raycast=inert;this.mesh.visible=false
    this.count=0
  }
  vertex(x,y,z,c,a){
    const i=this.count++,eye=this.eye
    // Fade vertical rays passing through the eye even if both endpoints
    // lie above or below it. Otherwise they become near-fullscreen planes.
    const d2=(x-eye.x)**2+(z-eye.z)**2
    this.p.setXYZ(i,x,y,z)
    this.c.setXYZW(i,c[0],c[1],c[2],a*clamp((d2-.14)*.54,0,1))
  }
  // A line strip with independent start/end widths, billboarded towards the eye.
  ribbon(x,y,z,X,Y,Z,w,W,c,a,end=a){
    if(this.count>=maxQuads*4)return
    const eye=this.eye,dx=eye.x-x,dy=eye.y-y,dz=eye.z-z
    const i=dy*(Z-z)-dz*(Y-y),j=dz*(X-x)-dx*(Z-z),k=dx*(Y-y)-dy*(X-x)
    const scale=1/Math.sqrt(i*i+j*j+k*k+.0000001)
    const u=i*scale,v=j*scale,f=k*scale
    this.vertex(x-u*w,y-v*w,z-f*w,c,a)
    this.vertex(x+u*w,y+v*w,z+f*w,c,a)
    this.vertex(X+u*W,Y+v*W,Z+f*W,c,end)
    this.vertex(X-u*W,Y-v*W,Z-f*W,c,end)
  }
  finish(){
    const m=this.mesh
    m.visible=this.count>0
    m.geometry.setDrawRange(0,this.count*1.5)
    if(this.count)for(const attr of [this.p,this.c]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,this.count*attr.itemSize);attr.needsUpdate=true
    }
  }
}

function blast(b,h,u){
  const {x,y,z,r,role}=h,m=modes[role],hot=cores[m],tint=colors[m],fade=1-u
  const lift=role==='oracle'?6:role==='conch'?1.4:role==='smith'?3.1:2.1
  const n=20
  for(let i=0;i<n;i++){
    const a=tau*i/n,rho=r*(.25+.58*((i*13)%17)/17)*(.56+u*.54)
    const dx=cos(a)*rho,dz=sin(a)*rho
    const rise=lift*(.38+.62*((i*7)%11)/11)*Math.max(0,4*u*(1-u))
    const h0=role==='oracle'?lift*fade:0
    b.ribbon(x+dx*.85,y+.15+h0,z+dz*.85,x+dx,y+.12+rise,z+dz,
      (role==='smith'?.19:.115)*fade,.004,i%3?tint:hot,fade,.06)
  }
  // Brief broad central flash, then a thin taper as the shards settle.
  b.ribbon(x,y,z,x,y+lift*.86,z,.35*fade,.068*fade,hot,fade*fade,0)
}

function sand(b,h,u,t){
  const {x,y,z,r}=h
  for(let i=0;i<12;i++){
    const a=t*.74+i*tau/12,dx=cos(a),dz=sin(a)
    const k=1-u,spread=r*(.44+.43*k)
    const len=(.25+.73*u)*(.8+.2*sin(i*12+t*4))
    const X=x+spread*dx,Z=z+spread*dz
    b.ribbon(X,y+.06,Z,X-dx*.21,y+len,Z-dz*.21,.13,.065,colors[0],.92,.83)
    b.ribbon(X-dx*.21,y+len,Z-dz*.21,X-dx*.46,y+len+.18,Z-dz*.46,.065,.001,cores[0],1,.89)
    const f=(i/12+t*.93)%1
    b.ribbon(X-dz*.16,y+f*.86,Z+dx*.16,X-dz*.15,y+f*.86+.15,Z+dx*.22,.035,.006,cores[0],1-f,0)
  }
}

function tide(b,h,u,t,mobs,map,player){
  const {x,y,z,r}=h
  const caster=mobs.find(e=>e.id===h.owner&&e.hp&&e.phase!=='stun')
  const source=caster?point(caster,torsoHeight(caster)):point(h,1.7)
  const n=64
  for(let i=0;i<n;i++){
    const a=tau*i/n,dx=cos(a),dz=sin(a),d=r*.985,X=x+dx*d,Z=z+dz*d
    const top=.68+.28*cos(8*a+t*2.7)
    const upper=onBridge(map,x,z,y)
    if(upper&&!onBridge(map,X,Z,y))continue
    const floor=upper?y:ground(map,X,Z)
    b.ribbon(X,floor+.04,Z,X-dx*.18,floor+top,Z-dz*.18,r*.055,r*.04,colors[1],.36,0)
    if(i%8===0){
      // A sparse inward curl. Leave the player's sight lines and the head of
      // the caster exposed instead of enclosing the fight in opaque glass.
      let px=X,py=floor+.05,pz=Z
      for(let j=1;j<=12;j++){
        const f=j/12,arm=d*(1-.32*f*f),angle=a+f*.19
        const nx=x+cos(angle)*arm,nz=z+sin(angle)*arm,ny=floor+.05+sin(f*1.86)*2.9
        b.ribbon(px,py,pz,nx,ny,nz,.035,.035,cores[1],.85*(1-f))
        px=nx;py=ny;pz=nz
      }
    }
  }
  // Once a rider steps inside, that rider's attacks ignore the ward.
  // Break only their visual tethers, leaving the boundary for re-entry.
  if(!valid(source)||player&&Math.hypot(player.x-x,player.z-z)<=r&&Math.abs(player.y-y)<=2.4)return
  let links=0
  for(const e of mobs){
    if(!caster||links>=6)break
    if(!e.hp||e.role==='conch'||e.id===h.owner||e.kind==='titan'||e.post||e.bounty||e.link||!valid(e)||
      Math.hypot(e.x-x,e.z-z)>r||Math.abs((e.base??e.y)-y)>2.4)continue
    const end=point(e,torsoHeight(e))
    if(!valid(end)||!line(source,end,map))continue
    links++
    b.ribbon(source.x,source.y,source.z,end.x,end.y,end.z,.043,.024,colors[1],.72,.53)
    // Shield bands curl around the actual protected body, not the caster.
    for(let j=0;j<12;j++){
      const a=t*1.82+tau*j/12,A=a+.465
      const height=end.y+.19*sin(a+t)
      b.ribbon(end.x+.75*cos(a),height,end.z+.75*sin(a),
        end.x+.75*cos(A),end.y+.19*sin(A+t),end.z+.75*sin(A),.027,.027,cores[1],.7)
    }
    const f=(t*1.21+links*.33)%1
    const px=source.x+(end.x-source.x)*f,py=source.y+(end.y-source.y)*f,pz=source.z+(end.z-source.z)*f
    b.ribbon(px,py,pz,px,py+.16,pz,.095,.002,cores[1],.93,.42)
  }
}

function hammer(b,h,u,t){
  const {x,y,z,r}=h,heat=1.12+.22*sin(t*8)
  const fall=3.42*(1-u*u)
  for(let i=0;i<8;i++){
    const a=tau*i/8,dx=cos(a),dz=sin(a)
    const X=x+dx*r*.86,Z=z+dz*r*.86
    b.ribbon(X,y+.06,Z,X,y+.73*heat,Z,.128,.055,colors[2],.77,0)
    const dist=r*(.4+.39*u),px=x+dist*dx,pz=z+dist*dz
    b.ribbon(px,y+fall+.58,pz,px,y+fall+.06,pz,.12,.007,cores[2],.06,.93)
    if(i%2===0){
      const ux=x+cos(a+tau/4)*dist,uz=z+sin(a+tau/4)*dist
      b.ribbon(px,y+fall+.31,pz,ux,y+fall+.31,uz,.013,.013,colors[2],.72)
      b.ribbon(px,y+fall+.47,pz,ux,y+fall+.47,uz,.026,.026,cores[2],.8)
    }
  }
}

function orbit(b,h,u,t,mobs,map,player){
  const {x,y,z}=h,cy=y+.98+3.08*(1-u),rad=.39+.2*(1-u)
  const caster=mobs.find(e=>e.id===h.owner&&e.hp)
  if(caster){
    const source=point(caster,torsoHeight(caster))
    if(valid(source))b.ribbon(source.x,source.y,source.z,x,cy,z,.012,.031,cores[3],.32,.72)
  }
  // Only the designated rider can take this strike. Others see the
  // destination and source but not an urgent personal countdown.
  if(player&&h.to!==player.id)return
  b.ribbon(x,y+.08,z,x,cy,z,.036,.019,cores[3],.9,.28)
  b.ribbon(x,y+.12,z,x,cy,z,.27,.095,colors[3],.21,.04)
  for(const axis of [-1,1]){
    const a=axis<0?t*.96:Math.atan2(b.eye.x-x,b.eye.z-z),ca=cos(a),sa=sin(a)
    let X=x+ca*rad,Y=cy,Z=z+sa*rad
    for(let i=1;i<=36;i++){
      const q=tau*i/36,A=cos(q)*rad,B=sin(q)*rad
      const px=x+A*ca-B*sa*.55,py=cy+B*.84*axis,pz=z+A*sa+B*ca*.55
      b.ribbon(X,Y,Z,px,py,pz,.021,.021,axis<0?colors[3]:cores[3],.92)
      X=px;Y=py;Z=pz
    }
  }
  b.ribbon(x,cy-.31,z,x,cy,z,0,.105,cores[3],.72,1)
  b.ribbon(x,cy,z,x,cy+.31,z,.105,0,cores[3],1,.72)
  for(let i=0;i<6;i++){
    const a=t*.47+i*tau/6,dx=cos(a)*h.r*.92,dz=sin(a)*h.r*.92
    b.ribbon(x+dx,y+.06,z+dz,x+dx,y+1.06,z+dz,.067,.013,colors[3],.91,0)
  }
}

const draw={sapper:sand,conch:tide,smith:hammer,oracle:orbit}
export const regional=h=>h?.type==='regional'&&Object.hasOwn(modes,h.role)
export class RegionalWarnings{
  constructor(scene){
    this.batch=new Strips()
    this.floors=Array.from({length:capacity},floorMesh)
    this.pending=[]
    scene.add(this.batch.mesh,...this.floors)
  }
  event(e){
    if(this.disposed||!regional(e)||!valid(e.pos)||!radius(e.r))return
    if(this.pending.length>=6)this.pending.shift()
    this.pending.push({x:e.pos.x,y:e.pos.y,z:e.pos.z,r:e.r,role:e.role,age:0})
  }
  update(s,cam,dt,time,player){
    if(this.disposed)return
    if(s.wait||s.phase!=='play'||!maps[s.zone]){this.clear();return}
    const map=maps[s.zone],b=this.batch
    b.count=0;b.eye=cam.position
    let used=0
    for(const h of s.hazards||[]){
      if(used>=capacity)break
      if(!regional(h)||!valid(h)||!radius(h.r)||!(h.life>0&&h.span>0&&Number.isFinite(h.life+h.span)))continue
      const role=modes[h.role],mesh=this.floors[used++],u=clamp(1-h.life/h.span,0,1)
      const uniforms=mesh.material.uniforms
      anchor(mesh,h,map)
      uniforms.mode.value=role;uniforms.progress.value=h.role==='conch'?1-u:u;uniforms.clock.value=time
      uniforms.weight.value=h.role==='oracle'&&player&&h.to!==player.id ? .38 : 1
      uniforms.dye.value.fromArray(colors[role]);uniforms.ink.value.fromArray(cores[role])
      mesh.visible=true
      draw[h.role](b,h,u,time,s.mobs??[],map,player)
    }
    for(;used<capacity;used++)this.floors[used].visible=false
    for(let i=this.pending.length-1;i>=0;i--){
      const effect=this.pending[i]
      if(!s.paused)effect.age+=dt
      if(effect.age>=.37){this.pending.splice(i,1);continue}
      blast(b,effect,effect.age/.37)
    }
    b.finish()
  }
  clear(){
    this.pending.length=0
    this.batch.count=0;this.batch.finish()
    for(const mesh of this.floors)mesh.visible=false
  }
  dispose(){
    if(this.disposed)return
    this.clear();this.disposed=true
    for(const mesh of [this.batch.mesh,...this.floors]){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose()
    }
  }
}
