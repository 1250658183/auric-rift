import * as T from 'three'
import {sun,shadows} from '../shared/eclipse.js'
import {weak} from '../shared/target.js'
import {dist,point} from '../shared/rules.js'

// A shadowed disc, two broken clock rings and rotating filaments. The centre
// is the point used by the server to test cover. The chest stays unobscured.
export function createSun(){
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    depthWrite:false,transparent:true,
    uniforms:{clock:{value:0},charge:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){
        v=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 v;uniform float clock,charge;
      const float pi=3.14159265;
      float stroke(float d,float r,float w){return 1.-smoothstep(w,w+max(fwidth(d),.003),abs(d-r));}
      void main(){
        float d=length(v);
        float a=atan(v.y,v.x+.00001);
        float t=clock;
        float w=.5+.5*cos(11.*a-4.*t+3.*sin(7.*a+t));
        float j=sin(53.*a+11.*d-5.*t+5.*sin(9.*a-t*1.6))*.5+.5;
        float lim=.438+.014*w+.008*j;
        float h=max(d-lim,0.);
        float ember=exp(-h*(16.-6.*w-2.*j))*(.48+.32*w+.46*j);
        float mask=smoothstep(lim-.015,lim+.01,d);
        float lace=.5+.5*cos(16.*a-3.*t);
        float loop=stroke(d,.608,.004)*smoothstep(.08,.21,lace);
        float arc=stroke(d,.738,.006)*step(.54,fract((a+t*.19)*6./pi));
        float clockhand=stroke(d,.801,.008)*step(1.-charge,(a+pi)/(2.*pi));
        float teeth=pow(.5+.5*cos(48.*a+t*.6),18.)*step(.697,d)*step(d,.788);
        float ink=.78*loop+.72*arc+1.29*clockhand+.51*teeth;
        float rim=exp(-abs(d-lim)*57.);
        float rays=pow(.5+.5*cos(12.*a-t*1.4),28.)*(1.-smoothstep(.4,.91,d));
        vec3 c=mix(vec3(.025,.006,.055),vec3(.22,.012,.028),d*d*4.);
        c+=mask*(vec3(2.35,.225,.016)*ember+.35*vec3(1.,.48,.12)*rays);
        c+=vec3(2.9,1.49,.34)*rim+vec3(1.94,.89,.18)*ink;
        float alpha=clamp(1.-mask+mask*ember*.88+rim+ink+.5*rays,0.,1.);
        gl_FragColor=vec4(c,alpha*(1.-smoothstep(.81,.99,d)));
        #include <colorspace_fragment>
      }`
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=3
  mesh.visible=false
  return mesh
}

export function corona(fx,map,boss,p,cam,time,glow,circle){
  const center=sun(boss),q=boss.progress,s=fx.sun
  const size=2.36+3.5*q+Math.sin(time*11)*.09
  s.visible=true;s.position.copy(center);s.scale.setScalar(size)
  s.quaternion.copy(cam.quaternion)
  s.material.uniforms.clock.value=time
  s.material.uniforms.charge.value=q
  const gold=0xffad32,teal=0x51ffdc
  const focus=weak(boss)
  glow(focus,2.13,gold,1.49+.66*q)
  const phase=.67+.13*Math.sin(time*6.6)
  fx.rings.put(focus,phase,phase,1,teal,1.58,cam.quaternion)
  // Columns of sparks feed the eclipse, leaving the aiming line clear.
  const floor={x:center.x,y:boss.base+.12,z:center.z}
  circle(floor,3.33+q,gold,2.1)
  for(let i=0;i<12;i++){
    const a=(time*.64+i*Math.PI/6)
    const pos=u=>{
      const r=(1-u*u)*(3.96+q+.22*Math.sin(i*5+u*6))
      const b=a+u*1.34
      return {x:center.x+Math.sin(b)*r,y:floor.y+(center.y-floor.y)*u,z:center.z+Math.cos(b)*r}
    }
    const u=(time*(.56+.17*q)+i*.471)%1
    const v=pos(u)
    fx.line(pos(Math.max(.001,u-.096)),v,.041,gold,1.48)
    glow(v,.79,gold,1.27)
  }
  // Store one set of line-tested shelter positions per cast. The caster
  // anchors both feet during the channel and cannot drift across the arena.
  if(!fx.shadeSpots||fx.shadeSpots.key!==boss.id||dist(fx.shadeSpots,center)>.03)
    fx.shadeSpots={key:boss.id,...center,spots:shadows(map,boss)}
  for(const a of fx.shadeSpots.spots){
    if(dist(p,a)>32)continue
    circle(point(a,.08),.62,teal,1.79)
    for(let j=0;j<3;j++){
      const u=(time*.82+j/3)%1
      circle(point(a,.12+u*.95),.55-.28*u,teal,1.57*(1-u))
    }
  }
}
