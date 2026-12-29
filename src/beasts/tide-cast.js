// Three pelagic forms. Silhouette, articulation and skin share the same
// indexed batch. Only "focus" and its iris occupy the exposed hit centre.
import {TAU,sides,black,bone,gold} from './forge.js'
import {enamel,pupil} from './cast-tools.js'
import {ease,pulse} from './targets.js'

const {sin,cos,PI}=Math
const midnight=enamel(0x091933,0,.16),cobalt=enamel(0x12366b,.025,.48)
const reef=enamel(0x096b98,.07,.22),lagoon=enamel(0x23c6d0,.29,.28)
const aqua=enamel(0x36fff6,1.52,.17),acid=enamel(0xaafe5a,1.75,.1)
const coral=enamel(0xed4525,.04,.29),wine=enamel(0x590f32,.015,.26)
const red=enamel(0xb4143f,.02,.34),shell=enamel(0xffbd83,.14,.25)
const orchid=enamel(0xd953ec,.58,.23),iris=enamel(0x5833b1,.13,.28)
const dusk=enamel(0x272362,.045,.31),pearl=enamel(0xffb6ff,1.32,.09)
const silk=enamel(0x8493ff,.48,.2)
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))

// Fluted fin: a continuous membrane shares its leading and trailing edge
// with sharply tapered rays. Each lobe sinks between the supporting quills.
function fin(f,n,point,skin,trim,glow){
  f.grid(skin,5,n*5,(u,v)=>{
    const fold=sin(n*PI*v)**2
    const p=point(u*(1-.17*fold),v)
    p[3]=.61+u*.49-.22*fold
    return p
  })
  for(let i=0;i<=n;i++){
    const at=r=>point(r,i/n)
    f.path(trim,[[...at(.02),.042],[...at(.53),.028],[...at(1.08),.004]],.01,6)
    f.orb(glow,at(.96),.027,7,4)
  }
  f.path(glow,sample(n*5,v=>point(.97*(1-.17*sin(n*PI*v)**2),v)),.012,5)
}

function angler(f){
  f.bone('thorax','base',[0,.63,.05])
  f.shell(midnight,[[-.62,.26,.22],[-.48,.51,.42],[-.16,.654,.536],[.18,.59,.61],
    [.43,.474,.45],[.76,.28,.24],[.89,.14,.13]],26,.93,'z')
  f.orb(black,[0,-.241,-.384],[.49,.324,.36],22,10)
  // Vomer and paired upper fangs. Keep the central iris clear even at full gape.
  for(const s of sides){
    const at=(x,y,z)=>[s*x,y,z]
    f.on('thorax')
    f.path(reef,[[...at(.12,.24,-.51),.083],[...at(.42,.14,-.5),.131],
      [...at(.51,-.074,-.537),.073],[...at(.41,-.232,-.577),.036]],.08,9)
    f.path(aqua,[at(.146,.291,-.531),at(.42,.224,-.568),at(.56,-.025,-.538)],.017,6)
    for(let i=0;i<6;i++){
      const x=.116+.061*i,y=-.113+.08*sin(i*.76),z=-.698+.018*i
      f.path(bone,[[...at(x,y,z),.044],[...at(x*.94,y-.103,z-.044),.023],
        [...at(x*.78,y-.205-.08*(i%2),z-.027),.002]],.03,7)
    }
    for(let i=0;i<4;i++){
      const z=-.34+i*.175,x=.56+.05*sin(i*1.24)
      f.path(cobalt,[[...at(x*.53,.422,z+.12),.085],[...at(x,.127,z),.087],
        [...at(x*.93,-.211,z+.024),.063],[...at(x*.78,-.38,z+.12),.005]],.07,8)
      f.path(lagoon,[at(x*.68,.41,z+.144),at(x+.079,.14,z),at(x,-.22,z+.018)],.02)
    }
    f.bone('fin'+s,'thorax',at(.5,-.068,.15))
    fin(f,6,(u,v)=>at(u*(.88+.17*sin(PI*v))-.14*v*v,
      u*(.6*cos(v*PI)-.085)+.074*sin(PI*u),u*(.18+.62*v)+.18*v),reef,lagoon,aqua)
    // Paired barbel bones trace a rolling wave from cheeks to luminous hooks.
    for(let j=0;j<4;j++){
      const r=.046-.008*j
      f.bone('whisker'+s+':'+j,j?'whisker'+s+':'+(j-1):'thorax',
        j?[0,0,-.39]:at(.492,-.124,-.438))
      f.rod(lagoon,[0,0,.012],[0,0,-.398],r,r-.007,9)
      f.rod(aqua,[0,r,0],[0,r-.006,-.39],r*.29,r*.27,5)
      f.ring(aqua,[0,0,-.335],r,.013,'z',10,4)
      if(j===3){
        f.path(acid,[[0,0,-.368,.024],[0,-.04,-.488,.041],[0,-.123,-.446,.019],[0,-.106,-.396,.002]])
      }
    }
  }
  f.bone('jaw','thorax',[0,-.353,-.218])
  f.orb(reef,[0,-.091,-.282],[.486,.176,.407],22,8)
  const gum=t=>[.482*sin(t*PI),-.026+.065*sin(t*PI)**2,-.595*cos(t*PI)]
  f.path(cobalt,sample(18,t=>gum(t-.5)),.068,9)
  f.path(lagoon,sample(18,t=>{const [x,y,z]=gum(t-.5);return [x,y-.075,z-.028]}),.019)
  for(let i=-6;i<=6;i++){
    const [x,y,z]=gum(i/15),h=.187+.069*(i%2===0)
    f.rod(bone,[x,y,z],[x*.91,y+h,z+.03],.045,.002,7)
  }
  f.bone('lure','thorax',[0,.538,.031])
  const hook=t=>[.072*sin(t*PI),.732*sin(t*PI*.91),-.58+.58*cos(t*PI)]
  f.path(reef,sample(18,t=>[...hook(t),.061-.031*t]),.04,9)
  for(let j=1;j<8;j++)f.orb(aqua,hook(j/8),.049,8,4)
  f.bone('lantern','lure',hook(1))
  f.shell(acid,[[-.226,.003],[-.176,.094],[-.102,.112],[-.016,.05],[0,.01]],14)
  f.ring(aqua,[0,-.069,0],.125,.017,'y',19)
  for(let j=0;j<3;j++){
    f.bone('tail'+j,j?'tail'+(j-1):'thorax',j?[0,0,.307]:[0,0,.63])
    const r=.273-.059*j
    f.shell(cobalt,[[0,r,r],[.117,r*.94,r*1.13],[.33,r-.066,r*.79]],13,1,'z')
    f.ring(j===0?gold:lagoon,[0,0,.092],r,.027,'z',14)
    for(const s of sides)f.orb(aqua,[s*r,0,.16],[.025,.032,.09],8,4)
  }
  f.bone('fluke','tail2',[0,0,.24])
  fin(f,6,(u,v)=>[.048*sin(v*TAU)*u,u*(v-.5)*1.45,u*(.84-.37*sin(PI*v))],reef,lagoon,aqua)
  pupil(f,acid,.22)
}

function stalk(a,{t,wind,strike,rest},time){
  const r=a.rig,beat=time*3.15+.426*a.gait*sin(TAU*a.phase)
  const ready=wind*ease(t)+strike*(1-ease(t,0,.12))
  const pull=strike*ease(t,0,.12)+rest*(1-ease(t))
  const bite=strike*pulse(t,.12,.12)
  r.thorax.position.set(0,a.spot.y,a.spot.z+.68)
  r.thorax.rotation.set(.039*sin(beat)-.093*ready+.058*pull,.039*sin(beat*.64),.05*cos(beat))
  r.jaw.rotation.x=-.21-.39*ready-.064*sin(beat)-.37*bite+.13*pull
  r.lure.rotation.set(.11*cos(beat*.67)+.37*ready-.145*pull,.21*pull,.305*sin(time*1.71)*(1-ready))
  r.lantern.scale.setScalar(1+.32*ready+.72*bite+.125*sin(time*6))
  for(const s of sides){
    r['fin'+s].rotation.set(.13*sin(beat),s*(-.33-.32*ready+.48*bite),s*(.23*sin(beat)-.18*pull))
    for(let j=0;j<4;j++){
      const q=r['whisker'+s+':'+j]
      q.rotation.set((j===0?-.38:.11)+.18*cos(beat-.75*j)*(1-ready)-.09*pull,
        s*((j===0?-.79:.27)*(1-.69*bite)+.166*sin(time*3-.86*j)*(1-ready)),0)
    }
  }
  for(let j=0;j<3;j++)r['tail'+j].rotation.y=.345*sin(beat-j*.78)*(1-.64*ready)
  r.fluke.rotation.y=.58*sin(beat-2.22)
}

// The crab strikes in two beats. The serrated fingers hinge at the heel of
// each claw, so the full silhouette tells which side still has an attack.
function crab(f){
  f.bone('chitin','base',[0,1.02,.045])
  f.shell(wine,[[-.5,.21,.25],[-.34,.56,.48],[.035,.724,.58],[.42,.58,.43],[.69,.26,.2]],22,.83)
  f.shell(coral,[[.03,.78,.57],[.15,.87,.635],[.34,.77,.606],[.566,.533,.45],[.69,.26,.243],[.73,.025,.021]],22,.76)
  for(let j=0;j<4;j++){
    const y=.085-.133*j,w=.46-.052*j,z=-.496+.069*j
    f.plate(j?red:coral,[[-w,y,z],[0,y+.067,z-.13],[w,y,z],[w*.61,y-.147,z],[0,y-.236,z-.099],[-w*.61,y-.147,z]],[0,.027,-.1],shell)
  }
  for(const s of sides){
    const at=(x,y,z)=>[s*x,y,z]
    f.on('chitin')
    f.plate(red,[at(.07,.28,-.65),at(.64,.48,-.44),at(.93,.27,-.22),at(.74,-.037,-.38),at(.2,.024,-.6)],at(.055,.07,-.151),coral)
    f.path(aqua,[at(.13,.167,-.711),at(.485,.237,-.683),at(.757,.235,-.505),at(.88,.274,-.325)],.024,7)
    for(let j=0;j<4;j++){
      const z=-.235+j*.224,y=.192+.092*j
      f.path(coral,[[...at(.59,y,z),.159],[...at(.872-.051*j,y+.125,z+.037),.101],
        [...at(1.148-j*.115,y+.376+.057*j,z+.101),.003]],.08,9)
      f.orb(shell,at(.73-.038*j,y+.165,z-.037),.055,8,5)
    }
    for(let j=0;j<4;j++){
      const q=j-1.5,z=q*.265,x=.594-.098*q*q
      f.bone('leg'+s+':'+j,'base',at(.39,.716,.084+q*.19))
      f.rod(wine,[0,0,0],at(x,.224,z),.132,.09)
      f.path(coral,[[...at(.011,.041,0),.096],[...at(x*.64,.214,z*.65),.102],[...at(x+.115,.374,z*1.13),.006]])
      f.bone('shin'+s+':'+j,'leg'+s+':'+j,at(x,.224,z))
      f.orb(black,[0,0,0],.126)
      f.path(red,[[0,0,0,.077],[...at(.195,-.197,z*.37),.134],[...at(.305,-.552,z*.59),.072],[...at(.291,-.934,z*.74),.003]],.1,8)
      f.path(shell,[[...at(.11,.022,0),.037],[...at(.303,-.176,z*.37),.051],[...at(.351,-.59,z*.611),.008]])
      f.orb(aqua,at(.275,-.083,z*.235),.046,7,4)
    }
    f.bone('cleaver'+s,'chitin',at(.527,.004,-.302))
    f.rod(black,[0,0,.06],at(.13,0,-.57),.133,.167)
    f.orb(red,at(.134,0,-.502),[.281,.263,.312],16,9)
    f.orb(coral,at(.194,.046,-.654),[.267,.279,.335],16,9)
    f.path(coral,[[...at(.289,.09,-.724),.187],[...at(.375,.068,-1.052),.139],
      [...at(.345,.02,-1.293),.089],[...at(.161,-.033,-1.511),.002]],.08,11)
    f.path(shell,[[...at(.333,.197,-.774),.076],[...at(.418,.168,-1.054),.06],
      [...at(.373,.082,-1.288),.048],[...at(.154,-.03,-1.519),.003]])
    for(let j=0;j<3;j++){
      const z=-.972-j*.127
      f.rod(bone,at(.308,.023,z),at(.133,.01,z-.037),.071,.001,6)
      f.rod(red,at(.321,.111,z+.384),at(.566,.283,z+.459),.086,.003)
    }
    f.ring(gold,at(.18,0,-.479),.275,.032,'z',18)
    f.ring(aqua,at(.18,0,-.525),.275,.021,'z',18)
    f.bone('nipper'+s,'cleaver'+s,at(.012,-.054,-.761))
    f.path(red,[[0,0,0,.126],[...at(-.064,.004,-.244),.114],
      [...at(.002,-.023,-.477),.093],[...at(.144,.016,-.732),.004]],.12,10)
    f.path(aqua,[at(-.061,.087,-.063),at(-.064,.116,-.239),at(-.003,.064,-.477),at(.137,.031,-.72)],.023)
    for(let j=0;j<3;j++)f.rod(shell,at(-.038,0,-.17-j*.14),at(.133,.012,-.218-j*.14),.067,.001)
  }
  f.bone('crest','base',[0,1.93,-.033])
  f.orb(wine,[0,0,.048],[.37,.299,.289],18,9)
  for(const s of sides){
    f.path(coral,[[s*.21,.04,.043,.135],[s*.364,.161,.03,.084],[s*.483,.417,.074,.003]])
    f.rod(shell,[s*.19,-.17,-.068],[s*.096,-.371,-.219],.069,.002)
  }
  pupil(f,aqua,.211)
}

function shear(a,{t,wind,strike,rest},time){
  const r=a.rig,step=TAU*a.phase,walk=a.gait,side=a.c.side
  const brace=wind*ease(t)+strike+rest*(1-ease(t))+.54*a.c.slump
  const cut=strike*(pulse(t,.12,.12)-pulse(t,.62,.15))*side
  r.chitin.position.set(.031*sin(step)*walk,1.02-.13*brace+.027*sin(2*step)*walk,.045-.115*Math.abs(cut))
  r.chitin.rotation.set(.053*cos(time*3)+.09*brace,.36*cut,.046*cos(step)*walk)
  r.crest.position.set(a.spot.x,a.spot.y,a.spot.z+.148)
  r.crest.rotation.z=.136*cut
  for(const s of sides){
    const at=s===side?.12:.62
    const pass=strike*ease(t,at-.12,at)+rest*(1-ease(t))
    // The first claw draws back before the second sweeps past it.
    const tuck=s===side?(strike*ease(t,.23,.51)+rest*(1-ease(t))):0
    const load=brace-pass
    r['cleaver'+s].scale.z=1-.29*tuck
    r['cleaver'+s].rotation.set(.04*sin(time*4+s)+.25*load-.042*pass-.17*tuck,
      s*(-.612-.618*load+1.19*pass-.84*tuck),s*(.841+.189*load-.994*pass))
    r['nipper'+s].rotation.y=s*(.56+.46*load-.545*pass+.071*sin(time*3+s)*(1-brace))
    for(let j=0;j<4;j++){
      const b=step+PI*(j+(s+1)*.5),rise=walk*Math.max(0,sin(b))
      const lift=.22*rise-.105*brace
      // Solve the planted toe on the support plane. The inner two legs
      // have longer femurs than the outer two, hence separate corrections.
      const x=.594-.098*(j-1.5)**2
      const dy=.716+x*sin(lift)+.224*cos(lift)-.19*rise
      const bend=Math.acos(Math.min(1,dy/.97828))-.302
      r['leg'+s+':'+j].rotation.set(0,.287*s*cos(b)*walk,s*lift)
      r['shin'+s+':'+j].rotation.z=s*(bend-lift)
    }
  }
}

// A scalloped umbrella, radial canals and a second, travelling ring below
// the bell. Its centre stays open through the compression and release.
function jelly(f){
  const arc=(a,r,y)=>[r*sin(a),y,-r*cos(a)]
  const canopy=(u,v)=>{
    const a=u*TAU,b=v*1.744,fold=sin(5*a)**2
    const r=(.752-.091*fold)*sin(b)
    const y=.165+.505*cos(b)+.083*v*v*fold+.165*v**3*cos(a)**8
    return [...arc(a,r,y),1.28-.48*fold-.31*v]
  }
  f.bone('bell','base',[0,.67,0])
  f.orb(dusk,[0,.044,0],[.56,.423,.51],24,11)
  f.grid(iris,60,11,(u,v)=>canopy(u,.837*v))
  f.grid(orchid,60,3,(u,v)=>canopy(u,.837+v*.163))
  f.path(pearl,sample(60,u=>canopy(u,1).slice(0,3)),.018)
  for(let i=0;i<10;i++){
    const a=i*TAU/10
    f.path(i%2?silk:aqua,sample(9,v=>[...canopy(i/10,v).slice(0,3),.011+v*.014]))
    const p=canopy(i/10,1).slice(0,3)
    f.orb(pearl,p,[.044,.074,.044],7,5)
    for(let j=0;j<3;j++){
      f.orb(orchid,arc(a+.306,.623-.046*j,.379+.07*j),.022+.009*j,7,4)
    }
  }
  f.orb(orchid,[0,.66,0],[.159,.094,.159],14,7)
  f.ring(pearl,[0,.702,0],.134,.024,'y',18)
  f.shell(iris,[[-.469,.001],[-.393,.22],[-.276,.364],[-.093,.505],[.093,.54]],20)
  f.ring(aqua,[0,-.29,0],.37,.025,'y',28)
  f.bone('ripple','bell',[0,-.334,0])
  f.ring(aqua,[0,0,0],.594,.017,'y',42)
  for(let i=0;i<6;i++){
    f.on('ripple')
    f.ring(pearl,[0,.022,0],.668,.014,'y',10,5,i*PI/3,.646)
    const a=(i+.5)*PI/3
    for(let j=0;j<3;j++){
      const k='ribbon'+i+':'
      f.bone(k+j,j?k+(j-1):'bell',j?[0,-.305,0]:arc(a,.454,-.134))
      const frill=(u,v)=>{
        const t=j+v,w=(.016+.122*sin((t+.34)*2.69)**2)*(1-.16*t)
        const x=(2*u-1)*w,b=t*2.08
        return [x*cos(b),-.305*v,x*sin(b)+.026*sin(TAU*u),1-.35*v]
      }
      f.grid(j%2?orchid:silk,6,6,frill)
      f.path(pearl,sample(6,v=>frill(1,v).slice(0,3)),.011,5)
    }
  }
  for(let i=0;i<4;i++){
    const a=(i+.5)*PI/2
    for(let j=0;j<4;j++){
      const k='tassel'+i+':',r=.035-j*.006
      f.bone(k+j,j?k+(j-1):'bell',j?[0,-.355,0]:arc(a,.248,-.269))
      f.rod(orchid,[0,0,0],[0,-.36,0],r,r-.006,7)
      f.orb(j===3?aqua:pearl,[0,-.35,0],j===3?[.045,.104,.045]:.033,8,4)
    }
  }
  pupil(f,pearl,.198)
}

function bloom(a,{t,wind,strike,rest},time){
  const r=a.rig,beat=3.45*time
  const prestretch=wind*ease(t)+strike*(1-ease(t,0,.12))
  const release=strike*ease(t,0,.12)+rest*(1-ease(t))
  const surge=strike*pulse(t,.12,.12),breathe=sin(beat)*.046
  const width=1+breathe-.152*prestretch+.237*surge+.075*release
  r.bell.position.set(0,a.spot.y,a.spot.z+.49)
  r.bell.scale.set(width,1-breathe+.241*prestretch-.293*surge-.063*release,1)
  r.ripple.scale.setScalar(1-.33*prestretch+1.12*surge+.479*release)
  r.ripple.position.y=-.37+.041*sin(beat)-.162*release
  r.ripple.rotation.y=time*1.86
  for(let i=0;i<6;i++){
    const angle=(i+.5)*PI/3
    for(let j=0;j<3;j++){
      const theta=beat-j*.92+i*.56
      const s=(j===0?.47+.53*release:.009)+.267*sin(theta)*(1-prestretch)
      r['ribbon'+i+':'+j].rotation.set(s*cos(angle)-.164*a.gait,.153*cos(theta),s*sin(angle))
    }
  }
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const angle=(i+.5)*PI/2,b=beat*.81-j*.74+i
    const s=(j===0?.26+.473*release:0)+.192*sin(b)
    r['tassel'+i+':'+j].rotation.set(s*cos(angle)-.093*a.gait,0,s*sin(angle)+.128*cos(b))
  }
}

export const species={
  angler:{family:'ray',height:1.22,radius:2.9,build:angler},
  crab:{family:'guard',height:2.19,radius:3.45,build:crab},
  jelly:{family:'wing',height:1.27,radius:2.9,build:jelly}
}
export const motion={angler:stalk,crab:shear,jelly:bloom}
