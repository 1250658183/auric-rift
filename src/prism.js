import * as T from 'three'
import {prismCharge,prismReach,prismWidth} from '../shared/prism.js'
import {point,line,dist} from '../shared/rules.js'
import {deck} from '../shared/terrain.js'
const TAU=2*Math.PI,blue=0x56fff5,ice=0xcdfdfb,rose=0xff3856,gold=0xffb337
const at=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z]

// One faceted lens, three interleaved shutters and a raised gold cutting
// edge. Each shutter is an independent charge and retracts on a direct hit.
function geometry(){
  const pos=[],ids=[],ink=[]
  function tri(a,b,c,part,color){
    pos.push(...a,...b,...c)
    ids.push(part,part,part);ink.push(color,color,color)
  }
  function panel(a,b,c,d,k,l){tri(a,b,c,k,l);tri(a,c,d,k,l)}
  for(let i=0;i<12;i++){
    const a=i*TAU/12,b=a+TAU/12
    for(const s of [-1,1]){
      tri([0,0,.707*s],at(a,.37,.48*s),at(b,.37,.48*s),0,5)
      panel(at(a,.37,.48*s),at(b,.37,.48*s),at(b+.24,.692,0),at(a+.24,.692,0),0,6+i%2)
    }
  }
  for(let k=1;k<=3;k++){
    const start=k*TAU/3
    // Tapered vanes wrap around the crystal, with bevels on the front and back.
    function section(u){
      const a=start+u*1.962,r=.774+.105*u
      const w=.02+.48*Math.pow(Math.sin(Math.PI*u),.75)*(1.17-.55*u)
      const thick=.035+w*.49,drop=(.44-u)*.37
      return [[r,0],[r+w*.23,thick],[r+w*.75,thick*.72],[r+w,0],
        [r+w*.75,-thick*.72],[r+w*.23,-thick]].map(([d,h])=>at(a,d,drop+h))
    }
    let last=section(0)
    for(let i=1;i<=22;i++){
      const next=section(i/22)
      for(let j=0;j<6;j++){
        const m=(j+1)%6
        const c=j===0||j===5?3:j===2||j===3?2:i===5||i===15?2:1
        panel(last[j],next[j],next[m],last[m],k,c)
      }
      if(i>=4&&i<=18){
        for(const side of [1,5]){
          const a=side===1?2:4,b=side===1?.019:-.019
          const mix=(p,t)=>p[side].map((v,i)=>v+(p[a][i]-v)*t+(i===2?b:0))
          panel(mix(last,.27),mix(next,.27),mix(next,.52),mix(last,.52),k,4)
        }
      }
      last=next
    }
    const a=start+.62
    for(const s of [-1,1]){
      const fin=at(a,1.34,.176*s),heel=at(a+.19,1.17,.08*s)
      tri(fin,at(a-.17,1.19,.05*s),at(a+.26,1.82,0),k,2)
      tri(fin,heel,at(a+.26,1.82,0),k,3)
    }
    for(let i=0;i<5;i++){
      const a=start+1.17+i*.10
      tri(at(a,1.31,.018),at(a+.065,1.31,.018),at(a+.07,1.42,.018),k,4)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('piece',new T.Float32BufferAttribute(ids,1))
  geo.setAttribute('ink',new T.Float32BufferAttribute(ink,1))
  geo.computeVertexNormals()
  return geo
}
let common
export function makePrism(){
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{clock:{value:0},charge:{value:0},facets:{value:3},alarm:{value:0}},
    vertexShader:`
      attribute float piece,ink;uniform float clock,charge,facets,alarm;
      varying vec3 N,V;varying float kind;
      void main(){
        vec3 p=position;
        if(piece>.5){
          if(piece>facets)p*=0.;
          else {
            p.xy*=1.+.104*charge+.033*sin(clock*4.+piece*2.09);
            p.z+=alarm*.064*sin(clock*13.+piece*2.09);
          }
        }
        vec4 v=modelViewMatrix*vec4(p,1.);
        N=normalMatrix*normal;V=-v.xyz;kind=ink;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 N,V;varying float kind;
      uniform float clock,charge,alarm;
      void main(){
        vec3 n=normalize(N),v=normalize(V);
        float key=abs(dot(n,normalize(vec3(.51,.78,.85))));
        float rim=1.-abs(dot(n,v));
        vec3 fire=mix(vec3(.02,1.,.91),vec3(1.,.038,.102),alarm);
        vec3 metal=kind<1.5?vec3(.024,.036,.078):kind<2.5?vec3(.61,.175,.035):vec3(1.23,.66,.188);
        vec3 c=metal*(.32+key)+pow(key,19.)*.86+rim*vec3(.14,.126,.077);
        if(kind>3.5&&kind<4.5)c=fire*(1.91+charge);
        if(kind>4.5)c=fire*(kind<5.5?1.96:kind<6.5?.47:.19)*(.63+key+.38*charge)+rim*.49;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(common??=geometry(),material)
  mesh.visible=false;mesh.frustumCulled=false
  return mesh
}

export function drawPrism(mesh,h,map,p,t,fx,glow,circle,warn){
  const m=h.mark,k=prismCharge(h),self=p.id===h.to
  const end=point(m,.19),hot=h.locked,shade=hot?rose:blue
  mesh.visible=true
  mesh.position.copy(h)
  mesh.lookAt(m.x,m.y+1.12,m.z)
  mesh.rotateZ(t*.56+h.id*.618+(h.cut+k*k)*.48)
  const u=mesh.material.uniforms
  u.facets.value=h.facets;u.charge.value=k;u.clock.value=t;u.alarm.value=hot?1:0
  const near=Math.min(1,dist(p,h)*.42)
  glow(h,2.94,shade,(self?1.07:.62)*near)
  const span=prismReach
  warn(m.x-m.s*span,m.z+m.c*span,prismWidth,k,Math.PI,Math.atan2(m.s,m.c),span*2,m.y,500,false,hot?3:2)
  const y=(x,z)=>deck(map,x,z,m.y,.37)+.16
  if(line(h,end,map)){
    fx.line(h,end,hot?.046:.019,shade,self?2.05:1.15)
    if(self||hot)for(let j=0;j<3;j++){
      const f=(t*1.27+j/3)%1
      const pos={x:h.x+(end.x-h.x)*f,z:h.z+(end.z-h.z)*f,y:h.y+(end.y-h.y)*f}
      fx.stars.put(pos,.062,.062,.062,ice,2)
    }
  }
  for(const side of [-1,1]){
    const r=prismWidth*side*(1-k)
    const mark=j=>{
      const x=m.x+m.s*j+m.c*r,z=m.z-m.c*j+m.s*r
      return {x,y:y(x,z),z}
    }
    let a=mark(-span)
    for(let i=1;i<=12;i++){
      const b=mark(span*(i/6-1))
      fx.line(a,b,hot?.038:.015,hot?gold:shade,hot?2:1.13)
      a=b
    }
  }
  circle(end,.48+.56*(1-k),shade,1.9)
}

export function cutEffect(fx,e,map){
  const m=e.mark
  for(let i=-8;i<=8;i++){
    const d=prismReach*i/8,x=m.x+d*m.s,z=m.z-d*m.c
    const a={x,y:deck(map,x,z,m.y,.37)+.16,z}
    if(line(e.pos,a,map)){
      fx.ray(e.pos,a,.5*Math.abs(i)%1?rose:gold,i===0?.195:.068,.183)
      fx.ray(e.pos,a,0xfff5c4,.023,.118)
      fx.spark(a,i%2?rose:gold,3,1.65)
    }
  }
  fx.shock(point(m,.14),rose,2.16,.29)
}
