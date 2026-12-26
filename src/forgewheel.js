import * as T from 'three'
import {ground} from '../shared/terrain.js'
import {spinTime,bladeAngle} from '../shared/wheel.js'
import {clamp} from '../shared/rules.js'

// A narrow vertical cutting edge and a fan of embers behind it. The arc
// is tessellated on the same surface the character motor walks on. Repeat
// the geometry clipped to the bridge, keeping the underpass visible.
const steps=238,fan=6,lanes=fan+2
const vertexShader=`
  varying vec3 world;
  varying vec2 coord;
  uniform float deck;
  void main(){
    coord=uv;
    world=position;
    if(deck>0.)world.y=deck;
    bool edge=uv.y<0.;
    world.y+=edge?.08+(-uv.y-1.)*.86:.075;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const fragmentShader=`
  varying vec3 world;
  varying vec2 coord;
  uniform float deck,t,heat;
  uniform vec4 bounds;
  void main(){
    if(world.x<bounds.x||world.z<bounds.y||world.x>bounds.z||world.z>bounds.w)discard;
    float u=coord.x, v=coord.y;
    float pulse=sin(3.1*u-9.*t+.72*sin(1.1*u+4.*t));
    float flicker=.49+.26*pulse+.21*sin(5.5*u+11.*t)+.04*sin(15.*u-8.*t);
    float opacity;
    vec3 color;
    if(v<0.){
      float y=-v-1.;
      float edge=.6+.36*flicker;
      float core=1.-smoothstep(.08,.33,abs(y-.31));
      float tooth=smoothstep(.4,.86,flicker);
      color=mix(vec3(1.5,.042,.002),vec3(4.7,1.18,.15),core)+tooth*.32;
      opacity=(1.-smoothstep(edge-.2,edge+.06,y))*(.64+.36*core)*heat;
      if(heat<.99){
        color=mix(vec3(2.4,.56,.048),color,heat);
        opacity+=.42*(1.-heat)*(1.-y)*(.38+.61*step(.34,fract(u*.49-t*1.6)));
      }
    }else{
      float d=fract(u*.28-t*.75);
      float f=fract(d+v*.18);
      float sparks=(1.-smoothstep(.017,.034,abs(f-.5)))*(1.-v);
      float heatline=1.-smoothstep(.0,.16+.19*flicker,v);
      float teeth=step(.81,fract(u*.57-abs(v-.47)*.86-t*1.9));
      color=mix(vec3(.27,.005,.001),vec3(2.5,.13,.004),heatline);
      color+=vec3(2.3,.85,.07)*(sparks+.55*teeth*(1.-heat));
      opacity=(1.-smoothstep(.18+.52*flicker,1.,v))*(.84-.18*v);
    }
    float fade=1.-smoothstep(72.,125.,length(world-cameraPosition));
    gl_FragColor=vec4(color,opacity*fade*smoothstep(.1,1.25,u));
    #include <colorspace_fragment>
  }`
function sheet(geometry,deck,common,bounds){
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,
    depthWrite:false,side:T.DoubleSide,uniforms:{...common,deck:{value:deck},bounds:{value:bounds}}})
  material.forceSinglePass=true
  const result=new T.Mesh(geometry,material)
  result.frustumCulled=false
  result.renderOrder=3
  return result
}
export function createWheel(){
  const geom=new T.BufferGeometry(),indices=[],uv=[]
  const pos=new T.BufferAttribute(new Float32Array((steps+1)*2*lanes*3),3)
  pos.setUsage(T.DynamicDrawUsage)
  for(let k=0;k<2;k++)for(let j=0;j<=steps;j++)for(let i=0;i<lanes;i++){
    const n=uv.length/2
    uv.push(j,i<fan?i/(fan-1):fan-1-i)
    if(i!==fan-1&&i!==lanes-1&&j<steps)indices.push(n,n+1,n+lanes,n+1,n+lanes+1,n+lanes)
  }
  geom.setAttribute('position',pos)
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setIndex(indices)
  const uniforms={t:{value:0},heat:{value:0}}
  const group=new T.Group(),base=new T.Vector4(),upper=new T.Vector4()
  const a=sheet(geom,0,uniforms,base),b=sheet(geom,1,uniforms,upper)
  group.add(a,b);group.visible=false
  group.userData={pos,uniforms,base,upper}
  return group
}
export function drawWheel(group,h,m,time,fx,glow,circle){
  const {pos,uniforms:u,base,upper}=group.userData
  const bridge=m.bridge,elapsed=spinTime(h),heat=clamp(1+elapsed*7,0,1)
  const range=Math.hypot(m.w+Math.abs(h.x),m.d+Math.abs(h.z))+2
  group.visible=true;u.t.value=time;u.heat.value=heat
  base.set(-m.w-1,-m.d-1,m.w+1,m.d+1)
  upper.set(bridge.x-bridge.w,bridge.lo,bridge.x+bridge.w,bridge.hi)
  group.children[1].material.uniforms.deck.value=bridge.y
  const a=bladeAngle(h),turn=Math.sign(h.rate)
  const front={x:h.x,y:h.y+.21,z:h.z}
  const charge=clamp(1+elapsed/h.wait,0,1)
  for(const r of [1.6,2.6,3.45]){
    circle(front,r*(.42+.58*charge),0xff9b32,.67+heat)
  }
  let vertex=0
  for(let k=0;k<2;k++){
    const yaw=a+Math.PI*k,sn=Math.sin(yaw),cs=Math.cos(yaw)
    const distance=range*(heat+(1-heat)*(.18+.82*charge))
    for(let j=0;j<=steps;j++){
      const r=j*distance/steps
      const trail=turn*Math.min(.29,(heat*4+2)/Math.max(1,r))
      for(let i=0;i<fan;i++){
        const theta=yaw-trail*i/(fan-1)
        const x=h.x+Math.sin(theta)*r,z=h.z-Math.cos(theta)*r
        pos.setXYZ(vertex++,x,ground(m,x,z),z)
      }
      const x=h.x+sn*r,z=h.z-cs*r,y=ground(m,x,z)
      pos.setXYZ(vertex++,x,y,z);pos.setXYZ(vertex++,x,y,z)
      if(Math.abs(x)>m.w||Math.abs(z)>m.d)continue
      if(j%3===0&&heat>.01)glow({x,y:y+.37,z},2.12+.67*Math.sin(j*3.17+time*6),0xff3a0b,.51*heat)
      if(j%2===1&&j<94){
        const seed=.5+.5*Math.sin(13.82*j)
        const phase=(time*(1.03+.77*seed)+j*.706)%1
        const width=.061*(1-phase)+.021
        const start={x:x-cs*turn*phase*.86,y:y+.33+phase*(.51+seed*.87),z:z-sn*turn*phase*.86}
        if(heat>.2){
          fx.line(start,{x:start.x-.22*cs*turn,y:start.y+.08+seed*.19,z:start.z-.22*sn*turn},width,0xff8c27,2.15)
        }else{
          const end={x:x+cs*turn*.78,y:y+.17,z:z+sn*turn*.78}
          for(const side of [-1,1])fx.line({x:x+sn*side*.34,y:y+.17,z:z-cs*side*.34},end,.081,0xffbc47,1.9)
        }
      }
    }
  }
  pos.needsUpdate=true
}
