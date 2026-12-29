import * as T from 'three'
import {wear} from './wear.js'
import {primeMetal,atlas} from '../metal.js'

export const pi=Math.PI, tau=2*pi, half=pi/2
export const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=(a,b,x)=>{const f=clamp((x-a)/(b-a));return f*f*(3-2*f)}
export const swing=(a,b,c,d,x)=>smooth(a,b,x)*(1-smooth(c,d,x))
export function node(name,parent,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z)
  parent?.add(g);return g
}

// Bake coating, directional polish, light and a tile from the shared atlas into
// vertices. Each rigid component needs just one indexed draw, even on the hands.
export function coat(hex,tile=1,gloss=.32,light=0,pattern=.47){
  const c=new T.Color(hex)
  return {r:c.r,g:c.g,b:c.b,u:(tile%2)*.5+.011,v:tile<2?.511:.011,gloss,light,pattern}
}
export const lit=(hex,power=1.15)=>coat(hex,1,0,power,0)
export const m={
  chalk:coat(0xe7e4dc,3,.23,0,.87), ceramic:coat(0xd4d5d5,3,.29,0,.91),
  clay:coat(0xafa692,3,.28,0,.91), shadow:coat(0x645f55,3,.27),
  cobalt:coat(0x1a3851,1,.54), ink:coat(0x0e1a28,1,.32), steel:coat(0x344358,1,.52),
  iron:coat(0x4f6174,1,.66), silver:coat(0xa6c0ce,1,.75), black:coat(0x060d13,1,.09),
  gasket:coat(0x18191e,1,.028), leather:coat(0x282931,1,.06), gum:coat(0x413f41,1,.04),
  gold:coat(0xedaf57,2,.87,0,.61), edge:coat(0xffda8e,2,.8,0,.41), brass:coat(0xac6427,2,.72),
  bronze:coat(0x693318,2,.55), patina:coat(0xf8ffff,0,.42,0,-1),
  teal:coat(0x0d6979,1,.52), red:coat(0xab391e,3,.35), cinnabar:coat(0xe05329,3,.41),
  indigo:coat(0x383370,1,.53), iris:coat(0x835ec2,3,.4),
  sky:lit(0x4cf8ff), mint:lit(0xc1fff4), sun:lit(0xffbe45), hot:lit(0xff5312),
  violet:lit(0xbb72ff), ice:lit(0x6fc3ff), glass:coat(0x06162a,1,.93,0,.07),
  scarves:[0x066987,0x992619,0x692d8e].map(hex=>coat(hex,1,.03,0,.48)),
  lines:[0x22eeff,0xff7225,0xc380ff].map(hex=>lit(hex,1.35))
}
let shared
export function metal(){
  if(shared)return shared
  shared=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x43464b,shininess:58})
  shared.map=atlas.value
  primeMetal(t=>{shared.map=t})
  const scars=wear()
  shared.onBeforeCompile=(s,renderer,held=false)=>{
    s.uniforms.scars={value:scars}
    s.vertexShader='attribute vec3 finish; varying vec3 vFinish; varying vec4 vPlate;\n'+s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vFinish=finish;
      vPlate=vec4(position.xz+position.y*vec2(.773,-.757),position.xy+position.z*vec2(.755,.874));
    `)
    s.fragmentShader='varying vec3 vFinish; varying vec4 vPlate;uniform sampler2D scars;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 grain=texture2D(map,vMapUv).rgb;
        float gray=dot(grain,vec3(.26,.63,.11));
        float avg=vMapUv.y>.5?(vMapUv.x<.5?.11:.055):(vMapUv.x<.5?.28:.68);
        float brushed=clamp(.94*(sqrt(max(.0,gray)/avg)-1.),-.65,.96);
        vec3 dye=(grain-gray)*.35;
        vec4 dust=texture2D(scars,vPlate.xy*7.15);
        vec4 brush=texture2D(scars,vPlate.zw*5.14);
        vec2 tile=abs((fract(vMapUv*2.)-.5)*2.);
        float frame=smoothstep(.812,.972,max(tile.x,tile.y));
        float nick=dust.g+.56*brush.g;
        float exposed=smoothstep(.54,.75,.44*brush.r+.34*dust.r+.22*dust.a)*frame;
        float pits=smoothstep(.76,.954,brush.b)*.38;
        float enamel=step(vMapUv.y,.5)*step(.5,vMapUv.x);
        float textureMask=step(.02,abs(vFinish.z));
        float scratches=min(1.,nick*(.69+frame*1.7)+exposed*.96)*smoothstep(.074,.28,vFinish.x);
        float grime=textureMask*(.22*(dust.r-.5)+.26*(brush.r-.5)+.15*(brush.a-.5)+.11*(dust.b-.5)-.16*frame-pits);
        if(vFinish.z< -1.5){
          vec2 uv=(fract(vMapUv*2.)-.022)/.956;
          float hem=min(uv.x,1.-uv.x);
          float a=max(.003,fwidth(hem));
          float left=1.-smoothstep(.003,.003+a,abs(hem-.043));
          float right=1.-smoothstep(.002,.002+a,abs(hem-.087));
          float braid=abs(hem-.065)*37.+abs(fract(uv.y*16.)-.5)*2.;
          float chevron=(1.-smoothstep(.043,.21+fwidth(braid),abs(braid-.81)))*(1.-smoothstep(.012,.077,a));
          float end=1.-smoothstep(.001,.001+max(.001,fwidth(uv.y)),abs(uv.y-.916));
          float gilt=max(max(left,right),max(.75*chevron,end))*(1.-smoothstep(.018,.076,a));
          float weave=sin(uv.x*259.)*sin(uv.y*984.)*(1.-smoothstep(.0001,.006,fwidth(uv.y)));
          diffuseColor.rgb*=1.+grime+.18*weave;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.399,.088)/max(vColor.rgb,vec3(.0001)),gilt);
        }else diffuseColor.rgb*=vFinish.z<0.?grain*1.33:max(vec3(.15),1.+vFinish.z*(brushed+dye)+grime);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3(dust.b-.5,dust.a-.5,brush.a-.5)*.044*textureMask);
        if(vFinish.y<.01){
          vec3 scratchColor=mix(vec3(.34,.325,.282),vec3(.109,.079,.061),enamel);
          diffuseColor.rgb=mix(diffuseColor.rgb,scratchColor,scratches*(.094+enamel*.59+frame*.16));
          diffuseColor.rgb*=1.-.073*exposed;
        }
      `)
      .replace('#include <opaque_fragment>',held?handReflection:`
        vec3 v=normalize(vViewPosition);
        vec3 r=reflect(-v,normal);
        float polish=vFinish.x*(.91+.32*(brush.r-.5)+.08*(dust.a-.5))+.069*scratches;
        float rim=pow(1.-clamp(dot(v,normal),0.,1.),3.6);
        float horizon=smoothstep(-.08,.12,r.y);
        float streak=pow(max(.0,1.-abs(r.y-.42+r.x*.11)),19.);
        float rear=pow(max(.0,1.-abs(r.y+.72+r.x*.19)),23.);
        vec3 env=mix(vec3(.24,.09,.032),vec3(.63,.86,1.),horizon);
        vec3 shine=mix(vec3(.19),sqrt(diffuseColor.rgb),.79);
        vec3 reflection=shine*(env*.31+streak*vec3(.64,.89,1.)+rear*vec3(.8,.52,.26));
        outgoingLight-=reflectedLight.directSpecular*(1.-min(1.,.05+polish*1.9));
        outgoingLight=outgoingLight*(.93-.21*polish)+polish*reflection;
        outgoingLight+=rim*(.029+.26*polish)*vec3(.74,.89,1.);
        outgoingLight+=.042*scratches*frame*vec3(.6,.56,.45);
        outgoingLight=outgoingLight*vec3(.96,.993,1.043)+vec3(.003,.005,.008);
        if(vFinish.y>.0)outgoingLight=diffuseColor.rgb*vFinish.y;
        #include <opaque_fragment>
      `)
  }
  return shared
}

// A separate program for the view model. Allies and drops share the original
// metal, its atlas and wear texture, never these per-camera light uniforms.
export function handMetal(uniforms){
  const base=metal(),material=base.clone()
  primeMetal(t=>{material.map=t})
  material.onBeforeCompile=(s,renderer)=>{
    base.onBeforeCompile(s,renderer,true)
    Object.assign(s.uniforms,uniforms)
    s.fragmentShader=`
      uniform vec3 handSky,handFloor,handSun,handUp,handGlint;
      uniform float handFine;
    `+s.fragmentShader.replace('#include <lights_phong_fragment>',`
      #include <lights_phong_fragment>
      float polish=clamp(vFinish.x*(.95+.38*(brush.r-.5))+.085*scratches,0.,1.);
      float grip=1.-smoothstep(.065,.089,vFinish.x);
      material.specularShininess=mix(13.,94.,polish*polish);
      material.specularStrength*=mix(.045,.76,polish)+.09*grip;
      material.diffuseColor+=grip*vec3(.009,.012,.016);
      if(handFine>.005){
        // Fine stippling on rubber fades before the diamonds turn subpixel.
        vec2 cuts=vec2(vPlate.x+vPlate.y,vPlate.x-vPlate.y)*87.;
        vec2 cell=abs(fract(cuts)-.5);
        vec2 footprint=fwidth(cuts);
        float grainGrip=grip*handFine*(1.-smoothstep(.21,.53,max(footprint.x,footprint.y)));
        float cut=smoothstep(.22,.48,max(cell.x,cell.y));
        material.diffuseColor*=1.+grainGrip*(.54-.99*cut);
        normal=normalize(normal+grip*handFine*.11*vec3(brush.a-.5,dust.b-.5,brush.b-.5));
      }
    `)
  }
  return material
}

// Two broad reflected bands pivot with the horizon and narrow towards the
// polished bevels. A separate key glint follows the sun through a turn.
const handReflection=`
  vec3 v=normalize(vViewPosition);
  vec3 ray=reflect(-v,normal);
  float elevation=dot(ray,handUp);
  float side=dot(ray,cross(handSun,handUp));
  float fresnel=1.-clamp(dot(v,normal),0.,1.);
  float edge=fresnel*fresnel*fresnel;
  float sky=smoothstep(-.16,.23,elevation);
  vec3 ambient=mix(handFloor*.38,handSky,sky);
  vec3 tint=mix(vec3(.225),sqrt(max(vec3(0.),diffuseColor.rgb)),.75);
  vec3 reflection=.34*ambient;
  if(handFine>.005){
    float width=.22-.142*polish;
    float upper=1.-smoothstep(.0,width,abs(elevation-.41+.19*side));
    float lower=1.-smoothstep(.0,.72*width,abs(elevation+.63+.24*side));
    reflection+=handFine*(.93*upper*handSky+.75*lower*handFloor+
      handGlint*smoothstep(.82,.995,dot(ray,handSun))*(.32+.66*polish));
  }
  vec3 body=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
  body*=mix(1.09,.71,polish)*(1.-.16*frame*(1.-exposed));
  body+=polish*tint*reflection;
  body+=edge*(.026+.31*polish)*mix(handSky,handGlint,.28);
  body+=handGlint*(.09*scratches*frame+.044*exposed)*polish;
  vec3 spec=reflectedLight.directSpecular*mix(vec3(1.),tint,.62*polish);
  outgoingLight=body+spec/(1.+spec*.74)+totalEmissiveRadiance+vec3(.003,.004,.006);
  if(vFinish.y>.0)outgoingLight=diffuseColor.rgb*vFinish.y;
  #include <opaque_fragment>
`

const first=vec(),last=vec(),zAxis=vec(0,0,1),point=vec()
export const vertical=[-half,0,0], side=[0,half,0]
function contour(u,w,h,r,smoothness){
  if(smoothness===0)return [Math.cos(u*tau)*w/2,Math.sin(u*tau)*h/2]
  const corners=smoothness+1
  const j=Math.round(u*4*corners)
  const q=Math.floor(j/corners)%4
  const a=half*(q+(j%corners)/smoothness)
  return [(w/2-r)*(q===0||q===3?1:-1)+r*Math.cos(a),(h/2-r)*(q<2?1:-1)+r*Math.sin(a)]
}

// Geometry authoring units are metres. Profiles run along local +Z. The
// rounded corners, tapered barrels and gauntlets share the same sweep.
export class Forge{
  constructor(){
    this.xyz=[];this.uv=[];this.rgb=[];this.finish=[];this.index=[]
    this.frame=new T.Matrix4()
  }
  at(pos,rot,fn){
    const parent=this.frame
    const local=rot?.isQuaternion?new T.Matrix4().makeRotationFromQuaternion(rot):new T.Matrix4().makeRotationFromEuler(new T.Euler(...(rot||[0,0,0]),'YXZ'))
    local.setPosition(...pos)
    this.frame=new T.Matrix4().multiplyMatrices(parent,local)
    fn(this)
    this.frame=parent
  }
  vert(c,x,y,z,u,v,f=1){
    point.set(x,y,z).applyMatrix4(this.frame)
    this.xyz.push(point.x,point.y,point.z)
    this.uv.push(c.u+.478*u,c.v+.478*v)
    this.rgb.push(c.r*f,c.g*f,c.b*f)
    this.finish.push(c.gloss,c.light,c.pattern)
  }
  surface(c,n,h,fn){
    const base=this.xyz.length/3
    for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/h,[x,y,z,a=u,b=v,f=1,tint=c]=fn(u,v,i,j)
      this.vert(tint,x,y,z,a,b,f)
      const k=base+j*(n+1)+i
      if(i<n&&j<h)this.index.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1)
    }
  }
  cap(c,points,flip=false,tint=1){
    const offset=this.xyz.length/3
    for(const [x,y,z,u,v] of points)this.vert(c,x,y,z,u,v,tint)
    for(let i=2;i<points.length;i++)this.index.push(offset,offset+i-(flip?0:1),offset+i-(flip?1:0))
  }
  // [z, width, height, offsetX, offsetY, bevel radius, shade]
  profile(c,rows,round=1,caps=true,steps=16){
    const n=round===0?steps:4*(round+1)
    const shape=(u,j)=>{
      const [z,w,h,x=0,y=0,r=.16*Math.min(w,h),f=1]=rows[j]
      const [a,b]=contour(u,w,h,Math.min(w*.497,h*.497,r),round)
      return [x+a,y+b,z,a/w+.5,b/h+.5,f]
    }
    this.surface(c,n,rows.length-1,(u,v,i,j)=>{
      const [x,y,z,,,f]=shape(u,j)
      return [x,y,z,u,v,f]
    })
    if(caps)for(const j of [0,rows.length-1]){
      this.cap(c,Array.from({length:n},(_,i)=>shape(i/n,j)),!j,rows[j][6]||1)
    }
  }
  block(c,x,y,z,w,h,d,corner=.17,rot=null,round=1){
    const r=Math.min(w,h)*corner,a=Math.min(r*.52,d*.17),q=d*.5
    this.at([x,y,z],rot,()=>{
      if(corner===0){
        this.profile(c,[[-q,w,h,0,0,.000001],[q,w,h,0,0,.000001]],round)
      }else this.profile(c,[[-q,w-2*a,h-2*a,0,0,r*.69,.83],[-q+a,w,h,0,0,r,1.04],[q-a,w,h,0,0,r,1],[q,w-2*a,h-2*a,0,0,r*.69,1.12]],round)
    })
  }
  tube(c,x,y,z,r,d,n=12,rot=null,end=r){
    this.at([x,y,z],rot,()=>this.profile(c,[[-d/2,r*2,r*2],[d/2,end*2,end*2]],0,true,n))
  }
  ring(c,x,y,z,r,inner,d,n=24,rot=null){
    this.at([x,y,z],rot,()=>{
      const e=Math.min(d*.23,(r-inner)*.28),z=d*.5
      const path=[[-z,inner,.44],[-z,r-e,.88],[e-z,r,1.05],[z-e,r,1],[z,r-e,1.18],[z,inner,.9],[z-e,inner,.53],[-z,inner,.44]]
      this.surface(c,n,path.length-1,(u,v,i,j)=>{
        const [z,r,f]=path[j]
        return [Math.cos(tau*u)*r,Math.sin(tau*u)*r,z,u,v,f]
      })
    })
  }
  arc(c,x,y,z,r,inner,d,angle,span,n=16){
    const path=[[-d/2,inner,.72],[-d/2,r,.86],[d/2,r,1.24],[d/2,inner,1],[-d/2,inner,.72]]
    this.surface(c,n,4,(u,v,i,j)=>{
      const [h,radius,f]=path[j],a=angle+u*span
      return [x+radius*Math.cos(a),y+radius*Math.sin(a),z+h,u,v,f]
    })
  }
  link(c,a,b,r,end=r,n=8){
    first.set(...a);last.set(...b)
    const l=first.distanceTo(last),center=first.lerp(last,.5).toArray()
    const q=new T.Quaternion().setFromUnitVectors(zAxis,last.sub(first).normalize())
    this.tube(c,...center,r,l,n,q,end)
  }
  // Convex wing or plate cut on an arbitrary front face.
  fin(c,xy,z,d,shade=1){
    const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys)
    const w=Math.max(...xs)-x0||1,h=Math.max(...ys)-y0||1
    for(const s of [-1,1])this.cap(c,xy.map(([x,y])=>[x,y,z+s*d*.5,(x-x0)/w,(y-y0)/h]),s<0,shade)
    for(let j=0;j<xy.length;j++){
      const [x,y]=xy[j],[a,b]=xy[(j+1)%xy.length]
      this.surface(c,1,1,(u,v)=>[mix(x,a,u),mix(y,b,u),z+(v-.5)*d,u,v,shade*.75])
    }
  }
  mesh(name='',parent=null){
    const geo=new T.BufferGeometry()
    for(const [attr,data,size] of [['position',this.xyz,3],['color',this.rgb,3],['uv',this.uv,2],['finish',this.finish,3]]){
      geo.setAttribute(attr,new T.Float32BufferAttribute(data,size))
    }
    geo.setIndex(this.index)
    geo.computeVertexNormals();geo.computeBoundingSphere()
    const mesh=new T.Mesh(geo,metal())
    mesh.name=name;parent?.add(mesh)
    return mesh
  }
}
