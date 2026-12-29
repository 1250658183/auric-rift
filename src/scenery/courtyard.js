import * as T from 'three'
import {shared} from './materials.js'
import {bazaarRoads,bazaarFloor} from './bazaar-materials.js'
import {borderMarks,districtRoads,realmFloor} from './realm-materials.js'

// Wind the roads around the actual landmarks. Bake distance to their centre
// into the spare alpha channel so mobile GPUs do no curve work per fragment.
function roads({w,d,index,points,trails,pass},n,bits,markings){
  const [p,a,b,c,k]=points.map(p=>[p.x,p.z])
  const paths=[
    [[[0,60],[-7,53],[-18,46],a],[[-1,61],[8,53],[20,39],[24,25],b],
      [a,[-17,34],[-3,28],[5,23],[12,16],b],[a,[-29,23],[-23,5],[-16,-9],c],
      [b,[23,1],[12,-12],[1,-19],c]],
    [[[0,66],[6,58],[18,54],a],[[0,65],[-11,57],[-20,40],[-25,24],b],
      [a,[20,34],[11,29],[-3,19],[-16,14],b],[a,[29,20],[23,6],[16,-10],c],
      [b,[-14,0],[-2,-10],[5,-21],c]],
    [[[0,72],[-7,62],[-16,50],a],[[0,72],[10,62],[21,43],[26,19],b],
      [a,[-16,40],[-1,29],[17,14],b],[a,[-25,23],[-21,8],[-24,-11],c],
      [b,[20,-12],[7,-24],[-5,-30],c]],
    [[[0,77],[6,63],[18,58],a],[[0,77],[-6,65],[-19,48],[-25,21],b],
      [a,[16,33],[0,23],[-15,16],b],[a,[28,16],[20,-5],[10,-20],c],
      [b,[-19,-7],[-10,-22],c]]
  ][index]
  const anchors=new Set([p,a,b,c,k])
  for(const route of paths)for(const node of route)if(!anchors.has(node))node[1]+=pass.half
  paths.push([[0,d],p,paths[0][0]],[k,[0,-d]])
  for(const route of pass.routes)paths.push(route.path)
  const {entry,exit,side,slice}=pass
  paths.push([c,[-11*side,entry-8],[-10*side,slice],[-7*side,exit+9],k])
  for(const route of trails)paths.push(route.path)
  const pen=9,sideField=new Int8Array(n*n)
  let tint=0
  function stroke([x,z],[u,v]){
    const dx=u-x,dz=v-z,h=1/Math.max(.0001,dx*dx+dz*dz)
    const minX=Math.max(0,Math.floor((Math.min(x,u)+w-pen)*n/(w*2)))
    const maxX=Math.min(n,Math.ceil((Math.max(x,u)+w+pen)*n/(w*2)))
    const minZ=Math.max(0,Math.floor((Math.min(z,v)+d-pen)*n/(d*2)))
    const maxZ=Math.min(n,Math.ceil((Math.max(z,v)+d+pen)*n/(d*2)))
    for(let j=minZ;j<maxZ;j++)for(let i=minX;i<maxX;i++){
      const rx=((i+.5)/n*2-1)*w-x,rz=((j+.5)/n*2-1)*d-z
      const t=Math.min(1,Math.max(0,(rx*dx+rz*dz)*h)),k=(j*n+i)*4+3
      const distance=Math.sqrt((rx-dx*t)**2+(rz-dz*t)**2)
      const ink=Math.round(255*distance/pen)
      if(ink<bits[k]){bits[k]=ink;sideField[j*n+i]=tint}
    }
  }
  const cut=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
  for(const path of paths){
    tint=path===pass.routes[0].path?1:path===pass.routes[1].path?-1:0
    let last=path[0]
    for(let i=1;i<path.length-1;i++){
      const q=path[i],a=cut(path[i-1],q,.55),b=cut(q,path[i+1],.45)
      stroke(last,a);last=a
      for(let j=1;j<=4;j++){
        const t=j*.25,next=cut(cut(a,q,t),cut(q,b,t),t)
        stroke(last,next);last=next
      }
    }
    stroke(last,path.at(-1))
  }
  // A signed metre-grid attribute preserves the route identity at forks
  // without another texture lookup or any changes to the high-resolution edge.
  for(let j=0;j<=d*2;j++)for(let i=0;i<=w*2;i++){
    const u=Math.min(n-1,Math.floor(i*n/(w*2))),v=Math.min(n-1,Math.floor(j*n/(d*2)))
    markings[j*(w*2+1)+i]=sideField[v*n+u]
  }
}
// Bake broad contact shadows, lit recesses and a fallback sun shadow into a 512² field.
// At full quality the third channel is ignored in favour of the live map.
function floorField(map,light,markings){
  const {w,d,blocks}=map
  const n=512,bits=new Uint8Array(n*n*4)
  const dx=-light.x/light.y,dz=-light.z/light.y
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=((i+.5)/n*2-1)*w,z=((j+.5)/n*2-1)*d
    const edge=Math.min(w-Math.abs(x),d-Math.abs(z))
    const k=4*(j*n+i)
    bits[k]=Math.min(255,Math.round(112+edge*122))
    bits[k+1]=0
    bits[k+2]=255
    bits[k+3]=255
  }
  for(const b of blocks){
    const minX=Math.max(0,Math.floor((b.x+Math.min(0,dx*b.h)+w-b.w-3)*n/(w*2)))
    const maxX=Math.min(n,Math.ceil((b.x+Math.max(0,dx*b.h)+w+b.w+3)*n/(w*2)))
    const minZ=Math.max(0,Math.floor((b.z+Math.min(0,dz*b.h)+d-b.d-3)*n/(d*2)))
    const maxZ=Math.min(n,Math.ceil((b.z+Math.max(0,dz*b.h)+d+b.d+3)*n/(d*2)))
    for(let j=minZ;j<maxZ;j++)for(let i=minX;i<maxX;i++){
      const x=((i+.5)/n*2-1)*w-b.x,z=((j+.5)/n*2-1)*d-b.z
      const s=Math.max(0,Math.abs(x)-b.w),t=Math.max(0,Math.abs(z)-b.d)
      const r=Math.sqrt(s*s+t*t)
      const k=4*(j*n+i)
      const ao=.33*Math.exp(-4*r)+.34*Math.exp(-1.37*r)
      bits[k]=Math.min(bits[k],(1-ao)*255)
      bits[k+1]=Math.max(bits[k+1],255*Math.exp(-r*.95)*Math.min(1,b.h/3.5))
      const u=x/dx,v=z/dz,ex=b.w/Math.abs(dx),ez=b.d/Math.abs(dz)
      if(Math.max(0,u-ex,v-ez)<Math.min(b.h,u+ex,v+ez))bits[k+2]=130
    }
  }
  roads(map,n,bits,markings)
  const texture=new T.DataTexture(bits,n,n)
  texture.minFilter=texture.magFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}
export function courtyard(root,map,{globals,light}){
  const {w,d,district,index}=map
  const markings=district?new Int8Array(map.terrain.length):new Float32Array(map.terrain.length)
  const field=floorField(map,light.position,markings)
  const deck=new T.MeshPhongMaterial({specular:0x191114,shininess:23})
  if(map.bazaar)deck.defines={BAZAAR:1}
  if(district)deck.defines={DISTRICT:index}
  deck.onBeforeCompile=s=>{
    Object.assign(s.uniforms,globals,{uMask:{value:field},uSize:{value:new T.Vector2(w,d)},
      uSites:{value:map.points.map(p=>new T.Vector2(p.x,p.z))}})
    if(map.bazaar){
      const {shop,doors,gate}=map.bazaar
      s.uniforms.uShop={value:new T.Vector4(shop.x,shop.z,shop.w,shop.d)}
      s.uniforms.uDoors={value:new T.Vector4(doors.front.x,doors.back.x,doors.side.z,doors.front.width*.5)}
      s.uniforms.uGate={value:new T.Vector2((gate[0].x+gate[1].x)*.5,gate[0].z)}
    }
    if(district){
      const center=district.center??map.points[district.site]
      s.uniforms.uDistrict={value:new T.Vector2(center.x,center.z)}
    }
    s.vertexShader=`varying vec3 worldPoint;
      #ifdef DISTRICT
      attribute vec4 courses;
      varying vec3 lanes;
      #else
      attribute float road;
      #endif
      varying float route;
      #ifdef BAZAAR
      attribute vec3 corridors;
      varying vec3 bazaar;
      #endif
    `+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      #ifdef DISTRICT
      lanes=courses.xyz*(8./255.);
      route=courses.w-1.;
      #else
      route=road;
      #endif
      #ifdef BAZAAR
      bazaar=8.*corridors;
      #endif
      worldPoint=(modelMatrix*vec4(position,1.)).xyz;
    `)
    s.fragmentShader=shared+`
      varying vec3 worldPoint;
      varying float route;
      uniform sampler2D uMask;
      uniform vec2 uSize;
      uniform vec2 uSites[5];
      #ifdef DISTRICT
      varying vec3 lanes;
      uniform vec2 uDistrict;
      #endif
      #ifdef BAZAAR
      varying vec3 bazaar;
      uniform vec4 uShop,uDoors;
      uniform vec2 uGate;
      #endif
      float band(float r,float radius,float halfWidth,float soft){
        return 1.-smoothstep(halfWidth,halfWidth+soft,abs(r-radius));
      }
      vec2 foldUV(vec2 p){
        return abs(fract(p)*2.-1.);
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=worldPoint.xz;
      vec2 e=uSize-abs(p);
      vec4 mask=texture2D(uMask,p*.5/uSize+.5);
      float soft=clamp(.6*length(fwidth(p)),.003,.22);
      vec2 site=p-uSites[0];
      for(int i=1;i<5;i++){
        vec2 q=p-uSites[i];
        if(dot(q,q)<dot(site,site))site=q;
      }
      float r=length(site);
      float a=atan(site.x,site.y);
      vec2 q=(uIndex==3.)?mat2(.7071,-.7071,.7071,.7071)*p:p;
      // Offset every second row. A random rotation prevents a repeated diagonal grain.
      vec2 pos=q*vec2(.36,.51);
      pos.x+=.5*mod(floor(pos.y),2.);
      vec2 cell=floor(pos);
      float id=noiseValue(cell);
      vec2 uv=fract(pos);
      vec2 edge=min(uv,1.-uv)*vec2(2.78,1.96);
      if(id<.5)uv=1.-uv;
      if(fract(id*2.)<.5)uv=uv.yx;
      vec3 slab=albedo(0.,uv);
      vec3 sand=albedo(3.,foldUV(.069*p+vec2(.12,.26)));
      float drift=cloudy(p*.22)+.38*cloudy(p*.61)+.37*sand.g;
      float apron=1.-smoothstep(.4,6.,min(e.x,e.y));
      float dust=smoothstep(.98,1.27,drift+apron*.57+.34*(1.-mask.r));
      if(uIndex==1.||uIndex==3.)dust*=.23;
      float relief=slab.g*.48+sand.g*.52;
      float joint=min(edge.x,edge.y)+.056*(relief-.53);
      float chip=mix(.43,1.,smoothstep(.004,.029+soft,joint));
      chip+=.14*band(joint,.05,.008,soft);
      vec3 tile=uFloor*(slab*vec3(1.07,1.35,1.69))*(.69+.39*id)*chip;
      float heat=step(1.5,uIndex)*(1.-step(2.5,uIndex));
      vec3 grit=mix(sand*vec3(1.06,.91,.78),sand*vec3(.56,.41,.55),heat);
      float radius=uIndex==3.?10.3:uIndex==1.?7.1:6.6;
      float trail=mask.a*9.;
      float width=mix(3.08,3.86,smoothstep(uSize.y-36.,uSize.y-28.,p.y));
      float worn=drift*1.45+.47*id-1.6;
      float rough=smoothstep(radius+.3,radius+3.5,r+worn)*smoothstep(width+.15,width+2.6,trail+worn);
      dust*=mix(.52,1.,smoothstep(width-.5,width+1.3,trail));
      vec3 stone=mix(tile,grit,max(dust*.82,rough*.987));
      float growth=rough*smoothstep(.52,1.11,drift+.17*apron);
      if(uIndex==0.)stone=mix(stone,grit*vec3(.93,.59,.39),growth*.47);
      if(uIndex==1.)stone=mix(stone,vec3(.089,.245,.064)*(.49+sand.g),rough*.47+growth*.51);
      if(uIndex==3.)stone=mix(stone,vec3(.11,.071,.196)*(.22+sand.g),rough*.77);
      float arcCell=fract(a*5.09296+.5)-.5;
      float radial=abs(arcCell);
      ${district?borderMarks[index]:`
      float leaf=1.-smoothstep(.28,.315+soft*.2,abs(r-radius+.58)+.91*radial);
      float split=1.-smoothstep(.025,.065+soft,abs(r-radius+.58)+.35*radial);`}
      float stripes=trail-width;
      float lane=smoothstep(radius+.1,radius+.39,r);
      float chevron=abs(fract(.61*p.y)-.5);
      float inlay=band(stripes,0.,.23,soft)*lane;
      inlay=max(inlay,band(r,radius-.52,.52,soft));
      float fillet=band(r,radius,.058,soft)+band(r,radius-1.,.04,soft)+band(r,radius-1.33,.016,soft);
      fillet+=lane*(band(abs(stripes),.23,.034,soft)+band(abs(stripes),.37,.015,soft));
      #ifdef DISTRICT
      fillet+=.92*leaf-.8*split;
      #else
      fillet+=.92*leaf+.8*split;
      #endif
      fillet+=.63*lane*(1.-smoothstep(.095,.14+soft,abs(stripes)+chevron*.62));
      float rays=1.-smoothstep(.054,.066+soft,radial*r);
      fillet+=rays*smoothstep(.43,1.5,r)*(1.-smoothstep(1.85+2.6*step(.5,fract(a*2.54648+.25)),4.68,r));
      fillet+=band(r,1.28,.071,soft)+band(r,1.5,.022,soft);
      // Sunburst waymarks inset on the approach, just inside the bronze margins.
      vec2 glyph=vec2(p.x,abs(p.y)-uSize.y+8.46);
      float stripe=abs(glyph.x)+1.31*abs(glyph.y);
      float stoneEdge=band(stripe,1.79,.048,soft)+band(stripe,2.06,.017,soft);
      float sunR=length(glyph),rays8=abs(fract(atan(glyph.y,glyph.x)*1.909859+.5)-.5);
      float point=1.-smoothstep(.047,.083+soft,sunR*rays8);
      float glyphLine=band(sunR,.44,.044,soft)+point*smoothstep(.47,.52,sunR)*(1.-smoothstep(.81,.94,sunR));
      float flanks=band(abs(glyph.x)-abs(glyph.y)*.82,2.29,.068,soft)+band(abs(glyph.x)-abs(glyph.y)*.82,2.57,.039,soft);
      flanks*=1.-smoothstep(.56,.91,abs(glyph.y));
      inlay=max(inlay,.8*(1.-smoothstep(1.78,1.84+soft,stripe)));
      fillet+=.91*(stoneEdge+glyphLine+flanks);
      float metal=clamp(fillet,0.,1.);
      float weather=clamp((1.-.83*dust)*(.79+.29*relief),0.,1.);
      vec3 mosaic=mix(stone,uTrim*vec3(.67,1.,1.)*(.42+.68*slab.g),inlay*weather);
      mosaic=mix(mosaic,uRim*(.48+.66*slab.g),metal*weather);
      vec3 thread=route>0.?vec3(.83,.32,.026):vec3(.014,.48,.39);
      float pathEdge=abs(route)*lane*band(stripes,0.,.216,soft);
      float braid=band(abs(stripes),.12,.021,soft);
      mosaic=mix(mosaic,thread*(.65+slab.g),pathEdge*(.94-.38*metal));
      mosaic+=thread*braid*pathEdge*.37;
      float shallows=0.,foam=0.,coals=0.;
      vec2 current=vec2(0.);
      if(uIndex==1.){
        // An ankle-deep sheet crosses the court between the two aqueducts.
        // Gold lips, the stone bottom, and a clear walking strip remain visible.
        float channel=min(abs(abs(p.x)-5.81),abs(p.y-10.86-7.*sin(p.x*.093))*.36);
        channel=min(channel,abs(r-8.6));
        channel=max(channel,4.14-abs(p.x));
        shallows=1.-smoothstep(1.22,1.29+soft,channel);
        float rim=band(channel,1.3,.078,soft);
        float edge=band(channel,1.47,.027,soft);
        float swirl=sin(.92*p.y+1.23*p.x+uTime);
        current=vec2(sin(3.1*p.x+1.43*p.y+swirl-uTime),sin(4.8*p.y-1.3*p.x+uTime*.74));
        float light=cloudy(p*1.3+current*.2+vec2(0.,uTime*.36));
        float caustic=1.-smoothstep(0.,.062,abs(light-.45+.033*swirl));
        foam=caustic*.21+smoothstep(.59,.85,channel-.22+light*.32)*(.05+.19*light);
        mosaic=mix(mosaic,vec3(.014,.44,.4)*(.58+.76*light)*(.89+.28*chip)+mosaic*.18,shallows*.95);
        mosaic=mix(mosaic,uRim*(.48+.83*slab.g),rim+edge);
        ${district&&index===1?realmFloor(index):''}
      }
      if(uIndex==2.){
        float grout=1.-smoothstep(.021,.077+soft,joint);
        float heatZone=1.-smoothstep(0.,1.73,min(min(e.x,e.y),abs(abs(p.x)-25.-5.*sin(.11*p.y))));
        coals=grout*(.073+.87*heatZone)*smoothstep(.38,1.06,drift)
          *(.72+.25*sin(1.2*p.x+2.41*p.y+uTime));
        mosaic*=mix(vec3(.83,.75,.81),vec3(1.35,1.,.69),smoothstep(.83,1.36,drift));
      }
      if(uIndex==3.){
        float dark=1.-smoothstep(.2,1.62,abs(r-14.2));
        mosaic=mix(mosaic,uTrim*(.33+slab.g),dark*.84);
        mosaic=mix(mosaic,uRim*(.33+.68*slab.g),band(r,14.,.061,soft));
      }
      ${map.bazaar?bazaarFloor:district&&index!==1?realmFloor(index):''}
      diffuseColor.rgb=mosaic;
    `).replace('#include <opaque_fragment>',`
      vec3 view=normalize(cameraPosition-worldPoint);
      float graze=1.-max(0.,view.y);
      float contact=mask.r*mix(mask.b,1.,uQuality);
      if(uQuality>.5){
        vec2 perturb=clamp(vec2(dFdx(relief),dFdy(relief)),vec2(-.2),vec2(.2));
        vec3 n=normalize(vec3(perturb.x,1.,perturb.y));
        vec3 lobe=reflect(-view,n);
        vec3 glint=skySample(lobe);
        float spec=pow(max(0.,dot(lobe,uSunDir)),17.);
        float fresnel=graze*graze*(uWet+.12*metal)*(1.-dust*.85);
        #ifdef BAZAAR
        // The hand-woven runner absorbs glare, glazed thresholds keep it.
        fresnel*=1.-.94*nap;
        spec*=1.-.92*nap;
        #endif
        outgoingLight+=fresnel*mix(glint,uHorizon,.24)*(.25+relief*.5);
        outgoingLight+=spec*uSunTint*(.09+metal*.25)*(1.-dust)*(.3+relief);
      }
      if(shallows>.01){
        vec3 glare=reflect(-view,normalize(vec3(current.x*.071,1.,current.y*.095)));
        float glitter=pow(max(0.,dot(glare,uSunDir)),51.);
        outgoingLight+=shallows*(foam*vec3(.54,.89,.95)+.93*uSunTint*glitter+.24*skySample(glare)*graze);
      }
      outgoingLight+=coals*vec3(1.61,.23,.016);
      outgoingLight+=thread*pathEdge*(.083+.24*braid+.12*metal);
      outgoingLight+=mask.g*uShine*(.045+.12*heat)*(.72+.28*sin(p.x+uTime*1.3));
      outgoingLight*=contact;
      #ifdef BAZAAR
      outgoingLight*=mix(vec3(1.),vec3(.64,.73,.81),shelter);
      outgoingLight*=mix(vec3(1.),vec3(1.21,1.02,.83),weight*(.56+.44*nap));
      #endif
      vec3 indirectFloor=reflectedLight.indirectDiffuse;
      float shade=1.-smoothstep(.014,.083,reflectedLight.directDiffuse.g-.39*indirectFloor.g);
      outgoingLight*=mix(vec3(1.),vec3(.74,.85,.99),shade*.91);
      #include <opaque_fragment>
    `)
  }
  const surface=new T.PlaneGeometry(2*w,2*d,2*w,2*d)
  if(district)surface.setAttribute('courses',new T.BufferAttribute(districtRoads(map,markings),4))
  else surface.setAttribute('road',new T.BufferAttribute(markings,1))
  if(map.bazaar)surface.setAttribute('corridors',new T.BufferAttribute(bazaarRoads(map),3,true))
  const position=surface.getAttribute('position')
  for(let i=0;i<position.count;i++)position.setZ(i,map.terrain[i])
  surface.computeVertexNormals()
  const stone=new T.Mesh(surface,deck)
  stone.rotation.x=-Math.PI*.5
  stone.receiveShadow=true
  stone.name='Sun court'
  root.add(stone)
  const basin=new T.Mesh(new T.PlaneGeometry(520,520),new T.ShaderMaterial({
    uniforms:globals,
    vertexShader:`varying vec3 site;
    void main(){
      site=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
    }`,
    fragmentShader:shared+`varying vec3 site;
    void main(){
      vec2 p=site.xz;
      vec3 ray=normalize(site-cameraPosition);
      vec3 below=uBeyond;
      if(uIndex==1.){
        float ax=sin(p.y*2.+p.x*1.35+uTime);
        float ripples=sin(p.x*1.82+p.y*4.6+ax-uTime*1.6);
        float foam=cloudy(p*vec2(.66,2.)+vec2(uTime*.42,-uTime*.58));
        vec3 normal=normalize(vec3(.032*ax,1.,.06*ripples+.21*(foam-.5)));
        vec3 shine=reflect(ray,normal);
        float caustic=smoothstep(.75,.94,foam+ax*.1);
        vec3 c=mix(vec3(.014,.32,.32),vec3(.032,.87,.7),foam);
        below=mix(c,skySample(shine),.12+.48*pow(1.+ray.y,3.));
        below+=vec3(.53,.84,1.)*(caustic+.74*pow(max(0.,dot(shine,uSunDir)),42.));
      }else if(uIndex==2.){
        float v=cloudy(p*.24+uTime*.071)+.34*cloudy(p*.88-uTime*.073);
        below=mix(vec3(.25,.035,.024),vec3(1.54,.24,.016),smoothstep(.51,.87,v));
        below+=vec3(1.32,.43,.08)*(1.-smoothstep(.029,.091,abs(v-.43)));
      }else{
        below+=uHaze*cloudy(p*.064-uTime*.013)*.57;
      }
      float range=length(cameraPosition-site);
      below=mix(below,uHaze,.49*smoothstep(20.,70.,range));
      below=mix(below,skySample(ray),smoothstep(34.,91.,range));
      gl_FragColor=vec4(below,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  basin.rotation.x=-Math.PI*.5
  basin.position.y=globals.uIndex.value===1?-.85:globals.uIndex.value===2?-3.4:-9
  basin.name='Valley'
  root.add(basin)
  return field
}
