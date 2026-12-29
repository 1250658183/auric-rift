// The family names are simulation capsules only. Each animal has a separate
// indexed skin and armature. The glowing eye sits on its own root-space bone.
import {detailRigs} from '../detail-rigs.js'
import {dressBanner,dressKestrel} from './detail.js'
import {enamel,pupil} from './cast-tools.js'
import {species as dunes} from './sand-cast.js'
import {species as tide} from './tide-cast.js'
import {species as forge} from './forge-cast.js'
import {species as stellar} from './star-cast.js'
import {Forge,sides,TAU,black,steel,pale,bronze,bone,gold,fire,sun} from './forge.js'
const {sin,cos,PI}=Math
const ember=enamel(0xbe2d18),sand=enamel(0xee8326),iron=enamel(0x283348),slag=enamel(0x531c17)
const porcelain=enamel(0xe7fff4,.035,.13),sea=enamel(0x008075),foam=enamel(0x22ffd1,1.35),deep=enamel(0x043747)
const night=enamel(0x211258),quartz=enamel(0x8b54ea,.28),star=enamel(0xd361ff,1.6),blue=enamel(0x4bcbff,1.03)
function sapper(f){
  f.bone('back','base',[0,.54,0])
  f.orb(slag,[0,0,.05],[.4,.33,.7],18,9)
  // Overlapping transverse scales recess into the sand like a plough.
  for(let j=0;j<6;j++){
    const z=-.48+.19*j,k=1-.047*Math.abs(j-2)
    f.shell(j%2?ember:sand,[[z,.35*k,.31],[z+.07,.46*k,.4],[z+.24,.35*k,.33]],16,.72,'z')
    f.ring(gold,[0,0,z+.09],.4*k,.02,'z',18)
    f.path(black,[[0,.31,z],[0,.44,z+.1],[0,.35,z+.23]],.055)
    f.path(fire,[[0,.36,z],[0,.49,z+.1],[0,.39,z+.23]],.018)
  }
  f.bone('prow','base',[0,.8,-.53])
  f.orb(ember,[0,0,0],[.364,.28,.26],16,8)
  for(const s of sides){
    f.path(bone,[[s*.21,-.08,-.02,.083],[s*.22,-.21,-.24,.066],[s*.11,-.15,-.38,.003]])
    f.plate(sand,[[s*.04,.18,-.13],[s*.29,.09,-.18],[s*.37,.08,.12],[s*.2,.21,.23]],
      [0,.087,-.04],gold)
  }
  for(const s of sides){
    for(let j=0;j<4;j++){
      const id=s+':'+j,z=j*.24-.36,dz=.16*(j-1.5)
      f.bone('hip'+id,'base',[s*.29,.42,z])
      f.orb(black,[0,0,0],.12)
      f.rod(ember,[0,0,0],[s*.42,.22,dz],.115,.073)
      f.rod(gold,[s*.22,.115,dz*.5],[s*.28,.15,dz*.68],.108,.094)
      f.bone('knee'+id,'hip'+id,[s*.42,.22,dz])
      f.orb(sand,[0,0,0],[.10,.118,.095])
      f.path(iron,[[0,0,0,.08],[s*.18,-.41,dz*.36,.068],[s*.14,-.638,dz*.47,.01]],.05,9)
      f.path(gold,[[s*.046,0,-.034],[s*.232,-.41,dz*.36-.023],[s*.14,-.638,dz*.47,.005]],.019,5)
    }
    f.bone('claw'+s,'base',[s*.28,.57,-.36])
    const p=(x,y,z)=>[s*x,y,z]
    f.rod(slag,[0,0,0],p(.52,.05,-.17),.103,.158)
    f.orb(gold,p(.51,.05,-.17),.161)
    f.bone('palm'+s,'claw'+s,p(.52,.05,-.17))
    f.orb(ember,p(.04,.04,-.28),[.25,.22,.36],14,9)
    for(let j=0;j<3;j++){
      const z=-.1-.092*j
      f.path(gold,[p(.21,.181,z),p(.298,.083,z-.03),p(.253,-.045,z-.047)],.019,5)
    }
    f.plate(sand,[p(-.17,.16,-.35),p(.04,.26,-.53),p(.31,.12,-.34),p(.19,.15,.04),p(-.11,.21,.01)],[0,.08,0],gold)
    f.path(sand,[[...p(.13,.03,-.31),.153],[...p(.27,.06,-.63),.14],
      [...p(.18,.13,-.86),.071],[...p(.044,.16,-.97),.003]],.07,10)
    f.bone('pincer'+s,'palm'+s,p(-.078,0,-.4))
    f.path(ember,[[0,0,0,.12],[...p(-.135,.02,-.27),.104],[...p(.037,.126,-.517),.003]],.085,9)
    for(let i=0;i<3;i++)f.rod(pale,p(-.088,.022,-.14-.09*i),p(.048,.04,-.19-.09*i),.044,.002)
  }
  for(let j=0;j<6;j++){
    const a=.145-.008*j
    f.bone('tail'+j,j?'tail'+(j-1):'back',j?[0,.342,0]:[0,.08,.53])
    f.shell(j%2?ember:slag,[[0,a*.67],[.065,a],[.17,a*1.14],[.29,a*.73],[.35,a*.51]],10,.66)
    f.ring(gold,[0,.063,0],a,.019,'y',12)
    f.ring(fire,[0,.24,0],a*.88,.019,'y',12)
  }
  f.bone('sting','tail5',[0,.323,0])
  f.orb(sand,[0,.103,0],[.147,.197,.158],12,7)
  f.path(fire,[[0,.125,-.04,.114],[0,.311,-.08,.074],[0,.5,-.17,.008]],.1,9)
  pupil(f,sun,.163)
}

function conch(f){
  f.bone('thorax','base',[0,.61,0])
  f.orb(sea,[0,.02,.035],[.529,.472,.485],20,11)
  f.ring(foam,[0,-.19,0],.479,.027,'y',36)
  f.ring(gold,[0,-.245,0],.465,.036,'y',36)
  f.bone('shell','thorax',[0,.51,.15])
  // A true swept logarithmic whorl. The flute frequency follows arc length.
  function spiral(u,v,offset=0){
    const a=TAU*(1.9*u-.15),b=TAU*v,r=.051*Math.exp(u*2.5)
    const w=r*(.55+.038*cos(102*r))+offset
    const t=r+w*cos(b)
    return [t*cos(a),t*sin(a),w*sin(b)*1.65]
  }
  f.grid(porcelain,124,16,(u,v)=>spiral(u,v))
  f.grid(sea,105,4,(u,v)=>spiral(u,.677+.121*v,.006))
  f.path(foam,Array.from({length:86},(_,i)=>spiral(i/85,.775,.009)),.012,5)
  for(let j=0;j<18;j++){
    const u=.25+.75*j/17
    f.path(j%3?sea:gold,Array.from({length:18},(_,i)=>spiral(u,i/17,.004)),.006+.008*u,5)
  }
  for(const s of sides){
    f.bone('operculum'+s,'thorax',[s*.30,.035,-.042])
    const lobe=(u,v)=>{
      const a=v*1.56-.79,w=(.69+.065*cos(v*10*PI))*u
      return [s*w*cos(a),w*1.15*sin(a)+.19*u,.21*u+.04*cos(v*10*PI)*u]
    }
    f.grid(porcelain,4,32,lobe)
    for(let j=0;j<=5;j++){
      const v=j/5
      f.rod(sea,[0,0,0],lobe(1,v),.053,.025)
      f.orb(foam,lobe(1,v),.039,8,4)
    }
    f.path(gold,Array.from({length:29},(_,j)=>lobe(1,j/28)),.027)
  }
  for(let i=0;i<8;i++){
    const a=i*TAU/8,l=i%2?.217:.279
    const name=j=>'feel'+i+':'+j
    for(let j=0;j<4;j++){
      f.bone(name(j),j?name(j-1):'thorax',j?[0,-l,0]:[.369*cos(a),-.24,.369*sin(a)])
      const r=.088-j*.017
      f.rod(i%2?deep:sea,[0,0,0],[0,-l-.01,0],r,j===3?.008:r-.009,9)
      f.orb(j===2?foam:porcelain,[0,.008,0],r,9,5)
      f.rod(foam,[0,-.025,-r],[0,-l,-r*.58],.014,.01,5)
      if(j===3)f.orb(foam,[0,-l,0],[.035,.059,.035],8,4)
    }
  }
  pupil(f,foam,.187)
}

function smith(f){
  f.bone('chest','base',[0,1.33,0])
  f.shell(iron,[[-.59,.29,.26],[-.39,.38,.31],[-.13,.45,.37],[.31,.56,.43],[.43,.392,.32]],16,.38)
  // Bellows, intake slots and a door over the vertical furnace.
  for(let j=0;j<5;j++)f.ring(j%2?fire:bronze,[0,-.31+j*.089,0],.44,.041,'y',12,5)
  f.plate(black,[[-.32,.35,-.39],[.32,.35,-.39],[.254,-.34,-.38],[0,-.45,-.386],[-.254,-.34,-.38]],
    [0,0,-.10],gold)
  for(let j=-2;j<=2;j++)f.rod(fire,[j*.091,.256,-.49],[j*.067,-.26+.054*Math.abs(j),-.487],.027,.021,6)
  for(const s of sides){
    f.bone('stack'+s,'chest',[s*.39,.28,.21])
    f.shell(slag,[[0,.15,.176],[.37,.135,.14],[.53,.185,.19],[.602,.192,.192],[.606,.115,.115]],8,.55)
    f.ring(gold,[0,.475,0],.177,.03,'y',9)
    f.orb(fire,[0,.58,0],[.13,.07,.13],9)
    f.bone('shoulder'+s,'chest',[s*.56,.113,0])
    f.shell(sand,[[-.18,.25,.285],[-.038,.34,.401],[.23,.336,.366],[.33,.248,.27],[.35,.01,.01]],12,.38)
    f.shell(black,[[.021,.348,.401],[.132,.343,.409]],12,.38)
    f.rod(fire,[s*.18,.075,-.41],[-s*.18,.075,-.41],.023)
    for(const j of sides){
      f.orb(gold,[j*.16,.202,-.36],.036,8,4)
      f.rod(black,[j*.19,-.04,-.328],[j*.2,-.13,-.274],.025)
    }
    f.ring(bronze,[s*.326,.076,0],.171,.044,'x',18)
    f.orb(slag,[s*.346,.076,0],[.038,.156,.156],10,6)
    f.rod(iron,[0,-.17,0],[0,-.546,0],.144,.161)
    f.bone('fore'+s,'shoulder'+s,[0,-.538,0])
    f.orb(bronze,[0,0,0],.212)
    f.shell(steel,[[-.52,.14,.139],[-.47,.217,.238],[-.18,.235,.226],[-.09,.171,.16]],12,.48)
    for(const y of [-.2,-.35,-.47])f.ring(y===-.35?fire:gold,[0,y,0],.231,.025,'y',11)
    f.orb(iron,[0,-.562,0],[.206,.196,.212],12,7)
    for(let j=0;j<3;j++)f.orb(bronze,[s*.158,-.552,-.11+.11*j],[.085,.116,.05],8,5)
    f.bone('strut'+s,'base',[s*.283,.78,0])
    f.rod(iron,[0,0,0],[0,-.55,0],.158,.173)
    f.orb(black,[0,-.36,0],.236)
    f.ring(fire,[0,-.31,0],.227,.021,'y',12)
    f.bone('boot'+s,'strut'+s,[0,-.51,0])
    f.shell(bronze,[[-.26,.23,.31,0,-.053],[-.14,.247,.354,0,-.065],[.065,.18,.23],[.12,.133,.145]],12,.36)
    f.ring(gold,[0,.059,0],.201,.033,'y',12)
    for(let j=-1;j<=1;j++){
      const x=j*.141
      f.plate(iron,[[x-.052,-.23,-.391],[x+.052,-.23,-.391],[x+.049,-.11,-.417],[x-.049,-.11,-.417]],[0,.017,-.034],bronze)
      f.rod(gold,[x,-.149,-.432],[x,-.199,-.432],.011)
    }
  }
  f.bone('maul','fore1',[0,-.56,0])
  f.rod(black,[0,-.53,0],[0,.963,0],.059,.076,10)
  for(let i=0;i<5;i++)f.ring(gold,[0,-.38+.16*i,0],.068,.014,'y',10)
  f.bone('anvil','maul',[0,.94,0])
  f.shell(iron,[[-.15,.318,.262],[.04,.352,.32],[.29,.35,.33],[.344,.285,.255]],12,.27)
  for(const s of sides){
    f.shell(bronze,[[s*.25,.27,.26,0,.1],[s*.32,.309,.319,0,.1],[s*.59,.287,.32,0,.1]],10,.28,'x')
    f.rod(fire,[s*.39,.355,-.322],[s*.39,-.15,-.322],.041)
    f.rod(gold,[s*.56,.355,-.322],[s*.56,-.15,-.322],.052)
    f.ring(gold,[s*.635,.081,0],.202,.025,'x',14)
    for(let k=0;k<8;k++){
      const a=k*PI/4
      f.orb(bronze,[s*.65,.08+.198*cos(a),.198*sin(a)],.031,7,4)
    }
    f.plate(slag,[[s*.593,.42,-.29],[s*.593,.42,.29],[s*.593,-.207,.29],[s*.593,-.207,-.29]],[s*.025,0,0],pale)
  }
  f.plate(fire,[[-.15,.108,-.336],[0,.283,-.336],[.15,.108,-.336],[0,-.087,-.336]],[0,0,-.023],gold)
  pupil(f,sun,.19)
  f.plate(iron,[[-.26,.11,.03],[-.15,.274,.035],[.15,.274,.035],[.26,.11,.03]],[0,.032,-.036],gold)
}

function oracle(f){
  f.bone('thorax','base',[0,.63,0])
  f.orb(night,[0,0,0],.5,22,13)
  for(const z of [.18,.29,.41]){
    const radius=Math.sqrt(.25-z*z)
    f.ring(gold,[0,0,z],radius,.019,'z',24)
    f.ring(quartz,[0,0,z+.02],radius,.01,'z',24)
  }
  // A pierced iris opens as twelve star points. Keep the interior aperture
  // unobstructed even when all orbiting planets line up at release.
  for(let j=0;j<12;j++){
    const a=TAU*j/12
    f.bone('sector'+j,'thorax',[.34*cos(a),.34*sin(a),-.14])
    const h=j%3===0?.68:.36
    f.plate(j%3===0?quartz:night,[[0,-.13,0],[h*.59,-.086,.04],[h,0,.14],[h*.59,.086,.04],[0,.13,0]],
      [0,0,-.08],pale)
    f.rod(star,[.12,0,-.065],[h*.88,0,.074],.018,.011,5)
    f.orb(blue,[h,0,.132],.035,8,4)
  }
  for(let j=0;j<3;j++){
    const r=.76+.189*j
    f.bone('orbit'+j,'thorax')
    f.ring(j===1?gold:quartz,[0,0,0],r,.027,'z',56,6)
    for(let k=0;k<8;k++){
      const a=k*TAU/8
      f.ring(j===1?star:blue,[0,0,.02],r+.049,.009,'z',5,4,a,.48)
      f.rod(pale,[r*cos(a),r*sin(a),0],[(r+.09)*cos(a),(r+.09)*sin(a),0],.018,.009,5)
    }
    f.bone('planet'+j,'orbit'+j,[r,0,0])
    f.orb(j===1?star:blue,[0,0,0],.093,14,8)
    f.ring(gold,[0,0,0],.137,.019,'y',19)
    f.ring(quartz,[0,0,0],.187,.014,'z',21)
  }
  pupil(f,star,.195)
  f.ring(blue,[0,0,.08],.33,.015,'z',32)
}

const species={
  ...dunes,...tide,...forge,...stellar,
  sapper:{family:'hound',height:1.28,radius:2.6,build:sapper},
  conch:{family:'wing',height:1.27,radius:2.36,build:conch},
  smith:{family:'guard',height:2.19,radius:3.48,build:smith},
  oracle:{family:'ray',height:1.22,radius:1.96,build:oracle}
}
const factories=new Map()
// Build shared geometry once on entering its region. Skeletons, material
// state and animations still belong to the individual spawned actors.
export function warmFauna(role){
  if(factories.has(role))return
  const spec=species[role],forge=new Forge()
  spec.build(forge)
  if(detailRigs&&role==='banner')dressBanner(forge)
  if(detailRigs&&role==='kestrel')dressKestrel(forge)
  factories.set(role,forge.finish(role,spec.radius,spec.height))
}
export function faunaForm(family,role){
  const spec=Object.hasOwn(species,role)&&species[role]
  if(spec?.family!==family)return null
  warmFauna(role)
  const actor=factories.get(role)()
  actor.kind=family;actor.fauna=role
  return actor
}
