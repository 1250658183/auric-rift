import {chronicles,buildChronicle} from './chronicles.js'
import {moonBlade,coldOrrery,frostRune} from './relics.js'
import {m,Forge,node,half,side,vertical,pi,tau} from './forge.js'

// Catalog geometry is independent of the three recoil/ejection families.
export const visuals=[
  {family:0,structure:'wing-carbine',action:'slide',feed:'box',sight:.129,glass:.051,iris:.046,z:-.364,hip:[.272,-.259,-.462],support:-.471,muzzle:-.882,mass:1,mag:-.182,count:30},
  {family:1,structure:'twin-kiln',action:'pump',feed:'box',sight:.118,glass:.041,iris:.043,z:-.411,hip:[.278,-.249,-.475],support:-.44,muzzle:-.791,mass:1.44,mag:-.198,count:7},
  {family:2,structure:'open-star-truss',action:'rail-shuttle',feed:'cassette',sight:.169,glass:.122,iris:.071,z:-.407,hip:[.286,-.31,-.53],support:-.507,muzzle:-1.105,mass:1.28,mag:-.166,count:10},
  {family:2,structure:'split-charge-cradle',action:'charge-jaws',feed:'top-cell',sight:.184,glass:.122,iris:.071,z:-.435,hip:[.283,-.323,-.526],support:-.442,muzzle:-.978,mass:1.56,mag:-.234,count:6},
  {family:0,structure:'copper-lattice',action:'lattice-slide',feed:'rod',sight:.139,glass:.051,iris:.046,z:-.388,hip:[.268,-.276,-.48],support:-.421,muzzle:-.816,mass:1.12,mag:-.205,count:14},
  {family:1,structure:'hinged-mortar',action:'break-breech',feed:'breech-round',sight:.148,glass:.041,iris:.043,z:-.434,hip:[.318,-.303,-.512],support:-.473,muzzle:-.796,mass:1.62,mag:-.398,count:6},
  {family:0,structure:'cold-orrery',action:'orbit',feed:'rune',sight:.204,glass:.051,iris:.046,z:-.5,hip:[.277,-.221,-.54],support:-.203,muzzle:-.274,mass:1.05,mag:-.186,count:14},
  {family:2,structure:'diamond-reflector',action:'mirror-gate',feed:'prism',sight:.169,glass:.122,iris:.071,z:-.414,hip:[.28,-.307,-.51],support:-.451,muzzle:-.943,mass:1.31,mag:-.221,count:12},
  {family:0,structure:'stepped-triplex',action:'burst-slide',feed:'tandem',sight:.137,glass:.051,iris:.046,z:-.38,hip:[.273,-.273,-.49],support:-.479,muzzle:-.923,mass:1.18,mag:-.192,count:9},
  {family:0,structure:'moon-blade',action:'crescent',feed:'disc-stack',sight:.146,glass:.051,iris:.046,z:-.47,hip:[.312,-.246,-.551],support:-.134,muzzle:-.922,mass:1.23,mag:-.252,count:7},
  {family:1,structure:'underslung-mine-cradle',action:'trap-door',feed:'under-tray',sight:.157,glass:.041,iris:.043,z:-.44,hip:[.281,-.301,-.521],support:-.464,muzzle:-.741,mass:1.52,mag:-.409,count:5},
  {family:0,structure:'hooked-coil-yoke',action:'hook-gate',feed:'swing-spool',sight:.15,glass:.051,iris:.046,z:-.414,hip:[.278,-.26,-.539],support:-.436,muzzle:-.881,mass:1.21,mag:-.214,count:10}
].map((s,id)=>({...s,id,magY:-.097,magX:0,magGrip:[.01,.012,-.01],rotorAxis:'z',eject:s.family<2,ejection:[s.family===1?-.148:-.083,.061,-.178]}))
visuals.push(...chronicles)
Object.assign(visuals[3],{magY:.017,magGrip:[0,-.032,0],eject:false})
Object.assign(visuals[4],{magY:-.119,eject:false})
Object.assign(visuals[5],{magY:0,supportY:-.052,magGrip:[0,-.025,.014],ejection:[-.06,.016,-.327]})
Object.assign(visuals[6],{magY:0,magGrip:[-.018,.048,0],eject:false})
Object.assign(visuals[9],{magY:-.069,supportY:-.022,rotorAxis:'y',eject:false})
Object.assign(visuals[10],{magY:-.087,supportY:-.075,magGrip:[0,-.026,0],eject:false,ejection:[-.066,-.035,-.33]})
Object.assign(visuals[11],{magX:-.109,magY:0,magGrip:[-.024,-.066,0],rotorAxis:'x',eject:false})

const {ink,steel,black,bronze,brass,gold,edge,ceramic,chalk,cobalt,indigo,teal,red,leather,gasket,sky,ice,mint,hot,sun,violet}=m
const tones=[sky,sun,violet,ice,sun,hot,ice,violet,sun,mint,hot,mint]
const shells=[ceramic,red,indigo,chalk,teal,red,chalk,indigo,ceramic,teal,red,cobalt]
const signs=[-1,1]
function seam(b,x,y,z,w,h,d,tone){
  b.block(black,x,y,z,w+.009,h+.006,d+.01,.23)
  b.block(bronze,x,y,z+.002,w,h,d,.24)
  b.block(tone,x,y+.002,z+.004,w-.007,h-.007,d-.006,.24)
}
function chassis(b,s){
  const id=s.id,tint=shells[id]
  // Only the wrapped grip and shoulder bearing repeat; receivers are new casts.
  b.profile(cobalt,[[.09,.09,.095,0,-.021],[.18,.07,.071,0,-.025],[.282,.102,.114,0,-.04]],2)
  b.block(gasket,0,-.04,.291,.109,.127,.023,.25)
  b.block(steel,0,-.119,.008,.064,.168,.076,.24,[-.18,0,0])
  for(let j=0;j<5;j++)b.block(leather,0,-.072-j*.024,.004+j*.004,.073,.018,.087,.2,[-.18,0,0])
  b.block(brass,0,-.2,.024,.076,.013,.089,.23)
  b.link(black,[0,-.114,-.022],[0,-.106,-.119],.008)
  b.link(bronze,[0,-.106,-.119],[0,-.045,-.134],.008)
  b.link(gold,[0,-.049,-.073],[0,-.084,-.05],.006)
  const profiles={
    2:[[-.376,.101,.087,0,-.006],[-.292,.139,.114],[.047,.117,.123],[.098,.079,.086]],
    3:[[-.368,.179,.136,0,-.014],[-.229,.191,.144,0,-.01],[-.086,.158,.117],[.084,.121,.124]],
    4:[[-.315,.149,.114],[-.189,.166,.133],[.061,.114,.121],[.1,.091,.096]],
    5:[[-.328,.136,.145,0,-.027],[-.202,.149,.119,0,-.01],[-.059,.141,.137],[.086,.103,.115]],
    7:[[-.34,.112,.123],[-.194,.176,.128],[.018,.11,.093],[.095,.077,.079]],
    8:[[-.369,.115,.112],[-.298,.12,.132],[.08,.121,.096]],
    10:[[-.354,.188,.133,0,-.03],[-.256,.202,.156,0,-.019],[-.088,.161,.154,0,-.01],[.081,.12,.114]],
    11:[[-.363,.133,.096],[-.264,.176,.124],[-.132,.17,.121],[.089,.11,.103]]
  }
  b.profile(steel,profiles[id],id===7?1:2)
  for(const sign of signs){
    const wide=(id===3||id===10)?1.29:1
    b.at([sign*.069*wide,0,-.132],[0,sign*half,0],()=>{
      b.fin(bronze,[[-.132,-.035],[-.106,-.049],[.112,-.035],[.139,.013],[.067,.044],[-.112,.044]],0,.011)
      b.fin(tint,[[-.124,-.031],[-.101,-.04],[.106,-.028],[.126,.012],[.063,.036],[-.106,.036]],.006,.003)
      for(let j=0;j<3;j++)b.fin(gold,[[-.068+j*.026,-.017],[-.05+j*.026,.022],[-.044+j*.026,.022],[-.062+j*.026,-.017]],.009,.0015)
    })
    b.block(gold,sign*.057,.057,-.14,.012,.007,.351,.2)
    b.block(black,sign*.06,-.047,-.162,.013,.008,.272,.15)
    b.block(tones[id],sign*.064,-.047,-.147,.004,.004,.115,.1)
  }
  b.block(black,0,.064,-.11,.062,.015,.317,.2)
}
function star(b,bar,bolt){
  b.block(ink,0,-.043,-.563,.069,.032,.453,.22)
  for(const sign of signs){
    b.profile(indigo,[[-1.014,.019,.032,sign*.035,.004],[-.824,.035,.043,sign*.053,.01],[-.473,.036,.063,sign*.063,.012],[-.333,.047,.085,sign*.048,.006]],1)
    for(let j=0;j<4;j++){
      const z=-.901+j*.132
      b.link(brass,[sign*.052,-.019,z],[sign*.059,.029,z+.106],.007,.005)
      b.block(chalk,sign*.064,.036,z+.059,.026,.012,.056,.2)
    }
    b.block(ice,sign*.038,.036,-.725,.005,.006,.365,.16)
  }
  bar.tube(steel,0,0,-.979,.025,.246,14)
  bar.ring(gold,0,0,-1.082,.038,.023,.024,16)
  bar.ring(ice,0,0,-1.097,.035,.023,.007,16)
  bolt.block(steel,0,.041,-.257,.105,.032,.17,.2)
  bolt.block(indigo,-.059,.032,-.258,.025,.056,.151,.2)
  bolt.block(ceramic,-.083,0,-.243,.012,.061,.159,.19)
  bolt.block(gold,-.09,.019,-.243,.003,.007,.145,.2)
}
function charge(b,bar,bolt,hatch){
  b.block(ink,0,-.029,-.522,.073,.068,.362,.23)
  for(const sign of signs){
    b.profile(chalk,[[-.871,.036,.053,sign*.063,.007],[-.741,.084,.081,sign*.069,.012],[-.557,.079,.124,sign*.077,.009],[-.359,.056,.137,sign*.083,.01]],2)
    b.block(bronze,sign*.084,.014,-.582,.016,.115,.243,.18)
    for(let j=0;j<3;j++)b.ring(gold,sign*.068,.008,-.783+j*.102,.055,.039,.023,16)
    b.block(ice,sign*.069,.064,-.626,.013,.006,.294,.2)
    bar.profile(indigo,[[-.973,.012,.028,sign*.038,0],[-.918,.024,.049,sign*.045,.004],[-.785,.034,.055,sign*.065,.005]],1)
    bolt.block(steel,sign*.088,.026,-.387,.029,.094,.14,.2)
    // Paired bow limbs straddle the rails and close on the charging bolt.
    bolt.profile(cobalt,[[-.815,.015,.027,.129*sign,.077],[-.757,.042,.059,.145*sign,.062],[-.67,.039,.067,.182*sign,.044],[-.567,.056,.061,.207*sign,.057],[-.478,.021,.028,.173*sign,.085]],1)
    bolt.link(gold,[.129*sign,.093,-.815],[.18*sign,.079,-.67],.006,.009)
    bolt.link(ice,[.177*sign,.079,-.655],[.2*sign,.087,-.56],.009,.003)
    bolt.link(ice,[.173*sign,.092,-.479],[.043*sign,.081,-.304],.004,.002)
    bolt.link(brass,[.083*sign,.007,-.62],[.202*sign,.045,-.579],.021,.034)
  }
  b.ring(bronze,0,-.006,-.344,.091,.068,.049,12)
  hatch.block(chalk,0,0,-.079,.172,.022,.162,.22)
  hatch.block(gold,0,.013,-.079,.126,.004,.133,.24)
}
function lattice(b,bar,bolt){
  b.block(ink,0,-.041,-.458,.055,.04,.303,.2)
  for(const sign of signs){
    b.link(bronze,[sign*.093,-.02,-.329],[sign*.076,-.02,-.741],.014,.009)
    b.link(ceramic,[sign*.085,.036,-.337],[sign*.061,.032,-.733],.012,.009)
  }
  for(let j=0;j<3;j++){
    const z=-.399-j*.112
    b.ring(brass,0,0,z,.088,.069,.025,12)
    b.ring(teal,0,0,z+.017,.084,.07,.008,12)
  }
  bar.tube(steel,0,0,-.704,.025,.219,12)
  bar.ring(gold,0,0,-.806,.043,.025,.02,12)
  bolt.block(ceramic,-.086,.02,-.195,.026,.049,.16,.2)
}
function mortar(b,bar,bolt,hatch){
  // The complete fat barrel is ahead of a real hinge, not a rifle attachment.
  b.tube(bronze,0,-.033,-.313,.019,.171,12,side)
  b.block(red,0,-.048,-.262,.136,.072,.11,.25)
  bar.ring(steel,0,.035,-.232,.09,.077,.45,20)
  bar.tube(black,0,.035,-.356,.077,.006,16)
  bar.block(gasket,0,-.029,-.158,.097,.049,.17,.25)
  bar.ring(bronze,0,.035,-.213,.105,.085,.237,18)
  bar.ring(red,0,.035,-.224,.108,.099,.166,18)
  for(const z of [-.443,-.36,-.089])bar.ring(gold,0,.035,z,.108,.085,.023,18)
  bar.ring(black,0,.035,-.47,.097,.078,.023,20)
  for(const sign of signs)bar.block(ceramic,sign*.097,.055,-.263,.031,.083,.247,.24)
  // Segmented blast shield with luminous ceramic seams follows the breech.
  for(let j=0;j<8;j++)bar.at([0,.035,-.283],[0,0,tau*j/8],()=>{
    bar.arc(j%2?red:steel,0,0,0,.134,.11,.182,.05,.675,6)
    bar.arc(hot,0,0,.092,.13,.12,.006,.09,.59,6)
    bar.tube(edge,.109,.046,.095,.006,.014,6)
  })
  bolt.block(brass,-.085,.021,-.291,.023,.034,.084,.21)
  hatch.block(steel,0,0,0,.1,.021,.1,.22)
}
function mirror(b,bar,bolt,hatch){
  for(const sign of signs){
    b.link(indigo,[sign*.055,-.023,-.363],[sign*.098,.01,-.622],.023,.018)
    b.link(ceramic,[sign*.098,.01,-.622],[sign*.029,.012,-.896],.018,.011)
    b.block(brass,sign*.078,.036,-.614,.02,.014,.137,.2,[0,sign*.3,0])
    b.block(violet,sign*.058,.036,-.744,.004,.007,.141,.1,[0,sign*-.24,0])
  }
  b.block(black,0,-.036,-.593,.084,.033,.397,.2)
  bar.ring(bronze,0,0,-.879,.062,.036,.059,4)
  bar.ring(chalk,0,0,-.925,.052,.032,.034,4)
  bolt.block(indigo,-.069,.038,-.242,.025,.041,.133,.2)
  hatch.block(chalk,0,0,-.061,.015,.069,.133,.2)
}
function triplex(b,bar,bolt){
  for(let j=0;j<3;j++){
    const z=-.478-j*.114
    b.block(j===1?red:ceramic,0,.006,z,.153-j*.026,.12-j*.02,.099,.24)
    for(const sign of signs)b.block(brass,sign*(.079-j*.013),.011,z,.01,.071-j*.011,.063,.2)
  }
  b.block(black,0,-.059,-.484,.088,.033,.324,.2)
  bar.tube(steel,0,0,-.813,.033,.216,14)
  for(let j=0;j<3;j++)bar.ring(j===1?sun:gold,0,0,-.835-j*.035,.049,.032,.016,14)
  bolt.block(ceramic,-.061,.034,-.227,.024,.052,.181,.2)
}
function mine(b,bar,bolt,hatch){
  // An open deck: the low negative-X guide exposes the mine to the hip camera.
  b.block(bronze,0,-.047,-.351,.208,.065,.048,.24)
  b.block(bronze,-.025,-.077,-.636,.282,.031,.04,.2)
  b.profile(bronze,[[-.661,.03,.026,-.147,-.087],[-.594,.034,.029,-.18,-.083],[-.412,.034,.02,-.18,-.086],[-.336,.024,.018,-.11,-.086]],1)
  b.block(red,-.187,-.083,-.51,.014,.019,.175,.2)
  b.block(gold,-.181,-.072,-.505,.022,.004,.176,.2)
  b.profile(bronze,[[-.661,.032,.033,.106,-.071],[-.592,.036,.086,.117,-.035],[-.412,.034,.092,.117,-.037],[-.336,.027,.042,.103,-.048]],1)
  b.block(red,.12,-.034,-.511,.012,.067,.171,.2)
  b.block(gold,.119,.008,-.516,.017,.006,.172,.2)
  b.link(steel,[-.1,-.089,-.342],[-.18,-.089,-.606],.009)
  b.link(steel,[.103,-.089,-.342],[.106,-.089,-.606],.009)
  // Flat launch head retains the bore and muzzle datum without a mortar tube.
  bar.profile(steel,[[-.741,.192,.041],[-.708,.224,.051],[-.628,.174,.042,0,-.006]],1)
  bar.block(bronze,0,0,-.727,.228,.057,.018,.2)
  bar.block(red,0,0,-.739,.21,.048,.008,.2)
  bar.block(black,0,0,-.743,.146,.02,.003,.15)
  // The broad stepped door stays on the original trap-door hinge.
  bolt.block(steel,-.031,-.041,-.127,.292,.015,.278,.22)
  bolt.block(brass,-.031,-.031,-.127,.262,.004,.255,.22)
  bolt.block(bronze,-.146,-.026,-.119,.043,.01,.232,.2)
  hatch.block(red,-.104,-.037,-.289,.029,.028,.049,.2)
}
function hook(b,bar,bolt,hatch){
  b.ring(bronze,0,0,-.425,.104,.077,.074,18)
  b.ring(cobalt,0,0,-.446,.109,.098,.041,18)
  for(const sign of signs){
    const builder=sign<0?bolt:bar
    builder.profile(ceramic,[[-.872,.018,.028,sign*.034,.001],[-.823,.035,.047,sign*.062,.005],[-.735,.043,.065,sign*.1,.008],[-.571,.049,.087,sign*.109,.007],[-.455,.05,.083,sign*.075,0]],2)
    // Swept antennae leave an open bore, with opposing prongs and a bus
    // that glows visibly even when the player is sighting along the barrel.
    builder.profile(teal,[[-.8,.021,.036,sign*.093,.036],[-.711,.063,.077,sign*.147,.058],[-.544,.031,.062,sign*.17,.074],[-.466,.014,.025,sign*.134,.106]])
    builder.link(mint,[sign*.095,.051,-.797],[sign*.15,.097,-.704],.002,.008)
    builder.link(mint,[sign*.15,.097,-.704],[sign*.174,.104,-.535],.008,.005)
    for(let k=0;k<4;k++)builder.link(k===3?mint:brass,[sign*.092,.013,-.59-k*.031],[sign*.174,.085,-.54-k*.031],.005)
    builder.link(gold,[sign*.106,.049,-.625],[sign*.053,.024,-.832],.005,.003)
    builder.link(mint,[sign*.102,.017,-.706],[sign*.053,.01,-.829],.004,.002)
  }
  b.block(black,0,-.056,-.466,.085,.026,.2,.2)
  hatch.block(brass,0,0,-.06,.017,.083,.127,.2)
}
function payload(b,s){
  const id=s.id,c=tones[id],tint=shells[id]
  if(s.feed==='rune'){
    frostRune(b)
  }else if(s.feed==='top-cell'){
    b.tube(bronze,0,0,0,.043,.126,8)
    b.tube(ice,0,0,0,.033,.098,8)
    for(const z of [-.06,.06])b.ring(gold,0,0,z,.044,.031,.012,8)
  }else if(s.feed==='breech-round'){
    b.tube(red,0,0,-.001,.065,.146,16)
    b.tube(brass,0,0,.073,.07,.022,16)
    b.tube(black,0,0,.086,.041,.005,12)
    b.ring(gold,0,0,-.061,.066,.048,.013,16)
  }else if(s.feed==='under-tray'){
    b.block(steel,-.046,0,0,.234,.024,.156,.18)
    b.block(bronze,-.048,.013,0,.226,.006,.148,.18)
    b.block(red,-.068,.018,0,.172,.007,.127,.22)
    b.block(gold,-.149,.0235,0,.009,.004,.1,.18)
    b.block(c,-.062,.023,0,.036,.003,.047,.2)
  }else if(s.feed==='disc-stack'){
    const r=.052
    for(let j=0;j<3;j++){
      const y=-j*.022
      b.tube(steel,0,y,0,r,.018,18,vertical)
      b.ring(gold,0,y+.01,0,r,r*.78,.005,18,vertical)
      b.tube(c,0,y+.011,0,r*.46,.003,12,vertical)
    }
  }else if(s.feed==='swing-spool'){
    b.tube(ink,0,0,0,.065,.052,18,side)
    for(const x of [-.025,.025]){
      b.ring(brass,x,0,0,.084,.036,.015,18,side)
      b.ring(mint,x-.009,0,0,.072,.062,.004,18,side)
    }
    for(let j=0;j<8;j++){
      const a=tau*j/8
      b.link(gold,[-.015,.057*Math.sin(a),.057*Math.cos(a)],[.015,.057*Math.sin(a),.057*Math.cos(a)],.003)
    }
  }else{
    const lean=id===8?-.028:id===7?.022:0,w=id===4?.054:.078,h=id===2?.104:id===4?.186:id===8?.153:.135
    b.profile(steel,[[-.058,w,h,0,-.024],[-.037,w+.007,h+.025,lean,-.022],[.042,w+.005,h+.01,lean,-.019],[.056,w,h,0,-.015]],id===7?1:2)
    for(const sign of signs){
      b.block(tint,sign*(w*.5+.004),-.018,0,.011,h*.67,.075,.2)
      for(let j=0;j<(id===8?3:2);j++)b.block(gold,sign*(w*.5+.011),-.042+j*.035,0,.003,.007,.053,.13)
    }
    b.block(black,lean,-h*.5-.03,0,w+.017,.021,.122,.2)
    b.block(c,lean,-h*.5-.042,0,w*.42,.003,.044,.2)
  }
}
function rotor(b,s){
  const c=tones[s.id],rot=s.rotorAxis==='y'?vertical:s.rotorAxis==='x'?side:null
  b.at([0,0,0],rot,()=>{
    const r=s.id===9?.061:s.id===3?.044:.031
    b.ring(brass,0,0,0,r+.006,r*.76,.014,16)
    for(let j=0;j<5;j++)b.arc(c,0,0,.009,r,r*.82,.004,j*tau/5,.78,6)
    b.tube(c,0,0,0,r*.45,.016,10)
  })
}

export function buildVariant(s,root,body){
  if(s.id>=12)return buildChronicle(s,root,body)
  const bar=new Forge(),rack=new Forge(),cell=new Forge(),gate=new Forge(),core=new Forge()
  if(s.id!==6&&s.id!==9)chassis(body,s)
  ;[null,null,star,charge,lattice,mortar,coldOrrery,mirror,triplex,moonBlade,mine,hook][s.id](body,bar,rack,gate)
  payload(cell,s);rotor(core,s)
  let barrel,bolt
  if(s.id===5){
    barrel=node('barrel',root,0,-.035,-.315)
    bar.mesh('mortar-tube',barrel)
  }else barrel=bar.mesh('barrel',root)
  if(s.id===10){
    bolt=node('bolt',root,0,-.07,-.319)
    rack.mesh('mine-tray',bolt)
  }else if(s.id===2||s.id===11){
    const x=s.id===2?-.08:-.075,y=s.id===2?.02:0,z=s.id===2?-.177:-.455
    bolt=node('bolt',root,x,y,z)
    rack.mesh(s.id===2?'rail-shuttle':'hook-jaw',bolt).geometry.translate(-x,-y,-z)
  }else bolt=rack.mesh('bolt',root)
  const mag=cell.mesh('mag',root),rotating=core.mesh('rotor',root)
  rotating.position.set(s.id===9?0:-.096,s.id===9?.006:0,s.id===9?-.367:-.176)
  if(s.id===6)rotating.position.set(0,0,-.12)
  if(s.id===9)rotating.position.set(0,.037,-.119)
  if(gate.xyz.length){
    const hatch=gate.mesh('hatch',root)
    if(s.id===2||s.id===7||s.id===9||s.id===11)hatch.position.set(-.083,0,-.175)
    else if(s.id===6)hatch.position.set(0,0,-.166)
    else if(s.id===3)hatch.position.set(0,.063,-.143)
    else if(s.id===5)hatch.position.set(0,.042,-.309)
  }
  return {barrel,bolt,mag,rotor:rotating}
}
