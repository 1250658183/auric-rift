import * as T from 'three'
import {primeMetal} from '../metal.js'
import {stagedTexture} from '../textures.js'
import {bazaarSkin,bazaarFinish} from './bazaar-materials.js'
import {realmSkin,realmFinish} from './realm-materials.js'

// All scenes share the same three images. The 1-pixel maps are valid samplers
// while a slow connection is loading. A missing sheet preserves the shapes.
const blank=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
blank.needsUpdate=true
const files=['stone','metal','sky']
const resources=Object.fromEntries(files.map(name=>[name,{value:blank}]))
const ready={value:new T.Vector3()}
let loading
export function warmWorldAssets(){
  if(loading)return loading
  loading=Promise.all(files.map(async (key,i)=>{
    const apply=map=>{
      resources[key].value=map
      ready.value.setComponent(i,1)
    }
    const map=await (key==='metal'?primeMetal(apply):stagedTexture(key,apply))
    if(!map)console.warn('World texture unavailable:',key)
    return !!map
  }))
  return loading
}

const schemes=[
  {sun:[-.415,.433,-1],azimuth:.51,sunTint:0xffecbf,skyTint:0xfffbf6,zenith:0x35a5bf,horizon:0xffd8a0,
    fill:0x9cddff,under:0xffae80,haze:0xffdab2,density:.0078,strength:3.48,ambient:1.42,
    deck:0xe4bd8f,trim:0x216477,rim:0xfeab42,shine:0xffe1a2,wet:.09,beyond:0xba6233},
  {sun:[.61,.63,-1],azimuth:.34,sunTint:0xfff3d2,skyTint:0xb9ffff,zenith:0x1576ac,horizon:0xcaf5e0,
    fill:0xadf2ff,under:0xe4b37e,haze:0x98e5e9,density:.0088,strength:3.22,ambient:1.42,
    deck:0xc9cbb0,trim:0x107f81,rim:0xe9b964,shine:0x8cfff0,wet:.29,beyond:0x07535b},
  {sun:[.56,.29,-1],azimuth:.73,sunTint:0xffb05b,skyTint:0xff9067,zenith:0x542851,horizon:0xff956e,
    fill:0xe4afff,under:0xff7b45,haze:0xf48657,density:.0079,strength:3.7,ambient:1.46,
    deck:0xa7857b,trim:0x5a3748,rim:0xe36e35,shine:0xff8133,wet:.07,beyond:0x420e0a},
  {sun:[.017,.322,-1],azimuth:.23,sunTint:0xf1c4fa,skyTint:0x9977e6,zenith:0x180e38,horizon:0xa184cf,
    fill:0xa1b5ff,under:0xe38a94,haze:0x9d7fd8,density:.0089,strength:3.3,ambient:1.6,
    deck:0xa8949c,trim:0x3b3477,rim:0xcfa662,shine:0xff9a50,wet:.2,beyond:0x25114a}
]
const C=c=>new T.Color(c)
export function workshop(index,root,high) {
  const scheme=schemes[index]
  const sunDir=new T.Vector3(...scheme.sun).normalize()
  const time={value:0},quality={value:+high}
  const globals={
    uTime:time,uQuality:quality,uIndex:{value:index},uStone:resources.stone,uMetal:resources.metal,uSky:resources.sky,
    uReady:ready,uSunDir:{value:sunDir},uSunTint:{value:C(scheme.sunTint)},uSkyTint:{value:C(scheme.skyTint)},
    uFloor:{value:C(scheme.deck)},uRim:{value:C(scheme.rim)},uTrim:{value:C(scheme.trim)},
    uShine:{value:C(scheme.shine)},uBeyond:{value:C(scheme.beyond)},uHaze:{value:C(scheme.haze)},
    uHorizon:{value:C(scheme.horizon)},uZenith:{value:C(scheme.zenith)},
    uTurn:{value:scheme.azimuth},uWet:{value:scheme.wet}
  }
  const skin=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x21222c,shininess:21})
  // Programs must not share the cached source of a previous region.
  if(index)skin.defines={REALM:index}
  const wind=`
    vec3 transformed=position;
    float w=brush.w;
    if(w!=0.){
      float p=position.z*.7+position.x*.86+position.y*1.71-2.2*uTime;
      vec3 gust=vec3(.49*sin(p*.73),.11*cos(p*1.18),.38*sin(p*.86));
      transformed+=gust*w;
    }
  `
  const windDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
  windDepth.onBeforeCompile=shader=>{
    shader.uniforms.uTime=time
    shader.vertexShader=`attribute vec4 brush;
      uniform float uTime;
    `+shader.vertexShader.replace('#include <begin_vertex>',wind)
  }
  skin.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,globals)
    shader.vertexShader=`attribute vec4 brush;
    varying vec4 tool;
    varying vec3 stagePos;
    uniform float uTime;
    `+shader.vertexShader.replace('#include <begin_vertex>',wind+`
      tool=brush;
      stagePos=(modelMatrix*vec4(transformed,1.)).xyz;
    `)
    shader.fragmentShader=shared+(index?realmSkin(index):bazaarSkin)+`
      varying vec4 tool;
      varying vec3 stagePos;
    `+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float tile=tool.z;
        float isMetal=step(3.5,tile)*(1.-step(6.5,tile));
        vec3 sampleColor=vec3(1.);
        if(tile< -1.5){
          vec2 grove=stagePos.xz+stagePos.y*vec2(.43,.78);
          float leaves=cloudy(grove*3.7)+.57*cloudy(grove.yx*8.);
          sampleColor=mix(vec3(.42,.64,.55),vec3(1.61,1.43,.97),smoothstep(.43,1.24,leaves));
        }
        if(tile>-.5&&tile<7.5){
          vec2 ink=tool.xy;
          if(tile>3.5)ink.x=1.-abs(fract(.5*ink.x)*2.-1.);
          sampleColor=albedo(tile,ink);
          if(tile<1.5){
            // World-scale grain follows the cliff rather than a long stretched UV strip.
            vec3 N=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));
            vec2 rock=N.y>.72?stagePos.xz:(N.z>N.x?stagePos.xy:stagePos.zy);
            rock+=.054*sin(rock.yx*.97+rock*.38);
            vec2 worn=abs(fract(rock*(tile<.5?.159:.089)+vec2(.27,.41))-.5)*2.;
            sampleColor=mix(sampleColor,albedo(tile,worn),.67);
          }
        }
        if(tile>8.5&&tile<9.5||tile>11.5&&tile<13.5){
          vec3 cloth=albedo(2.,tool.xy);
          vec3 dye=tile>12.5?vec3(.017,1.89,1.58):tile>11.5?vec3(3.64,1.36,.03):vec3(.036,1.07,1.24);
          vec3 brocade=tile>11.5?vec3(2.38,2.07,1.78)*cloth:cloth;
          sampleColor=mix(cloth.rrr*dye,brocade,smoothstep(.043,.15,cloth.g));
        }
        if(${index?'tile>19.5':'tile>13.5&&tile<19.5'})
          sampleColor=${index?'realmTile':'bazaarTile'}(tile,tool.xy,stagePos,inverseTransformDirection(normalize(vNormal),viewMatrix));
        diffuseColor.rgb*=sampleColor;
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        if(uQuality>.5){
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          float height=dot(sampleColor,vec3(.27,.5,.23));
          vec3 a=cross(dy,normal),b=cross(normal,dx);
          float det=dot(dx,a);
          vec3 relief=sign(det)*(dFdx(height)*a+dFdy(height)*b);
          float chisel=(tile<1.5?.019:.009)*(1.-smoothstep(10.,34.,length(vViewPosition)));
          normal=normalize(normal-relief*chisel/max(.00001,abs(det)));
        }
      `)
      .replace('#include <opaque_fragment>',`
        vec3 viewDir=normalize(cameraPosition-stagePos);
        vec3 worldNorm=inverseTransformDirection(normal,viewMatrix);
        float fres=1.-max(0.,dot(viewDir,worldNorm));
        vec3 ray=reflect(-viewDir,worldNorm);
        float roughness=clamp(dot(sampleColor,vec3(.31,.5,.19))*.55,.15,1.);
        ${index?realmFinish(index):bazaarFinish}if(isMetal>.5){
          float line=pow(max(0.,1.-abs(ray.y-.27)),14.)+.63*pow(max(0.,1.-abs(ray.y+.16)),17.);
          float edge=pow(fres,3.);
          vec3 horizon=mix(vec3(.15,.087,.061),uSkyTint*.68,smoothstep(.03,.4,ray.y));
          outgoingLight=outgoingLight*.83+horizon*(.41+.31*roughness)*(vec3(.025)+diffuseColor.rgb)
            +(line*.59+edge*.53)*(.063+diffuseColor.rgb)*(.48+roughness);
          if(tile>5.5)outgoingLight+=uSunTint*(.063+.32*line+.33*edge)*(.46+roughness);
          outgoingLight+=uSunTint*pow(max(0.,dot(ray,uSunDir)),32.)*(.14+diffuseColor.rgb);
        }else if(tile>9.5&&tile<11.5){
          float flow=uTime*(tile<10.5?.49:.24);
          float a=fract(tool.x*11.+sin(tool.y*13.-flow*9.)*.056);
          float froth=cloudy(vec2(tool.x*9.,tool.y*2.1-flow));
          float streak=cloudy(vec2(tool.x*41.,tool.y*7.3-5.*flow));
          float shimmer=sin(16.*tool.y-flow*10.+froth*11.);
          float edge=pow(abs(tool.x-.5)*2.,4.);
          if(tile<10.5){
            outgoingLight=mix(vec3(.012,.29,.48),vec3(.17,.84,.77),froth);
            outgoingLight+=vec3(.53,.98,1.)*(.33*streak+.41*edge+.19*smoothstep(.9,1.,a));
            outgoingLight+=vec3(.43,.68,.81)*smoothstep(.67,1.,tool.y+froth*.16);
          }else{
            outgoingLight=mix(vec3(2.12,.46,.024),vec3(.74,.046,.001),edge);
            outgoingLight+=vec3(.92,.44,.017)*(streak+.21*shimmer+.24*a);
            outgoingLight*=.46+froth;
          }
        }else if(tile>7.5&&tile<8.5){
          outgoingLight=diffuseColor.rgb*(.86+.14*sin(stagePos.y*1.2-uTime*2.4));
        }else{
          // Warm rim on the edges that face the light and cool ambient contrast near the deck.
          float edge=smoothstep(.25,1.,fres)*max(0.,dot(worldNorm,uSunDir)+.08);
          outgoingLight+=edge*edge*uSunTint*.21;
          if(tile>11.5)outgoingLight+=.23*diffuseColor.rgb;
          if(tile< -1.5){
            float light=smoothstep(.37,.98,dot(-viewDir,uSunDir));
            outgoingLight+=diffuseColor.rgb*uSunTint*(.13+.47*light);
          }
          outgoingLight*=mix(vec3(.48,.53,.62),vec3(1.),smoothstep(-.15,1.37,abs(stagePos.y)));
          if(tile>-.5&&tile<1.5){
            vec2 site=stagePos.xz+stagePos.yy*vec2(.37,.84);
            float wear=cloudy(site*.91)+.42*cloudy(stagePos.yx*2.82);
            outgoingLight*=mix(vec3(.64,.58,.5),vec3(1.16,1.16,1.12),smoothstep(.21,1.18,wear));
          }
        }
        #include <opaque_fragment>
      `)
  }
  const light=new T.DirectionalLight(scheme.sunTint,scheme.strength)
  light.position.copy(sunDir)
  light.position.y=Math.max(light.position.y,index===2?.44:.5)
  light.position.normalize().multiplyScalar(63)
  light.castShadow=true
  light.shadow.mapSize.set(2048,2048)
  Object.assign(light.shadow.camera,{left:-36,right:36,bottom:-35,top:35,near:1,far:118})
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.bias=-.00018
  light.shadow.normalBias=.034
  light.shadow.radius=1.6
  const bounce=new T.DirectionalLight(index===3?0xffaf73:0xffe3bd,[.87,.68,.63,.86][index])
  bounce.position.set(14,3,8)
  root.add(light,bounce,new T.HemisphereLight(scheme.fill,scheme.under,scheme.ambient))
  const sky=makeSky(globals)
  root.add(sky)
  const fog=new T.FogExp2(scheme.haze,scheme.density)
  return {scheme,globals,skin,windDepth,time,quality,sunDir,sky,light,fog}
}

export const shared=`
uniform float uTime,uQuality,uIndex,uTurn,uWet;
uniform vec3 uFloor,uRim,uTrim,uShine,uBeyond,uHaze,uHorizon,uZenith,uSunDir,uSunTint,uSkyTint,uReady;
uniform sampler2D uStone,uMetal,uSky;
float noiseValue(vec2 p){
  vec3 r=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  r+=dot(r,r.yzx+33.33);
  return fract((r.x+r.y)*r.z);
}
float cloudy(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(noiseValue(i),noiseValue(i+vec2(1.,0.)),f.x),
             mix(noiseValue(i+vec2(0.,1.)),noiseValue(i+vec2(1.)),f.x),f.y);
}
// Tiles are numbered from the upper left in both sheets. Coordinates are local to the tile.
vec2 inside(float tile,vec2 p){
  return vec2(mod(tile,2.)*.5,tile<1.5?.5:0.)+.009+.482*vec2(p.x,1.-p.y);
}
vec3 albedo(float tile,vec2 p){
  if(tile<3.5){
    vec3 sampleMap=texture2D(uStone,inside(tile,p)).rgb;
    if(tile<.5)return mix(vec3(.82,.72,.62),sampleMap*1.37,uReady.x);
    if(tile<1.5)return mix(vec3(.75,.42,.23),sampleMap*1.46,uReady.x);
    if(tile<2.5)return mix(vec3(.73,.058,.024),sampleMap*1.32,uReady.x);
    return mix(vec3(.85,.56,.3),sampleMap*1.13,uReady.x);
  }
  vec3 sampleMap=texture2D(uMetal,inside(tile-4.,p)).rgb;
  if(tile<4.5)return mix(vec3(.035,.26,.25),sampleMap*1.72,uReady.y);
  if(tile<5.5)return mix(vec3(.106,.11,.13),sampleMap*1.34,uReady.y);
  if(tile<6.5)return mix(vec3(.87,.46,.13),sampleMap*1.34,uReady.y);
  return mix(vec3(.95,.9,.82),sampleMap*1.12,uReady.y);
}
vec3 skySample(vec3 dir){
  vec2 p=vec2(atan(dir.x,-dir.z)/3.141593+uTurn,.284+asin(clamp(dir.y,-1.,1.))*.797);
  // A slight shear and a second cloud bank prevent a reflected skyline at the
  // edges of the painted panorama. The mapping repeats every full revolution.
  float seam=min(fract(p.x),1.-fract(p.x));
  p.y+=.036*sin(3.141593*p.x)*sin(1.9+7.*p.y);
  p.x+=.004*sin(uTime*.051+p.y*7.)*smoothstep(.33,.61,p.y);
  // atan wraps at the south meridian. Subtract complete mirrored texture
  // periods from its gradient so mip selection is continuous across that edge.
  vec2 dx=dFdx(p),dy=dFdy(p);
  dx.x-=2.*round(dx.x*.5);
  dy.x-=2.*round(dy.x*.5);
  vec3 sky=textureGrad(uSky,p,dx,dy).rgb;
  if(seam<.155){
    vec2 bank=p+vec2(.44,.017*sin(18.849556*p.x));
    sky=mix(sky,textureGrad(uSky,bank,dx,dy).rgb,1.-smoothstep(.008,.155,seam));
  }
  vec3 c=mix(mix(uHorizon,uZenith,smoothstep(.06,1.,dir.y)),sky*uSkyTint,uReady.z);
  if(uIndex==2.){
    float t=dot(c,vec3(.25,.5,.25));
    c=mix(c,mix(uZenith*.65,uHorizon*1.35,t*1.46),.58);
  }else if(uIndex==3.){
    c=mix(c*.42,uZenith,smoothstep(.17,.84,dir.y)*.71);
  }
  return mix(mix(uHaze,c,smoothstep(.01,.21,p.y)),uZenith,smoothstep(.78,1.02,p.y));
}
`
function makeSky(uniforms){
  const sky=new T.Mesh(new T.SphereGeometry(148,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`varying vec3 sight;
      void main(){
        sight=position;
        vec4 clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:shared+`varying vec3 sight;
    void main(){
      vec3 d=normalize(sight);
      vec3 rgb=skySample(d);
      float a=distance(d,uSunDir);
      if(uIndex==3.){
        float beam=.5+.27*sin(23.*atan(d.x-uSunDir.x,d.y-uSunDir.y)+uTime*.35);
        rgb+=vec3(1.,.38,.09)*(.34+beam*.82)*exp(-9.*a);
        vec2 skyCell=vec2(atan(d.x,-d.z),asin(d.y))*190.;
        vec2 star=fract(skyCell)-.5;
        float seed=noiseValue(floor(skyCell));
        float lum=step(.984,seed)*(1.-smoothstep(0.,.24,length(star)));
        rgb+=lum*smoothstep(.1,.6,d.y)*(.74+.23*sin(uTime*2.+seed*930.));
      }else{
        rgb+=uSunTint*(.45*exp(-4.9*a)+1.3*exp(-19.*a)+2.1*(1.-smoothstep(.049,.052,a)));
      }
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  sky.name='Sky over the rift'
  sky.renderOrder=-4
  sky.frustumCulled=false
  return sky
}
