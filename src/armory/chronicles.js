// Measured in bore space. These assemblies are built only when selected or
// dropped. Every rigid animation shares the existing armory metal program.
import {detailRigs} from '../detail-rigs.js'
import {comb,cyclone,shutter,seal} from './detail.js'
import {Forge,m,lit,coat,half,tau,vertical,side,swing,smooth} from './forge.js'
const {ink,steel,gold,edge,black,teal,cobalt,indigo,ceramic,silver,mint,ice,brass,bronze,red,hot,sun}=m
const honey=lit(0xffdf61),aqua=lit(0x7ffaff),pink=lit(0xff3769),azure=lit(0x98abff)
const carmine=coat(0x8a1543,3,.6),haze=coat(0x40378f,3,.46)
const both=[-1,1]

export const chronicles=[
  {family:0,structure:'comb-cylinder',action:'index',feed:'nest',sight:.159,z:-.438,hip:[.284,-.25,-.56],support:-.43,muzzle:-.819,mass:1.04,mag:-.19,magX:-.132,magY:.005,count:24,tint:0xffd85a},
  {family:1,structure:'walking-beacon',action:'jack',feed:'lantern',sight:.207,z:-.474,hip:[.32,-.30,-.595],support:-.43,supportY:-.057,muzzle:-.798,mass:1.67,mag:-.296,magY:.044,count:5,tint:0xff844b},
  {family:2,structure:'moon-recurve',action:'nock',feed:'arrow',sight:.165,z:-.542,hip:[.26,-.182,-.47],support:-.514,supportY:.013,muzzle:-.872,mass:.97,mag:-.11,magY:.04,count:8,tint:0x90eaff},
  {family:1,structure:'storm-fan',action:'unfold',feed:'tablet',sight:.218,z:-.476,hip:[.309,-.294,-.594],support:-.266,supportY:-.013,muzzle:-.424,mass:1.25,mag:-.225,magY:-.076,count:12,tint:0x5dffd7},
  {family:2,structure:'scribe-lance',action:'stamp',feed:'inkwell',sight:.181,glass:.11,z:-.426,hip:[.284,-.293,-.553],support:-.515,muzzle:-1.209,mass:1.34,mag:-.247,magY:-.049,count:10,tint:0xff5986},
  {family:0,structure:'paired-tides',action:'alternate',feed:'twin-cells',sight:.125,z:-.385,hip:[.297,-.188,-.462],support:0,muzzle:-.48,mass:.84,mag:-.019,magY:-.167,count:36,tint:0x91a6ff}
].map((s,index)=>({id:12+index,magX:0,glass:.051,iris:.046,magGrip:[0,0,0],rotorAxis:'z',eject:false,ejection:[-.08,.06,-.14],...s}))

function grip(b,trim){
  b.block(ink,0,-.106,.009,.067,.2,.084,.28,[-.16,0,0],2)
  for(let j=0;j<6;j++)b.block(j%4?steel:trim,0,-.066-j*.023,j*.004,.076,.015,.089,.29,[-.16,0,0])
  b.link(gold,[0,-.098,-.035],[0,-.048,-.122],.008)
  b.link(black,[0,-.056,-.122],[0,-.025,-.118],.01)
}
function dial(b,r,c,n=8){
  b.ring(ink,0,0,0,r,.68*r,.021,n)
  b.ring(gold,0,0,.011,r*.93,.78*r,.006,n)
  b.tube(c,0,0,.006,r*.67,.013,n)
  b.tube(black,0,0,.013,r*.41,.004,n)
  for(let j=0;j<n;j++)b.arc(c,0,0,.016,r*.75,r*.53,.004,tau*j/n,.48*tau/n,3)
}
function hive(b,bar,bolt,mag,lid,core){
  for(let j=0;j<6;j++)bar.at([0,0,0],[0,0,j*tau/6],()=>{
    bar.tube(steel,0,.055,-.66,.033,.24,6)
    bar.ring(gold,0,.055,-.748,.038,.023,.042,6)
    bar.tube(honey,0,.055,-.782,.002,.072,6,null,.017)
  })
  bar.ring(brass,0,0,-.63,.099,.072,.046,6)
  bar.tube(honey,0,0,-.69,.006,.26,6,null,.04)
  for(const z of [-.359,-.485])bolt.ring(steel,0,0,z,.12,.092,.048,12)
  if(detailRigs){
    comb(b)
    cyclone(mag)
    shutter(lid)
    seal(core)
    return
  }
  grip(b,brass)
  for(const s of both){
    b.link(gold,[s*.045,.088,-.021],[s*.064,.154,-.021],.012,.004)
    b.tube(honey,s*.064,.154,-.02,.006,.02,6)
  }
  b.tube(ink,0,0,-.264,.101,.657,6)
  for(let j=0;j<6;j++)b.at([0,0,0],[0,0,tau*j/6],()=>{
    b.block(j%2?bronze:gold,0,.092,-.253,.092,.029,.561,.25)
    b.block(black,0,.111,-.128,.055,.012,.24)
    for(let k=0;k<4;k++)b.block(honey,0,.118,-.208+.048*k,.032,.005,.016,.14,[0,.37,0])
    // Honeycomb sockets on the rear face and a rotating cluster of needles.
    b.ring(gold,0,.065,.068,.036,.028,.021,6)
    b.tube(black,0,.065,.074,.028,.012,6)
    b.ring(honey,0,.065,.082,.021,.014,.005,6)
  })
  mag.tube(bronze,0,0,0,.091,.093,6,side)
  mag.ring(edge,0,0,0,.095,.076,.035,6,side)
  mag.at([-.053,0,0],[0,-half,0],()=>dial(mag,.088,honey,6))
  lid.block(gold,0,.12,-.186,.061,.013,.164)
  dial(core,.034,honey,6)
}
function beacon(b,bar,bolt,mag,lid,core){
  grip(b,red)
  b.block(steel,0,-.045,-.277,.23,.091,.617,.19)
  b.ring(ink,0,0,-.035,.132,.073,.158,12)
  b.ring(red,0,0,-.005,.14,.11,.054,12)
  for(const s of both){
    b.link(brass,[s*.085,.047,.027],[s*.147,.006,-.174],.032,.023)
    b.block(red,s*.139,0,-.283,.044,.097,.307,.18)
    for(let j=0;j<5;j++)b.block(ink,s*.157,0,-.175-j*.051,.011,.069,.023,.12,[.36,0,0])
    b.link(steel,[s*.124,.024,-.401],[s*.072,.041,-.59],.033,.059)
    bolt.link(ink,[s*.132,-.044,-.437],[s*.18,.032,-.596],.025,.031)
    bolt.link(red,[s*.18,.032,-.596],[s*.171,.061,-.765],.031,.012)
    bolt.tube(gold,s*.18,.032,-.596,.037,.069,10,side)
    lid.link(steel,[s*.107,.082,-.148],[s*.104,.128,-.34],.014,.017)
  }
  // Ceramic shutter catches and a checkered hazard band on the tube.
  for(let j=0;j<12;j++)b.at([0,0,.016],[0,0,j*tau/12],()=>{
    b.block(j%2?edge:ink,.123,0,.017,.027,.051,.03,.24)
    b.tube(j%2?black:hot,.123,0,.033,.01,.009,6)
  })
  lid.block(gold,0,.129,-.344,.233,.029,.029)
  // Folded sentry tripod prongs are separate from the luminous payload.
  for(let j=0;j<8;j++)bar.at([0,0,0],[0,0,tau*j/8],()=>{
    bar.block(brass,.147,0,-.639,.029,.048,.143,.17)
    bar.block(ink,.164,0,-.637,.012,.033,.087,.25)
    bar.block(hot,.17,0,-.637,.008,.018,.066,.25)
  })
  bar.ring(bronze,0,0,-.589,.131,.103,.37,16)
  bar.ring(red,0,0,-.63,.151,.126,.191,16)
  for(let j=0;j<3;j++)bar.ring(j===1?hot:ink,0,0,-.729-.025*j,.15,.106,.03,16)
  mag.tube(hot,0,0,0,.081,.166,12,vertical)
  for(const y of [-.085,.08])mag.tube(brass,0,y,0,.097,.034,12,vertical)
  for(let j=0;j<3;j++)mag.ring(j===1?sun:ink,0,-.043+.043*j,0,.088,.078,.007,12,vertical)
  mag.tube(ink,0,.105,0,.062,.021,10,vertical)
  mag.ring(sun,0,.113,0,.051,.038,.01,10,vertical)
  for(let j=0;j<8;j++){
    const a=j*tau/8
    mag.tube(red,Math.sin(a)*.084,0,Math.cos(a)*.084,.012,.161,8,vertical)
  }
  dial(core,.092,hot,12)
  for(let i=0;i<4;i++)core.at([0,0,.021],[0,0,tau*i/4],()=>{
    core.fin(gold,[[.007,0],[.038,.017],[.026,.005],[.019,-.017]],0,.007)
    core.tube(mint,.041,0,.001,.007,.004,6)
  })
}
function bow(b,bar,string,arrow,cams,core){
  // The riser is offset from the arrow channel, leaving the sight clear.
  b.tube(ink,.046,-.01,-.511,.034,.296,12,vertical)
  for(let j=0;j<9;j++)b.ring(j%3?teal:edge,.046,-.11+.026*j,-.511,.04,.032,.02,12,vertical)
  for(const s of both){
    const points=[[.046,0,-.513],[.07,.117*s,-.54],[.09,.23*s,-.571],[.105,.346*s,-.484],[.113,.47*s,-.316],[.096,.551*s,-.232],[.09,.604*s,-.265]]
    for(let j=0;j<6;j++){
      const a=points[j],c=points[j+1]
      b.link(j%3===0?teal:ceramic,a,c,.036-j*.002,.034-j*.003,10)
      b.link(gold,[a[0]-.029,a[1],a[2]+.004],[c[0]-.023,c[1],c[2]+.004],.007,.006)
      bar.link(aqua,[a[0]-.015,a[1],a[2]+.033],[c[0]-.014,c[1],c[2]+.029],.004)
      b.link(indigo,[a[0]+.011,a[1],a[2]-.019],[c[0]+.016,c[1],c[2]-.028],.013,.01)
    }
    b.at([.09,.23*s,-.571],[0,-half,0],()=>dial(b,.061,ice,12))
    cams.ring(gold,.094,.551*s,-.232,.06,.04,.045,14,side)
    cams.tube(ice,.094,.551*s,-.232,.023,.051,8,side)
    // Scale Z about the tip plane at -0.232 to keep both string ends anchored.
    string.link(mint,[.085,s*.55,-.232],[0,.04,0],.0023,.003)
    string.link(ice,[.093,s*.55,-.232],[.009,.04,0],.0015,.002)
  }
  bar.block(gold,.034,.019,-.52,.078,.015,.08)
  arrow.tube(silver,0,0,-.381,.009,.762,10)
  arrow.tube(ice,0,0,-.723,.002,.083,6,null,.034)
  for(let j=0;j<3;j++)arrow.at([0,0,0],[0,0,j*tau/3],()=>{
    arrow.link(aqua,[0,0,-.76],[.041,0,-.628],.003,.011)
    arrow.block(ice,.014,0,-.076,.023,.006,.109,.18,[0,.15,0])
  })
  dial(core,.037,aqua)
}
function shield(b,bar,left,cell,right,core){
  grip(b,teal)
  b.tube(steel,0,0,-.166,.074,.376,10)
  for(let j=0;j<10;j++)b.at([0,0,-.125],[0,0,j*tau/10],()=>{
    b.block(j%2?teal:ink,0,.078,0,.039,.02,.225,.29)
    b.block(mint,0,.088,.041,.009,.006,.103)
  })
  b.ring(edge,0,0,-.263,.12,.059,.052,16)
  b.ring(cobalt,0,0,-.309,.153,.072,.055,16)
  for(const s of both)b.link(edge,[.067*s,.091,-.263],[.122*s,.055,-.266],.013)
  b.ring(ice,0,0,-.281,.133,.127,.004,16)
  bar.tube(ink,0,0,-.384,.116,.077,8)
  bar.ring(gold,0,0,-.414,.122,.087,.023,8)
  for(const s of both){
    const leaf=s<0?left:right
    for(let j=0;j<5;j++){
      const a=s*(.295*j-.63),r=.31+.024*Math.cos(j*2.37)
      leaf.at([0,0,-.324-.006*j],[0,0,a],()=>{
        const cut=pts=>pts.map(([x,y])=>[s*x,y])
        leaf.fin(ink,cut([[.071,-.009],[r-.03,-.058],[r,.007],[r-.016,.049],[.089,.024]]),0,.025)
        leaf.fin(j%2?teal:cobalt,cut([[.081,0],[r-.05,-.042],[r-.011,.014],[r-.032,.038]]),.015,.009)
        leaf.link(s>0?ice:mint,[s*.155,.006,.024],[s*(r-.058),.018,.026],.002,.006)
      leaf.fin(brass,cut([[r-.061,-.029],[r-.037,-.045],[r-.017,-.012],[r-.055,-.008]]),.023,.008)
      leaf.link(gold,[s*.107,.008,.027],[s*(r-.026),.044,.027],.003,.009)
        leaf.link(mint,[s*(r-.036),.03,.03],[s*(r-.055),-.022,.029],.005,.009)
        leaf.tube(silver,s*.17,0,.028,.008,.007,6)
      })
    }
  }
  cell.block(teal,0,0,0,.189,.082,.109)
  for(const s of both)cell.block(edge,s*.07,0,0,.021,.084,.112)
  dial(core,.065,mint,10)
}
function lance(b,bar,shuttle,mag,lid,core){
  grip(b,carmine)
  b.profile(ink,[[-.95,.034,.056],[-.63,.073,.095],[-.15,.12,.127],[.103,.095,.112]],1)
  for(const s of both){
    b.profile(carmine,[[-.97,.018,.031,s*.019,.045],[-.52,.044,.074,s*.049,.046],[-.13,.057,.089,s*.066,.04],[.091,.033,.051,s*.043,.023]],2)
    b.link(pink,[s*.068,.083,-.151],[s*.043,.081,-.507],.006,.003)
    for(let i=0;i<4;i++){
      const x=.065*s,y=.056,z=-.061-i*.043
      b.at([x,y,z],[0,s*half,0],()=>{
        b.fin(ink,[[-.019,.005],[0,.027],[.017,0],[0,-.026]],.018,.004)
        b.fin(i%2?edge:pink,[[-.011,.004],[0,.023],[.01,0],[0,-.017]],.021,.004)
      })
    }
    b.link(gold,[s*.066,.082,-.146],[s*.046,.043,.092],.008)
    for(let j=0;j<5;j++)b.block(brass,s*.068,.047,-.21-.05*j,.032,.088,.013,.15,[.48,0,0])
    bar.link(silver,[s*.048,.056,-.776],[s*.011,.007,-1.204],.026,.002)
    bar.link(pink,[s*.052,.08,-.776],[s*.012,.011,-1.204],.006,.001)
    shuttle.link(brass,[s*.04,0,-.613],[s*.11,.069,-.458],.014,.006)
    lid.block(carmine,s*.056,.044,-.247,.038,.04,.129)
  }
  for(let j=0;j<3;j++){
    const z=-.111+j*.094
    b.ring(j===1?carmine:ink,0,.181,z,.093,.075,.046,4)
    b.ring(gold,0,.181,z+.018,.096,.084,.009,4)
    b.ring(pink,0,.181,z+.024,.082,.078,.004,4)
  }
  for(let j=0;j<4;j++)b.at([0,.181,0],[0,0,j*tau/4],()=>b.block(carmine,0,.089,-.017,.015,.014,.226))
  for(const s of both){
    b.tube(gold,s*.09,.181,.079,.017,.026,6)
    b.tube(pink,s*.09,.181,.095,.011,.007,4)
  }
  bar.tube(hot,0,0,-.962,.008,.489,8)
  shuttle.ring(carmine,0,0,-.566,.09,.056,.051,6)
  mag.tube(carmine,0,0,0,.055,.163,6,vertical)
  mag.ring(pink,0,-.033,0,.058,.047,.023,6,vertical)
  b.ring(gold,0,0,.1,.05,.044,.009,4)
  for(let k=0;k<6;k++){
    const z=-.39-.035*k
    b.ring(k%2?carmine:bronze,0,.011,z,.088-.003*k,.07-.003*k,.019,6)
    b.arc(pink,0,.011,z+.01,.085-.003*k,.081-.003*k,.005,.51,2.13)
  }
  dial(core,.044,pink,4)
}
function pistol(b,s){
  grip(b,haze)
  b.profile(indigo,[[-.428,.095,.084],[-.323,.109,.098],[-.091,.116,.116],[.066,.094,.103]],2)
  b.block(steel,0,.053,-.187,.066,.02,.388,.19)
  for(const k of both){
    b.profile(s*k>0?ceramic:haze,[[-.447,.018,.039,k*.028,.023],[-.332,.039,.059,k*.056,.032],[-.189,.044,.101,k*.067,.021],[.04,.023,.071,k*.049,.016]],2)
    for(let j=0;j<4;j++)b.block(k*s>0?ice:azure,k*.044,.068,-.256+j*.046,.022,.013,.023,.13,[.09,k*.42,0])
    b.link(edge,[k*.041,.051,.032],[k*.053,.079,-.047],.006,.009)
    b.link(ice,[k*.053,.079,-.047],[k*.059,.075,-.146],.009,.003)
  }
  for(const face of both)b.at([face*.075,0,-.149],[0,face*half,0],()=>{
    b.fin(steel,[[-.117,.013],[-.074,.041],[.066,.038],[.123,-.03],[-.075,-.031]],0,.011)
    b.link(gold,[-.116,.013,.009],[.071,.043,.009],.003,.007)
    b.link(s>0?ice:azure,[-.079,-.033,.009],[.119,-.033,.009],.002,.005)
    for(let j=0;j<3;j++){
      const x=-.067+.044*j
      b.fin(j===0?edge:ice,[[x-.014,.026],[x,.026],[x+.034,-.022],[x+.019,-.022]],.008,.003)
    }
    b.tube(gold,-.094,.006,.008,.01,.009,8)
    b.tube(haze,-.094,.006,.012,.006,.005,6)
  })
  b.at([0,0,.075],null,()=>dial(b,.049,s>0?ice:azure,10))
  b.ring(silver,0,0,-.277,.075,.069,.019,10)
  b.ring(haze,0,0,-.309,.071,.062,.031,10)
  b.ring(ice,0,0,-.331,.066,.061,.009,10)
  b.ring(silver,0,0,-.422,.063,.039,.045,8)
}
function twins(b,bar,second,mag,slide,core){
  pistol(b,1);pistol(second,-1)
  second.tube(ice,0,0,-.453,.04,.051,10)
  bar.tube(azure,0,0,-.453,.04,.051,10)
  slide.block(cobalt,0,.071,-.17,.052,.027,.253,.29)
  slide.block(ice,0,.088,-.169,.014,.008,.167)
  mag.block(ink,0,0,0,.059,.111,.064)
  mag.block(ice,0,-.05,0,.061,.012,.066)
  dial(core,.024,ice)
}

export function buildChronicle(s,root,body){
  const bar=new Forge(),bolt=new Forge(),mag=new Forge(),gate=new Forge(),core=new Forge()
  ;[hive,beacon,bow,shield,lance,twins][s.id-12](body,bar,bolt,mag,gate,core)
  bar.mesh('barrel',root)
  const rack=bolt.mesh('bolt',root)
  if(s.id===17)rack.position.x=-.27 // Side by side in the ground model.
  mag.mesh('mag',root)
  const hatch=gate.mesh('hatch',root)
  if(s.id===13){
    // Both hinge axes pass through the folded chassis. Tilting about the
    // player wrist instead would tear the struts off the deployed beacon.
    rack.position.set(0,-.044,-.437)
    rack.geometry.translate(0,.044,.437)
    hatch.position.set(0,.082,-.148)
    hatch.geometry.translate(0,-.082,.148)
  }
  const p=[[0,0,.075],[0,0,.058],[.064,.013,-.46],[0,0,.041],[0,0,.103],[0,0,.094]][s.id-12]
  core.mesh('rotor',root).position.set(...p)
}

// Joints are sampled from synchronized reload / charge / shot state. Repeating
// an input frame does not accumulate transforms or drift the hand anchors.
export function articulateChronicle(g,r,kick,since,wind,empty){
  const {spec:s,barrel,bolt,mag,hatch}=g
  const open=swing(.04,.24,.72,.94,r),out=swing(.205,.435,.515,.708,r)
  const prime=empty?swing(.76,.84,.88,.97,r):0
  const pulse=1-smooth(.04,.26,since)
  mag.position.set(s.magX,s.magY,s.mag)
  mag.rotation.set(0,0,0)
  hatch.rotation.set(0,0,0)
  switch(s.action){
    case 'index':
      barrel.rotation.z=(1-smooth(.014,.212,since))*tau/6
      bolt.rotation.z=-open*1.05+prime*.57
      mag.position.x-=out*.191
      mag.position.y-=out*.174
      mag.rotation.y=-out*1.15
      hatch.rotation.z=open*.54
      break
    case 'jack':
      bolt.scale.x=1+.31*pulse+.17*prime
      bolt.rotation.x=-.24*open
      barrel.position.z+=.073*pulse
      hatch.rotation.x=.59*open
      mag.position.set(-.157*out,.044+.151*out,s.mag+.081*out)
      mag.rotation.z=out*.74
      break
    case 'nock':{
      const release=swing(0,.028,.046,.18,since)
      const nock=s.mag+.247*wind-.095*release
      mag.position.set(.037*out,.04-.14*out,nock)
      mag.rotation.y=-.7*out
      mag.visible=mag.visible&&since>.11
      bolt.scale.z=(nock+.232)/.232
      bolt.position.z=nock
      hatch.scale.y=1-.056*wind+.035*release
      hatch.rotation.z=prime*.025
      barrel.scale.y=1-.06*wind
      break
    }
    case 'unfold':{
      const spread=.94+.39*pulse-.68*open
      bolt.scale.x=hatch.scale.x=spread
      bolt.rotation.z=.06+.32*pulse-.19*open
      hatch.rotation.z=-bolt.rotation.z
      mag.position.y-=.28*out
      mag.rotation.x=out*1.2+prime*.42
      break
    }
    case 'stamp':
      bolt.position.z+=.16*open-.27*swing(.01,.11,.17,.46,since)
      barrel.scale.x=1+.39*pulse
      hatch.rotation.z=open*1.61
      mag.position.x-=out*.16
      mag.position.y-=out*.225
      mag.rotation.z=-out*1.27+prime*.24
      break
    case 'alternate':
      hatch.position.z=.076*kick+.123*prime
      bolt.rotation.z=open*.87
      mag.position.y-=out*.268
      mag.rotation.x=out*.43
      break
  }
}
