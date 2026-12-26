import * as T from 'three'
import {PI,TAU,dice} from './craft.js'

// Keep airborne particles outside the combat lane. The spray, heat shimmer
// and blown sand all have one buffer and use the game clock in the vertex pass.
export function atmosphere(detail,map,index,{time}){
  const random=dice(76574+index)
  const coords=[],indices=[],local=[],sweep=[],tint=[]
  const color=new T.Color()
  function wisp(x,y,z,dx,dy,dz,size,aspect,speed,hex,opacity,gain=1){
    const i=coords.length/3
    const phase=random(),wave=.33+random()
    color.set(hex).multiplyScalar(gain)
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      coords.push(x,y,z)
      local.push(size*u,size*aspect*v,phase,speed)
      sweep.push(dx,dy,dz,wave)
      tint.push(color.r,color.g,color.b,opacity)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  const {w,d}=map
  for(const s of [-1,1]){
    if(index===0){
      for(let j=0;j<54;j++){
        const y=-2.2+random()*5.4
        wisp(s*(w+4.17+random()*7.1),y,-d+random()*(2*d-6),
          s*1.17,random()*2,4+7.4*random(),1.6+random()*3.1,.19+random()*.22,.09+random()*.11,0xffd18c,.103)
      }
      for(let j=0;j<28;j++){
        const x=s*(3.3+random()*(w-3.8))
        wisp(x,-1.35+random()*3.79,-d-10.47,8.,random()*1.6,1.,2+random()*3.1,.14+random()*.36,.11,0xffd18c,.172)
      }
    }else if(index===1){
      const plumes=[...[-16.86,-1.63,14.52].map(z=>[s*(w+1.87),z]),
        [s*11.8,-d-.47],[s*20.2,-d-.47],[s*9.54,d+.7],[s*19.08,d+.7]]
      if(s===1)plumes.push([0,d+.7])
      for(const [x,z] of plumes){
        const side=Math.abs(x)>w
        for(let j=0;j<27;j++){
          const off=(random()-.5)*2.5
          const streak=j%2===0
          const k=streak?.015+random()*.037:.33+random()*.74
          wisp(x+(side?0:off),-.59+random()*.41,z+(side?off:0),
            side?-s*.57:random()*.65,(streak?2.32:1.34)*random()+.62,side?(random()-.5)*1.4:-Math.sign(z)*.33,
            k,streak?2.:.84,.44+random()*.55,0xcaf4ff,streak?.91:.29,streak?1.48:1.1)
        }
      }
    }else if(index===2){
      const plumes=[...[-1,0,1].map(j=>[s*(w+.99),j*(d-7)]),[s*14.9,-d-.55]]
      for(const [x,z] of plumes)for(let i=0;i<84;i++){
        const smoke=i%5===0
        wisp(x+random()*1.93-.96,-1.21,z+random()*3.6-1.8,
          (random()-.5)*2.7,2.35+random()*9.4,random()*2,
          smoke?.73+random()*.61:.022+random()*.061,smoke?1.2:2.+random()*2.42,
          smoke?.22:.41+random()*.38,smoke?0xc05939:i%2?0xff4212:0xffcc4e,smoke?.28:.95,smoke?1.:2.55)
      }
    }else{
      for(let i=0;i<137;i++){
        const a=random()*PI*s
        const r=1.24+random()*.67
        const ribbon=i%4===0
        wisp(w*r*Math.sin(a),-5+random()*9.1,d*r*Math.cos(a),
          -3.31*Math.cos(a),3.7+random()*14.5,2.9*Math.sin(a),
          ribbon?.033:.042+random()*.115,ribbon?9.1:1.55,.057+random()*.11,
          i%3?0xceafff:0xffb842,.89,1.76)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  for(const [name,src,size] of [['position',coords,3],['feather',local,4],['sweep',sweep,4],['tint',tint,4]]){
    geometry.setAttribute(name,new T.Float32BufferAttribute(src,size))
  }
  geometry.setIndex(indices)
  const shader=new T.ShaderMaterial({
    uniforms:{clock:time},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
    attribute vec4 feather,sweep,tint;
    uniform float clock;
    varying vec2 uvLocal;
    varying vec4 paint;
    void main(){
      float f=fract(feather.z+clock*feather.w);
      float vis=sin(3.14159265*f);
      float spin=6.283185*feather.z+clock*sweep.w;
      float sway=.21*sweep.w*vis;
      vec3 pivot=position+sweep.xyz*f+sway*vec3(cos(spin),sin(spin),sin(spin*.74));
      vec4 view=modelViewMatrix*vec4(pivot,1.);
      view.xy+=feather.xy*(.65+.57*f);
      gl_Position=projectionMatrix*view;
      uvLocal=sign(feather.xy);
      paint=vec4(tint.rgb,tint.a*vis*smoothstep(.51,2.04,-view.z));
    }`,
    fragmentShader:`
    varying vec2 uvLocal;
    varying vec4 paint;
    void main(){
      float fade=max(0.,1.-dot(uvLocal,uvLocal));
      gl_FragColor=vec4(paint.rgb,paint.a*fade*fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const air=new T.Mesh(geometry,shader)
  air.name=['Canyon spindrift','Falls and spray','Forge embers','Rising sparks'][index]
  air.frustumCulled=false
  detail.add(air)
  if(index<2)birds(detail,time,random)
}

// Flocks circle the cliffs behind the gates. Body and primary feathers use
// the same angular flight path, with individual wing beats and banking.
function birds(detail,time,random){
  const coords=[],flies=[],colors=[]
  for(let k=0;k<3;k++){
    const count=4+Math.floor(random()*4)
    for(let i=0;i<count;i++){
      const radius=35+7*k+random()*3.8
      const angle=TAU*(k+.63)/3-.046*i
      const altitude=13.71+k*4.09+random()*1.24
      const phase=random()*TAU
      const size=.67+random()*.46
      const point=(color,...positions)=>{
        for(const [x,y,z] of positions){
          coords.push(x*size,y*size,z*size)
          flies.push(radius,angle,altitude,phase)
          colors.push(...color)
        }
      }
      const dark=[.14,.095,.068],lit=[.33,.211,.13]
      const head=[0,.061,.38],tail=[0,.014,-.24]
      for(const s of [-1,1]){
        const chest=[s*.094,0,.11]
        const elbow=[s*.49,.16,.146],tip=[s*.97,.073,-.085]
        const edge=[s*.52,.13,-.14]
        point(dark,head,chest,tail,chest,tail,edge)
        point(lit,chest,elbow,edge,elbow,tip,edge)
        point(dark,tail,[s*.156,0,-.48],[0,.024,-.44])
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geometry.setAttribute('flight',new T.Float32BufferAttribute(flies,4))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(colors,3))
  const shader=new T.ShaderMaterial({
    uniforms:{clock:time},side:T.DoubleSide,
    vertexShader:`
    attribute vec4 flight;
    attribute vec3 tint;
    uniform float clock;
    varying vec3 colorWing;
    void main(){
      float a=flight.y+clock*.086;
      vec2 axis=vec2(sin(a),cos(a));
      float flap=sin(clock*4.8+flight.w)*smoothstep(.26,.77,sin(clock*.89+flight.w));
      float h=flight.z+1.08*cos(2.*a)+position.y+.36*flap*abs(position.x)-.21*position.x;
      vec2 p=axis*(flight.x+position.x)+vec2(axis.y,-axis.x)*position.z;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,h,p.y,1.);
      colorWing=tint;
    }`,
    fragmentShader:`
    varying vec3 colorWing;
    void main(){
      gl_FragColor=vec4(colorWing,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  const flock=new T.Mesh(geometry,shader)
  flock.name='Kites over the market'
  flock.frustumCulled=false
  detail.add(flock)
}
