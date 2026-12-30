import {SIDEARM} from '../../shared/weapons.js'
import {detailRigs} from '../detail-rigs.js'
import {mounts,ammunition,pin} from './detail.js'
import {articulateChronicle} from './chronicles.js'
import * as T from 'three'
import {m,Forge,lit,pi,tau,half,side,vertical,node,clamp,smooth,swing} from './forge.js'
import {visuals,buildVariant} from './variants.js'

export {visuals} from './variants.js'

// Dimensions are local to the bore. The sight line is +Y above the weapon's origin.
export const tracks=visuals.slice(0,3)
const {chalk,ceramic,clay,cobalt,ink,steel,iron,silver,black,gasket,leather,gold,edge,brass,bronze,teal,red,cinnabar,indigo,iris,sky,mint,sun,hot,violet,ice}=m
const white=lit(0xe9ffff,1.26)
const colors=[sky,sun,ice], trim=[teal,cinnabar,indigo]
const brightCell=[lit(0x008489,.75),lit(0x9c3415,.7),lit(0x4a3daa,.69)]
const sides=[-1,1]
function bolt(b,x,y,z,r=.006,rot=side){
  b.at([x,y,z],rot,()=>{
    b.tube(black,0,0,0,r*1.17,.002,8)
    b.ring(silver,0,0,0,r,r*.48,.0034,6)
  })
}
export function feather(b,x,y,z,size=.04,rot=[0,0,0],tone=gold){
  b.at([x,y,z],rot,()=>{
    const s=size
    for(const sign of sides){
      for(let i=0;i<3;i++){
        const h=(.26-i*.24)*s,h2=h+(.27-i*.05)*s,w=(1-i*.17)*sign*s
        b.fin(tone,[[.19*s*sign,h-.1*s],[.19*s*sign,h+.04*s],[w,h2],[w*.72,h2-.16*s]],0,.0017)
      }
    }
    b.fin(tone,[[0,-.55*s],[-.146*s,.022*s],[0,.46*s],[.146*s,.022*s]],0,.002)
  })
}
function mark(b,x,y,z,r,c,rot=[0,-half,0]){
  b.at([x,y,z],rot,()=>{
    b.tube(black,0,0,0,r,.004,16)
    b.ring(brass,0,0,.002,r*1.07,r*.79,.006,16)
    b.ring(edge,0,0,.005,r,r*.945,.0016,16)
    b.tube(c,0,0,.005,r*.58,.003,8)
    b.tube(ink,0,0,.007,r*.36,.002,6)
    b.tube(c,0,0,.008,r*.19,.002,6)
  })
}
function sunMedallion(b,x,y,z,r,c=gold,rot=side){
  b.at([x,y,z],rot,()=>{
    b.tube(bronze,0,0,0,r*.574,.003,18)
    b.tube(c,0,0,.0019,r*.497,.002,20)
    b.tube(edge,0,0,.0032,r*.411,.001,16)
    for(let j=0;j<16;j++){
      const a=j*pi/8,theta=.038+j%2*.015,span=r*(j%2?.814:1)
      b.fin(c,[[r*.54*Math.cos(a-theta),r*.54*Math.sin(a-theta)],[r*.54*Math.cos(a+theta),r*.54*Math.sin(a+theta)],[span*Math.cos(a),span*Math.sin(a)]],0,.0018)
    }
  })
}
function embossed(b,i){
  // Inset plate on the camera-facing side. Two wings and engraved datum lines
  // sit above the ceramic, separated with a narrow occlusion groove.
  b.at([-.087,.001,-.05],[0,-half,0],()=>{
    b.fin(bronze,[[-.068,-.036],[.043,-.036],[.075,.031],[-.057,.031]],0,.003)
    b.fin(i===1?red:ceramic,[[-.063,-.033],[.041,-.033],[.071,.029],[-.055,.029]],.002,.0018)
    sunMedallion(b,.001,-.004,.0038,.027,brass,null)
    for(let j=0;j<3;j++){
      const y=.019-j*.007
      b.fin(brass,[[-.051+j*.007,y],[-.049+j*.007,y+.002],[-.018,-.003-j*.003],[-.021,-.004-j*.003]],.004,.0016)
      b.fin(gold,[[.049-j*.009,y],[.052-j*.009,y+.002],[.018,-.003-j*.003],[.021,-.004-j*.003]],.004,.0016)
    }
    bolt(b,-.051,-.021,.004,.004,null)
    bolt(b,.046,-.006,.004,.0036,null)
  })
  b.block(steel,-.074,.057,-.124,.017,.015,.173,.29)
  b.block(gold,-.077,.064,-.125,.014,.005,.17,.26)
  for(let j=0;j<3;j++)b.block(ink,-.078,.066,-.065-j*.014,.012,.004,.007,.17,[0,.26,0])
  b.block(black,0,.06,-.371,.077,.021,.086,.23)
  b.block(gold,0,.073,-.37,.074,.012,.069,.21)
  b.block(ink,0,.078,-.37,.061,.009,.057,.22)
  feather(b,0,.084,-.367,.029,[-half,0,0])
}

// Self-lit collimator, mounted in the actual sight. The background seen
// through the clear part is the live world rendered by the player's camera.
const pupils=new Map()
function collimator(i,parent,spec=tracks[i]){
  if(!pupils.has(spec.iris))pupils.set(spec.iris,new T.CircleGeometry(spec.iris,64))
  const lens=new T.Mesh(pupils.get(spec.iris),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{focus:{value:0},tension:{value:0},projection:{value:spec.id===6||spec.id===9||spec.id>=11?1:0},hue:{value:new T.Color(spec.tint??(spec.id===11?0xbbff52:spec.id===9?0x8ef0b2:[0x32faff,0xffb03c,0x7cffff][i]))},dial:{value:i}},
    vertexShader:`varying vec2 local;
      void main(){local=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 local;
      uniform float focus,dial,tension,projection;
      uniform vec3 hue;
      float line(float x,float r){float aa=max(.003,fwidth(x)*.56);return 1.-smoothstep(r-aa,r+aa,abs(x));}
      void main(){
        vec2 p=abs(local);
        float r=length(local);
        float rim=smoothstep(.53,1.,r);
        float dots=line(r,dial>1.5?.012:.021);
        float glint=exp(-14.*abs(local.y-local.x*.66-.54));
        float sky=pow(smoothstep(-.73,.76,local.y),1.73);
        float glimmer=exp(-9.*distance(local,vec2(-.53,.53)));
        float strand=pow(max(0.,1.-abs(r-.843)),19.)*max(.0,-local.y);
        vec3 dye=vec3(.002,.021,.051)+hue*(.195*glint+.013*rim+.061*sky+strand*.22)+vec3(1.23)*glimmer;
        float opacity=(.836+rim*.14+.027*glint+.037*glimmer)*(1.-focus*.987);
        opacity+=focus*.19*pow(r,7.);
        float crosshair=.0,mark=.0;
        if(dial<.5){
          mark=line(r-.143,.006)*step(.065,p.x);
          mark+=line(p.x,.005)*step(.21,-local.y)*step(-local.y,.29);
          mark+=line(p.y,.005)*step(.21,p.x)*step(p.x,.29);
        }else if(dial<1.5){
          mark=line(r-.249,.009)*smoothstep(.0,.22,.3-p.x)*step(local.y,.13);
          mark+=line(p.y,.012)*step(.32,p.x)*step(p.x,.46);
          opacity=.0;
        }else{
          crosshair=max(line(p.x,.0034),line(p.y,.0034))*step(.091,r);
          float tick=line(mod(r+.042,.084)-.042,.005)*step(.125,r)*step(r,.52);
          crosshair+=tick*step(min(p.x,p.y),.028);
          mark=line(r-.061,.0035)*step(.032,p.x);
          mark+=line(p.y,.004)*step(.033,p.x)*step(p.x,.085);
          mark+=line(p.x,.004)*step(.033,p.y)*step(p.y,.085);
        }
        if(tension>.0){
          float aperture=.51-.35*tension;
          float jaws=line(r-aperture,.011)*smoothstep(.41,.52,cos(atan(local.y,local.x)*4.+.79));
          mark+=jaws+line(r-.76,.016)*step(atan(local.x,local.y),6.2831853*tension-3.14159265);
        }
        opacity*=1.-projection;
        float reticle=clamp(dots+mark,0.,1.)*smoothstep(.32,.97,focus);
        float halo=max(line(r,dial>1.5?.019:.032),smoothstep(.067,.41,mark)*.5)*focus;
        dye=mix(dye,vec3(.001,.003,.006),halo);
        opacity=max(opacity,halo);
        dye=mix(dye,vec3(.001,.006,.016),min(1.,crosshair)*focus);
        dye=mix(dye,hue*(1.+dots),reticle);
        opacity=max(opacity,max(reticle,min(.88,crosshair)*focus));
        gl_FragColor=vec4(dye,opacity);
        #include <colorspace_fragment>
      }`
  }))
  lens.position.set(0,spec.sight,spec.glass);lens.name='collimator';lens.renderOrder=4
  parent.add(lens)
  // The rail scope relays the full field of its front element to the eye box.
  // Keep the world colour, while covering the tube's inner walls with depth.
  let iris
  if(i===2&&spec.id<12){
    iris=new T.Mesh(lens.geometry,new T.MeshBasicMaterial({colorWrite:false}))
    iris.position.copy(lens.position);iris.position.z-=.001
    iris.renderOrder=-6;iris.name='exit pupil';parent.add(iris)
  }
  return (a,wind=0)=>{
    lens.material.uniforms.focus.value=a
    lens.material.uniforms.tension.value=spec.id===3||spec.id===14?wind:0
    if(iris){iris.visible=a>.66;iris.scale.setScalar(.986*smooth(.66,.94,a))}
  }
}
function base(b,i){
  const tint=trim[i],light=colors[i]
  // Hollow shoulder frame, wrapped grip, trigger and magazine well.
  b.profile(cobalt,[[.021,.117,.115,0,-.008],[.097,.117,.126,0,-.009],[.132,.097,.112,0,-.014],[.286,.108,.116,0,-.041]],2)
  b.block(gasket,0,-.043,.296,.115,.135,.031,.24)
  b.block(steel,0,-.121,.007,.067,.172,.081,.23,[-.2,0,0])
  for(let j=0;j<5;j++)b.block(leather,0,-.079-j*.023,.007+j*.004,.075,.018,.09,.24,[-.19,0,0])
  b.block(gold,0,-.198,.021,.075,.014,.09,.14)
  b.link(gasket,[0,-.11,-.016],[0,-.108,-.119],.009,.009)
  b.link(ink,[0,-.108,-.119],[0,-.047,-.143],.009,.012)
  b.link(brass,[0,-.048,-.075],[0,-.089,-.052],.009,.006)
  b.block(black,0,-.053,tracks[i].mag,.117,.065,.123,.12)
  b.profile(ink,[[-.384,.108,.082,0,.002],[-.32,.137,.11],[-.265,.134,.132,0,.002],[.062,.135,.133,0,-.001],[.081,.119,.12,0,-.006]],2)
  b.block(black,0,.067,-.128,.077,.017,.412,.14)
  // Down each side a narrow separation follows the ceramic seam.
  for(const s of sides){
    b.block(brass,s*.056,.045,-.104,.017,.011,.378,.11)
    b.block(tint,s*.057,-.051,-.097,.016,.015,.342,.19)
    b.block(steel,s*.049,.058,-.118,.019,.009,.382,.15)
    for(let j=0;j<11;j++){
      const z=.059-j*.032
      b.block(j===6?gold:iron,s*.043,.066,z,.016,.01,.014,.09)
    }
    b.block(steel,s*.059,-.009,.159,.008,.069,.14,.21,[-.18,0,0])
    b.block(light,s*.064,-.009,.155,.003,.006,.112,.12,[-.18,0,0])
    b.block(tint,s*.061,.011,.151,.01,.011,.123,.21,[-.18,0,0])
  }
  for(const z of [.078,-.303]){
    b.block(bronze,0,-.005,z,.145,.137,.019,.21)
    b.block(gold,0,-.005,z-.008,.147,.139,.007,.21)
  }
}
function sunReceiver(b,i){
  const light=colors[i],tint=trim[i]
  // Asymmetric side cheeks. The negative-X side faces the camera.
  for(const s of sides){
    b.block(black,s*.068,-.001,-.111,.017,.094,.326,.23)
    b.block(brass,s*.075,.003,-.06,.006,.075,.216,.12)
    b.block(tint,s*.078,.002,-.062,.009,.069,.21,.13)
    b.at([s*.081,-.002,-.077],[0,s*half,0],()=>{
      b.fin(i===0?ceramic:i===1?red:chalk,[[-.118,-.021],[-.104,-.042],[.064,-.042],[.095,-.022],[.115,.034],[-.104,.034]],0,.009)
      b.fin(i===2?indigo:cobalt,[[-.113,-.018],[-.093,-.037],[-.045,-.037],[-.071,.021],[-.103,.021]],.005,.002)
      for(let j=0;j<3;j++){
        const w=j*.008-.093
        b.fin(j===2?light:gold,[[w,-.025],[w-.013,.005],[w-.008,.005],[w+.006,-.025]],.007,.0015)
      }
      if(s>0)feather(b,.016,-.002,.006,.049,[0,0,0],i===0?brass:edge)
      for(const x of [-.092,.079])bolt(b,x,.024,.006,.004,null)
    })
    b.block(black,s*.08,-.001,-.234,.021,.068,.092,.18)
    b.block(i===0?ceramic:steel,s*.071,-.047,-.114,.014,.015,.321,.23)
    b.block(gold,s*.071,.037,-.081,.013,.005,.281,.2)
    b.block(black,s*.068,.046,-.086,.01,.012,.273,.1)
    b.block(light,s*.072,.045,-.094,.006,.004,.18,.1)
  }
  if(i===1)mark(b,-.09,-.001,-.235,.033,light)
  bolt(b,.095,-.001,-.235,.018)
  embossed(b,i)
}
function hawk(b){
  // Cast nacelle and articulated pair of sun fins ahead of the chamber.
  b.profile(steel,[[-.759,.099,.108,0,.007],[-.643,.125,.128,0,.008],[-.403,.128,.138,0,.009],[-.305,.127,.115]],2)
  for(const s of sides){
    b.at([s*.056,0,-.508],[0,0,s*-.075],()=>{
      b.profile(ceramic,[[-.174,.023,.068,0,.027],[-.143,.043,.093,0,.023],[-.092,.046,.093,0,.023],[.097,.045,.093,0,.022],[.14,.037,.073,0,.031],[.15,.027,.04,0,.029]],2)
      b.block(gold,0,.066,-.013,.029,.009,.268,.32)
      b.block(ink,0,.071,-.01,.021,.006,.203,.26)
      for(let j=0;j<5;j++)b.block(j===4?teal:ink,s*.021,.029,-.098+j*.031,.006,.036,.01,.11,[-.42,0,0])
      for(let j=0;j<4;j++)b.block(j===2?mint:sky,0,.074,-.084+j*.047,.011,.004,.036,.24)
      b.block(black,s*.021,.001,-.02,.007,.009,.191,.1)
    })
    b.block(gold,s*.043,.059,-.686,.012,.013,.114,.21,[-.16,0,0])
    b.tube(teal,s*.032,.057,-.417,.012,.161,12)
    b.tube(sky,s*.032,.068,-.417,.008,.148,12)
    for(let j=0;j<4;j++)b.ring(brass,s*.032,.062,-.361-j*.038,.016,.009,.009,10)
  }
  b.block(ink,0,.063,-.525,.051,.019,.348,.2)
  b.block(brass,0,.072,-.513,.019,.005,.279,.41)
  b.block(mint,0,.075,-.515,.008,.004,.24,.3)
  b.block(black,0,-.061,-.49,.095,.038,.291,.28)
  for(let j=0;j<7;j++)b.block(steel,0,-.067,-.407-j*.024,.104,.04,.014,.25)
  b.profile(chalk,[[-.318,.114,.025,0,.057],[-.291,.152,.035,0,.055],[-.243,.157,.033,0,.055],[-.199,.149,.026,0,.049]],2)
  b.profile(chalk,[[-.019,.111,.019,0,.057],[.022,.143,.031,0,.057],[.102,.148,.04,0,.048],[.167,.079,.025,0,.031]],2)
  b.block(gold,0,.066,.086,.012,.007,.125,.17,[.179,0,0])
}
function kiln(b){
  // Four visible power cells in a chestnut-red, brass-capped heat jacket.
  b.profile(ink,[[-.66,.171,.095],[-.56,.182,.111],[-.31,.175,.118]],2)
  for(const s of sides){
    b.block(bronze,s*.082,.021,-.515,.035,.059,.302,.17)
    b.block(red,s*.063,.041,-.488,.066,.049,.29,.26)
    b.block(chalk,s*.062,.063,-.534,.062,.017,.128,.22)
    b.block(ink,s*.056,.071,-.533,.045,.009,.101,.18)
    for(let j=0;j<4;j++)b.block(j===0?hot:sun,s*.056,.075,-.567+j*.024,.035,.006,.006,.12)
    b.block(brass,s*.083,.055,-.365,.017,.029,.091,.21,[-.17,0,0])
    for(let j=0;j<3;j++)b.block(black,s*.064,.066,-.434+j*.033,.04,.01,.014,.19,[0,.19*s,0])
  }
  b.block(black,0,.062,-.494,.065,.028,.338,.24)
  b.block(brass,0,.077,-.492,.033,.009,.296,.18)
  b.block(hot,0,.082,-.502,.014,.003,.22,.29)
  for(let j=0;j<8;j++)b.block(steel,0,.068,-.298+.039*j,.101,.022,.019,.18)
  b.block(cinnabar,0,.045,.088,.143,.046,.109,.28,[.18,0,0])
  b.block(ink,0,.064,.088,.113,.019,.113,.19,[.18,0,0])
  for(const s of sides)b.block(gold,s*.052,.073,.088,.009,.011,.115,.23,[.18,0,0])
  if(detailRigs)return // Live seven-shell carrier in armory/detail.js
  b.block(gasket,-.083,.032,-.102,.038,.091,.281,.28)
  b.block(bronze,-.091,.038,-.105,.042,.073,.251,.17)
  for(let j=0;j<4;j++){
    b.at([-.112,.053,-.197+j*.063],[.35,-1.06,-.21],()=>{
      b.tube(red,0,0,0,.028,.082,14)
      b.tube(cinnabar,0,0,.021,.0285,.018,14)
      b.tube(brass,0,0,.038,.029,.024,16)
      b.tube(edge,0,0,.049,.031,.005,18)
      b.tube(ink,0,0,.052,.023,.003,14)
      b.tube(hot,0,0,.054,.018,.001,14)
      b.tube(gold,0,0,.055,.012,.002,10)
      b.tube(black,0,0,.057,.005,.002,6)
      b.tube(ink,0,0,.006,.03,.01,14)
    })
  }
}
function spear(b){
  b.profile(indigo,[[-.547,.094,.104],[-.416,.131,.127],[-.298,.124,.109]],1)
  b.block(ink,0,-.048,-.535,.105,.043,.324,.25)
  b.block(steel,0,-.045,-.74,.077,.047,.321,.27)
  for(const s of sides){
    b.profile(ink,[[-.948,.03,.024,s*.039,.015],[-.843,.052,.067,s*.046,.017],[-.562,.053,.072,s*.046,.021],[-.439,.04,.079,s*.046,.016]],1)
    b.profile(ceramic,[[-.944,.02,.024,s*.044,.032],[-.862,.052,.034,s*.052,.043],[-.816,.055,.034,s*.052,.043],[-.638,.054,.037,s*.052,.046],[-.581,.047,.033,s*.054,.041]],1)
    b.block(iris,s*.051,.062,-.734,.025,.009,.184,.16)
    b.block(ice,s*.051,.068,-.751,.008,.005,.172,.16)
    b.block(gold,s*.029,.041,-.726,.008,.011,.379,.29)
    b.block(black,s*.041,.059,-.466,.068,.029,.239,.21)
    for(let j=0;j<5;j++){
      const z=-.577+j*.051
      b.block(indigo,s*.061,.042,z,.069,.067,.026,.17,[.23,-s*.28,-s*.27])
      b.block(gold,s*.065,.073,z,.066,.009,.012,.22,[.23,-s*.28,-s*.27])
      b.block(ice,s*.052,.071,z+.022,.044,.01,.011,.19)
      b.block(violet,s*.082,.061,z-.01,.008,.019,.027,.14)
    }
    b.block(brass,s*.057,.066,-.091,.012,.021,.383,.31)
    b.block(indigo,s*.048,.048,.107,.062,.054,.156,.17,[.23,0,0])
    b.block(chalk,s*.047,.069,.108,.063,.023,.147,.33,[.23,0,0])
    b.block(gold,s*.04,.081,.108,.009,.007,.147,.29,[.23,0,0])
  }
  b.block(indigo,0,.002,-.729,.041,.071,.429,.18)
  b.block(ice,0,.039,-.749,.017,.01,.38,.16)
  b.block(white,0,.044,-.755,.005,.004,.36,.12)
}
function muzzle(b,i){
  const z=tracks[i].muzzle
  if(i===1){
    for(const s of sides){
      b.tube(steel,s*.055,.002,z+.159,.053,.301,18)
      for(const k of [0,.067,.132]){
        b.ring(k===.067?cinnabar:brass,s*.055,.002,z+.019+k,.061,.043,.025,18)
        b.ring(k===.067?hot:edge,s*.055,.002,z+.03+k,.062,.041,.005,18)
      }
      b.tube(black,s*.055,.002,z+.003,.043,.006,16)
    }
    b.block(ink,0,.045,z+.142,.065,.031,.156,.23)
    b.block(cinnabar,0,.066,z+.083,.044,.046,.047,.21)
    b.block(sun,0,.093,z+.083,.012,.013,.018,.18)
  }else{
    const line=colors[i]
    b.tube(steel,0,0,z+.172,.046,.328,18)
    for(const [h,r,d,c] of [[.02,.063,.037,ink],[.043,.061,.013,gold],[.054,.06,.008,line],[.083,.056,.044,steel],[.108,.059,.01,brass],[.132,.057,.027,i===0?ceramic:indigo],[.151,.054,.007,edge],[.18,.051,.036,black],[.206,.052,.012,line]]){
      b.tube(c,0,0,z+h,r,d,18)
    }
    b.tube(black,0,0,z+.001,.04,.002,18)
    for(const s of sides){
      b.block(gold,s*.028,.048,z+.079,.009,.009,.119,.31)
      if(i===2)b.block(silver,s*.059,0,z+.064,.013,.057,.12,.17)
    }
    b.block(ink,0,.067,z+.048,.033,.044,.037,.23)
    b.block(line,0,.091,z+.048,.012,.014,.015,.19)
  }
}
function magazine(b,i){
  if(i===1){
    b.tube(red,0,0,0,.032,.133,16)
    b.ring(brass,0,0,.054,.033,.019,.021,16)
    b.tube(edge,0,0,.067,.035,.006,16)
    b.tube(black,0,0,.071,.015,.004,12)
    b.tube(hot,0,0,.074,.01,.003,12)
    for(let j=0;j<3;j++)b.ring(j===1?hot:gold,0,0,-.052+j*.013,.033,.029,.006,16)
    return
  }
  const steelColor=i===1?bronze:steel
  b.profile(steelColor,[[-.061,.074,.133,0,-.018],[-.049,.085,.169,0,-.025],[.042,.085,.157,0,-.02],[.059,.076,.134,0,-.014]],2)
  for(const s of sides){
    b.block(black,s*.041,-.014,0,.012,.12,.081,.14)
    for(let j=0;j<4;j++)b.block(j===2?colors[i]:gold,s*.048,-.05+j*.023,0,.005,.01,.056,.28)
  }
  b.block(trim[i],0,-.094,0,.097,.035,.124,.18)
  b.block(gold,0,-.109,0,.097,.009,.126,.18)
  b.block(ink,0,-.121,0,.103,.022,.133,.25)
  b.block(brass,0,-.13,0,.065,.009,.079,.16)
  b.block(colors[i],0,-.134,0,.039,.005,.037,.19)
}
function action(b,i){
  if(i===1){
    b.block(ink,0,-.059,-.471,.199,.052,.254,.23)
    for(let j=0;j<6;j++){
      const z=-.574+j*.037
      b.block(j===0||j===5?gold:steel,0,-.058,z,.21,.068,.018,.23)
    }
    for(const s of sides){
      b.block(black,s*.096,-.008,-.47,.026,.091,.244,.23)
      b.block(cinnabar,s*.103,-.011,-.468,.019,.062,.223,.23)
      for(let j=0;j<5;j++)b.block(ink,s*.114,-.012,-.542+j*.035,.008,.046,.018,.09,[.43,0,0])
      b.block(gold,s*.104,.023,-.473,.014,.007,.175,.27)
    }
  }else{
    for(const s of sides){
      b.block(ink,s*.048,.061,-.275,.027,.026,.093,.22)
      b.block(i===0?ceramic:indigo,s*.057,.072,-.267,.036,.023,.099,.22)
      b.block(colors[i],s*.058,.085,-.271,.015,.004,.068,.16)
    }
    b.tube(bronze,-.086,.059,-.269,.012,.064,12,side)
    b.tube(steel,-.112,.059,-.269,.017,.031,12,side)
    b.tube(gold,-.13,.059,-.269,.016,.006,12,side)
    b.tube(black,-.134,.059,-.269,.011,.005,10,side)
  }
}
function reflex(b){
  const y=tracks[0].sight,z=.028
  b.block(ink,0,.081,-.022,.115,.034,.16,.22)
  b.block(gold,0,.094,-.02,.121,.01,.144,.17)
  b.block(black,0,.095,-.016,.075,.014,.162,.19)
  b.block(sky,0,.099,.063,.038,.006,.012,.25)
  // Continuous bevelled ceramic yoke with a cut at the upper corners.
  b.ring(ink,0,y,z,.059,.046,.045,32)
  b.ring(gold,0,y,z+.025,.057,.048,.008,32)
  b.ring(black,0,y,z+.029,.052,.046,.008,32)
  b.ring(teal,0,y,z-.021,.059,.047,.008,32)
  b.arc(chalk,0,y,z,.065,.058,.048,.36,pi-.72,24)
  for(const dz of [-.018,.017])b.arc(gold,0,y,z+dz,.066,.064,.002,.37,pi-.74,24)
  b.arc(gasket,0,y,z,.0655,.064,.002,.42,pi-.84,22)
  for(const s of sides){
    b.block(steel,s*.061,.12,.022,.028,.068,.068,.35,[0,0,-s*.26])
    b.block(ceramic,s*.066,.122,.023,.023,.06,.071,.32,[0,0,-s*.26])
    b.block(gold,s*.067,.121,.06,.014,.041,.008,.19,[0,0,-s*.26])
    b.block(black,s*.067,.12,.063,.009,.034,.006,.35,[0,0,-s*.26])
    b.block(sky,s*.067,.119,.067,.006,.018,.004,.31,[0,0,-s*.26])
    b.arc(sky,0,y,z+.034,.051,.048,.002,(s>0?0:pi)-.19,.38,8)
    b.block(ink,s*.042,.082,.05,.036,.031,.052,.26)
    bolt(b,s*.042,.083,.077,.008,null)
  }
  b.arc(gold,0,y,z+.024,.064,.061,.006,1.23,.683,9)
  b.tube(cobalt,-.083,.119,.019,.026,.029,20,side)
  b.tube(brass,-.098,.119,.019,.028,.008,20,side)
  mark(b,-.103,.119,.019,.022,sky)
}
function chokeSight(b){
  const y=tracks[1].sight
  b.block(black,0,.079,.026,.14,.019,.063,.17)
  for(const s of sides){
    b.at([0,y,.027],null,()=>{
      b.fin(ink,[[s*.024,-.04],[s*.049,.012],[s*.067,.028],[s*.082,.026],[s*.074,-.04]],0,.055)
      b.fin(brass,[[s*.025,-.039],[s*.052,.01],[s*.068,.026],[s*.077,.024],[s*.069,-.039]],.028,.004)
      b.fin(steel,[[s*.031,-.036],[s*.055,.009],[s*.068,.021],[s*.073,.02],[s*.065,-.036]],.031,.003)
      b.link(sun,[s*.034,-.03,.035],[s*.051,.004,.035],.0035)
      b.tube(gold,s*.064,.007,.033,.009,.009,10)
      b.tube(sun,s*.064,.007,.039,.006,.004,10)
      b.fin(gold,[[s*.054,.017],[s*.069,.032],[s*.083,.025],[s*.076,.008]],.003,.041)
      b.fin(ink,[[s*.057,.017],[s*.069,.027],[s*.078,.022],[s*.073,.011]],.024,.004)
    })
  }
}
// The launcher carries a graduated brass quadrant. Its interrupted rim
// leaves a clear window for reading lob elevation above the target.
function quadrant(b){
  const y=tracks[1].sight
  b.block(ink,0,y-.076,-.008,.178,.041,.096,.28)
  b.arc(bronze,0,y,.009,.092,.066,.032,2.01,5.406,28)
  b.arc(red,0,y,.024,.089,.068,.012,2.01,5.406,28)
  b.arc(edge,0,y,.029,.091,.086,.006,2.01,5.406,28)
  b.arc(black,0,y,.031,.083,.058,.006,2.01,5.406,28)
  for(let j=-10;j<=10;j++){
    const a=j*.26
    b.at([0,y,.036],[0,0,a],()=>{
      b.block(j%2?edge:hot,0,-.071,0,j%2?.003:.006,j%2?.009:.02,.004,.15)
      if(j%5===0)b.block(gold,0,-.09,-.023,.018,.014,.042,.16)
    })
  }
  for(const sign of sides){
    b.tube(steel,sign*.094,y,-.005,.031,.054,16,side)
    b.ring(red,sign*.109,y,-.005,.033,.021,.017,16,side)
    b.block(gold,sign*.061,y+.042,.004,.037,.029,.047,.21,[0,0,-sign*.65])
    b.tube(hot,sign*.061,y+.042,.031,.008,.006,8)
  }
}

// The beam is aimed through a pair of open, prismatic tuning forks.
function induction(b){
  const y=tracks[0].sight,lime=lit(0xbbff52)
  b.block(cobalt,0,y-.071,-.038,.165,.042,.154,.23)
  for(const sign of sides){
    b.at([0,y,.014],null,()=>{
      const shell=[[.034,-.051],[.085,.024],[.096,.039],[.086,-.026],[.065,-.057]]
      b.fin(teal,shell.map(([x,h])=>[x*sign,h]),0,.077)
      b.link(gold,[sign*.084,.034,.04],[sign*.043,-.053,.04],.003,.013)
      b.link(lime,[sign*.077,.029,.044],[sign*.036,-.047,.044],.002,.006)
      b.link(lime,[sign*.085,.014,.044],[sign*.071,-.041,.044],.002,.004)
      b.tube(ink,sign*.07,-.05,.005,.022,.093,8)
      b.ring(gold,sign*.07,-.05,.054,.022,.016,.006,8)
      b.tube(lime,sign*.07,-.05,.056,.012,.006,8)
      b.tube(black,sign*.07,-.05,.059,.005,.004,6)
    })
  }
}
function sight(b){
  const y=tracks[2].sight
  b.block(black,0,.08,-.054,.103,.036,.298,.2)
  for(const s of sides){
    b.block(gold,s*.038,.095,-.055,.021,.009,.227,.17)
    b.block(steel,s*.061,.096,-.036,.04,.072,.198,.22,[0,0,-s*.34])
    b.block(iris,s*.068,.104,-.044,.039,.049,.152,.3,[0,0,-s*.34])
    b.block(ice,s*.081,.111,-.03,.008,.008,.087,.21)
  }
  b.ring(ink,0,y,-.026,.088,.071,.236,40)
  for(const [z,r,h,c] of [[-.145,.099,.039,indigo],[-.119,.096,.014,gold],[-.102,.09,.007,ice],[-.066,.093,.056,steel],[-.039,.097,.008,brass],[-.003,.093,.056,indigo],[.031,.094,.012,gold],[.059,.096,.033,steel],[.083,.098,.012,brass],[.092,.096,.01,ceramic],[.1,.093,.009,gold],[.106,.089,.013,ink]]){
    b.ring(c,0,y,z,r,.072,h,36)
  }
  b.ring(ice,0,y,.112,.078,.076,.002,36)
  b.ring(black,0,y,.115,.076,.071,.009,36)
  for(let j=0;j<28;j++){
    const a=tau*j/28
    b.block(j%7===0?gold:iron,.095*Math.cos(a),y+.095*Math.sin(a),.06,.009,.012,.034,.19,[0,0,a])
  }
  for(let j=0;j<8;j++)b.arc(j%2?iris:ice,0,y,.114,.087,.082,.003,j*pi*.25-.092,.184,5)
  if(!detailRigs){
    b.tube(black,-.096,y,-.034,.033,.042,16,side)
    b.tube(silver,-.109,y,-.034,.039,.021,16,side)
    mark(b,-.123,y,-.034,.033,ice)
  }
  b.tube(ink,0,y+.097,-.032,.043,.03,24,vertical)
  b.tube(brass,0,y+.112,-.032,.044,.009,24,vertical)
  b.tube(indigo,0,y+.121,-.032,.039,.011,24,vertical)
  for(let j=0;j<18;j++){
    const a=tau*j/18
    b.block(j%6?steel:gold,.04*Math.cos(a),y+.12,-.032+.04*Math.sin(a),.008,.015,.006,.12,[0,-a,0])
  }
  // The ornate inlay winds around the front lens, kept clear of the glass.
  b.surface(m.patina,20,5,(u,v)=>{
    const a=tau*u
    return [Math.cos(a)*.0936,y+Math.sin(a)*.0936,-.093+v*.052,u,v]
  })
  for(const z of [-.093,-.042])b.ring(gold,0,y,z,.094,.091,.003,30)
}
const glyphs=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f]
function gauge(spec,parent){
  const i=spec.family,hive=detailRigs&&spec.id===12
  const round=hive?pin:detailRigs?ammunition[spec.id]:null
  const b=new Forge(),w=i===1?.12:.086,y=hive?.115:i===2?.068:.056,z=hive?.06:i===2?.161:.133
  const base=new Forge()
  const n=round?spec.count:i===1?7:10
  if(hive){
    base.block(ink,0,y,.051,.047,.019,.049,.26)
  }else{
    base.block(ink,0,y,z,w+.028,.027,.029,.21,[.23,0,0])
    base.block(gold,0,y+.009,z,w+.019,.014,.024,.21,[.23,0,0])
    base.block(black,0,y+.011,z,w+.014,.013,.023,.18,[.23,0,0])
  }
  // The numeric counter, bar and ammunition share a single mesh.
  base.block(brass,0,y+.001,z+.015,.039,.019,.005,.15)
  base.block(black,0,y+.001,z+.017,.036,.017,.004,.15)
  for(const s of sides){
    for(let j=0;j<3;j++){
      base.block(j===0?gold:iron,s*(.025+j*.005),y+.001,z+.015,.0019,.009-j*.0015,.003,.16,[0,0,-s*.4])
    }
    const ox=s*.0054
    for(const [dx,dy,horizontal] of [[0,2,1],[1,1,0],[1,-1,0],[0,-2,1],[-1,-1,0],[-1,1,0],[0,0,1]]){
      b.surface(colors[i],1,1,(u,v)=>[ox+dx*.00315+(u-.5)*(horizontal?.00537:.00127),
        y+.001+dy*.00292+(v-.5)*(horizontal?.00137:.005),z+.0192])
    }
  }
  const digits=b.index.length
  // Both the bank of rounds and its bar are indexed by ammunition order.
  // Only the 14 digits are uploaded on change. No new draw call per round.
  for(let j=0;j<n;j++){
    round?.(b,j)
    if(hive)continue
    const x=w*((j+.5)/n-.5)
    if(n===30){
      const width=w/n*.76
      b.surface(colors[i],1,1,(u,v)=>[x+(u-.5)*width,y+.02+(v-.5)*.0032,z+(.5-v)*.014])
      if(j%3===1)base.block(iron,x,y+.017,z,w/10*.85,.003,.014,.11,[.23,0,0])
    }else{
      base.block(iron,x,y+.017,z,w/n*.69,.003,.014,.11,[.23,0,0])
      b.block(colors[i],x,y+.019,z,w/n*.69,.003,.014,.11,[.23,0,0])
    }
  }
  const geo=b.mesh('charge',parent).geometry
  const attr=geo.getAttribute('color')
  const stride=(geo.index.count-digits)/n
  let last=-1,max=0
  return {base,set(ammo,cap){
    const left=Math.floor(clamp(ammo,0,99))
    if(left===last&&cap===max)return
    last=left;max=cap
    const ink=left<=cap*.2?hot:colors[i]
    for(let j=0;j<14;j++){
      const lit=glyphs[j<7?Math.floor(left/10):left%10]&(1<<(j%7))
      const c=lit?ink:m.ink
      for(let k=j*4;k<j*4+4;k++)attr.setXYZ(k,c.r,c.g,c.b)
    }
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,56*3)
    attr.needsUpdate=true
    geo.setDrawRange(0,digits+stride*Math.ceil(n*clamp(ammo/cap)))
  }}
}
function capacitor(i,parent,body){
  const b=new Forge(),r=i===2?.029:.03
  const light=colors[i],tint=brightCell[i]
  if(i===1){
    for(let j=0;j<5;j++){
      const a=tau*j/5
      b.arc(j%2?brass:gold,0,0,0,.035,.03,.005,a,.91,5)
      b.arc(light,0,0,.002,.03,.027,.003,a,.56,4)
    }
    const rotor=b.mesh('rotor',parent)
    rotor.position.set(-.096,-.001,-.235);rotor.rotation.y=-half
    return rotor
  }
  const x=-.088,z=-.201
  body.at([x,0,z],null,()=>{
    body.block(ink,.023,0,0,.058,.088,.188,.21)
    for(const s of sides){
      body.block(steel,.003,s*.039,0,.039,.011,.171,.21)
      body.block(gold,-.018,s*.037,0,.007,.006,.17,.24)
      body.tube(black,0,0,s*.064,.037,.043,18)
      body.tube(brass,0,0,s*.06,.038,.029,18)
      body.tube(gold,0,0,s*.071,.039,.007,18)
      body.tube(edge,0,0,s*.046,.037,.004,18)
      body.tube(black,0,0,s*.052,.039,.004,18)
      for(let j=0;j<9;j++){
        const a=(.5+j/8)*pi
        body.block(ink,.038*Math.cos(a),.038*Math.sin(a),s*.061,.003,.003,.012,.19,[0,0,a])
      }
    }
  })
  // Radial highlights underneath moving spiral filaments give a rounded,
  // illuminated glass cell. All rings rotate as one balanced assembly.
  b.surface(tint,22,8,(u,v)=>{
    const a=tau*u
    const band=Math.sin(pi*v)
    return [r*Math.cos(a),r*Math.sin(a),.098*(v-.5),u,v,
      .22+.92*band+.24*Math.sin(a*4+v*5)+.44*(Math.cos(a*3)**14)]
  })
  for(const j of [0,1]){
    b.surface(j===0?light:tint,16,1,(u,v)=>{
      const a=u*5.42+v*.06+pi*j
      return [(r+.0006)*Math.cos(a),(r+.0006)*Math.sin(a),.088*(u-.5)]
    })
    b.tube(light,0,0,(j-.5)*.042,r+.001,.0035,20)
    b.tube(white,0,0,(j-.5)*.042,r+.0012,.001,20)
  }
  for(let j=0;j<6;j++){
    const a=j*tau/6
    b.link(j%2?light:white,[(r+.001)*Math.cos(a),(r+.001)*Math.sin(a),-.044],[(r+.001)*Math.cos(a),(r+.001)*Math.sin(a),.044],.0019,.0013,5)
  }
  const rotor=b.mesh('rotor',parent);rotor.position.set(x,0,z)
  return rotor
}
const structures=new Map()
function append(body,part){
  const n=body.xyz.length/3
  for(const key of ['xyz','uv','rgb','finish'])body[key].push(...part[key])
  for(const index of part.index)body.index.push(n+index)
}
// A short tilting slide, recessed amber irons and a magazine inside the grip.
const backup={...tracks[0],id:SIDEARM,structure:'sunset-pistol',count:12,mass:.76,
  hip:[.217,-.234,-.57],muzzle:-.446,support:-.17,supportY:-.034,
  sight:.092,glass:.063,iris:.028,mag:-.012,magY:-.159,tint:0xffbd47}
function pistol(body,parent){
  const slide=new Forge(),mag=new Forge(),bar=new Forge(),dial=new Forge()
  body.block(black,0,-.046,-.112,.105,.062,.403,.24)
  body.block(leather,0,-.14,.018,.101,.204,.119,.22,[-.16,0,0])
  body.block(steel,0,-.111,-.107,.046,.015,.111,.22)
  body.block(gold,0,-.085,-.147,.024,.058,.012,.13)
  slide.block(ink,0,.015,-.137,.118,.093,.519,.24)
  slide.block(steel,0,.055,-.133,.091,.019,.498,.17)
  slide.block(gold,0,.066,-.191,.016,.004,.374,.15)
  for(const s of sides){
    slide.block(cinnabar,.057*s,.011,-.201,.012,.068,.356,.18)
    slide.block(gold,.064*s,-.012,-.197,.005,.006,.32,.16)
    for(let j=0;j<6;j++)slide.block(brass,.059*s,.012,.094-.018*j,.006,.054,.008,.2,[-.31,0,0])
    for(let j=0;j<4;j++)slide.block(black,.065*s,.024,-.334+.029*j,.005,.026,.016,.15,[-.42,0,0])
    slide.block(iron,.04*s,.077,.061,.024,.037,.035,.18)
    slide.block(sun,.036*s,.088,.08,.01,.009,.005,.2)
    bolt(slide,s*.065,.004,-.061)
  }
  slide.block(sun,0,.077,-.368,.009,.023,.019,.15)
  bar.tube(black,0,.006,-.386,.046,.112,16)
  bar.ring(brass,0,.006,-.418,.049,.028,.046,16)
  bar.ring(edge,0,.006,-.443,.044,.031,.006,16)
  mag.block(steel,0,0,0,.079,.174,.082,.22)
  mag.block(brass,0,-.085,.013,.114,.024,.117,.21)
  dial.ring(gold,0,0,0,.027,.018,.007,16)
  dial.block(sun,0,0,.003,.01,.031,.008,.17,[0,0,.73])
  dial.mesh('rotor',parent).position.set(0,.003,.126)
  slide.mesh('bolt',parent);mag.mesh('mag',parent);bar.mesh('barrel',parent)
}
export function weapon(id=0){
  if(!Number.isInteger(id)||!visuals[id]&&id!==backup.id)id=0
  const spec=visuals[id]??backup,i=spec.family,root=node('gun'+id),panel=gauge(spec,root)
  let template=structures.get(id)
  if(!template){
    template=node('structure');const body=new Forge()
    if(id===backup.id){pistol(body,template);append(body,panel.base)}
    else if(id<2){
      base(body,i);sunReceiver(body,i)
      ;[hawk,kiln][i](body)
      const bar=new Forge(),rack=new Forge(),cell=new Forge()
      muzzle(bar,i);action(rack,i);magazine(cell,i)
      bar.mesh('barrel',template);rack.mesh('bolt',template);cell.mesh('mag',template)
      capacitor(i,template,body)
    }else buildVariant(spec,template,body)
    if(id!==6&&id!==9&&id<12){
      body.at([0,spec.sight-tracks[i].sight,0],null,()=> (id===5?quadrant:id===11?induction:[reflex,chokeSight,sight][i])(body))
      append(body,panel.base)
    }
    if(detailRigs){
      if(id<3)mounts[id](body)
      if(id===12)append(body,panel.base)
    }
    body.mesh('receiver',template)
    structures.set(id,template)
  }
  // Geometry and static metal are shared; counters, optic focus and glow are not.
  for(const part of template.children)root.add(part.clone(true))
  root.userData={catalog:id,family:i,structure:spec.structure,action:spec.action,feed:spec.feed}
  const barrel=root.getObjectByName('barrel'),bolt=root.getObjectByName('bolt')
  const mag=root.getObjectByName('mag'),rotor=root.getObjectByName('rotor'),hatch=root.getObjectByName('hatch')??(id===2?bolt:undefined)
  const material=rotor.material
  rotor.material=material.clone();rotor.material.onBeforeCompile=material.onBeforeCompile
  if(id===6||id===9||id>=12&&id!==backup.id&&!(detailRigs&&id===12))root.getObjectByName('charge').visible=false
  const focus=collimator(i,root,spec)
  const muzzleLocal=new T.Vector3(0,id===5?.035:0,spec.muzzle-(id===5?-.315:0))
  mag.position.set(spec.magX,spec.magY,spec.mag)
  return {root,barrel,bolt,mag,rotor,hatch,receiver:root.getObjectByName('receiver'),focus,gauge:panel.set,spec,muzzleLocal,
    barrelRest:barrel.position.clone(),boltRest:bolt.position.clone(),reloadReach:0}
}

// Pure view-space mechanics. r is normalized progress, never a gameplay clock.
export function animateWeapon(g,r,recoil,since,wind,empty){
  const s=g.spec,open=swing(.065,.245,.724,.94,r),extract=swing(.221,.475,.515,.72,r)
  const chamber=empty?swing(.776,.859,.87,.935,r):0
  const locked=empty&&r===0?1:0,gate=Math.max(open,locked*.3)
  const pump=s.action==='pump'?swing(.045,.202,.245,.409,since):0
  const drive=swing(.681,.738,.76,.846,r)
  g.barrel.position.copy(g.barrelRest);g.barrel.rotation.set(0,0,0);g.barrel.scale.set(1,1,1)
  g.bolt.position.copy(g.boltRest);g.bolt.rotation.set(0,0,0);g.bolt.scale.set(1,1,1)
  if(g.hatch)g.hatch.rotation.set(0,0,0)
  g.barrel.position.z+=(s.family===1?.051:.029)*recoil
  g.bolt.position.z+=s.family===1?.107*pump+.092*chamber:.062*recoil+.079*chamber
  g.reloadReach=swing(.03,.23,.705,.92,r)
  g.mag.position.set(s.magX-extract*.031,s.magY-extract*(s.family===1?.403:s.family===2?.389:.364)+drive*.014,s.mag+.079*extract)
  g.mag.rotation.set(.09+.36*extract,extract*.24,-.17*extract)
  if(g.hatch)g.hatch.rotation.y=gate*1.1
  switch(s.action){
    case 'pump':
      // Each reload is one inserted shell. Only the pump cycles after firing.
      g.mag.rotation.set(-.05+.74*extract,-.42*extract,-.21*extract)
      g.mag.position.x-=.085*extract
      break
    case 'rail-shuttle':
      g.bolt.position.z+=.093*gate;g.hatch.rotation.y=gate*1.22
      break
    case 'charge-jaws':
      g.bolt.position.z+=.082*gate;g.bolt.scale.x=1-.34*wind+.37*gate
      g.hatch.rotation.set(gate*1.14,0,0)
      g.mag.position.set(-.075*extract,s.magY+.27*extract,s.mag+.05*extract)
      g.mag.rotation.set(.08*extract,0,.36*extract)
      break
    case 'break-breech':
      g.barrel.rotation.x=-.69*open
      g.bolt.position.x-=.035*gate;g.hatch.rotation.set(-.83*open,0,0)
      g.mag.position.set(-.03*extract,0,s.mag-g.barrelRest.z+.21*extract)
        .applyQuaternion(g.barrel.quaternion).add(g.barrel.position)
      g.mag.position.y-=.14*extract
      g.mag.rotation.set(g.barrel.rotation.x-.12*extract,0,-.12*extract)
      break
    case 'mirror-gate':
      g.bolt.position.x-=.028*gate;g.hatch.rotation.y=gate*.97
      g.mag.position.x-=.047*extract;g.mag.rotation.z-=.22*extract
      break
    case 'orbit':
      g.bolt.rotation.z=2.6*open+chamber
      g.hatch.rotation.set(.2*chamber,open*3.7,0)
      g.mag.position.set(-.193*extract,.042*extract,s.mag+.07*extract)
      g.mag.rotation.set(.18*extract,-.34*extract,open*1.57)
      break
    case 'crescent':
      g.bolt.position.x-=.037*gate;g.hatch.rotation.y=gate*1.26
      g.mag.position.set(-.145*extract,s.magY-.16*extract,s.mag+.082*extract)
      g.mag.rotation.set(.12*extract,0,-.31*extract)
      break
    case 'trap-door':
      g.bolt.position.copy(g.boltRest);g.bolt.rotation.x=-1.03*open
      g.hatch.rotation.z=-.66*gate-.29*chamber
      g.mag.position.set(-.047*extract,s.magY-g.boltRest.y-.21*extract,s.mag-g.boltRest.z+.067*extract)
        .applyQuaternion(g.bolt.quaternion).add(g.bolt.position)
      g.mag.rotation.set(g.bolt.rotation.x,0,-.23*extract)
      break
    case 'hook-gate':
      g.bolt.position.x-=.026*gate+.01*wind;g.bolt.rotation.y=.12*gate+.05*wind
      g.hatch.rotation.y=gate*1.34
      g.mag.position.set(s.magX-.187*extract-.034*open,-.081*extract,s.mag+.059*extract)
      g.mag.rotation.set(0,.92*open+.19*extract,-.1*extract)
      break
    default:
      g.bolt.position.z+=.041*gate
  }
  // Tactical reload keeps a seated round; a dry reload exposes an empty chamber.
  g.mag.visible=!(empty&&r>.475&&r<.515)
  if(s.id>=12&&s.id!==backup.id)articulateChronicle(g,r,recoil,since,wind,empty)
}
