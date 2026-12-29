// Tile numbers 14–19 are carried by the existing Masonry brush attribute.
// All colours are linear. The enamel and brass are reflective, never emissive.
export const bazaarSkin=`
vec3 bazaarTile(float tile,vec2 uv,vec3 p,vec3 normalWorld){
  vec3 n=abs(normalWorld);
  vec2 plane=n.y>.74?p.xz:(n.x>n.z?p.zy:p.xy);
  float aa=clamp(length(fwidth(plane))*.56,.002,.15);
  vec2 grain=abs(fract(plane*.16)*2.-1.);
  if(tile<14.5){
    // Uneven sandstone courses, chipped mortar and a sunlit top arris.
    float grit=albedo(0.,grain).g;
    if(uQuality>.5)grit+=.76*(albedo(1.,abs(fract(plane*.57+vec2(.17,.33))*2.-1.)).r-.69);
    vec2 courses=plane/vec2(1.28,.61);
    courses.x+=.5*mod(floor(courses.y),2.);
    float cut=noiseValue(floor(courses));
    vec2 edge=(.5-abs(fract(courses)-.5))*vec2(1.28,.61);
    float joint=min(edge.x,edge.y)+.042*(grit-.62);
    float bevel=smoothstep(.005,.022+aa,joint);
    float glint=smoothstep(.018,.03+aa,joint)*(1.-smoothstep(.031,.046+aa,joint));
    vec3 rock=mix(vec3(.54,.287,.139),vec3(.855,.62,.373),cut);
    float patina=mix(.91,1.08,smoothstep(.32,.88,grit));
    float rim=fract(courses.y)<.5?.04:.31;
    return rock*patina*(.57+.65*grit)*mix(1.,.38+.62*bevel+rim*glint,1.-smoothstep(.05,.15,aa));
  }
  if(tile<15.5){
    // Salt-glazed ceramic lozenges with an ivory diagonal and dark grout.
    vec2 cell=plane/.48,d=abs(fract(cell)-.5);
    float score=abs(d.x+d.y-.42);
    float thread=1.-smoothstep(.016,.026+aa*2.,score);
    float glaze=.61+.56*noiseValue(floor(cell))+.35*albedo(4.,grain).g;
    float edge=smoothstep(.46-aa,.49,max(d.x,d.y));
    float boss=1.-smoothstep(.061,.089+aa,d.x+d.y);
    float heart=1.-smoothstep(.21,.43+aa,d.x+d.y);
    float lip=smoothstep(.38,.46,max(d.x,d.y));
    vec3 blue=mix(vec3(.003,.144,.211),vec3(.009,.282,.312),heart)*glaze;
    vec3 enamel=mix(blue,vec3(.81,.557,.22),max(thread*.81,boss));
    enamel+=vec3(.031,.095,.114)*lip;
    return mix(blue,mix(enamel,vec3(.012,.04,.07),edge),1.-smoothstep(.034,.14,aa));
  }
  if(tile<16.5){
    float f=uv.x*5.,s=abs(fract(f)-.5);
    float width=clamp(fwidth(f),.002,.38);
    float broad=1.-smoothstep(.32-width,.32+width,s);
    float seam=1.-smoothstep(.013,.019+width,abs(s-.396));
    float end=min(uv.y,1.-uv.y);
    float hem=1.-smoothstep(.058,.067+fwidth(uv.y),end);
    float trim=1.-smoothstep(.006,.009+fwidth(uv.y),abs(end-.04));
    vec3 dye=mix(vec3(.93,.716,.417),vec3(.815,.091,.026),broad);
    dye=mix(dye,vec3(.36,.026,.019),max(hem,seam));
    float weave=1.;
    if(uQuality>.5)weave+=.063*sin(f*206.)*(1.-smoothstep(.002,.014,width));
    return mix(dye,vec3(.92,.49,.093),trim)*(.62+.53*albedo(2.,uv).r)*weave;
  }
  if(tile<17.5){
    float rub=albedo(6.,grain).g;
    float pit=smoothstep(.74,.95,rub);
    vec3 brass=mix(vec3(.49,.211,.046),vec3(.94,.564,.158),rub)*(.81+.19*pit);
    return mix(vec3(.081,.19,.128),brass,smoothstep(.05,.26,rub));
  }
  if(tile<18.5){
    vec2 knot=uv*vec2(4.,18.);
    float fibre=cloudy(knot+vec2(0.,.81*sin(knot.x+uv.y*6.)));
    return vec3(.205,.068,.025)*(.36+.86*fibre+.48*albedo(1.,grain).r);
  }
  return vec3(.76,.86,.815)*(.87+.21*albedo(7.,grain).r);
}
`

export const bazaarFinish=`
        if(tile>13.5&&tile<19.5){
          float spec=pow(max(0.,dot(ray,uSunDir)),42.);
          float grazing=fres*fres*fres;
          vec3 sky=mix(vec3(.21,.086,.028),uZenith,smoothstep(-.28,.43,ray.y));
          if(tile>16.5&&tile<17.5){
            float stripe=pow(max(0.,1.-abs(ray.y-.14)),10.)+.46*pow(max(0.,1.-abs(ray.y+.18)),26.);
            outgoingLight=outgoingLight*.76+diffuseColor.rgb*(.24+sky*.42+stripe*.58+grazing*.26)+uSunTint*spec*.55;
          }else if(tile>18.5||(tile>14.5&&tile<15.5)){
            float rim=pow(max(0.,1.-abs(ray.y-.23)),16.);
            outgoingLight+=sky*(.048+.29*grazing)+uSunTint*(.54*spec+.091*rim);
          }else if(tile>15.5&&tile<16.5){
            outgoingLight+=diffuseColor.rgb*(.12+.21*max(0.,dot(-viewDir,uSunDir)));
          }
        }else `

// Distances to the three walkable ribbons, packed into three bytes per
// existing metre-grid vertex. Restrict the bake to the corridor bounds.
export function bazaarRoads(map){
  const {routes,doors,shop}=map.bazaar
  const size=8,columns=2*map.w+1
  const roads=new Uint8Array(map.terrain.length*3).fill(255)
  function stroke(a,b,lane){
    const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1
    const left=Math.max(-map.w,Math.floor(Math.min(a.x,b.x)-size))
    const right=Math.min(map.w,Math.ceil(Math.max(a.x,b.x)+size))
    const low=Math.max(-map.d,Math.floor(Math.min(a.z,b.z)-size))
    const high=Math.min(map.d,Math.ceil(Math.max(a.z,b.z)+size))
    for(let z=low;z<=high;z++)for(let x=left;x<=right;x++){
      const f=Math.min(1,Math.max(0,((x-a.x)*dx+(z-a.z)*dz)/l))
      const dist=Math.hypot(x-a.x-f*dx,z-a.z-f*dz)
      const j=((z+map.d)*columns+x+map.w)*3+lane
      roads[j]=Math.min(roads[j],Math.round(dist*255/size))
    }
  }
  for(const [i,path] of [routes.street,routes.shop,routes.slope].entries())
    for(let j=1;j<path.length;j++)stroke(path[j-1],path[j],i)
  const side=doors.side
  const junction=routes.street.reduce((a,b)=>Math.abs(b.z-side.z)<Math.abs(a.z-side.z)?b:a)
  stroke({x:shop.x,z:side.z},{x:junction.x,z:side.z},1)
  return roads
}

// All decoration modulates the opaque albedo below the standard world
// lighting. No late additive decal, depth shift, new texture or light.
export const bazaarFloor=`
#ifdef BAZAAR
      vec2 local=p-uShop.xy;
      vec2 inset=uShop.zw-abs(local);
      float room=min(inset.x,inset.y);
      float laneDist=min(bazaar.x,min(bazaar.y,bazaar.z));
      float paving=1.-smoothstep(3.15,5.58,laneDist+.88*(drift-.74));
      float hall=smoothstep(-.12,.12,room);
      float weight=max(paving,smoothstep(-1.35,-.35,room));
      float shelter=0.,nap=0.;
      if(weight>.001){
        float fine=1.-smoothstep(.045,.185,soft);
        float detail=1.-smoothstep(.025,.087,soft);
        // Running bond outside, diagonally laid blue and limestone tiles inside.
        vec2 cobble=mix(local*vec2(.92,1.54),
          vec2(local.x+local.y,local.y-local.x)*.83,step(0.,room));
        cobble.x+=.5*mod(floor(cobble.y),2.)*step(room,0.);
        vec2 edge=(.5-abs(fract(cobble)-.5))*vec2(1.06,.65);
        float cell=noiseValue(floor(cobble));
        float gritDetail=0.;
        if(uQuality>.5)gritDetail=detail*(albedo(1.,foldUV(local*.53+vec2(.37,.13))).r-.69);
        float gap=min(edge.x,edge.y)+.036*(relief-.48)+.031*gritDetail;
        float wear=smoothstep(.63,1.13,drift*.61+relief*.6+cell*.14);
        float walk=1.-smoothstep(.22,1.35,laneDist+.32*(drift-.7));
        float lip=band(gap,.032,.009,soft);
        float joint=1.-smoothstep(.005,.019+soft,gap);
        float cut=1.+fine*(lip*.21-joint*.61)*(1.-.34*walk);
        vec3 blue=vec3(.009,.145,.187),gold=vec3(.706,.398,.113),ivory=vec3(.77,.59,.354);
        vec3 pavingStone=mix(vec3(.432,.194,.083),ivory,.16+.74*cell);
        pavingStone=mix(pavingStone,ivory,walk*.29);
        float dotTile=step(.5,mod(floor(cobble.x)+floor(cobble.y),2.));
        vec3 check=mix(vec3(.131,.294,.285),vec3(.59,.472,.29),dotTile);
        vec3 court=mix(pavingStone,check,hall)*(.59+.67*relief+.38*gritDetail)*cut;
        // The street has twin brass rails. The climb is marked with pairs
        // of short turquoise inserts at a walking pace, not attack arrows.
        float street=abs(bazaar.x-2.21),slope=abs(bazaar.z-1.66);
        float ticks=abs(fract((p.y+.17)*.77)-.5);
        float blueEdge=band(street,0.,.172,soft);
        float goldEdge=band(street,.164,.029,soft)+.83*band(street,.285,.018,soft);
        float stair=band(slope,0.,.22,soft)*(1.-smoothstep(.27,.33,ticks));
        float climb=band(slope,.222,.041,soft)*(1.-smoothstep(.29,.36,ticks));
        // Twin peacock-blue courses lead up to the three thresholds.
        float border=abs(bazaar.y-1.55);
        float shopLine=band(border,0.,.186,soft);
        float stud=abs(fract(.96*(local.x+local.y))-.5)+border;
        float rivets=1.-smoothstep(.058,.082+soft,stud);
        float enamel=max(shopLine,max(blueEdge,stair));
        float brass=max(max(goldEdge,climb),max(rivets,band(border,.173,.028,soft)));
        vec2 gate=p-uGate;
        // Gate lintel echoed in a row of linked kites under the arch.
        float row=band(gate.y,0.,.55,soft)*(1.-smoothstep(3.32,3.42,abs(gate.x)));
        float key=abs(fract(gate.x+.5)-.5)+abs(gate.y);
        enamel=max(enamel,row);
        brass=max(brass,row*max(band(key,.38,.037,soft),band(abs(gate.y),.49,.04,soft)));
        // An inset runner follows the route into the open-air shop and out
        // the side door. Ochre diamonds, seams and a worn pale central nap.
        float pile=bazaar.y;
        float rug=smoothstep(-.92,-.16,room)*(1.-smoothstep(1.37,1.43+soft,pile));
        vec2 stitch=abs(fract(local*1.21+.5)-.5);
        float knot=stitch.x+stitch.y;
        float repeatKey=band(knot,.38,.026,soft)*fine;
        float petal=band(knot,.26,.016,soft)*detail;
        float star=1.-smoothstep(.063,.096+soft,knot-.46*abs(stitch.x-stitch.y));
        float selvage=band(pile,1.235,.107,soft);
        float hem=band(pile,1.36,.025,soft)+band(pile,1.106,.023,soft);
        vec3 wool=mix(vec3(.333,.024,.017),vec3(.594,.068,.032),walk);
        wool=mix(wool,vec3(.132,.013,.022),.56*(1.-smoothstep(.21,.26+soft,knot)));
        wool=mix(wool,gold,.41*petal+.77*star*fine);
        wool=mix(wool,blue,selvage);
        wool=mix(wool,ivory,.44*repeatKey+hem*.74);
        court=mix(court,wool*(.69+.46*relief+.5*gritDetail),rug);
        // All three actual jambs have the same glazed threshold. Its line
        // breaks at the wall, and the shade softens towards the centre.
        vec2 jamb=vec2(abs(p.x-(local.y>0.?uDoors.x:uDoors.y)),abs(inset.y));
        vec2 side=vec2(abs(p.y-uDoors.z),abs(local.x-uShop.z));
        vec2 door=jamb.y<side.y?jamb:side;
        float passage=1.-smoothstep(uDoors.w-.12,uDoors.w,door.x);
        float sill=passage*band(door.y,0.,.393,soft);
        enamel=max(sill,enamel*(1.-max(hall,rug)));
        brass=max(passage*band(door.y,.335,.037,soft),brass*(1.-max(hall,rug)));
        float glaze=clamp((1.-.23*wear)*(.89+.15*cell),0.,1.);
        court=mix(court,blue*(.78+.38*relief),enamel*glaze);
        court=mix(court,gold*(.74+.34*relief),clamp(brass,0.,1.)*glaze*fine);
        float swept=(1.-hall)*(1.-walk)*.26*wear*(1.-enamel);
        nap=rug*(1.-sill);
        mosaic=mix(mosaic,mix(court,grit,swept),weight);
        metal=mix(metal,clamp(brass,0.,1.)*.36,weight);
        relief=mix(relief,relief*.86+.14*cut,weight);
        shelter=hall*(1.-smoothstep(.4,2.47,room))*(1.-.81*passage);
      }
#endif
`
