import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {dice} from './scenery/craft.js'

const regions=[
  {name:'Rift · dune streamers',color:0xffd09a},
  {name:'Rift · drifting mist and seeds',color:0xc6fff0},
  {name:'Rift · forge updrafts',color:0xffad60},
  {name:'Rift · eclipsing crowns',color:0xe7c6ff}
]
const sides=[-1,1],clamp01=x=>Math.max(0,Math.min(1,x))

// Each map has one indexed batch. Basic mode draws the same first patches
// on the same clock; detail only appends patches, never reshuffles the field.
function field(index,map){
  const points=[],uv=[],spec=[],indices=[],rand=dice(19357+index*911)
  function patch(x,z,y,a,b,variant,steps=1){
    const seed=rand(),first=points.length/3,h=ground(map,x,z)+y
    for(let i=0;i<=steps;i++){
      for(let j=0;j<2;j++){
        points.push(x,h,z);uv.push(i/steps,j);spec.push(a,b,seed,variant)
      }
      if(i){const v=first+i*2;indices.push(v-2,v,v-1,v-1,v,v+1)}
    }
  }
  function emit(detail){
    for(const [i,site] of map.points.entries())for(const s of sides){
      const limit=map.w-5
      const x=Math.min(limit,Math.max(-limit,site.x+s*(i===4?27:17)))
      const z=site.z-(i===4?13:17)
      if(index===0){
        const n=detail?2:1
        for(let j=0;j<n;j++)patch(x+s*j*3,z+(rand()-.5)*11,4.8+2.4*rand()+j*2,11+8*rand(),.36+.48*rand(),s,12)
      }else if(index===1){
        patch(x,z+(rand()-.5)*10,2.2+rand()*2,2.7+1.7*rand(),.78+rand()*.29,0)
        for(let j=0;j<(detail?7:3);j++){
          const r=.105+rand()*.17
          patch(x+(rand()-.5)*10,z+(rand()-.5)*13,2.2+rand()*4,r,r*1.42,1)
        }
      }else if(index===2){
        const n=detail?10:5
        for(let j=0;j<n;j++){
          patch(x+s*2.5+(rand()-.5)*4,z+(rand()-.5)*6,3.8+rand()*2,5+8*rand(),.065+rand()*.085,s)
        }
      }else{
        // Offset above the ridge, never laid on the floor like a hazard ring.
        const dx=i===4?23:13
        patch(site.x+s*dx,site.z-(i===4?19:29),11.5+3.7*rand()+(detail?3:0),
          (detail?3.1:5.5)+2.3*rand(),detail?.16:.29,detail?-s:s,40)
      }
    }
  }
  emit(false)
  const basic=indices.length
  emit(true)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('motif',new T.Float32BufferAttribute(spec,4))
  geometry.setIndex(indices)
  geometry.setDrawRange(0,indices.length)
  return {geometry,basic,full:indices.length}
}

const movement=[`
  float f=fract(seed+clock*(.087+.048*seed));
  float wave=uv.x*4.7+clock*.71+seed*TAU;
  float along=uv.x-.5;
  p.x+=along*motif.x+(f-.5)*(8.+5.*pressure);
  p.y+=.59*sin(wave)+sin(f*PI)*.56+q.y*motif.y*(.24+.76*sin(PI*uv.x));
  p.z-=along*motif.x*.37+2.8*f+.72*cos(wave);
  view=modelViewMatrix*vec4(p,1.);
  fade=sin(PI*f)*(.32+.23*pressure);
`, `
  float mote=motif.w;
  float f=fract(seed+clock*mix(.073,.173,mote));
  float a=seed*TAU+f*3.8;
  p.x+=mix(3.8,.72,mote)*sin(a)+(f-.5)*2.2;
  p.y+=f*mix(.58,3.65,mote)+sin(a*1.39)*mix(.12,.41,mote);
  p.z+=cos(a)*mix(1.7,.79,mote);
  view=modelViewMatrix*vec4(p,1.);
  view.xy+=q*motif.xy*(.81+.37*f+.08*pressure);
  fade=sin(PI*f)*mix(.23,.79,mote)*(.79+.45*pressure);
`, `
  float f=fract(seed+clock*(.24+.25*seed));
  float bend=motif.w*(2.2+1.4*seed);
  p+=vec3(bend*f*f,motif.x*f*(1.-.34*f),-1.7*f*f);
  vec3 tangent=vec3(2.*bend*f,motif.x*(1.-.68*f),-3.4*f);
  view=modelViewMatrix*vec4(p,1.);
  vec2 axis=(modelViewMatrix*vec4(tangent,0.)).xy;
  axis*=inversesqrt(max(.001,dot(axis,axis)));
  view.xy+=axis*q.x*(.28+.54*seed+.19*pressure)+vec2(-axis.y,axis.x)*q.y*motif.y;
  fade=sin(PI*f)*(.57+.24*pressure);
`, `
  float spin=motif.w*clock*(.14+.056*seed)+seed*TAU;
  float a=spin+uv.x*4.68;
  float teeth=pow(max(0.,cos(uv.x*TAU*10.)),4.);
  float r=motif.x*(1.+.061*pressure)+motif.y*mix(-.53,1.+teeth*(1.7+pressure),uv.y);
  float y=r*sin(a),x=r*cos(a);
  float pitch=.35*motif.w+.28*sin(clock*.29+seed*TAU);
  float yaw=.41*motif.w+.44*cos(clock*.21+seed*TAU);
  p+=vec3(x*cos(yaw)+y*sin(pitch)*sin(yaw),y*cos(pitch),-x*sin(yaw)+y*sin(pitch)*cos(yaw));
  view=modelViewMatrix*vec4(p,1.);
  fade=(.43+.31*pressure)*smoothstep(0.,.12,uv.x)*smoothstep(0.,.14,1.-uv.x);
`]
const mask=[`
  float edge=1.-abs(q.y);
  float fibre=.57+.43*cos(q.y*9.+2.*sin(st.x*7.));
  float ink=edge*edge*fibre*smoothstep(0.,.25,st.x)*smoothstep(0.,.23,1.-st.x);
`, `
  float roundness=max(0.,1.-dot(q,q));
  float ink=roundness*roundness*mix(.91+.09*cos(q.x*8.+q.y*7.),1.,variant);
`, `
  float ink=smoothstep(0.,.45,1.-abs(q.y)/max(.09,1.-abs(q.x)))*smoothstep(-1.,.72,q.x);
`, `
  float ink=(.32+.68*(1.-st.y))*smoothstep(0.,.13,st.y)*smoothstep(0.,.24,1.-st.y);
`]

export function riftAtmosphere(index,root){
  const region=regions[index],map=maps[index]
  if(!Number.isInteger(index)||!region)throw new RangeError('Unknown rift region')
  const {geometry,basic,full}=field(index,map)
  const uniforms={clock:{value:0},pressure:{value:0},tint:{value:new T.Color(region.color)}}
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,depthTest:true,
    vertexShader:`
      attribute vec4 motif;
      uniform float clock,pressure;
      varying vec2 st;
      varying float opacity,variant;
      const float PI=3.14159265,TAU=6.28318531;
      void main(){
        st=uv;variant=motif.w;
        vec2 q=uv*2.-1.;
        vec3 p=position;
        float seed=motif.z,fade;
        vec4 view;
        ${movement[index]}
        float depth=-view.z;
        opacity=fade*smoothstep(7.,17.,depth)*(1.-smoothstep(67.,123.,depth));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying vec2 st;
      varying float opacity,variant;
      void main(){
        vec2 q=st*2.-1.;
        ${mask[index]}
        gl_FragColor=vec4(tint,opacity*ink);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const air=new T.Mesh(geometry,material)
  air.name=region.name;air.frustumCulled=false // Statically batched anchors displace in the shader.
  root.add(air)
  let disposed=false
  return {
    update(dt,elapsed,_camera,state){
      if(disposed)return
      // The renderer supplies each camera's model-view matrix to the shader.
      const step=Number.isFinite(dt)?Math.min(.12,Math.max(0,dt)):0
      uniforms.clock.value=Number.isFinite(elapsed)?elapsed:uniforms.clock.value+step
      const stage=Number.isFinite(state?.bossStage)?clamp01(state.bossStage/3):0
      const anomaly=state?.expedition?.anomaly
      const active=Number.isFinite(anomaly)?clamp01(anomaly):+(!!anomaly&&anomaly.active!==false)
      const target=clamp01(.76*stage+.58*active)
      uniforms.pressure.value+=(target-uniforms.pressure.value)*(1-Math.exp(-3.9*step))
    },
    setQuality(high){if(!disposed)geometry.setDrawRange(0,high?full:basic)},
    dispose(){
      if(disposed)return
      disposed=true;air.removeFromParent();geometry.dispose();material.dispose()
    }
  }
}
