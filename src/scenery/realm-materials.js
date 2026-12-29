// The Masonry brush only needs five extra surface types per region. Pick
// one set at scene creation, not a chain of all fifteen on every fragment.
const glazes=`
  // 20–24 / celadon pantiles, lacquer, lime plaster, silk screen, lantern.
  if(tile<20.5){
    vec2 sheet=n.x>n.z?p.zx:p.xz;
    vec2 cell=sheet*vec2(3.43,2.62);
    vec2 at=abs(fract(cell)-.5);
    float lip=1.-smoothstep(.031,.056+aa,abs(at.x-.393));
    float joint=smoothstep(.425-aa,.49,max(at.x,at.y));
    float jade=.68+.42*noiseValue(floor(cell))+.39*albedo(4.,grain).g;
    vec3 china=mix(vec3(.009,.079,.091),vec3(.026,.228,.204),jade*.46);
    return china*jade*(1.+(.52*lip-.72*joint-.21*at.x)*fine);
  }
  if(tile<21.5){
    float timber=albedo(1.,abs(fract(uv*vec2(1.,.41))*2.-1.)).r;
    float vein=.091*sin(uv.x*73.+sin(uv.y*6.1)+timber*4.)*fine;
    return vec3(.495,.046,.022)*(.69+.48*timber+vein);
  }
  if(tile<22.5)return vec3(.878,.837,.716)*(.65+.51*albedo(0.,grain).g);
  vec2 inset=.5-abs(uv-.5);
  float edge=min(inset.x,inset.y);
  float frame=1.-smoothstep(.037,.048+aa,edge);
  float fibre=.8+.26*albedo(2.,grain).r;
  if(tile<23.5){
    float key=abs(fract((uv.x+uv.y)*6.)-.5)+abs(fract((uv.x-uv.y)*6.)-.5);
    float bloom=1.-smoothstep(.13,.21+aa,key);
    vec3 silk=mix(vec3(.93,.693,.348),vec3(.416,.12,.035),bloom*.58*fine);
    return mix(silk,vec3(.71,.345,.067),frame)*fibre;
  }
  float rib=smoothstep(.38-aa,.49,abs(fract(uv.x*12.)-.5));
  return mix(vec3(1.,.101,.017),vec3(.61,.031,.012),max(rib*fine,frame))*fibre;`

const castings=`
  // 25–29 / riveted panels, copper, live furnace, plain iron, heat vent.
  if(tile<25.5||abs(tile-28.)<.5){
    float scratch=albedo(5.,grain).r;
    vec3 iron=vec3(.073,.085,.101)*(.53+4.18*scratch);
    if(uQuality>.5){
      float scuff=albedo(1.,abs(fract(plane*vec2(.43,.61))*2.-1.)).r;
      iron*=.89+.37*scuff;
      iron+=vec3(.14,.069,.031)*fine*smoothstep(.72,1.06,scuff);
    }
    if(tile>27.5)return iron;
    vec2 at=.5-abs(fract(plane/1.23)-.5);
    float seam=min(at.x,at.y);
    float foot=length(at-.073);
    float groove=1.-smoothstep(.006,.018+aa,seam);
    float bevel=1.-smoothstep(.009,.014+aa,abs(seam-.033));
    float bolt=1.-smoothstep(.026,.038+aa,foot);
    float pit=1.-smoothstep(.042,.056+aa,foot);
    float temper=.76+.46*noiseValue(floor(plane/1.23));
    float cap=1.-smoothstep(.013,.034+aa,length(at-vec2(.069,.081)));
    return iron*temper*(1.+fine*(.63*bevel-.75*groove-.72*pit))+vec3(.32,.169,.066)*(bolt+.91*cap)*fine;
  }
  if(tile<26.5){
    float rub=albedo(6.,grain).g;
    float weld=1.-smoothstep(.005,.014+aa,abs(uv.y-.066));
    return mix(vec3(.32,.073,.021),vec3(.861,.411,.137),rub)*(1.-.4*weld*fine);
  }
  float hot=cloudy(plane*1.92+vec2(0.,-.48*uTime));
  if(uQuality>.5)hot+=.37*(albedo(1.,abs(fract(plane*.57+vec2(0.,-.107*uTime))*2.-1.)).r-.46);
  float fleck=smoothstep(.24,.85,hot);
  vec3 melt=mix(vec3(.901,.082,.009),vec3(1.14,.632,.051),fleck);
  if(tile<27.5)return melt;
  vec2 cut=abs(uv-.5);
  float rim=max(max(cut.x,cut.y),cut.x+cut.y-.301);
  return mix(melt,vec3(.283,.117,.038),smoothstep(.369,.396+aa,rim));`

const orrery=`
  // 30–34 / obsidian, azimuth dials, night glass, marble, moonstone.
  if(abs(tile-31.)<.5){
    float gold=albedo(6.,grain).g;
    float size=length(fwidth(uv));
    float tick=smoothstep(.33,.47,abs(fract(uv.x*18.)-.5))*step(.56,uv.y)*(1.-smoothstep(.012,.027,size));
    float notch=(1.-smoothstep(.012,.026+aa,abs(uv.y-.46)))*(1.-smoothstep(.031,.093,size));
    return vec3(.929,.524,.168)*(.57+.92*gold)*(1.-.68*max(notch,tick)*fine);
  }
  float speck=albedo(0.,grain).g;
  if(tile<32.5){
    vec2 sky=plane*3.7;
    vec2 tileId=floor(sky);
    float cut=noiseValue(tileId);
    float dotR=length(fract(sky)-vec2(.26+cut*.46,.21+.52*fract(cut*4.)));
    float star=step(.789,cut)*(1.-smoothstep(.02,.061+aa*3.,dotR))*fine;
    float mist=cloudy(plane*.57)*.64+.49*speck;
    vec3 slate=mix(vec3(.018,.021,.073),vec3(.119,.099,.286),mist);
    vec3 cobalt=mix(vec3(.023,.042,.321),vec3(.267,.082,.689),mist);
    return (tile<30.5?slate:cobalt)+star*vec3(.672,.656,.94);
  }
  float vein=sin(plane.x*3.+plane.y*2.74+speck*6.);
  float seam=smoothstep(.91,.993,vein)*fine;
  vec3 moon=tile<33.5?vec3(.759,.711,.656):vec3(.67,.874,1.);
  return moon*(.767+.33*speck-.193*seam);`

export function realmSkin(index){
  return `
vec3 realmTile(float tile,vec2 uv,vec3 p,vec3 normalWorld){
  vec3 n=abs(normalWorld);
  vec2 plane=n.y>.72?p.xz:(n.x>n.z?p.zy:p.xy);
  vec2 grain=abs(fract(plane*.326+vec2(.12,.29))*2.-1.);
  float aa=clamp(length(fwidth(plane))*.66,.002,.17);
  float fine=1.-smoothstep(.037,.123,aa);
  ${[null,glazes,castings,orrery][index]}
}
`
}

// Reflection and low-intensity emission share the existing world lighting.
const accents=[null,
  `if(tile>23.5)outgoingLight+=diffuseColor.rgb*vec3(1.38,2.7,1.);
   else if(tile<21.5)outgoingLight+=sheen*(tile<20.5?.82:.33);`,
  `if(abs(tile-27.)<.5||tile>28.5)outgoingLight+=diffuseColor.rgb*vec3(1.63,1.14,.68);
   else outgoingLight+=sheen*(.24+1.38*diffuseColor.rgb);`,
  `if(tile>33.5)outgoingLight+=diffuseColor.rgb*.79;
   else if(tile<32.5)outgoingLight+=sheen*(.46+diffuseColor.rgb)+.19*diffuseColor.rgb;`]
export function realmFinish(index){
  return `
        if(tile>19.5){
          float edge=fres*fres*fres;
          vec3 sheen=uZenith*(.074+.285*edge);
          if(uQuality>.5){
            float line=pow(max(0.,1.-abs(ray.y-.27)),12.);
            sheen+=uSunTint*(.17*line+.38*pow(max(0.,dot(ray,uSunDir)),34.));
          }
          ${accents[index]}
        }else `
}

// Distances in metres to the actual walkable routes. Repack the old float
// road attribute as three unsigned distances (0..8 m) and the original
// signed mountain pass mark shifted by one. Same four bytes per vertex.
const keys=[null,['gallery','canal','cross'],['high','low','loop'],['inner','outer','chord']]
export function districtRoads({w,d,index,district},marks){
  const width=2*w+1,lanes=new Uint8Array(4*marks.length).fill(255)
  for(let i=0;i<marks.length;i++)lanes[i*4+3]=marks[i]+1
  for(const [k,name] of keys[index].entries()){
    const path=district.routes[name]
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z
      const inv=1/(dx*dx+dz*dz||1)
      const left=Math.max(-w,Math.floor(Math.min(a.x,b.x)-8))
      const right=Math.min(w,Math.ceil(Math.max(a.x,b.x)+8))
      const near=Math.max(-d,Math.floor(Math.min(a.z,b.z)-8))
      const far=Math.min(d,Math.ceil(Math.max(a.z,b.z)+8))
      for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
        const u=x-a.x,v=z-a.z,t=Math.min(1,Math.max(0,(u*dx+v*dz)*inv))
        const r=Math.sqrt((u-dx*t)**2+(v-dz*t)**2)
        const j=4*((z+d)*width+x+w)+k
        lanes[j]=Math.min(lanes[j],Math.round(r*255/8))
      }
    }
  }
  return lanes
}

const shallows=`
  // A timber gallery, shallow lily channel, then a crosswalk of pale slabs.
  float walk=1.-smoothstep(1.96,2.02+soft,lanes.x);
  float pond=1.-smoothstep(2.48,2.66+soft,lanes.y+.28*(drift-.83));
  float bridge=1.-smoothstep(1.14,1.18+soft,lanes.z);
  vec2 row=local*vec2(.74,1.67);
  row.x+=step(.5,fract(row.y*.5))*.5;
  vec2 inset=.5-abs(fract(row)-.5);
  float joint=min(inset.x*1.33,inset.y*.61);
  float slabTone=.67+.25*noiseValue(floor(row))+.26*relief;
  float groove=1.-smoothstep(.006,.023+soft,joint);
  vec3 jade=mix(vec3(.112,.226,.197),vec3(.48,.589,.532),slabTone-.51);
  vec3 floorColor=mix(jade,vec3(.645,.628,.491),bridge)*slabTone*(1.-.64*groove*nearby);
  float plank=local.y*2.72;
  float nick=abs(fract(plank+.5)-.5);
  float wood=.65+.23*noiseValue(vec2(floor(plank),17.))+.35*relief;
  if(uQuality>.5)wood+=.11*sin(76.*plank+slab.g*14.+local.x*1.7)*detail;
  wood*=1.-.66*(1.-smoothstep(.012,.047+soft,nick))*nearby;
  float nails=band(lanes.x,1.51,.024,soft)*band(nick,.21,.057,soft)*detail;
  vec3 boards=mix(vec3(.343,.131,.055),vec3(.484,.236,.107),noiseValue(vec2(floor(plank),6.)))*wood;
  float stringer=band(lanes.x,1.814,.119,soft);
  boards=mix(boards,vec3(.099,.045,.018),stringer);
  floorColor=mix(floorColor,boards,walk);
  float edge=max(band(lanes.x,1.718,.023,soft),band(lanes.z,1.13,.052,soft)*(1.-walk));
  float trim=max(max(nails,edge),band(lanes.y,2.678,.052,soft)*(1.-bridge));
  floorColor=mix(floorColor,vec3(.78,.481,.123)*slabTone,trim*nearby);
  float water=pond*(1.-max(walk,bridge));
  // Small irregular lily pads hug the banks. Their flowers are opaque
  // albedo, never additive rings or separate geometry above combat warnings.
  vec2 bedUV=local*.817;
  float seed=noiseValue(floor(bedUV));
  vec2 delta=fract(bedUV)-vec2(.34+seed*.3,.32+fract(seed*6.)*.33);
  float lilyR=length(delta);
  float lily=atan(delta.y,delta.x)+seed*11.;
  float ripple=cos(7.*lily);
  float lip=.19+.14*seed+.013*ripple;
  float level=abs(inverseTransformDirection(normalize(vNormal),viewMatrix).y);
  float pad=(1.-smoothstep(lip-.017,lip+soft,lilyR))*smoothstep(.936,.982,level)
    *step(.36,seed)*smoothstep(.72,1.14,lanes.y)*(1.-smoothstep(.966,.989,cos(lily)));
  float petal=1.-smoothstep(.087,.107+soft,lilyR-.043*ripple);
  vec3 leafColor=mix(vec3(.078,.292,.023),vec3(.023,.116,.053),lilyR*2.9);
  float veins=smoothstep(.78,.99,ripple)*detail+band(lilyR,lip-.025,.008,soft)*nearby;
  leafColor+=vec3(.123,.173,.027)*veins;
  vec3 bloom=mix(vec3(.961,.243,.303),vec3(1.,.823,.613),smoothstep(.034,.122,lilyR));
  vec3 lotus=mix(leafColor,bloom,petal*step(.617,seed));
  vec3 pool=vec3(.023,.427,.389)*(.52+.94*light)+floorColor*.24;
  floorColor=mix(floorColor,mix(pool,lotus,pad),water);
  mosaic=mix(mosaic,floorColor,fade);
  metal=mix(metal,.52*trim,fade);
  shallows=mix(shallows,water*(1.-pad),fade);
  foam=mix(foam,.16*caustic+.12*smoothstep(2.06,2.65,lanes.y),fade);
  relief=mix(relief,relief*.82+.18*wood,walk*fade);`

const railbed=`
  // Oxidised high rails, slatted iron drains in the lower alley and brass
  // edging on the east bypass. The thin, recessed melt stays under the ties.
  vec2 panel=local*vec2(.67,.92);
  vec2 inset=(.5-abs(fract(panel)-.5))*vec2(1.49,1.08);
  float seam=min(inset.x,inset.y);
  float slot=(1.-smoothstep(.005,.024+soft,seam))*nearby;
  float chamfer=band(seam,.044,.014,soft)*nearby;
  float bolt=1.-smoothstep(.029,.044+soft,length(inset-.103));
  float temper=.36+.46*noiseValue(floor(panel))+.55*relief;
  float rust=0.;
  if(uQuality>.5)rust=detail*albedo(1.,foldUV(local*vec2(.41,.67))).r;
  vec3 plate=vec3(.086,.11,.137)*temper*(1.-slot*.84+.64*chamfer);
  plate+=vec3(.118,.046,.023)*rust*(.25+smoothstep(.62,.97,rust));
  float rim=band(length(inset-.103),.058,.009,soft);
  plate*=1.-.61*rim*detail;
  plate+=vec3(.372,.207,.106)*bolt*detail;
  float rail=abs(lanes.x-1.055);
  float sleepers=abs(fract(local.y*1.23)-.5);
  float tie=band(sleepers,0.,.136,soft)*step(lanes.x,1.57);
  float shaft=band(rail,0.,.206,soft);
  float brass=band(rail,0.,.103,soft);
  float tread=band(rail,.202,.024,soft);
  vec3 iron=mix(plate,vec3(.214,.097,.049)*temper,tie);
  iron=mix(iron,vec3(.023,.018,.033),shaft);
  float drain=1.-smoothstep(1.28,1.35+soft,lanes.y);
  float grate=abs(fract(local.y*4.35)-.5);
  float grille=band(grate,0.,.155,soft)*drain*nearby;
  iron=mix(iron,vec3(.021,.028,.042)*temper,grille);
  iron=mix(iron,vec3(.174,.092,.047)*temper,band(lanes.z,1.49,.24,soft));
  float margin=max(band(lanes.y,1.359,.061,soft),band(lanes.z,1.51,.059,soft));
  float trim=max(max(brass,margin),tread*nearby);
  iron=mix(iron,mix(vec3(.309,.151,.062),vec3(.799,.472,.188),relief),trim);
  float flowSlot=band(lanes.x,1.366,.035,soft)*(1.-tie);
  float melt=flowSlot+grille*band(lanes.y,.89,.119,soft);
  iron*=1.-.72*band(lanes.x,1.366,.082,soft)*nearby*(1.-tie);
  float flow=.67+.21*sin(local.y*2.3+uTime*1.45)+.12*slab.g;
  coals=mix(coals,.55*nearby*melt*flow,fade);
  mosaic=mix(mosaic,iron,fade);
  metal=mix(metal,.33+.47*trim,fade);
  relief=mix(relief,.7*relief+.31*(chamfer+brass),fade);`

const astrolabe=`
  // A stationary dial cut into the paving, with long cardinal marks and
  // shorter declination marks. No expanding rings or a pulsing glow.
  float dist=length(local),turn=atan(local.y,local.x)*.159154943;
  float step12=abs(fract(turn*12.+.5)-.5);
  float step48=abs(fract(turn*48.+.5)-.5);
  float radius=min(abs(dist-5.),abs(dist-12.));
  float dial=band(radius,0.,.513,soft);
  float longTick=band(step12*dist,0.,.147,soft)*band(radius,0.,.484,soft);
  float shortTick=band(step48*dist,0.,.247,soft)*band(radius,.313,.121,soft);
  float needle=band(step12*dist,0.,.056,soft);
  float spine=band(lanes.z,1.418,.098,soft);
  float inner=band(lanes.x,1.52,.068,soft);
  float outer=band(lanes.y,1.84,.129,soft);
  float orbit=max(inner,outer)*(1.-dial);
  vec2 glass=local*mat2(.63,.63,-.63,.63);
  float seam=max(abs(fract(glass.x)-.5),abs(fract(glass.y)-.5));
  float tone=.64+.256*noiseValue(floor(glass))+.42*relief;
  tone*=1.-.57*smoothstep(.478-soft,.498,seam)*nearby;
  vec3 azure=mix(vec3(.036,.047,.147),vec3(.134,.121,.335),smoothstep(.38,.9,drift));
  vec3 stone=mix(azure,vec3(.234,.236,.421),1.-smoothstep(1.28,1.44,lanes.z));
  stone=mix(stone,vec3(.034,.025,.063),dial);
  vec3 gold=vec3(.722,.427,.144)*tone;
  float trim=max(max(longTick,shortTick*nearby),max(band(radius,.511,.039,soft),spine));
  float spokes=needle*(1.-smoothstep(11.49,11.61,dist))*nearby;
  float key=abs(dist-8.53)+step12*dist;
  float diamond=band(key,.518,.049,soft);
  float star=1.-smoothstep(.156,.196+soft,key);
  vec2 gem=abs(fract(glass)-.5);
  float fleck=step(.816,noiseValue(floor(glass)))*(1.-smoothstep(.039,.061+soft,gem.x+gem.y+.86*min(gem.x,gem.y)));
  float etch=band(radius,.379,.014,soft)*detail;
  float rib=band(lanes.z,1.617,.021,soft)*nearby;
  float compass=band(step12*dist,.012,.191,soft)*(1.-smoothstep(.45,2.6,dist));
  vec3 floorColor=mix(stone*tone,gold,max(trim,max(diamond,spokes*.64)));
  floorColor=mix(floorColor,vec3(.511,.696,.868)*tone,max(max(star,orbit*.62),fleck*nearby));
  floorColor=mix(floorColor,vec3(.954,.714,.352)*tone,max(max(etch,rib),compass));
  mosaic=mix(mosaic,floorColor,fade);
  metal=mix(metal,.11+.62*trim,fade);`

export function realmFloor(index){
  return `
  {
    vec2 local=p-uDistrict;
    float nearest=min(lanes.x,min(lanes.y,lanes.z));
    float fade=1.-smoothstep(2.91,5.07,nearest+.41*(drift-.86));
    ${index===3?'fade=max(fade,1.-smoothstep(13.8,15.6,length(local)));':''}
    if(fade>.001){
      float nearby=1.-smoothstep(.039,.146,soft);
      float detail=1.-smoothstep(.018,.076,soft);
      ${[null,shallows,railbed,astrolabe][index]}
    }
  }`
}

// Continue the region's vocabulary around every outpost and the boss court,
// using the same angular coordinates, weathering and brass pass as the trails.
export const borderMarks=[null,
  `float blade=abs(r-radius+.52)+1.39*radial*radial+.36*radial;
   float leaf=1.-smoothstep(.326,.358+soft,blade);
   float split=(1.-smoothstep(.017,.037+soft,radial))*leaf;`,
  `float tooth=max(abs(r-radius+.58)*.79,radial+.12*abs(r-radius+.5));
   float leaf=1.-smoothstep(.232,.26+soft,tooth);
   float split=1.-smoothstep(.073,.093+soft,length(vec2(radial,r-radius+.58)));`,
  `vec2 disc=vec2(arcCell*1.68,r-radius+.54);
   float leaf=1.-smoothstep(.293,.324+soft,length(disc));
   float split=1.-smoothstep(.241,.257+soft,length(disc-vec2(.116,.068)));`]
