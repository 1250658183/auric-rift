// Dune corsairs. A hammered sunwheel and stepped cloth hems tie the three
// silhouettes together. All dimensions in metres, forward is local -Z.
import {detailRigs} from '../detail-rigs.js'
import {sides,TAU,black,bronze,bone,gold,pale,leather,sun,white,crimson,joint,ribbon} from './forge.js'
import {ease,pulse} from './targets.js'
import {enamel,pupil} from './cast-tools.js'
const {sin,cos,PI}=Math
const lapis=enamel(0x1b3263),iris=enamel(0x593ca0),amethyst=enamel(0xa643db,.12)
const boltLight=enamel(0xff61dc,1.58),carbon=enamel(0x242539),ochre=enamel(0xf16c19,.09)
const rust=enamel(0xa62b16),linen=enamel(0xf4d69f,.02,.09),coral=enamel(0xfa2238,.14,.16)
const flag=enamel(0xc31630,0,.035),jade=enamel(0x088083),mint=enamel(0x6affe9,1.44)
const slate=enamel(0x182437),cherry=enamel(0x5d112a)

function badge(f,x,y,z,r,light){
  f.orb(black,[x,y,z],[r,r,.024],10,5)
  f.ring(gold,[x,y,z-.017],r,.013,'z',16,4)
  for(let i=0;i<8;i++){
    const theta=TAU*i/8
    const pt=(d,k=0)=>[x+r*d*cos(theta+k),y+r*d*sin(theta+k),z-.028]
    f.plate(i%2?pale:light,[pt(.26,-.36),pt(i%2?.85:1.14),pt(.26,.36)],[0,0,-.015],gold,0)
  }
  f.orb(light,[x,y,z-.048],r*.24,8,5)
}

// Split recurves carried under the primary spar. A rail is driven through
// each limb instead of pointing the whole wing at a distant target.
function kestrel(f){
  f.bone('thorax','base',[0,.66,.02])
  f.orb(lapis,[0,-.03,.03],[.385,.364,.588],18,10)
  f.shell(iris,[[-.39,.245,.243],[-.22,.396,.353],[.08,.414,.374],[.326,.32,.271],[.61,.122,.141]],18,.78,'z')
  for(let j=0;j<4;j++){
    const z=-.284+j*.151,r=.379-Math.abs(j-1)*.032
    f.ring(j%2?gold:amethyst,[0,0,z],r,.028,'z',18,5,.14,PI-.28)
  }
  for(const s of sides){
    for(let j=0;j<3;j++){
      const x=.145+j*.079,z=-.322+.086*j
      f.plate(j===1?amethyst:lapis,[[s*(x-.123),-.042,z],[s*(x+.079),-.05,z-.018],
        [s*(x+.053),-.263,z+.017],[s*(x-.052),-.421+j*.041,z-.014]],
        [0,-.032,-.068],gold)
    }
  }
  badge(f,0,-.243,-.347,.108,boltLight)
  f.bone('tail','thorax',[0,.027,.43])
  for(let j=-3;j<=3;j++){
    const x=.12*j,end=.864-Math.abs(j)*.091
    f.plate(j%2?iris:amethyst,[[x*.11-.056,.019,0],[x-.087,-.018,end-.15],[x,-.06,end],
      [x+.087,-.018,end-.15],[x*.11+.056,.019,0]],[0,.052,0],pale)
    f.rod(boltLight,[x*.19,-.008,.13],[x,-.065,end-.05],.013,.005,5)
  }
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.bone('talon'+s,'thorax',p(.199,-.23,.102))
    f.path(bronze,[[0,0,0,.066],[s*.036,-.129,.094,.078],[0,-.284,.046,.038]],.05,7)
    f.ring(pale,[0,-.244,.058],.059,.012,'y',9,4)
    for(let j=-1;j<=1;j++)f.path(bone,[[0,-.277,.046,.025],[j*.057,-.301,-.027,.023],[j*.07,-.366,-.05,.002]])
    f.bone('wing'+s,'thorax',p(.285,.075,-.074))
    f.orb(gold,[0,0,0],[.187,.164,.209],12,7)
    f.plate(iris,[p(0,.119,-.182),p(.438,.228,-.218),p(.79,.253,.051),p(.627,.13,.37),p(.012,.096,.266)],[0,.085,-.064],pale)
    f.path(gold,[[0,.08,-.19,.071],[s*.412,.19,-.237,.084],[s*.788,.24,-.064,.053]],.04,8)
    for(let j=0;j<4;j++){
      const x=.086+.166*j
      f.plate(j%2?amethyst:iris,[p(x-.109,.088,-.177),p(x+.091,.149,-.171),p(x+.221,-.22,.123),p(x+.162,-.348,.128)],
        [0,-.011,-.086],pale)
      f.rod(boltLight,p(x,.012,-.163),p(x+.161,-.249,.072),.015,.006,5)
    }
    f.bone('feathers'+s,'wing'+s,p(.718,.222,-.057))
    for(let j=0;j<7;j++){
      const a=j*.191-.12,reach=1.103-.034*j
      const x=reach*cos(a),y=.112-.091*j,z=reach*sin(a)
      const u=(dx,dy,dz)=>p(x+dx,y+dy,z+dz)
      f.plate([linen,amethyst,iris][j%3],[p(0,.046,-.101),u(-.159,.054,-.115),u(.012,.004,-.058),u(-.119,-.052,.103),p(.01,-.096,.104)],
        [0,.055,-.098],j===0?pale:gold)
      f.rod(j%2?boltLight:lapis,p(.06,-.008,-.033),u(-.065,.013,-.079),.024,.006,6)
      f.rod(pale,u(-.294,.031,-.127),u(-.196,-.041,.036),.011,.012,5)
    }
    f.bone('bow'+s,'wing'+s,p(.513,-.103,-.046))
    f.rod(black,[0,0,-.512],[0,0,.315],.061,.095)
    f.ring(gold,[0,0,-.374],.079,.023,'z',10,5)
    f.ring(iris,[0,0,-.062],.106,.034,'z',12,5)
    for(const j of sides){
      const end=p(j*.073,j*.396,-.192)
      f.path(gold,[[0,0,-.436,.043],[j*s*.047,j*.16,-.477,.042],[j*s*.069,j*.319,-.332,.024],[...end,.008]],.02,7)
      f.path(iris,[[0,0,-.385,.044],[j*s*.048,j*.195,-.394,.071],[...end,.011]],.05,7)
      if(!detailRigs)f.rod(boltLight,end,[0,0,.234],.009,.005,5)
    }
    f.bone('bolt'+s,'bow'+s)
    f.rod(pale,[0,0,-.59],[0,0,.31],.024,.013)
    f.rod(boltLight,[0,0,-.548],[0,0,-.743],.084,.002,6)
    f.ring(white,[0,0,-.554],.054,.016,'z',8,4)
  }
  // The face frame rides the authoritative focus without changing its axes.
  pupil(f,boltLight,.178)
  f.orb(iris,[0,.037,.246],[.292,.239,.249],16,9)
  f.path(gold,[[0,-.133,.073,.082],[0,-.226,-.152,.087],[0,-.31,-.19,.041],[0,-.379,-.153,.003]],.08,10)
  for(const s of sides){
    f.plate(linen,[[s*.028,.199,.023],[s*.416,.326,.164],[s*.331,.077,.11],[s*.177,-.11,.052]],
      [0,.024,-.081],gold)
    f.path(amethyst,[[s*.106,.179,.141,.076],[s*.26,.313,.357,.061],[s*.295,.389,.535,.002]],.05,7)
    f.rod(boltLight,[s*.131,.203,-.005],[s*.386,.302,.107],.019,.006)
  }
}

function volley(a,{t,wind,strike,rest},time){
  const r=a.rig,brace=wind*ease(t,.04,.8)+strike*(1-.48*ease(t,.38,.98))+.52*rest*(1-ease(t))
  const bank=sin(time*2.8)*(1-brace)
  const beat=sin(time*6.2)*(1-brace)
  // One three-bolt spread. Both stocks kick together at the server release.
  const recoil=strike*pulse(t,.12,.12)
  r.thorax.position.set(0,.66+.038*beat-.073*brace-.103*a.c.slump,.02+.115*recoil)
  r.thorax.rotation.set(-.194*brace+.04*beat+.292*recoil,.035*bank,.094*bank)
  r.tail.rotation.set(.09+.114*beat+.32*brace,.19*bank,0)
  for(const s of sides){
    r['talon'+s].rotation.x=-.29-.85*brace+.147*bank
    r['wing'+s].rotation.set(-.14*beat,s*(-.32+.25*brace),s*(.077+.39*beat-.27*brace+.145*recoil))
    r['feathers'+s].rotation.set(.085*bank,s*(-.44+.42*brace),s*(.24*cos(time*6.2)*(1-brace)+.52*brace))
    const bow=r['bow'+s]
    bow.rotation.set(.121*brace-.3*beat,s*(.24-.218*brace),s*(.43*(1-brace)+.27*recoil))
    bow.position.z=-.046+.14*recoil
    r['bolt'+s].position.z=.21*brace-.4*recoil
  }
}

export const species={
  kestrel:{family:'wing',height:1.27,radius:2.65,build:kestrel},
  jackal:{family:'hound',height:1.28,radius:2.45,build:jackal},
  banner:{family:'guard',height:2.19,radius:3.75,build:banner}
}
export const motion={kestrel:volley,jackal:pounce,banner:command}

// The chase animal has an arched spine and four independent hocks. The
// front knees lead and the rear knees trail, making opposite folds.
function jackal(f){
  f.bone('back','base',[0,.678,0])
  f.shell(carbon,[[-.635,.161,.184,0,.09],[-.427,.307,.331,0,.061],
    [-.157,.293,.282],[.136,.193,.183,0,.046],[.409,.269,.251],[.603,.132,.122]],16,.83,'z')
  for(let j=0;j<6;j++){
    const z=j*.156-.434,r=[.31,.297,.258,.214,.227,.266][j]
    f.ring(j%2?bronze:gold,[0,.041,z],r,.027,'z',14,5)
    f.plate(j%2?ochre:rust,[[-r,.08,z],[0,r+.126,z-.132],[r,.08,z],[0,r+.056,z+.188]],[0,.104,0],pale)
    f.rod(sun,[0,r+.136,z-.093],[0,r+.142,z+.09],.025,.009,6)
  }
  f.orb(rust,[0,.051,-.46],[.368,.319,.268],15,8)
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.on('back')
    for(let i=0;i<4;i++){
      const x=.183+.042*i,y=.262-.103*i
      f.plate(i%2?rust:ochre,[p(x-.14,y,-.654),p(x+.045,y+.08,-.446),p(x+.146,y+.179,-.022),
        p(x+.101,y-.031,-.131),p(x-.069,y-.1,-.578)],[s*.049,.039,-.041],pale)
    }
    for(let j=0;j<2;j++){
      const id=s+':'+j
      f.bone('hip'+id,'base',p(j?.19:.241,.665,j?.394:-.356))
      joint(f,.317,.147,j?rust:ochre)
      f.plate(ochre,[p(.04,.096,-.126),p(.04,.111,.121),p(.079,-.113,.149),p(.064,-.351,-.039)],
        p(.096,0,0),pale)
      f.bone('hock'+id,'hip'+id,[0,-.317,0])
      joint(f,.296,.091,carbon,true)
      f.rod(gold,[0,-.181,0],[0,-.252,0],.09,.078,10)
      f.bone('paw'+id,'hock'+id,[0,-.296,0])
      f.orb(rust,[0,.006,-.056],[.119,.083,.149])
      for(let k=-1;k<=1;k++){
        const x=.066*k
        f.orb(ochre,[x,-.018,-.14],[.053,.052,.088],7,4)
        f.rod(bone,[x,-.009,-.178],[x*1.14,-.07,-.283+Math.abs(x)*.5],.035,.003,6)
      }
    }
  }
  for(let j=0;j<4;j++){
    f.bone('tail'+j,j?'tail'+(j-1):'back',[0,j?0:.078,j?.219:.498])
    f.rod(carbon,[0,0,0],[0,0,.235],.081,.067)
    f.ring(gold,[0,0,.03],.083,.014,'z',10,4)
    for(const s of sides){
      f.plate(j===3?linen:ochre,[[0,-.081,0],[s*.095,0,-.022],[s*.071,.092,.359],[0,-.056,.169]],
        [s*.058,.041,0],j%2?gold:rust)
    }
    f.rod(sun,[0,.069,.04],[0,.101,.305],.022,.009,6)
  }
  pupil(f,sun,.159)
  f.orb(carbon,[0,-.05,.156],[.268,.258,.226],14,8)
  f.path(ochre,[[0,-.081,.147,.198],[0,-.156,-.086,.136],[0,-.195,-.262,.092]],.1,10)
  f.orb(black,[0,-.167,-.272],[.112,.07,.09])
  f.bone('jaw','focus',[0,-.236,.102])
  f.path(rust,[[0,0,0,.097],[0,-.051,-.135,.076],[0,-.049,-.378,.055]],.1,9)
  for(const s of sides){
    f.on('focus')
    const p=(x,y,z)=>[x*s,y,z]
    f.plate(linen,[p(.113,.159,-.004),p(.31,.21,.189),p(.287,-.159,.169),p(.111,-.263,-.128),p(.157,-.061,-.042)],
      [s*.049,0,-.09],gold)
    f.rod(sun,p(.185,.073,-.064),p(.313,.098,.031),.021,.006)
    for(let i=0;i<3;i++)f.rod(bone,p(.107,-.198,-.214+.073*i),p(.109,-.38+.046*i,-.239+.072*i),.034,.003)
    f.bone('ear'+s,'focus',p(.153,.138,.152))
    f.plate(carbon,[p(-.115,-.077,0),p(.067,-.089,0),p(.151,.186,.026),p(.118,.567,.056),p(-.093,.21,.018)],
      [0,0,.103],gold)
    f.plate(ochre,[p(-.059,.017,-.02),p(.083,.055,-.018),p(.107,.454,.028),p(-.053,.171,-.006)],
      [0,0,-.052],linen)
    f.ring(pale,p(.119,.13,.022),.066,.015,'z',13,5)
  }
}
function pounce(a,{t,wind,strike,rest},time){
  const r=a.rig,cycle=a.phase*TAU
  const crouch=wind*ease(t)+strike*(1-ease(t,0,.18))
  const run=strike*ease(t,0,.18)*(1-ease(t,.79,1))
  const skid=strike*ease(t,.79,1)+rest*(1-ease(t))
  const stride=a.gait*(1-wind-strike-rest)
  const dip=.213*crouch+.154*skid+.082*run+.143*a.c.slump
  // Keep the raised collar behind the eye even as the muzzle pulls back.
  const spineZ=a.spot.z+.79
  r.back.position.set(0,.678-dip+.035*cos(2*cycle)*stride,spineZ)
  r.back.rotation.set(-.231*crouch-.196*run-.12*skid,.058*sin(cycle)*stride,0)
  r.jaw.rotation.x=-.053-.12*crouch-.44*run-.21*skid-.057*sin(time*4)
  for(const s of sides){
    r['ear'+s].rotation.set(.29+.96*run+.37*crouch+.046*cos(time*5+s),0,-s*(.23+.15*skid))
    for(let j=0;j<2;j++){
      const id=s+':'+j,hip=r['hip'+id],dir=j?-1:1
      const phase=cycle+PI*j+s*PI/2
      const lift=.169*stride*Math.max(0,sin(phase))+.197*run
      const bend=.306+.576*crouch+.383*skid+.16*a.c.slump
      const sweep=.438*cos(phase)*stride+dir*(.92*run+.42*skid)
      const k=sweep-dir*bend,h=dir*(2*bend+lift)
      hip.rotation.x=k
      hip.position.y=.078+.317*cos(k)+.296*cos(k+h)+lift
      hip.position.z=(j?.394:-.356)+spineZ
      hip.position.x=s*((j?.19:.241)+.075*run+.038*crouch)
      r['hock'+id].rotation.x=h
      r['paw'+id].rotation.x=-k-h+.37*run
    }
  }
  for(let j=0;j<4;j++){
    const wag=sin(time*3.6-.47*j)
    r['tail'+j].rotation.set((j===0?-.65:.26)*(1-run)-.24*crouch+.088*wag,.238*wag*(1-run),0)
  }
}

// The sunburst and stitched borders are part of the same deforming sail.
// Project every inlay through the cloth function so motifs can't peel off
// when the pole is whipped round or the standard reverses on recovery.
function standard(f){
  f.rod(leather,[0,-.874,0],[0,1.692,0],.043,.039,10)
  for(const h of [-.828,-.261,.199,.686,1.511,1.629]){
    f.rod(gold,[0,h-.03,0],[0,h+.03,0],.064,.064,10)
    f.ring(pale,[0,h,0],.065,.009,'y',12,4)
  }
  f.rod(gold,[0,-.827,0],[0,-.954,0],.069,.012)
  f.rod(bronze,[0,1.651,0],[0,1.872,0],.083,.033)
  badge(f,0,1.784,0,.138,mint)
  f.plate(jade,[[-.093,1.888,0],[0,2.17,0],[.093,1.888,0],[0,1.824,0]],[0,0,-.066],pale)
  const span=.302
  for(let j=0;j<5;j++)f.bone('banner'+j,j?'banner'+(j-1):'pole',j?[span,0,0]:[.017,1.592,0])
  for(let j=0;j<5;j++){
    f.on('banner'+j)
    const point=(u,v,depth=0)=>{
      const t=(u+j)/5,k=10*t+v*1.16
      const end=j===4?.427*u*(1-Math.abs(2*v-1)):0
      const fold=.074*sin(k)+.036*sin(k*1.8)
      return [span*u-end,-v*.991-.099*sin(t*PI)+.054*sin(7*t+v),fold-depth,
        .83+.22*cos(k),j<4?['banner'+(j+1),u]:null]
    }
    for(const [lo,hi,m] of [[0,.049,gold],[.049,.113,cherry],[.113,.136,linen],
        [.136,.864,j===4?coral:flag],[.864,.887,linen],[.887,.951,cherry],[.951,1,pale]]){
      f.grid(m,6,hi-lo>.2?16:1,(u,v)=>point(u,lo+(hi-lo)*v))
    }
    for(const s of sides){
      const edge=s===1?.081:.919
      f.grid(pale,4,1,(u,v)=>point(.19+.62*u,edge+(2*v-1)*(.034-.068*Math.abs(u-.5)),.006))
      if(j===4)continue
      const stripe=(m,lo,hi)=>f.grid(m,8,3,(u,v)=>{
        const x=Math.abs((u+j)*.5-1)
        const peak=1-x
        const y=(lo+v*(hi-lo))*peak
        return point(u,.5+s*y,.011)
      })
      stripe(linen,.29,.349)
      stripe(cherry,.07,.26)
      stripe(mint,.035,.067)
      for(let i=0;i<2;i++){
        f.grid(gold,4,1,(u,v)=>point((i+.5+(2*u-1)*.43*(1-v))/2,
          .5+s*(.347-v*.092),.007))
      }
    }
  }
}
function banner(f){
  f.bone('chest','base',[0,1.003,0])
  f.shell(slate,[[-.146,.346,.252],[.14,.306,.219],[.439,.446,.271],[.591,.469,.241],[.726,.199,.151]],16,.65)
  for(let j=0;j<4;j++){
    const y=j*.119+.055,w=.328+.044*j
    f.plate(j%2?jade:carbon,[[-w,y+.095,-.135],[0,y+.065,-.26],[w,y+.095,-.135],
      [.78*w,y-.007,-.188],[0,y-.093,-.271],[-.78*w,y-.007,-.188]],[0,0,-.069],gold)
  }
  f.shell(flag,[[-.084,.389,.293],[.028,.396,.275],[.109,.36,.236]],16,.72)
  badge(f,0,.412,-.323,.174,mint)
  badge(f,0,.015,-.282,.109,pale)
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    f.on('chest')
    f.orb(cherry,p(.41,.491,.005),[.238,.181,.246],12,7)
    for(let j=0;j<3;j++){
      const y=.419+j*.086,x=.639+j*.05
      f.plate([jade,coral,linen][j],[p(.286,y+.079,-.139),p(.417,y+.12,.189),
        p(x+.056,y+.128,.222),p(x,y+.028,-.254),p(.418,y-.043,-.267)],[s*.051,.089,-.047],gold)
    }
    f.plate(jade,[p(.056,.01,-.268),p(.38,-.01,-.126),p(.52,-.371,-.131),
      p(.291,-.519,-.231),p(.092,-.283,-.281)],[s*.044,0,-.061],gold)
    ribbon(f,'cape'+s+':','chest',p(.268,.553,.236),1.301,.189,4,s===1?flag:cherry)
    f.bone('thigh'+s,'base',p(.185,.893,0))
    joint(f,.413,.177,carbon)
    f.bone('shin'+s,'thigh'+s,[0,-.413,0])
    joint(f,.39,.151,jade,true)
    f.bone('boot'+s,'shin'+s,[0,-.39,0])
    f.shell(slate,[[-.093,.149,.231,0,-.058],[-.014,.151,.245,0,-.067],[.119,.101,.133]],10,.56)
    f.rod(bronze,[0,0,-.117],[0,.032,-.354],.124,.027)
    f.bone('arm'+s,'chest',p(.438,.476,-.02))
    joint(f,.35,.143,crimson)
    f.bone('elbow'+s,'arm'+s,[0,-.35,0])
    joint(f,.324,.126,jade,true)
    f.bone('fist'+s,'elbow'+s,[0,-.324,0])
    f.orb(leather,[0,0,0],.134,11,7)
    for(let j=-1;j<=1;j++)f.orb(bronze,[0,j*.063,-.081],[.107,.044,.067],8,5)
  }
  ribbon(f,'sash','chest',[0,-.041,-.308],.638,.128,3,flag)
  f.bone('pole','fist1')
  standard(f)
  f.bone('sabre','fist-1')
  f.rod(black,[0,-.261,0],[0,.216,0],.05,.049,10)
  f.rod(gold,[-.21,.161,0],[.196,.161,0],.047,.041,9)
  f.ring(gold,[0,.178,0],.107,.023,'z',14,4)
  f.plate(linen,[[-.057,.177,0],[.066,.177,0],[.165,.816,0],[.118,1.083,0],[-.18,1.428,0],[-.046,.861,0]],
    [0,0,-.064],gold)
  f.path(mint,[[0,.202,-.044,.021],[.098,.859,-.051,.029],[.067,1.09,-.047,.022],[-.18,1.428,0,.002]])
  pupil(f,mint,.176)
  f.orb(slate,[0,.013,.185],[.252,.273,.253],16,9)
  for(let j=0;j<3;j++){
    const r=.284-j*.044
    f.ring(j===1?coral:flag,[0,.151+j*.051,.171],r,.064,'y',22,7)
  }
  for(const s of sides){
    f.plate(jade,[[s*.161,.122,-.005],[s*.308,.159,.168],[s*.314,-.178,.105],[s*.172,-.264,.011]],
      [s*.042,0,-.085],pale)
    f.ring(gold,[s*.251,-.179,.061],.069,.014,'z',14,5)
  }
  f.plate(linen,[[0,.386,0],[-.088,.248,-.126],[0,.189,-.164],[.088,.248,-.126]],[0,.014,-.037],gold)
}

function command(a,{t,wind,strike,rest},time){
  const r=a.rig
  // The first part of the downstroke begins before release at .12.
  const raise=wind*ease(t,.04,.8)*(1-.35*ease(t,.92,1))+.65*strike*(1-ease(t,0,.16))
  const cut=.35*wind*ease(t,.92,1)+strike*(.35+.65*ease(t,0,.16))+rest*(1-ease(t,.05,.95))
  const hit=strike*pulse(t,.12,.12)
  const walk=a.gait*(1-wind-strike-rest),step=TAU*a.phase
  const crouch=.164*raise+.143*cut+.055*hit+.176*a.c.slump
  r.chest.position.set(.07*raise-.083*cut,1.003-crouch+.023*walk*sin(2*step),.091*raise-.141*cut)
  r.chest.rotation.set(.09*raise-.157*cut,.178*raise-.17*cut,.056*walk*sin(step))
  for(const s of sides){
    const lift=walk*Math.max(0,s*sin(step))*.144
    const k=.11+.54*crouch+s*(.31*walk*cos(step)+.208*cut)
    const knee=-.206-.88*crouch-1.83*lift
    const thigh=r['thigh'+s]
    thigh.position.y=.097+.413*cos(k)+.39*cos(k+knee)+lift
    thigh.rotation.set(k,0,.114*s)
    r['shin'+s].rotation.x=knee
    r['boot'+s].rotation.set(-k-knee,0,-.114*s)
    for(let j=0;j<4;j++)r['cape'+s+':'+j].rotation.set((j===0?-.323:-.041)-.102*raise-.234*cut+
      .098*sin(time*3.68-j*.83+s),0,s*(.091+.032*cos(time*4-j)))
  }
  for(let j=0;j<3;j++)r['sash'+j].rotation.x=(j===0?.292:.026)+.168*raise+.085*sin(time*5-j)
  r.arm1.rotation.set(.19+1.27*raise+.42*cut,.04,.506)
  r.elbow1.rotation.x=1.32-.2*raise-.43*cut
  r.fist1.rotation.x=-r.arm1.rotation.x-r.elbow1.rotation.x
  r.pole.rotation.set(.162+.38*raise-.809*cut,.208*sin(time*3)+.58*cut,-.609-.64*raise+.08*cut)
  for(let j=0;j<5;j++){
    const ripple=time*5.62-j*1.083,lash=sin((t-.09*j)*TAU)*strike
    r['banner'+j].rotation.set(.056*sin(ripple),.34*cos(ripple)+.176*lash+(j===0?-.41:0),
      .081*sin(ripple)+.068*raise+.062*lash)
  }
  r['arm-1'].rotation.set(.132+.197*walk*cos(step)+1.68*raise+.997*cut,0,-.45-.35*raise)
  r['elbow-1'].rotation.x=.818+.482*raise-.727*cut
  r['fist-1'].rotation.x=-r['arm-1'].rotation.x-r['elbow-1'].rotation.x
  r.sabre.rotation.set(-.895+1.493*raise-1.247*cut-.249*hit,.111,.982-.34*cut-.65*raise)
}
