// The observatory's three custodians. Bone axes follow the simulation frame:
// +Y up, -Z forward. All the glass, filigree and cloth share the indexed skin.
import {Euler,Quaternion} from 'three'
import {sides,TAU,black,bronze,gold,pale,joint,ribbon} from './forge.js'
import {enamel,pupil} from './cast-tools.js'
import {ease,pulse} from './targets.js'
const {PI,sin,cos,max}=Math
const ink=enamel(0x161240,.02,.45),violet=enamel(0x5927bd,.13,.57)
const amethyst=enamel(0xa356ff,.37),iris=enamel(0xff72dc,1.48)
const azure=enamel(0x274196,.08,.51),comet=enamel(0x48eaff,1.19)
const opal=enamel(0xe7fcff,.06,.47),honey=enamel(0xffb837,1.24)
const teal=enamel(0x08677c,.09,.63),jade=enamel(0x11ebbf,.97)
const velvet=enamel(0x921750,.035,.08),silver=enamel(0xb2c7f5,.04,.71)
const polar=(a,r,z)=>[cos(a)*r,sin(a)*r,z]

// A cut bipyramid with a different lacquer on each plane. Faces meet at
// hard edges so the specular reflection travels from facet to facet.
function facet(f,x,y,z,w,h,d,colors){
  const ring=[[x-w,y,z],[x,y+h,z],[x+w,y,z],[x,y-h,z]]
  for(const face of sides)for(let i=0;i<4;i++){
    const a=ring[i],b=ring[(i+1)%4],tip=[x,y,z+face*d]
    f.plate(colors[(i+(face>0?1:0))%colors.length],[a,b,tip],[0,0,face*.003],gold,0)
  }
}
const glass=[amethyst,iris,violet,azure],pearl=[opal,gold,silver,bronze]
function prismid(f){
  f.bone('thorax','base',[0,.63,0])
  f.shell(ink,[[-.55,.26],[-.38,.445],[-.12,.49],[.28,.41],[.67,.16],[.82,.03]],10,.78,'z')
  for(let i=0;i<4;i++){
    const z=i*.17
    f.ring(i%2?amethyst:gold,[0,0,z],.49-.081*i,.026,'z',10)
  }
  // A hollow triangular shutter. Each corner carries one secondary lens,
  // pinched inward to converge the three beams just before refraction.
  f.bone('aperture','thorax',[0,0,-.331])
  for(let j=0;j<3;j++){
    const angle=PI/2+j*TAU/3
    f.on('aperture')
    f.rod(gold,polar(angle,.88,0),polar(angle+TAU/3,.88,0),.044)
    f.rod(iris,polar(angle,.81,-.02),polar(angle+TAU/3,.81,-.02),.013)
    f.bone('iris'+j,'aperture')
    f.bone('gem'+j,'iris'+j,[0,.792,0])
    facet(f,0,0,0,.159,.265,.14,glass)
    f.ring(pale,[0,0,-.035],.176,.023,'z',4)
    f.rod(comet,[0,-.214,-.045],[0,-.338,-.083],.031,.003)
  }
  // Kites over an open lattice. The outer spars lean back independently of
  // the crown, each trailing shard turning on its own transverse axle.
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    f.bone('sail'+s,'thorax',p(.31,0,.036))
    f.orb(gold,[0,0,0],.167)
    f.path(ink,[p(0,0,0),p(.41,.16,.033),p(.95,.31,-.055),p(1.55,.63,.09)],.072,7)
    f.path(comet,[p(0,0,-.066),p(.41,.16,-.033),p(.95,.31,-.121),p(1.55,.63,.024)],.017,5)
    f.plate(azure,[p(.19,.026,.024),p(.47,.406,.04),p(1.75,.838,.14),
      p(1.25,.427,.034),p(.54,.133,-.106)],[0,.094,-.032],pale)
    for(let k=0;k<3;k++){
      const x=.24+.366*k,y=.101+.123*k,len=.974-.175*k
      f.bone('pane'+s+':'+k,'sail'+s,p(x,y,0))
      f.rod(gold,p(0,0,0),p(.182,0,0),.065,.038)
      const tip=p(.47,-.56*len,len)
      f.plate(k===1?amethyst:violet,[p(0,0,0),p(.226,0,0),p(.412,-.157,.29),tip,p(.011,-.278,.518)],[s*.01,-.078,-.136],silver,.082)
      f.path(k%2?comet:iris,[p(.057,-.026,-.012),p(.183,-.231,.22),tip],.023,5)
      f.rod(pale,p(.223,0,.013),tip,.025,.007,6)
    }
    f.bone('splitter'+s,'sail'+s,p(1.22,.40,-.02))
    facet(f,0,0,0,.115,.35,.115,glass)
    f.ring(iris,[0,0,0],.169,.017,'y',16)
  }
  for(let k=0;k<4;k++){
    f.bone('wake'+k,k?'wake'+(k-1):'thorax',k?[0,0,.25]:[0,0,.62])
    f.shell(k%2?azure:violet,[[0,.038],[.10,.128-.018*k],[.26,.016]],6,1,'z')
    f.ring(comet,[0,0,.098],.128-.018*k,.015,'z',6)
  }
  pupil(f,iris,.218)
}

function refract(a,{t,wind,strike,rest},time){
  const r=a.rig,grip=wind*ease(t,0,.94)+strike*(1-ease(t,0,.15))
  const spread=strike*ease(t,0,.15)+rest*(1-ease(t))
  const spark=strike*pulse(t,.12,.12),drift=sin(time*2.23)
  r.thorax.position.set(0,a.spot.y+.029*drift,-.115*grip+.12*spark)
  r.thorax.rotation.z=.14*drift*(1-grip)
  r.aperture.rotation.z=(1-grip)*.18*sin(time*1.7)+TAU/3*spread
  for(let i=0;i<3;i++){
    r['iris'+i].rotation.z=i*TAU/3
    const b=r['gem'+i]
    b.position.y=.826+.047*sin(time*3.4+i)-.158*grip+.108*spread
    b.position.z=-.231*grip+.13*spark
    b.rotation.y=time*1.83+i
    b.scale.setScalar(1+.31*grip+.45*spark)
  }
  for(const s of sides){
    const sail=r['sail'+s]
    sail.rotation.set(.05*drift,s*(.12+.74*grip-.53*spread),s*(.081*sin(time*3+s*.2)+.42*grip-.29*spread))
    r['splitter'+s].rotation.set(.38*time,0,-s*(.28+1.08*grip))
    for(let i=0;i<3;i++)r['pane'+s+':'+i].rotation.set(
      .31+.24*sin(time*4-i*.73)-.94*grip+.47*spread,s*(.1+.14*i-.48*grip),s*.17*drift)
  }
  for(let i=0;i<4;i++)r['wake'+i].rotation.set(.31*sin(time*3-i*.54)+.18*grip,.18*cos(time*3.2-i*.56),0)
}

function dial(f){
  // Upright clepsydra flanked by scrolled horns. A deep enamel clock face,
  // brass escapement and forked pendulum stay readable from behind as well.
  f.bone('thorax','base',[0,.66,0])
  f.shell(azure,[[-.29,.59],[-.246,.671],[.074,.676],[.181,.584],[.31,.29],[.338,.04]],36,1,'z')
  f.orb(ink,[0,0,-.245],[.581,.581,.082],32,8)
  for(const [r,w,z,m] of [[.34,.02,-.33,comet],[.52,.022,-.3,bronze],
    [.635,.056,-.264,gold],[.688,.018,-.25,opal],[.688,.017,.038,honey],[.58,.047,.16,gold]])
    f.ring(m,[0,0,z],r,w,'z',44)
  for(let i=0;i<48;i++){
    const a=i*TAU/48,major=i%4===0,quarter=i%12===0
    f.rod(major?opal:gold,polar(a,major?.398:.493,-.317),polar(a,.566,-.317),major?.028:.009,.011,5)
    if(major)f.plate(quarter?honey:comet,[polar(a,.546,-.32),polar(a-.075,.635,-.302),
      polar(a,quarter?.802:.708,-.303),polar(a+.075,.635,-.302)],[0,0,-.052],pale)
  }
  // Each hand has a counterweight and a divided arrow tip. The tips sit
  // outside the iris so even a coincident minute/hour pose remains targetable.
  for(let i=0;i<2;i++){
    const h=i?.58:.834,m=i?honey:comet
    f.bone(i?'hour':'minute','thorax',[0,0,i?-.351:-.387])
    f.rod(gold,[0,-.37,0],[0,h,0],.027,.013)
    f.plate(m,[[-.067,h*.72,0],[0,h,0],[.067,h*.72,0],[0,.234,0]],[0,0,-.019],opal)
    f.ring(pale,[0,-.323,0],.059,.016,'z',12)
  }
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    f.bone('ear'+s,'thorax',p(.443,.424,.003))
    f.rod(bronze,[0,0,0],p(.314,.308,0),.091,.073)
    f.plate(opal,[p(-.082,.08,.01),p(.156,.425,0),p(.282,.425,0),
      p(.437,.254,0),p(.114,-.092,0)],[0,0,-.21],gold)
    f.path(comet,[p(.075,.044,-.128),p(.151,.172,-.162),p(.252,.328,-.087)],.018)
    f.orb(honey,p(.301,.388,-.005),.078)
    f.bone('cog'+s,'thorax',p(.282,0,.283))
    f.ring(bronze,[0,0,0],.227,.046,'z',24)
    f.ring(honey,[0,0,.045],.209,.012,'z',24)
    f.rod(gold,[0,0,0],[0,0,.14],.088,.057,8)
    for(let k=0;k<12;k++){
      const a=TAU*k/12
      f.rod(k%3?bronze:pale,polar(a,k%3?.23:.04,.042),polar(a,.296,.042),.038,.027,5)
    }
    f.bone('escapement'+s,'thorax',p(.562,-.179,-.011))
    for(let k=0;k<3;k++){
      f.bone('plume'+s+':'+k,'escapement'+s,p(.054*k,-.151*k,0))
      const tip=p(.705-.143*k,-.381-.097*k,.36)
      f.plate(k===1?azure:opal,[p(0,.125,0),p(.306,.11,.043),p(.452,0,.142),tip,p(.085,-.116,.014)],
        [s*.088,0,-.062],gold)
      f.path(comet,[p(.024,.066,-.046),p(.372-.087*k,-.048,-.016),tip],.022)
    }
  }
  f.bone('pendulum','thorax',[0,-.471,.038])
  f.rod(gold,[0,0,0],[0,-.65,0],.037,.026)
  f.ring(pale,[0,-.648,-.023],.162,.038,'z',24)
  facet(f,0,-.648,-.026,.09,.154,.067,[comet,opal,azure])
  for(const s of sides)f.path(gold,[[s*.148,-.601,0,.051],[s*.139,-.799,0,.041],[0,-.939,0,.003]])
  pupil(f,honey,.185)
}

function rewind(a,{t,wind,strike,rest},time){
  const r=a.rig
  const align=wind*ease(t)+strike+rest*(1-ease(t))
  const first=strike*ease(t,0,.16),again=strike*ease(t,.57,.77)
  const recoil=strike*(pulse(t,.12,.12)+pulse(t,.73,.12))
  const tick=12+9*sin(time*.67),pendulum=sin(PI*time*2)
  const minute=(Math.floor(tick)+ease(tick%1,.69,.92))*TAU/24
  // Ratchet to noon, then perform two distinct backwards jumps. Each jump
  // spans an exact number of turns so release cannot snap the dial.
  r.minute.rotation.z=minute*(1-align)+TAU*(first+again)
  r.hour.rotation.z=(-1.38+.4*cos(time*.29))*(1-align)+PI*(first+again)
  r.pendulum.rotation.z=.57*pendulum*(1-align)+.88*align*cos(PI*(first+again))
  r.thorax.position.set(0,a.spot.y+.024*cos(time*2),a.spot.z+.49+.077*recoil)
  r.thorax.rotation.set(.074*cos(time*1.63)+.16*recoil,.126*sin(time*1.8)*(1-align),.08*pendulum*(1-align))
  for(const s of sides){
    r['cog'+s].rotation.z=s*(minute+TAU*(first+again))+(s===1?PI/12:0)
    r['ear'+s].rotation.z=s*(.18*align-.82*recoil)
    r['escapement'+s].rotation.y=s*(.24*sin(time*5)+.46*align-.72*recoil)
    for(let k=0;k<3;k++){
      const beat=.17*cos(time*5.23-k*.51)
      r['plume'+s+':'+k].rotation.z=s*(beat+.32*align-.68*recoil-.21*k)
    }
  }
}

function warden(f){
  // The sword attendant wears a split tabard over fitted moonsteel. The
  // helmet tracks the authoritative pupil, independent of the torso turn.
  f.bone('chest','base',[0,1.37,0])
  f.shell(ink,[[-.48,.253,.203],[-.34,.201,.183],[-.18,.259,.221],[.108,.403,.243],
    [.213,.302,.194],[.284,.145,.123]],16,.68)
  for(let k=0;k<3;k++){
    const w=.248+.059*k,y=-.26+.136*k
    f.plate(k===2?teal:azure,[[-w,y+.105,-.17],[0,y+.048,-.29],[w,y+.105,-.17],
      [w*.92,y-.046,-.17],[0,y-.157,-.25],[-w*.92,y-.046,-.17]],
      [0,.028,-.046],gold,.086)
    f.path(silver,[[-w*.92,y-.046,-.19],[0,y-.157,-.29],[w*.92,y-.046,-.19]],.015)
  }
  facet(f,0,.002,-.337,.076,.121,.051,[jade,opal,teal])
  f.ring(gold,[0,-.361,0],.245,.036,'y',16)
  f.plate(velvet,[[-.162,-.337,-.235],[.162,-.337,-.235],[.098,-.664,-.34],[0,-.81,-.39],[-.098,-.664,-.34]],[0,0,-.027],pale)
  f.bone('head','base',[0,1.93,.03])
  f.orb(ink,[0,0,.027],[.243,.244,.205],16,10)
  f.shell(teal,[[.037,.285,.223],[.16,.251,.196],[.234,.178,.149],[.29,.025,.022]],16,.83)
  f.ring(gold,[0,.095,.005],.239,.021,'y',22)
  facet(f,0,.247,-.155,.084,.174,.079,pearl)
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.on('head')
    f.path(gold,[[...p(.184,.087,-.107),.083],[...p(.322,.249,-.071),.086],
      [...p(.336,.464,.031),.045],[...p(.263,.599,.088),.002]],.08,8)
    f.path(jade,[p(.193,.104,-.19),p(.327,.249,-.151),p(.346,.465,-.009)],.012,5)
    for(let j=0;j<3;j++){
      const y=.082-j*.094
      f.plate(j===1?azure:teal,[p(.19,y,-.15),p(.24,y+.034,.115),
        p(.316,y-.129,.19),p(.223,y-.086,-.127)],[s*.044,0,0],gold)
    }
    f.bone('thigh'+s,'base',p(.192,.93,0))
    joint(f,.419,.135,ink)
    f.bone('calf'+s,'thigh'+s,[0,-.419,0])
    joint(f,.396,.127,teal,true)
    f.plate(opal,[[-.107,.024,-.111],[0,.156,-.114],[.107,.024,-.111],[0,-.127,-.164]],[0,0,-.068],gold)
    f.bone('boot'+s,'calf'+s,[0,-.396,0])
    f.shell(ink,[[-.115,.133,.218,0,-.07],[-.071,.141,.225,0,-.07],[.027,.105,.133],[.079,.079,.096]],12,.57)
    f.plate(silver,[[-.133,-.067,-.206],[0,.064,-.073],[.133,-.067,-.206],[0,-.076,-.311]],[0,.052,0],gold)
    f.bone('arm'+s,'chest',p(.379,.123,.018))
    joint(f,.361,.128,ink)
    f.bone('mantle'+s,'arm'+s)
    for(let i=0;i<3;i++){
      const h=.137-.101*i,w=.29+.023*i
      f.plate(i===0?opal:teal,[p(-.121,h,-.14),p(.064,h+.113,-.145),p(w,h+.17,-.071),
        p(w*.82,h-.041,-.14),p(.068,h-.131,-.175),p(-.13,h-.097,-.142)],[0,.031,-.056],gold)
      f.path(i===1?jade:pale,[p(.084,h-.093,-.201),p(w*.82,h,-.157),p(w,h+.17,-.071)],.015)
    }
    f.orb(teal,[0,0,0],[.194,.18,.173],12,7)
    f.bone('fore'+s,'arm'+s,[0,-.361,0])
    joint(f,.341,.128,teal,true)
    f.orb(black,[0,-.355,0],[.097,.114,.102],11,6)
    for(let j=0;j<3;j++)f.ring(silver,[0,-.304-j*.035,0],.092,.013,'y',8,4)
    ribbon(f,'stream'+s+':','chest',p(.19,.18,.217),1.195,.165,4,velvet)
  }
  f.bone('sword','fore1',[0,-.355,0])
  f.rod(ink,[0,-.23,0],[0,.238,0],.045,.046)
  for(const y of [-.193,-.136,.136,.193])f.ring(gold,[0,y,0],.047,.013,'y',8)
  facet(f,0,-.238,0,.074,.099,.053,pearl)
  // S-curved crossguard and a real four-faceted blade, with the point
  // starting at the end of the fuller. The spine glows on the return side.
  for(const s of sides){
    f.path(gold,[[0,.226,0,.059],[s*.158,.249,0,.043],[s*.253,.373,0,.005]],.03,8)
    for(const k of sides){
      const low=[[0,.245,k*.051],[s*.121,.255,0],[s*.062,1.332,0],[0,1.36,k*.032]]
      f.plate(k===s?opal:silver,low,[s*.009,0,k*.009],jade,.075)
      f.plate(comet,[low[2],low[3],[0,1.62,0]],[s*.005,0,k*.005],opal,.088)
    }
    f.rod(jade,[0,.309,s*.056],[0,1.378,s*.034],.018,.008)
    for(let j=0;j<5;j++)f.rod(azure,[0,.39+j*.13,s*.058],[s*.045,.45+j*.13,s*.029],.015,.005,5)
  }
  facet(f,0,.229,-.036,.101,.128,.067,[teal,jade,gold])
  pupil(f,jade,.167)
}

const slashPose=new Euler(),slashRotation=new Quaternion()
function mooncut(a,{t,wind,strike,rest},time){
  const r=a.rig,step=a.phase*TAU,run=a.gait*(1-wind-strike-rest)
  const charge=wind*ease(t,0,.92)+strike*(1-ease(t,0,.22))
  const cut=strike*ease(t,0,.22)+rest*(1-ease(t,.12,.9))
  const hit=strike*pulse(t,.12,.12),breathe=.021*sin(time*3)
  const crouch=.09*charge+.105*cut+.08*hit+.127*a.c.slump
  r.chest.position.set(.047*sin(step)*run,1.37-crouch+breathe,-.16*cut)
  r.chest.rotation.set(.072*charge-.13*cut,-.66*charge+.62*cut+.12*run*cos(step),.08*(charge-cut))
  r.head.position.set(a.spot.x,a.spot.y,a.spot.z+.204)
  for(const s of sides){
    const upper=r['thigh'+s],lower=r['calf'+s]
    const lift=max(0,s*sin(step))*run,stance=-s*(.18*charge+.21*cut)
    // The knee folds forward. Shorten on the return step and compensate
    // vertical travel on the planted foot so the sole cannot clip the floor.
    const hip=.16+s*.46*run*cos(step)+stance+.43*lift+.24*charge+.19*cut
    const knee=-.26-.49*lift-.31*charge-.43*cut
    upper.rotation.x=hip;lower.rotation.x=knee
    upper.position.y=.115+.419*cos(hip)+.396*cos(hip+knee)+.12*lift
    r['boot'+s].rotation.x=-hip-knee
    r['mantle'+s].rotation.set(-.38*charge,.14*s*run,-s*.17*cut)
    const reach=s===1
    r['arm'+s].rotation.set(.11-.32*s*run*cos(step)+(reach ? .57 : 1.03)*charge+(reach ? .52 : -.48)*cut,
      reach ? .05*charge+.52*cut : .26*charge,s*(.19+.58*charge+.22*cut),'ZXY')
    r['fore'+s].rotation.x=.69+.13*run+(reach ? .28 : .54)*charge+.21*hit
    for(let j=0;j<4;j++)r['stream'+s+':'+j].rotation.set(
      -.136-.16*run-.123*cut+.12*sin(time*5-j*.82+s),.086*s,.19*s-.32*cut+.12*sin(time*4.5-j*.66))
  }
  // Use grip-space compensation: shoulder and hips can twist while the edge
  // stays in the cutting plane. Draw to the right, slash across and recover.
  slashPose.set(-1.94+1.32*charge-.05*cut,-.94-.61*charge+2.22*cut,
    -.36-.36*charge+.58*cut,'YXZ')
  slashRotation.setFromEuler(slashPose)
  r.sword.quaternion.copy(r.chest.quaternion).multiply(r.arm1.quaternion)
    .multiply(r.fore1.quaternion).invert().multiply(slashRotation)
}

export const species={
  prismid:{family:'ray',height:1.22,radius:2.6,build:prismid},
  dial:{family:'wing',height:1.27,radius:1.84,build:dial},
  warden:{family:'guard',height:2.19,radius:3.25,build:warden}
}
export const motion={prismid:refract,dial:rewind,warden:mooncut}
