import {coat,lit,m,half,tau} from './forge.js'
const sides=[-1,1]
const porcelain=coat(0xf1e3ba,3,.32,0,.68),petrol=coat(0x075869,1,.5,0,.66)
const midnight=coat(0x081825,1,.39),copper=coat(0xa44f26,2,.65)
const nectar=lit(0xffcd43,1.26),wick=lit(0xffedab,1.48)
const pitch=tau/6

// Six chambers share a continuous bed. The round ends sit in individual
// sockets. The open bores stay visible after the pins have been consumed.
export function comb(b){
  b.block(m.ink,0,-.106,.009,.067,.2,.084,.28,[-.16,0,0],2)
  for(let j=0;j<6;j++)b.block(j===1?copper:m.gasket,0,-.066-j*.023,j*.004,.076,.015,.089,.29,[-.16,0,0])
  b.link(m.brass,[0,-.098,-.035],[0,-.048,-.122],.008)
  b.link(m.black,[0,-.056,-.122],[0,-.025,-.118],.01)
  b.profile(midnight,[[-.589,.159,.159],[-.566,.192,.192],[-.442,.192,.192],
    [-.353,.176,.176],[-.268,.182,.182],[-.057,.198,.198],[.017,.176,.176]],0,true,12)
  b.ring(copper,0,0,-.545,.102,.069,.034,12)
  b.ring(m.gold,0,0,-.528,.104,.072,.007,12)
  b.ring(m.gasket,0,0,.016,.1,.02,.019,12)
  b.ring(m.gold,0,0,.043,.042,.03,.066,12)

  const slot=(j,fn)=>b.at([0,0,0],[0,0,pitch*j],fn)
  for(let j=0;j<6;j++)slot(j,()=>{
    // Recess the muzzle end of each ceramic lamella into the brass shoe.
    b.link(m.brass,[.039,.083,-.544],[.049,.086,.006],.008,.009)
    b.link(m.edge,[.039,.09,-.544],[.049,.092,.006],.002,.003,5)
    b.profile(j%2?petrol:midnight,[[-.511,.061,.015,0,.093],[-.491,.086,.02,0,.096],
      [-.327,.087,.024,0,.094],[-.27,.096,.024,0,.099],[.013,.098,.018,0,.097]],2)
    b.profile(j===3?petrol:porcelain,[[-.337,.048,.011,0,.095],[-.314,.071,.02,0,.103],
      [-.273,.086,.024,0,.104],[-.114,.086,.023,0,.103],[-.08,.075,.017,0,.102]],2)
    b.block(m.gold,0,.113,-.296,.077,.009,.012,.16)
    if(j!==0){
      // Slanted cooling slots in the leading scales.
      for(let h=0;h<5;h++)b.block(m.ink,0,.115,-.256+h*.029,.054,.004,.012,.18,[0,-.35,0])
    }
    // Stepped brass rim, black gasket, pale collar, dark well.
    b.tube(m.ink,0,.071,.024,.041,.081,6)
    b.ring(j%2?m.brass:m.gold,0,.071,.051,.041,.035,.042,6)
    b.ring(porcelain,0,.071,.065,.036,.03,.022,6)
    b.ring(copper,0,.071,.072,.031,.027,.007,6)
    b.tube(m.black,0,.071,.059,.029,.01,6)
    b.tube(m.brass,0,.071,.064,.003,.007,6)
    // Four independently recessed sleeves per cell. No target status feeds
    // these sockets; they display only the ammunition in the local gun.
    for(const x of [-.011,.011])for(const y of [.06,.082]){
      b.ring(m.iron,x,y,.066,.0105,.0077,.008,8)
    }
    // A latch between neighbouring cells bridges the casing seam.
    b.at([0,0,0],[0,0,pitch*.5],()=>{
      b.profile(petrol,[[-.106,.014,.01,0,.106],[-.056,.043,.024,0,.106],
        [.047,.035,.028,0,.105],[.065,.019,.022,0,.1]],2)
      b.block(m.gold,0,.118,-.021,.023,.006,.078,.19)
      b.tube(m.edge,0,.102,.065,.007,.007,8)
      b.tube(m.ink,0,.102,.069,.0033,.003,6)
    })
  })
  for(const s of sides){
    b.link(m.ink,[s*.038,.091,-.027],[s*.063,.155,-.027],.014,.007)
    b.link(m.gold,[s*.038,.091,-.017],[s*.063,.155,-.017],.005,.003)
    b.tube(nectar,s*.063,.155,-.017,.005,.015,8)
    // Clamp the sight struts down to the split rear rail.
    b.block(midnight,s*.041,.104,-.026,.018,.024,.042,.24,[0,0,-s*.16])
    b.tube(m.gold,s*.041,.105,-.004,.006,.004,6)
    // Fanned side fins break the profile at hip level without raising the
    // central sight line. Leave clearance for the moving magazine to port.
    b.at([s*.093,.042,-.01],[.04,s*.095,-s*.27],()=>{
      b.profile(m.brass,[[-.085,.009,.018,0,0],[-.019,.067,.055,s*.012,0],
        [.047,.054,.049,s*.012,0],[.067,.018,.019,0,0]],1)
      b.profile(porcelain,[[-.086,.008,.015,0,0],[-.018,.066,.048,s*.018,0],
        [.043,.054,.043,s*.016,0],[.061,.017,.017,s*.004,0]],2)
      b.block(midnight,s*.047,0,-.015,.006,.013,.032,.26)
      b.link(m.ink,[s*.002,.012,.066],[s*.033,.016,.045],.004,.006,6)
      b.link(m.gold,[s*.001,.013,.066],[s*.034,.017,.046],.0016,.002,6)
      b.tube(m.ink,s*.013,.002,.061,.008,.011,8)
      b.tube(m.edge,s*.013,.002,.066,.005,.005,6)
    })
  }

}

// The needle display uses the same draw range as the other ammo counters.
// Empty wells belong to the static receiver. Depletion starts at the top.
export function pin(b,j){
  const x=j%4<2?.011:-.011,y=j%2===0?.082:.06
  b.at([0,0,0],[0,0,pitch*(5-Math.floor(j/4))],()=>{
    b.tube(m.edge,x,y,.072,.0078,.011,8)
    b.tube(nectar,x,y,.079,.0079,.006,8,null,.0063)
    b.tube(wick,x,y,.082,.0032,.003,6)
  })
}

export function cyclone(b){
  b.tube(m.gasket,0,0,0,.093,.095,12,[0,half,0])
  // A keyed dog engages the indexing drum. Its face only appears as
  // the loader tips the cassette out of the gun on a reload.
  b.at([.042,0,0],[0,half,0],()=>{
    b.ring(m.brass,0,0,.003,.081,.063,.019,12)
    b.ring(m.iron,0,0,.008,.062,.038,.019,12)
    b.tube(petrol,0,0,.014,.036,.012,12)
    b.tube(m.gold,0,0,.021,.022,.009,6)
    for(let j=0;j<6;j++)b.at([0,0,0],[0,0,j*pitch],()=>{
      b.block(midnight,0,.072,.014,.028,.016,.009)
      b.tube(copper,0,.051,.018,.007,.008,6)
    })
  })
  b.at([-.04,0,0],[0,-half,0],()=>{
    b.ring(m.brass,0,0,-.014,.098,.067,.04,12)
    b.ring(porcelain,0,0,.007,.097,.076,.017,12)
    b.ring(m.gold,0,0,.017,.078,.071,.007,24)
    b.ring(petrol,0,0,.011,.071,.018,.022,24)
    for(let i=0;i<12;i++)b.at([0,0,0],[0,0,i*tau/12],()=>{
      b.tube(midnight,0,.086,.015,.005,.004,6)
      b.fin(midnight,[[-.005,.034],[.014,.064],[.005,.066],[-.008,.045]],.023,.004)
      b.link(m.edge,[.003,.034,.025],[.014,.063,.025],.0018,.0011,5)
    })
    b.ring(m.edge,0,0,.024,.03,.021,.018,6)
    b.tube(m.ink,0,0,.027,.022,.014,12)
    b.tube(copper,0,0,.034,.017,.006,6)
    b.block(m.ink,0,0,.037,.021,.004,.002)
  })
}

export function shutter(b){
  b.profile(midnight,[[-.295,.044,.014,0,.121],[-.268,.064,.019,0,.121],
    [-.124,.063,.017,0,.119],[-.091,.05,.015,0,.117]],2)
  for(const s of sides)b.link(m.gold,[s*.022,.128,-.266],[s*.021,.126,-.118],.003,.004)
  for(let j=0;j<5;j++)for(const s of sides)
    b.link(j===0?m.edge:m.iron,[s*.016,.13,-.232+j*.022],[0,.13,-.22+j*.022],.004,.003,6)
}

export function seal(b){
  b.ring(m.brass,0,0,0,.033,.025,.014,24)
  b.ring(m.edge,0,0,.006,.029,.027,.005,24)
  b.tube(midnight,0,0,.003,.026,.006,24)
  // Engraved queen bee, centred on the existing spindle.
  for(const s of sides){
    b.fin(porcelain,[[0,0],[s*.018,.013],[s*.021,.003],[s*.009,-.003]],.007,.003)
    b.fin(m.gold,[[s*.003,.001],[s*.017,-.007],[s*.01,-.013]],.007,.003)
  }
  b.tube(m.gold,0,.01,.009,.005,.004,8)
  b.fin(m.gold,[[-.006,0],[0,.007],[.006,0],[0,-.021]],.01,.004)
  b.block(midnight,0,-.004,.012,.012,.003,.002)
}

// Wind Falcon: a swept bridge carries three banks of finger-sized flechettes.
// The spine is fixed. Only the contents live in the per-weapon draw range.
function bridge(b){
  const x=-.098
  b.profile(midnight,[[-.348,.018,.022,-.071,.061],[-.297,.062,.029,x,.063],
    [.033,.066,.028,x,.065],[.089,.032,.025,-.068,.048]],2)
  for(const s of sides){
    b.link(m.gold,[x+s*.026,.074,-.294],[x+s*.026,.077,.036],.004,.005)
    b.link(petrol,[x+s*.026,.075,-.291],[x+s*.026,.078,.034],.002,.002)
    // Cast feathers protect both sides of the sight body.
    b.link(m.ink,[s*.043,.089,.05],[s*.075,.124,.057],.013,.009)
    b.link(m.gold,[s*.047,.088,.061],[s*.075,.125,.072],.003,.002)
    b.at([.066*s,.129,.061],[0,0,-s*.31],()=>{
      b.fin(midnight,[[0,-.031],[s*.021,-.011],[s*.024,.039],[s*.007,.029]],0,.041)
      b.fin(m.gold,[[0,-.024],[s*.016,-.01],[s*.022,.035],[s*.011,.017]],.023,.004)
      b.fin(petrol,[[0,-.023],[s*.011,-.008],[s*.016,.023]],.026,.003)
      b.tube(m.edge,s*.012,-.006,.026,.005,.006,8)
    })
  }
  for(let j=0;j<=3;j++){
    const z=.029-.105*j
    b.block(copper,x,.078,z,.062,.013,.008,.27)
    b.block(porcelain,x,.084,z,.047,.008,.007,.16)
    for(const s of sides)b.tube(m.gold,x+s*.027,.085,z,.003,.006,6,[-half,0,0])
  }
  for(let j=0;j<6;j++){
    const z=.03-j*.056
    b.link(j%2?m.brass:m.teal,[-.125,.065,z],[-.086,.009,z-.031],.005,.004)
    b.link(porcelain,[-.124,.052,z],[-.093,.009,z-.017],.011,.004)
  }
}
function flechette(b,j){
  const z=.023-.105*Math.floor(j/10)-.01*(j%10)
  b.at([-.098,.083,z],[0,-half,0],()=>{
    b.tube(m.gold,0,0,.005,.0042,.026,6)
    b.tube(m.sky,0,0,.018,.0039,.005,6)
    b.tube(m.silver,0,0,-.014,.001,.012,6,null,.004)
  })
}

// Molten Vein: the seven brass-rimmed shells move in and out of a real
// cradle rather than leaving four decorative cartridges after the last shot.
function seat(b,j,fn){
  const a=(j-3)*.09
  b.at([-.118-.012*Math.cos(a*4),.049+.022*Math.cos(a*5),-.263+.046*j],
    [.29+a*.26,-1.22+a*.31,-.21],fn)
}
function rack(b){
  b.profile(midnight,[[-.316,.036,.02,-.074,.025],[-.287,.052,.086,-.093,.041],
    [.037,.051,.087,-.092,.041],[.086,.024,.066,-.061,.035]],2)
  for(let j=0;j<7;j++)seat(b,j,()=>{
    b.ring(m.brass,0,0,-.017,.026,.018,.031,12)
    b.tube(m.black,0,0,-.014,.018,.013,12)
    b.ring(m.iron,0,0,-.003,.024,.018,.006,12)
  })
  for(const h of [.019,.084]){
    b.link(m.gold,[-.126,h,-.289],[-.134,h+.018,-.14],.005,.006)
    b.link(m.gold,[-.134,h+.018,-.14],[-.123,h,.026],.006,.005)
  }
  for(const s of sides){
    b.at([s*.077,.106,.036],[0,0,-.49*s],()=>{
      b.fin(m.brass,[[s*.017,-.034],[s*.028,-.002],[s*.011,.062],[-s*.009,-.009]],0,.034)
      b.fin(m.red,[[s*.018,-.019],[s*.022,-.002],[s*.012,.045],[-s*.005,-.005]],.018,.004)
      b.fin(m.edge,[[s*.011,-.008],[s*.016,-.002],[s*.012,.034]],.021,.003)
      b.tube(m.steel,s*.011,-.007,.022,.007,.006,8)
      b.tube(m.sun,s*.011,-.007,.026,.004,.004,6)
    })
  }
}
function shell(b,j){
  seat(b,j,()=>{
    b.tube(m.red,0,0,.003,.018,.05,12)
    b.tube(m.cinnabar,0,0,.01,.0185,.012,12)
    b.tube(m.gasket,0,0,.002,.019,.005,12)
    b.tube(m.brass,0,0,.026,.019,.016,12)
    b.tube(m.edge,0,0,.034,.021,.004,14)
    b.tube(m.ink,0,0,.037,.016,.003,12)
    b.tube(m.hot,0,0,.039,.012,.002,12)
    b.tube(m.gold,0,0,.041,.008,.003,8)
    b.tube(m.black,0,0,.043,.003,.002,6)
  })
}

// Star Rail: a sector gauge with ten pieces of cut glass, just outside
// the moving scope. Its bezel tilts towards the player's left eye.
function dial(b,fn){b.at([-.098,.178,-.016],[0,-1.267,-.163],fn)}
function astrolabe(b){
  b.link(m.ink,[-.063,.083,.032],[-.093,.174,-.012],.026,.035)
  b.link(m.brass,[-.054,.114,.063],[-.103,.177,-.015],.014,.021)
  dial(b,()=>{
    b.tube(m.indigo,0,0,-.008,.058,.037,24)
    b.tube(midnight,0,0,.011,.056,.012,24)
    b.ring(m.gold,0,0,.018,.062,.055,.017,28)
    b.ring(m.iron,0,0,.019,.033,.028,.009,24)
    b.ring(m.edge,0,0,.021,.026,.024,.005,16)
    for(let j=0;j<10;j++)b.at([0,0,0],[0,0,j*tau/10],()=>{
      b.tube(m.brass,0,.059,.027,.002,.005,6)
      b.fin(j%2?m.gold:porcelain,[[-.002,0],[0,.021],[.003,0]],.02,.006)
    })
    b.tube(m.ink,0,0,.024,.01,.005,12)
    b.tube(m.ice,0,0,.027,.006,.002,6)
  })
  for(const s of sides){
    b.at([s*.071,.219,.091],[0,0,-s*.34],()=>{
      b.fin(m.gold,[[s*.014,.028],[s*.034,-.006],[s*.018,-.05],[-s*.012,-.022]],0,.02)
      b.fin(m.indigo,[[s*.013,.021],[s*.028,-.005],[s*.016,-.04],[-s*.008,-.021]],.011,.005)
      b.fin(m.ice,[[s*.013,.011],[s*.02,-.012],[s*.007,-.023]],.014,.002)
    })
  }
}
function shard(b,j){
  dial(b,()=>b.at([0,0,0],[0,0,j*tau/10],()=>{
    b.arc(m.iris,0,0,.022,.054,.034,.008,1.3,.54,4)
    b.fin(m.ice,[[-.006,.044],[0,.052],[.006,.044],[0,.036]],.026,.004)
  }))
}

export const mounts=[bridge,rack,astrolabe]
export const ammunition=[flechette,shell,shard]
