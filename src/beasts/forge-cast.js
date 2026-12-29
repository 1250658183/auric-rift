// The furnace caravan: artillery on sprung feet, a pleated heat pump, and a
// pair of counterweighted saws. Forward is -Z. The lens is always root-bound.
import {sides,TAU,black,steel,gold,pale,bronze,fire,sun,white} from './forge.js'
import {enamel,pupil} from './cast-tools.js'
import {ease,pulse} from './targets.js'
const {sin,cos,PI}=Math
const clay=enamel(0xbe371a,.025,.45),ceramic=enamel(0xffe3b2,.03,.15),gunmetal=enamel(0x323249,0,.69)
const jade=enamel(0x0e8173),cinder=enamel(0xff5609,.68),verdigris=enamel(0x023844)
const cyan=enamel(0x54ffcf,1.37),edge=enamel(0xcbebff,.09,.76),carmine=enamel(0xbf1030,.07)
const redline=enamel(0xff1332,1.24),blue=enamel(0x529be6,.36,.42)
const origin=[0,0,0]

function kiln(f){
  // A low gearbox leaves the entire vertical travel of the eye clear.
  f.bone('boiler','base',[0,1.08,0])
  f.shell(gunmetal,[[-.44,.225,.25],[-.37,.42,.345],[-.12,.48,.4],[.22,.49,.44],[.37,.35,.31]],16,.52)
  f.shell(clay,[[-.11,.488,.407],[.135,.51,.459],[.283,.472,.416],[.375,.36,.35]],14,.54)
  f.plate(black,[[-.315,.22,-.422],[.315,.22,-.422],[.249,-.239,-.418],[0,-.319,-.419],[-.249,-.239,-.418]],
    [0,0,-.092],gold)
  for(let i=-2;i<=2;i++){
    const x=i*.084
    f.rod(cinder,[x,.141,-.508],[x*.71,-.216+.04*Math.abs(i),-.5],.025,.018,6)
    f.rod(sun,[x,.067,-.532],[x*.71,-.154+.04*Math.abs(i),-.518],.009,.006,5)
  }
  f.shell(steel,[[.25,.305],[.397,.286],[.482,.234]],12,.7)
  f.ring(gold,[0,.432,0],.253,.023,'y',12)
  for(const s of sides){
    f.plate(clay,[[s*.329,.278,-.31],[s*.51,.169,-.196],[s*.49,-.241,-.18],[s*.308,-.147,-.348]],
      [s*.034,0,-.099],bronze)
    for(let j=0;j<3;j++){
      const y=.136-.092*j
      f.rod(pale,[s*.333,y,-.409],[s*.435,y-.066,-.341],.015,.01,5)
    }
  }
  f.rod(bronze,[0,0,.38],[0,0,.59],.35,.31,14)
  f.orb(black,[0,0,.58],[.307,.307,.06])
  f.bone('flywheel','boiler',[0,0,.64])
  f.ring(gold,origin,.274,.031,'z',22)
  for(let i=0;i<7;i++){
    const a=TAU*i/7
    f.rod(i%2?fire:bronze,origin,[.27*cos(a),.27*sin(a),0],.036,.019,5)
  }
  f.orb(pale,origin,.074)
  for(const s of sides){
    // Lifting cradles contain the recoiling inner barrels. The camera sees
    // an actual bore, rifled brass lip and incandescent shell inside each.
    f.on('boiler')
    f.path(black,[[s*.16,.02,.48],[s*.44,.05,.631],[s*.636,.38,.615],[s*.636,.56,.272]],.091,8)
    f.path(gold,[[s*.26,.002,.382],[s*.49,.063,.513],[s*.529,.39,.514],[s*.572,.517,.149]],.032)
    f.rod(bronze,[s*.35,.104,0],[s*.618,.504,.04],.19,.151)
    f.bone('cradle'+s,'boiler',[s*.598,.527,.038])
    f.shell(black,[[-.315,.272],[.272,.289],[.513,.221]],16,1,'z')
    f.orb(bronze,[0,0,.438],[.233,.236,.19])
    f.ring(clay,[0,0,.387],.237,.047)
    for(const i of sides){
      const x=i*.184
      f.rod(steel,[x,.202,.321],[x,.202,-.227],.029,.029)
      f.orb(pale,[x,.202,.321],.041,7,4)
    }
    f.orb(gold,[s*.292,0,0],[.072,.185,.185])
    f.ring(black,[s*.346,0,0],.131,.024,'x',16)
    f.rod(fire,[s*.36,-.061,.064],[s*.36,.061,-.064],.027)
    f.bone('barrel'+s,'cradle'+s)
    f.shell(ceramic,[[-.832,.251],[-.762,.304],[-.635,.263],[-.49,.277],[-.38,.21],[.032,.17]],16,1,'z')
    f.shell(gunmetal,[[-.487,.286],[-.579,.287],[-.635,.262]],16,1,'z')
    f.shell(black,[[-.882,.208],[-.828,.214],[-.626,.154]],16,1,'z')
    for(const z of [-.878,-.729,-.39])f.ring(gold,[0,0,z],z===-.729?.291:.231,.033,'z',20)
    // Recessed breech stays dark when idle, leaving only one bright eye.
    f.orb(black,[0,0,-.571],[.181,.181,.062],12,6)
    f.ring(cinder,[0,0,-.836],.194,.019,'z',18)
    f.ring(fire,[0,0,-.53],.289,.022,'z',18)
    for(let j=0;j<8;j++){
      const a=j*PI/4
      f.plate(j%2?gold:clay,[[-.89,a-.119],[-.89,a+.119],[-.719,a+.1],[-.719,a-.1]]
        .map(([z,t])=>[(z<-.85?.256:.296)*cos(t),(z<-.85?.256:.296)*sin(t),z]),
        [.04*cos(a),.04*sin(a),0],bronze)
    }
    f.bone('ram'+s,'barrel'+s,[0,0,-.68])
    f.orb(sun,origin,[.159,.159,.086],14,7)
    f.orb(white,[0,0,-.064],[.092,.092,.04])
    f.bone('flare'+s,'barrel'+s,[0,0,-.871])
    f.path(sun,[[0,0,0,.129],[0,0,-.209,.198],[0,0,-.799,.003]],.1,9)
    for(let j=0;j<7;j++){
      const a=TAU*j/7
      f.rod(j%2?cinder:fire,[.091*sin(a),.091*cos(a),0],[.307*sin(a),.307*cos(a),-.42-.121*(j%3)],.065,.004,6)
    }

    // Independent spring legs with broad, articulated clamping feet.
    f.bone('femur'+s,'base',[s*.291,.79,0])
    f.rod(steel,origin,[0,-.46,.017],.123,.139)
    f.shell(ceramic,[[-.31,.164,.21],[-.216,.211,.27],[.022,.213,.229],[.078,.145,.139]],10,.5)
    f.ring(gold,[0,-.22,0],.224,.024,'y',12)
    f.orb(clay,[0,-.436,.019],[.197,.17,.17])
    f.bone('sole'+s,'femur'+s,[0,-.446,.017])
    f.shell(black,[[-.341,.232,.379,0,-.1],[-.253,.267,.391,0,-.113],[-.089,.184,.28],[0,.151,.18]],12,.35)
    for(let j=-1;j<=1;j++){
      const x=j*.156
      f.plate(ceramic,[[x-.071,-.3,-.478],[x+.071,-.3,-.478],[x+.049,-.129,-.289],[x-.049,-.129,-.289]],
        [0,.038,-.049],bronze)
      f.rod(fire,[x-.046,-.251,-.51],[x+.046,-.251,-.51],.012)
    }
  }
  // The optical mask rides a short sliding neck under the actual weak spot.
  f.bone('visor')
  f.orb(clay,[0,0,.235],[.264,.226,.214],14,8)
  f.bone('piston','visor',[0,-.024,.213])
  f.rod(steel,origin,[0,-1,0],.129,.185)
  for(let j=0;j<5;j++)f.ring(j%2?bronze:gold,[0,-.31-.12*j,0],.153+j*.007,.021,'y',11)
  f.on('visor')
  f.plate(clay,[[-.137,-.152,.086],[.137,-.152,.086],[.069,-.328,.096],[-.069,-.328,.096]],[0,0,-.065],bronze)
  for(const s of sides){
    f.path(bronze,[[s*.153,.098,.161,.07],[s*.258,.287,.22,.064],[s*.228,.411,.229,.045],[s*.163,.47,.14,.003]])
    f.plate(ceramic,[[0,.233,.069],[s*.206,.151,.068],[s*.283,.215,.121],[s*.238,.34,.176],[0,.32,.19]],
      [0,.021,-.074],gold)
  }
  pupil(f,sun,.178)
}

function mortar(a,{t,wind,strike,rest},time){
  const r=a.rig,step=a.phase*TAU,pace=a.gait*(1-wind-strike-rest)
  const brace=wind*ease(t,0,.88)+strike+rest*(1-ease(t,.03,.82))
  // The first shell hits at .12 of STRIKE; the annular aftershock follows
  // .52 s later. Give the two barrels their own kick and return stroke.
  const recoil=strike*pulse(t,.12,.12),echo=strike*pulse(t,.68,.16)
  r.visor.position.copy(a.spot)
  r.boiler.position.y=1.08+.04*Math.abs(sin(step))*pace-.186*brace-.111*(recoil+echo)-.18*a.c.slump
  r.boiler.rotation.z=.041*sin(step)*pace+.065*(recoil-echo)
  // The telescopic piston runs from the moving mask back into the boiler.
  const dx=-a.spot.x,dy=r.boiler.position.y+.26-a.spot.y+.024,dz=-a.spot.z-.213
  r.piston.scale.y=Math.hypot(dx,dy,dz)
  r.piston.rotation.set(Math.atan2(-dz,-dy),0,Math.atan2(dx,Math.hypot(dy,dz)))
  r.flywheel.rotation.z=time*1.7+brace*2.5
  for(const s of sides){
    const cradle=r['cradle'+s],barrel=r['barrel'+s],ram=r['ram'+s]
    const kick=s===1?recoil:echo
    const charged=wind*ease(t,.17,.81)+strike*(1-ease(t,s===1?.01:.49,s===1?.13:.63))
    cradle.rotation.set(.21+.051*sin(time*2.7+s)+.704*brace+.115*kick,s*(.101*brace-.057),0)
    barrel.position.z=-.105*brace+.25*kick
    barrel.rotation.z=s*(.38*brace+.35*kick)
    ram.position.z=-.667-.125*charged+.151*kick
    ram.scale.setScalar(.002+.998*charged)
    r['flare'+s].scale.setScalar(.001+kick)
    const leg=r['femur'+s],swing=s*.49*cos(step)*pace
    leg.rotation.x=swing
    leg.position.y=.79+.128*Math.max(0,s*sin(step))*pace-.446*(1-cos(swing))+.017*sin(swing)
    leg.position.x=s*(.291+.115*brace)
    r['sole'+s].rotation.x=-swing
  }
}

// The wing membrane is folded like a fan between structural battens. Outer
// louvers bear luminous furnace marks; the wing roots are real moving hinges.
function pleats(f,s,upper){
  const steps=upper?7:5
  function leaf(u,v){
    const a=upper?-.131+1.02*v:-1.24+1.143*v
    const length=upper?1.24+.415*sin(v*PI*.89)+.12*v:.781+.291*sin(PI*v)+v*.31
    const notch=.138*Math.sin(v*steps*PI)**2
    const r=.059+u*(length-notch)
    return [s*r*cos(a),r*sin(a),.255*u+.091*sin(PI*u)-u*.061*cos(steps*TAU*v)]
  }
  for(let j=0;j<steps;j++){
    const l=j/steps,h=(j+1)/steps
    const point=(u,v)=>leaf(u,l+(h-l)*v)
    f.grid(j%2?jade:verdigris,4,6,point)
    f.grid(j%2?sun:cinder,3,6,(u,v)=>{
      const p=point(.618+.183*u+.034*sin(PI*v),v)
      p[2]-=.02
      return p
    })
    f.grid(gold,1,6,(u,v)=>{
      const p=point(.89+.039*u,v)
      p[2]-=.021
      return p
    })
    if(upper&&j%2===1){
      const p=point(.487,.49)
      p[2]-=.093
      f.orb(black,p,[.093,.093,.042])
      f.ring(gold,p,.096,.017,'z',12)
      f.orb(cyan,[p[0],p[1],p[2]-.042],.049,8,5)
    }
  }
  for(let j=0;j<=steps;j++){
    const a=j/steps
    f.path(j===steps?gold:bronze,Array.from({length:5},(_,i)=>{
      const p=leaf(i/4,a)
      p[2]-=.017
      return [...p,.051-.008*i]
    }),.02,6)
    f.orb(j%2?fire:pale,leaf(1,a),.038,8,4)
  }
  f.path(black,Array.from({length:steps*6+1},(_,i)=>leaf(1,i/(steps*6))),.026,5)
}

function bellows(f){
  f.bone('thorax','base',[0,.613,0])
  f.orb(verdigris,origin,[.365,.482,.328],18,10)
  f.shell(jade,[[-.39,.216,.232],[-.127,.392,.31],[.213,.361,.33],[.427,.196,.18]],14)
  for(let i=0;i<4;i++){
    const rad=.231-.034*i
    f.bone('tail'+i,i?'tail'+(i-1):'thorax',i?[0,0,.255]:[0,-.028,.201])
    f.shell(i%2?jade:gold,[[0,rad*.92],[.076,rad*1.18],[.198,rad],[.255,rad*.78]],10,1,'z')
    f.ring(fire,[0,0,.159],rad*1.033,.018,'z',13)
  }
  f.orb(cinder,[0,0,.271],[.095,.105,.165])
  for(const s of sides){
    f.bone('mantle'+s,'thorax',[s*.28,.131,-.072])
    f.orb(gold,origin,.114)
    pleats(f,s,true)
    f.bone('fan'+s,'thorax',[s*.262,-.02,.121])
    pleats(f,s,false)
    f.bone('feeler'+s,'thorax',[s*.125,.335,-.118])
    const curl=(t,r)=>[s*(.083*t+.24*(1-cos(t*4.61))),.655*t+.184*sin(t*4.61),-.203*t,r]
    f.path(pale,Array.from({length:13},(_,i)=>curl(i/12,.039-.0022*i)))
    for(let i=0;i<6;i++){
      const [x,y,z]=curl(.12+.106*i)
      f.rod(gold,[x,y,z],[x-s*.034,y+.14,z+.04],.022,.002,5)
    }
    const [x,y,z]=curl(1)
    f.orb(sun,[x,y,z],[.049,.099,.047],9,5)
    for(let j=0;j<3;j++){
      f.bone('foot'+s+':'+j,'thorax',[s*.172,-.187,-.132+j*.139])
      f.path(bronze,[[0,0,0,.051],[s*.27,-.09,.067,.032],[s*.207,-.43,.238,.015],[s*.146,-.47,.279,.002]])
    }
  }
  f.bone('nozzle','thorax',[0,-.276,-.133])
  for(let j=0;j<5;j++){
    const z=-.078*j
    f.shell(j%2?black:clay,[[z,.11],[z-.041,.186],[z-.078,.11]],12,1,'z')
    f.ring(j%2?gold:fire,[0,0,z-.041],.174,.019,'z',14)
  }
  f.shell(gold,[[-.38,.113],[-.477,.215],[-.49,.146],[-.405,.106]],12,1,'z')
  f.orb(cinder,[0,0,-.432],[.14,.14,.041])
  f.bone('jet','nozzle',[0,0,-.456])
  f.path(sun,[[0,0,0,.093],[0,0,-.194,.163],[0,.01,-.391,.111],[0,0,-.67,.004]],.1,9)
  for(const s of sides)f.rod(fire,[s*.085,.026,0],[s*.176,-.02,-.433],.07,.002,7)
  pupil(f,cyan,.207)
}

function stoke(a,{t,wind,strike,rest},time){
  const r=a.rig
  const fold=wind*ease(t,.02,.79)+strike*(1-ease(t,0,.14))
  const open=strike*ease(t,0,.14)+rest*(1-ease(t,0,.81))
  const beat=sin(time*9.7)*(1-.91*(fold+open))
  const exhale=strike*ease(t,.02,.11)*(1-ease(t,.8,1))
  r.thorax.position.y=.61+.057*beat+.042*fold-.079*a.c.slump
  r.thorax.rotation.x=.14*fold-.095*open+.044*sin(time*4)
  for(const s of sides){
    r['mantle'+s].rotation.set(.07*beat,s*(-.37-.76*fold+.374*open+.268*beat),s*(.075+.384*fold-.099*open+.208*beat))
    r['fan'+s].rotation.set(-.289-.16*beat,s*(-.55-.656*fold+.51*open-.39*beat),s*(.18-.54*fold-.04*open+.101*beat))
    r['feeler'+s].rotation.z=s*(.11*beat+.17*fold-.371*open)
    for(let j=0;j<3;j++)r['foot'+s+':'+j].rotation.x=-.3*open+.39*fold+.21*sin(time*6+j)
  }
  const fanPulse=sin(time*32)*exhale
  r.nozzle.scale.z=1+.498*fold-.33*open+.057*fanPulse
  r.nozzle.rotation.x=-.191-.31*fold+.151*open
  r.jet.scale.setScalar(.001+.93*exhale+.14*fanPulse)
  for(let i=0;i<4;i++)r['tail'+i].rotation.set(.133+.085*sin(time*4-i*.7)-.18*fold+.136*open,.129*sin(time*3-i*.65),0)
}

function wheelhound(f){
  // The horizontal axle carries two serrated rotors. Each tooth leans in the
  // direction of travel, with a different metal on the raked cutting face.
  f.bone('motor','base',[0,.638,.053])
  f.shell(carmine,[[-.54,.111,.18],[-.372,.284,.297],[.269,.29,.32],[.52,.165,.177]],12,.59,'z')
  f.rod(gunmetal,[-.273,-.079,-.053],[.273,-.079,-.053],.152)
  for(let j=0;j<4;j++){
    const z=-.23+.132*j
    f.plate(steel,[[-.229,.187,z],[0,.316,z-.014],[.229,.187,z],[.209,.213,z+.163],[0,.328,z+.18],[-.209,.213,z+.163]],
      [0,.053,.019],edge)
    f.rod(redline,[0,.33,z+.012],[0,.369,z+.148],.017,.023,6)
  }
  for(const s of sides){
    f.bone('axle'+s,'base',[s*.159,.562,0])
    f.rod(steel,origin,[s,0,0],.148,.117)
    for(let j=0;j<5;j++)f.ring(j%2?redline:gunmetal,[s*(.15+.157*j),0,0],.128,.023,'x',11)
    f.bone('saw'+s,'base',[s*.379,.562,0])
    f.shell(gunmetal,[[-.099,.113],[-.075,.38],[-.038,.449],[.038,.449],[.075,.38],[.099,.113]],24,1,'x')
    // The spindle is visible when the brace opens out for the cut.
    f.ring(carmine,origin,.401,.058,'x',26)
    f.ring(redline,[s*.064,0,0],.371,.02,'x',28)
    f.ring(edge,[s*.091,0,0],.242,.027,'x',22)
    f.orb(steel,origin,[.165,.146,.146])
    f.ring(blue,[s*.146,0,0],.095,.013,'x',14)
    const point=(a,r,x)=>[s*x,r*cos(a),r*sin(a)]
    for(let j=0;j<14;j++){
      const a=TAU*j/14
      const tip=point(a-.26,.56,0)
      for(const side of sides){
        f.plate(side>0?edge:steel,[point(a-.159,.411,side*.034),tip,point(a+.062,.489,side*.023),
          point(a+.16,.411,side*.034)],[s*side*.021,0,0],j%2?pale:carmine)
      }
      f.plate(j%2?carmine:edge,[point(a-.123,.421,-.082),point(a-.123,.421,.082),
        point(a+.071,.493,.066),point(a+.071,.493,-.066)],[0,.019*cos(a),.019*sin(a)],steel)
      f.rod(redline,point(a-.154,.449,-.043),point(a-.154,.449,.043),.023,.013,5)
      if(j%2===0){
        f.rod(carmine,point(a,.124,.091),point(a+.23,.35,.083),.057,.039,6)
        f.orb(pale,point(a+.21,.311,.127),.022,7,4)
      }
    }
    f.bone('fin'+s,'motor',[s*.196,.199,.145])
    f.plate(carmine,[[0,0,0],[s*.097,.209,-.029],[s*.148,.371,.533],[0,.103,.335]],
      [s*.029,.052,0],edge)
    f.rod(redline,[s*.106,.218,.001],[s*.162,.362,.498],.021,.005,5)
    f.bone('exhaust'+s,'motor',[s*.133,.012,.428])
    f.shell(black,[[0,.096],[.126,.116],[.239,.119],[.254,.084],[.151,.058]],10,1,'z')
    f.ring(edge,[0,0,.211],.117,.017,'z',13)
    f.orb(fire,[0,0,.21],[.082,.082,.051])
    f.bone('trail'+s,'exhaust'+s,[0,0,.217])
    f.path(redline,[[0,0,0,.078],[0,0,.194,.091],[0,.062,.518,.013]],.07)
    f.rod(sun,[0,.082,.042],[0,.151,.447],.043,.003)
  }
  // A shorter rear roller stabilises the power unit as its saws separate.
  f.bone('caster','base',[0,.234,.613])
  f.ring(black,origin,.169,.065,'x',17)
  f.ring(steel,origin,.129,.059,'x',16)
  for(const s of sides){
    f.on('base')
    f.rod(steel,[s*.088,.241,.613],[s*.167,.533,.279],.052)
    f.orb(carmine,[s*.096,.234,.613],.067)
  }
  f.on('motor')
  f.plate(gunmetal,[[-.194,.053,-.453],[.194,.053,-.453],[.134,-.234,-.367],[0,-.284,-.364],[-.134,-.234,-.367]],
    [0,0,-.074],edge)
  for(let j=-1;j<=1;j++){
    const x=j*.064
    f.rod(redline,[x,0,-.516],[x*.74,-.191,-.453],.017,.009,5)
  }
  f.bone('muzzle')
  f.orb(carmine,[0,0,.212],[.269,.208,.248],14,8)
  f.plate(black,[[-.229,-.075,.062],[.229,-.075,.062],[.181,-.198,-.039],[0,-.286,-.042],[-.181,-.198,-.039]],
    [0,-.052,-.03],edge)
  for(const s of sides){
    f.plate(carmine,[[s*.13,.146,.069],[s*.239,.107,.037],[s*.329,-.046,.058],[s*.209,-.126,.14]],
      [s*.041,0,-.062],edge)
    f.rod(black,[s*.182,.192,.218],[s*.344,.293,.421],.063,.009)
    f.plate(steel,[[s*.071,.183,.083],[s*.268,.096,.055],[s*.292,.369,.283],[s*.173,.253,.192]],
      [s*.035,.017,-.072],edge)
    f.rod(redline,[s*.165,.152,.011],[s*.292,.309,.218],.026,.005)
    f.rod(pale,[s*.196,-.116,-.031],[s*.137,-.321,-.149],.059,.007)
    f.rod(edge,[s*.124,-.192,-.036],[s*.077,-.262,-.103],.032,.004)
  }
  pupil(f,redline,.166)
}

function roll(a,{t,wind,strike,rest},time){
  const r=a.rig
  const spin=wind*ease(t)+strike+rest*(1-ease(t,0,.65))
  const cut=strike*ease(t,0,.11)+rest*(1-ease(t,.07,.69))
  const pitch=.034*sin(time*5.4)-.13*spin+.28*cut
  r.motor.rotation.x=pitch
  r.motor.position.y=.638+.025*sin(a.phase*TAU)*a.gait-.061*spin-.18*a.c.slump
  r.muzzle.position.copy(a.spot)
  r.muzzle.rotation.z=.06*sin(time*3.76)+.136*cut*a.c.side
  // Integrate full revolutions by phase. The end of each mode has no
  // fractional turn left to jump on the following animation.
  const turns=wind*2*t*t+strike*(2*t+3*ease(t,0,.58))+rest*t*(2-t)
  for(const s of sides){
    const saw=r['saw'+s]
    saw.position.x=s*(.379+.095*spin+.234*cut)
    const camber=s*(.105+.112*spin+.167*cut)
    saw.rotation.set(-(a.phase+turns)*TAU,0,camber,'ZXY')
    saw.position.y=.562*cos(camber)
    r['axle'+s].scale.x=Math.abs(saw.position.x)-.159
    r['fin'+s].rotation.z=-s*(.09+.36*spin+.37*cut)
    r['exhaust'+s].rotation.x=.02+.16*spin-.21*cut
    const blast=strike?1-ease(t,.55,.96):wind?ease(t,.86,1):0
    r['trail'+s].scale.z=.002+blast*(1.08+.21*sin(time*62+s))
  }
  r.caster.rotation.x=-a.phase*TAU*2
}

export const species={
  wheelhound:{family:'hound',height:1.28,radius:2.13,build:wheelhound},
  kiln:{family:'guard',height:2.19,radius:2.54,build:kiln},
  bellows:{family:'wing',height:1.27,radius:2.43,build:bellows}
}
export const motion={kiln:mortar,bellows:stoke,wheelhound:roll}
