import * as T from 'three'
import {cinemaGrade,gradeShader} from './cinema-grade.js'

// Linear-light effects apply only to the world. The optic, weapon and HUD are
// independently drawn at display resolution, unaffected by world resolution.
const vertexShader=`
varying vec2 st;
void main(){
  st=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`
function pass(uniforms,code){
  return new T.ShaderMaterial({uniforms,vertexShader,depthWrite:false,depthTest:false,fragmentShader:`
    varying vec2 st;
    uniform sampler2D sceneTex,depthTex,glowTex;
    uniform vec2 texel,glowTexel;
    uniform vec3 sun;
    uniform float aspect,shadow,scatter;
    float lum(vec3 c){return dot(c,vec3(.24,.68,.08));}
    `+code})
}
const extract=`
void main(){
  vec3 c=vec3(0.);
  for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2){
    vec3 v=texture2D(sceneTex,st+texel*vec2(x,y)).rgb;
    float l=max(.001,max(v.r,max(v.g,v.b)));
    c+=min(v,vec3(4.))*.25*smoothstep(.68,1.6,l);
  }
  // Occlusion of sunlight along a short screen-space ray.
  float beams=0.;
  if(sun.z>0.){
    vec2 off=st-sun.xy;
    float d=length(off*vec2(aspect,1.));
    if(d<.74){
      float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
      for(int i=0;i<14;i++){
        float f=(float(i)+seed)/14.;
        vec2 p=st-off*f*.77;
        float mask=step(.99935,texture2D(depthTex,p).x);
        beams+=mask*(1.-.46*f);
      }
      beams*=sun.z*max(0.,1.-1.36*d)*.091;
    }
  }
  gl_FragColor=vec4(c,beams);
}`
const blur=`
uniform vec2 dir;
void main(){
  vec2 d=dir*glowTexel;
  vec4 c=texture2D(glowTex,st)*.227027;
  c+=(texture2D(glowTex,st-1.384615*d)+texture2D(glowTex,st+1.384615*d))*.316216;
  c+=(texture2D(glowTex,st-3.230769*d)+texture2D(glowTex,st+3.230769*d))*.070270;
  gl_FragColor=c;
}`
const composite=`
uniform vec2 cameraClip;
${gradeShader}
float zAt(vec2 p){
  float depth=texture2D(depthTex,clamp(p,texel*.5,vec2(1.)-texel*.5)).r;
  return cameraClip.x*cameraClip.y/max(cameraClip.x,cameraClip.y-(cameraClip.y-cameraClip.x)*depth);
}
float cavity(vec2 stepUV,float z){
  float a=zAt(st+stepUV),b=zAt(st-stepUV);
  float lim=.025*z+.23;
  float w=1.-smoothstep(lim,lim*3.,max(abs(a-z),abs(b-z)));
  return w*smoothstep(.004,.18,(2.*z-a-b)/lim);
}
vec3 roll(vec3 v){
  // Preserve diffuse tones and compress only the sun, metal and energy cores.
  vec3 top=max(v-.67,0.);
  return min(v,vec3(.67))+.33*top/(top+.33);
}
void main(){
  vec3 c=texture2D(sceneTex,st).rgb;
  vec3 a=texture2D(sceneTex,st+texel*vec2(-1.,0.)).rgb;
  vec3 b=texture2D(sceneTex,st+texel*vec2(1.,0.)).rgb;
  vec3 d=texture2D(sceneTex,st+texel*vec2(0.,1.)).rgb;
  vec3 e=texture2D(sceneTex,st-texel*vec2(0.,1.)).rgb;
  vec3 avg=(a+b+d+e)*.25;
  float high=max(max(lum(a),lum(b)),max(lum(d),lum(e)));
  float low=min(min(lum(a),lum(b)),min(lum(d),lum(e)));
  float edge=smoothstep(.1,.46,(high-low)/(.15+high));
  vec2 dir=vec2(lum(d)-lum(e),lum(a)-lum(b));
  dir=dir/(max(abs(dir.x),abs(dir.y))+.002);
  vec3 aa=(texture2D(sceneTex,st+texel*dir*.61).rgb+texture2D(sceneTex,st-texel*dir*.61).rgb)*.5;
  float gradeMask=gradeWeight(c);
  c=mix(max(vec3(0.),c+.15*(c-avg)),mix(aa,c,.52),edge);
  float z=zAt(st);
  if(z<65.){
    vec4 depths=vec4(zAt(st-vec2(texel.x,0.)),zAt(st+vec2(texel.x,0.)),
      zAt(st-vec2(0.,texel.y)),zAt(st+vec2(0.,texel.y)));
    c*=1.-depthContour(z,depths)*contour*shadow*gradeMask;
  }
  if(z<55.){
    float r=clamp(175./max(z,2.),3.,14.);
    vec2 stepUV=texel*r;
    float amount=cavity(vec2(stepUV.x,0.),z)+cavity(vec2(0.,stepUV.y),z)
      +cavity(.59*stepUV,z)+cavity(.59*stepUV*vec2(-1.,1.),z);
    c*=1.-amount*shadow*.079*(1.-smoothstep(20.,55.,z));
  }
  vec4 bloom=texture2D(glowTex,st);
  c+=bloom.rgb*.195+mix(vec3(1.,.72,.38),beamTint,gradeMask)*bloom.a*scatter;
  c*=mix(vec3(.93,1.00,1.085),vec3(1.03,1.005,.99),smoothstep(.02,.46,lum(c)));
  c=max(vec3(0.),mix(vec3(lum(c)),c,1.075));
  c=roll(gradeColor(c,gradeMask)*1.04);
  vec2 delta=(st-.5)*vec2(1.,.83);
  c*=1.-.52*dot(delta,delta);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`

function target(w,h,type,depth=false){
  const obj=new T.WebGLRenderTarget(w,h,{type,depthBuffer:depth,stencilBuffer:false})
  if(depth)obj.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
  return obj
}
export class Cinema{
  constructor(renderer){
    this.renderer=renderer
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.graph=new T.Scene()
    const gl=renderer.getContext()
    this.hdr=!!gl.getExtension('EXT_color_buffer_float')
    const fmt=this.hdr?T.HalfFloatType:T.UnsignedByteType
    this.samples=Math.min(4,...[gl.getInternalformatParameter(gl.RENDERBUFFER,this.hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES)?.[0]||0])
    this.frame=target(1,1,fmt,true);this.sm=target(1,1,fmt);this.tmp=target(1,1,fmt)
    this.dir=new T.Vector3()
    const u=this.u={
      sceneTex:{value:null},glowTex:{value:null},depthTex:{value:null},
      texel:{value:new T.Vector2()},glowTexel:{value:new T.Vector2()},sun:{value:new T.Vector3()},
      aspect:{value:1},shadow:{value:1},scatter:{value:1},cameraClip:{value:new T.Vector2(.05,280)},
      gradeShade:{value:new T.Vector3(1,1,1)},gradeLight:{value:new T.Vector3(1,1,1)},
      beamTint:{value:new T.Vector3(1,.72,.38)},contour:{value:0}
    }
    this.extract=pass(u,extract);this.final=pass(u,composite)
    this.blur=pass({...u,dir:{value:new T.Vector2()}},blur)
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.final)
    this.quad.frustumCulled=false;this.graph.add(this.quad)
    this.fps=60;this.interval=0;this.samplesSeen=0;this.slow=0;this.fast=0
  }
  size(w,h,mode){
    this.w=w;this.h=h;this.mode=mode
    this.auto=mode==='auto'
    this.scale=mode==='low'?.84:1
    this.basic=mode==='low'
    this.ratio=Math.min(this.basic?1:mode==='ultra'?2:1.45,devicePixelRatio,Math.sqrt((mode==='ultra'?5000000:this.basic?1580000:3130000)/(w*h)))
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w,h,false)
    this.slow=this.fast=this.interval=this.samplesSeen=this.squares=0
    this.limited=this.probe=this.cooldown=0
    this.apply()
  }
  apply(){
    const {w,h,ratio,scale,frame,u}=this
    this.renderer.shadowMap.enabled=!this.basic
    if(this.basic){
      this.renderer.setPixelRatio(ratio*scale)
      frame.setSize(1,1);this.sm.setSize(1,1);this.tmp.setSize(1,1)
      return
    }
    if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio)
    const W=Math.max(1,Math.floor(w*ratio*scale)),H=Math.max(1,Math.floor(h*ratio*scale))
    const samples=this.mode==='ultra'&&W*H<=3600000?this.samples:0
    if(frame.samples!==samples){frame.dispose();frame.samples=samples}
    frame.setSize(W,H)
    const sw=Math.ceil(W/4),sh=Math.ceil(H/4)
    this.sm.setSize(sw,sh);this.tmp.setSize(sw,sh)
    u.texel.value.set(1/W,1/H);u.glowTexel.value.set(1/sw,1/sh)
    u.aspect.value=w/h;u.shadow.value=this.mode==='ultra'?1:.85
    u.depthTex.value=frame.depthTexture;u.sceneTex.value=frame.texture
  }
  adapt(dt){
    if(dt>.25||!dt||document.hidden)return false
    this.interval+=dt;this.squares=(this.squares||0)+dt*dt;this.samplesSeen++
    if(this.interval<1)return false
    this.fps=Math.round(this.samplesSeen/this.interval)
    const sd=Math.sqrt(Math.max(0,this.squares/this.samplesSeen-(this.interval/this.samplesSeen)**2))
    this.interval=this.samplesSeen=this.squares=0
    if(!this.auto)return false
    this.cooldown=Math.max(0,this.cooldown-1)
    const stable=this.fps>=28&&sd<.0028
    if(this.limited){
      if(stable&&Math.abs(this.fps-this.limited)<=2)return false
      this.limited=0
    }
    this.slow=this.fps<43?this.slow+1:0
    this.fast=this.fps>56?this.fast+1:0
    if(this.basic){
      if(this.fast<10||this.cooldown)return false
      this.fast=0;this.basic=false;this.scale=.68
    }else if(this.slow>=2){
      // Some displays, power-saving modes and browser shells cap rAF at
      // 30 Hz. Restore detail when the lower-resolution probe made no gain.
      if(this.probe&&stable&&Math.abs(this.fps-this.probe)<=1){
        this.limited=this.fps;this.scale=1;this.probe=this.slow=0
        this.apply();return true
      }
      this.probe=this.scale===1&&stable?this.fps:0
      if(this.scale<=.69&&this.fps<33)this.basic=true
      if(this.basic)this.cooldown=26
      if(this.scale<=.69&&!this.basic)return false
      this.scale=Math.max(.68,this.scale-.16);this.slow=0
    }else if(this.fast>=6&&this.scale<1){
      this.scale=Math.min(1,this.scale+.08);this.fast=this.probe=0
    }else return false
    this.apply()
    return true
  }
  draw(world,cam,env,zone){
    const r=this.renderer,g=cinemaGrade(zone)
    if(this.basic){
      const exposure=r.toneMappingExposure
      try{
        // Untonemapped low mode keeps the world's native regional palette.
        if(r.toneMapping!==T.NoToneMapping)r.toneMappingExposure=exposure*g.exposure
        r.setRenderTarget(null);r.clear();r.render(world,cam)
      }finally{r.toneMappingExposure=exposure}
      return
    }
    r.setRenderTarget(this.frame);r.clear();r.render(world,cam)
    const u=this.u
    u.gradeShade.value.fromArray(g.shade);u.gradeLight.value.fromArray(g.light)
    u.beamTint.value.fromArray(g.beam);u.contour.value=g.contour
    u.cameraClip.value.set(cam.near,cam.far)
    const pt=this.dir.copy(env.sunDir).multiplyScalar(105).add(cam.position).project(cam)
    const x=pt.x*.5+.5,y=pt.y*.5+.5
    u.sun.value.set(x,y,pt.z>1||pt.z<0?0:Math.max(0,Math.min(1,(1.15-Math.max(Math.abs(pt.x),Math.abs(pt.y)))*3)))
    u.scatter.value=g.scatter
    this.pass(this.extract,this.sm)
    u.glowTex.value=this.sm.texture;this.blur.uniforms.dir.value.set(1.2,0);this.pass(this.blur,this.tmp)
    u.glowTex.value=this.tmp.texture;this.blur.uniforms.dir.value.set(0,1.2);this.pass(this.blur,this.sm)
    u.glowTex.value=this.sm.texture;this.pass(this.final,null)
  }
  pass(mat,target){
    this.quad.material=mat
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.graph,this.camera)
  }
}
