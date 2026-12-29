// Issue 9, visual variants B and D only. All transforms, shot clocks, gaze
// anchors, shaders and server poses stay in the production rigs.
import {Forge as Armourer,coat,lit,m,half,tau} from '../src/armory/forge.js'
import {Forge as Tailor,gold,pale,bronze,black,bone,sides} from '../src/beasts/forge.js'
import {enamel} from '../src/beasts/cast-tools.js'
import {species} from '../src/beasts/sand-cast.js'

const {cos,sin,PI}=Math
const porcelain=coat(0xf1e3ba,3,.32,0,.68),petrol=coat(0x075869,1,.5,0,.66)
const midnight=coat(0x081825,1,.39),copper=coat(0xa44f26,2,.65)
const nectar=lit(0xffcd43,1.26),wick=lit(0xffedab,1.48)
const pitch=tau/6

// Six chambers share a continuous bed. The round ends sit in individual
// sockets. The open bores stay visible after the pins have been consumed.
function receiver(){
  const b=new Armourer()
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
  const load=[]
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
      load.push(()=>slot(j,()=>{
        b.tube(m.edge,x,y,.072,.0078,.011,8)
        b.tube(nectar,x,y,.079,.0079,.006,8,null,.0063)
        b.tube(wick,x,y,.082,.0032,.003,6)
      }))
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

  // Pins are appended last in draw order. Changing a draw range updates
  // the physical contents in one indexed draw without per-frame uploads.
  const counts=[b.index.length]
  for(const pin of load.reverse()){
    pin()
    counts.push(b.index.length)
  }
  return {geometry:b.mesh().geometry,counts}
}

function cyclone(){
  const b=new Armourer()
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
  return b.mesh().geometry
}

function shutter(){
  const b=new Armourer()
  b.profile(midnight,[[-.295,.044,.014,0,.121],[-.268,.064,.019,0,.121],
    [-.124,.063,.017,0,.119],[-.091,.05,.015,0,.117]],2)
  for(const s of sides)b.link(m.gold,[s*.022,.128,-.266],[s*.021,.126,-.118],.003,.004)
  for(let j=0;j<5;j++)for(const s of sides)
    b.link(j===0?m.edge:m.iron,[s*.016,.13,-.232+j*.022],[0,.13,-.22+j*.022],.004,.003,6)
  return b.mesh().geometry
}

function seal(){
  const b=new Armourer()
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
  return b.mesh().geometry
}

const attached=new WeakMap()
function install(root,changes,update=()=>{},release=geometry=>geometry.dispose()){
  const previous=changes.map(([mesh])=>mesh.geometry)
  for(const [mesh,geometry] of changes)mesh.geometry=geometry
  const instance={
    update(...args){if(attached.get(root)===instance)update(...args)},
    dispose(){
      if(attached.get(root)!==instance)return
      attached.delete(root)
      changes.forEach(([mesh,geometry],i)=>{
        if(mesh.geometry===geometry)mesh.geometry=previous[i]
        release(geometry)
      })
    }
  }
  attached.set(root,instance)
  return instance
}

export function enhanceHive(arms){
  const root=arms.root.getObjectByName('gun12')
  if(!root)throw new Error('Equip Hive (catalog 12) before installing the study rig')
  if(attached.has(root))return attached.get(root)
  const {geometry,counts}=receiver()
  geometry.setDrawRange(0,counts[24])
  const get=name=>root.getObjectByName(name)
  const changes=[[get('receiver'),geometry],[get('mag'),cyclone()],[get('hatch'),shutter()],[get('rotor'),seal()]]
  return install(root,changes,(ammo,capacity=24)=>{
    if(!Number.isFinite(ammo)||!Number.isFinite(capacity)||capacity<=0)return
    // An unmodified cassette consumes one socket per shot. A capacity
    // upgrade displays the same 24 sockets as a proportional gauge.
    const n=Math.min(24,Math.max(0,Math.ceil(24*ammo/capacity)))
    geometry.setDrawRange(0,counts[n])
  })
}

const jade=enamel(0x0c7979,0,.44),lapis=enamel(0x0d3042,0,.38)
const ruby=enamel(0xe32521,.045,.18),garnet=enamel(0x5f1321,0,.22)
const feather=enamel(0xffdfa3,0,.16)

function headdress(f){
  // The new cheek guards and plumage travel with the original head. Keep
  // the whole interior of the existing eye ring unobstructed.
  f.on('focus')
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.plate(lapis,[p(.207,.171,-.01),p(.321,.103,.039),p(.307,-.114,.033),
      p(.204,-.268,-.032),p(.222,-.045,-.04)],p(.035,.018,-.079),gold)
    for(let j=0;j<3;j++){
      const x=.261+.013*j,y=.106-j*.067
      f.rod(j===0?pale:gold,p(.226,y,-.098),p(x+.045,y-.058,-.037),.011,.003,5)
    }
    // A layered fan mirrors the silhouette of the army's kestrels.
    for(let j=0;j<4;j++){
      const x=.303+j*.077,y=.524-j*.086,z=.226+j*.047
      f.plate([ruby,feather,jade,lapis][j],[p(.134,.196,.126),p(x-.091,y+.009,z),
        p(x,y+.047,z+.077),p(x-.014,y-.062,z),p(.21,.077,.157)],p(.002,.01,-.031),gold)
      f.rod(gold,p(.203,.19,.049),p(x-.015,y-.035,z-.006),.012,.003,5)
    }
    f.ring(gold,p(.29,.144,.007),.059,.009,'z',16,4)
    f.orb(jade,p(.29,.144,.007),[.048,.048,.021],10,5)
    f.orb(pale,p(.29,.144,-.012),.017,8,4)
    f.path(gold,[[s*.29,-.065,.051],[s*.34,-.135,.061],[s*.313,-.211,.046]],.009,6)
    f.orb(bone,p(.312,-.206,.045),[.023,.039,.026],8,5)
  }
  // A textured turban band with two rows of piping.
  for(let j=0;j<2;j++)f.ring(j?gold:garnet,[0,.128+.054*j,.171],.341-j*.014,.009,'y',28,4)
  f.plate(gold,[[0,.437,.011],[-.102,.268,-.161],[0,.197,-.195],[.102,.268,-.161]],
    [0,.025,-.04],pale)
  f.plate(ruby,[[0,.387,-.089],[-.052,.283,-.194],[0,.232,-.215],[.052,.283,-.194]],
    [0,.024,-.039],black)
}

function regalia(f){
  f.on('chest')
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    // Overlapping lacquered feathers sit over the existing steel lames.
    for(let j=0;j<4;j++){
      const x=.379+.088*j,y=.585+.038*j
      f.plate(j%2?jade:lapis,[p(x-.046,y,-.213),p(x+.041,y+.023,-.218),
        p(x+.144,y+.085,-.166),p(x+.118,y-.021,-.225),p(x+.036,y-.148,-.265)],
        p(.007,.022,-.088),gold)
      f.rod(j%2?gold:pale,p(x+.044,y-.08,-.31),p(x+.109,y+.035,-.244),.008,.002,6)
      f.orb(pale,p(x+.032,y-.022,-.308),.014,7,4)
    }
    f.path(gold,[p(.36,.552,-.212),p(.504,.66,-.178),p(.749,.774,-.11),
      p(.831,.822,.071)],.016,7)
    // Two rows of scales leave a negative space around the central seal.
    for(let j=0;j<3;j++){
      const x=.225+.021*j,y=.109+.105*j
      f.plate(j===1?jade:lapis,[p(x-.096,y+.044,-.273),p(x+.099,y+.114,-.204),
        p(x+.126,y+.021,-.206),p(x-.024,y-.064,-.267)],p(.012,0,-.069),gold)
      f.rod(pale,p(x-.033,y+.006,-.332),p(x+.101,y+.068,-.264),.008,.004,5)
    }
    f.path(gold,[p(.132,.479,-.33),p(.226,.548,-.321),p(.331,.56,-.254)],.016,6)
    f.plate(garnet,[p(.168,-.041,-.292),p(.332,-.08,-.235),p(.408,-.349,-.244),
      p(.282,-.447,-.314),p(.223,-.231,-.327)],p(.009,.02,-.048),gold)
    f.plate(gold,[p(.24,-.144,-.327),p(.349,-.246,-.299),p(.302,-.358,-.352),
      p(.274,-.246,-.362)],p(.014,.008,-.031),pale)
    for(let j=0;j<3;j++){
      const x=.414+j*.056
      f.path(j===1?gold:bronze,[p(x,.413,-.226),p(x+.024,.351,-.257),p(x,.271+.02*j,-.218)],.008,6)
      f.orb(j===1?ruby:gold,p(x,.27+.02*j,-.218),[.02,.037,.02],8,4)
    }
  }
  f.ring(bronze,[0,.412,-.315],.197,.017,'z',28,5)
  for(let j=0;j<12;j++){
    const a=j*tau/12
    f.orb(j%3===0?jade:pale,[.193*cos(a),.412+.193*sin(a),-.335],.012,7,4)
  }
  f.on('sabre')
  // The edge remains identical. Only the fuller and swept hilt change.
  f.path(gold,[[.051,.268,-.039],[.134,.847,-.032],[.098,1.063,-.026],[-.147,1.371,-.013]],.009,6)
  f.path(bronze,[[-.171,.155,0,.027],[-.211,.046,-.045,.02],[-.188,-.136,-.019,.023],[0,-.23,0,.037]],.022,8)
  f.orb(ruby,[0,-.245,0],.051,10,6)
}

function embroideredSail(f){
  f.on('pole')
  for(const h of [.652,1.49]){
    for(let i=0;i<4;i++)f.ring(i%2?bronze:pale,[0,h+.017*i,0],.06,.009,'y',14,4)
  }
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.plate(jade,[p(.058,1.925,0),p(.23,2.05,0),p(.188,1.85,0),p(.12,1.77,0)],
      [0,0,-.039],gold)
    f.rod(pale,p(.122,1.833,-.035),p(.213,2.007,-.013),.012,.004,6)
  }
  // Use the same support points and skin weights as the production drape.
  // Alternating heraldic pennants follow the fold to the tip, no overlays
  // or separately animated ornament meshes are needed.
  for(let i=0;i<5;i++){
    f.on('banner'+i)
    const point=(u,v,depth)=>{
      const t=(i+u)/5,k=t*10+1.16*v
      return [.302*u,-v*.991-.099*sin(PI*t)+.054*sin(7*t+v),
        .074*sin(k)+.036*sin(1.8*k)-depth,.9+.18*cos(k),i<4?['banner'+(i+1),u]:null]
    }
    for(const s of sides){
      const ribbon=(m,start,end,depth)=>f.grid(m,8,2,(u,v)=>{
        const w=Math.abs(2*u-1)
        const d=(start+(end-start)*v)*(1-.84*w)
        return point(u,(s>0?0:1)-s*d,depth)
      })
      ribbon(gold,0,.119,.005)
      ribbon(i%2?ruby:garnet,.01,.092,.011)
      ribbon(feather,.031,.054,.015)
    }
  }
}

// Each enemy retains its own material, hit reaction and bone palette. The
// additional indexed surface can serve every live flag bearer in the wave.
let bannerSurface,bannerUsers=0
function releaseBanner(){
  if(--bannerUsers===0){
    bannerSurface.dispose()
    bannerSurface=undefined
  }
}
export function enhanceBanner(enemy){
  const root=enemy.root
  if(attached.has(root))return attached.get(root)
  const mesh=root.children.find(child=>child.isSkinnedMesh)
  if(root.name!=='banner'||!mesh)throw new Error('Expected a banner guard')
  if(!bannerSurface){
    const f=new Tailor()
    species.banner.build(f)
    headdress(f)
    regalia(f)
    embroideredSail(f)
    if(f.nodes.length!==mesh.skeleton.bones.length||
      f.nodes.some((node,i)=>mesh.skeleton.bones[i].name!==node.name))throw new Error('Banner rig mismatch')
    bannerSurface=f.geometry('banner · regalia')
  }
  bannerUsers++
  return install(root,[[mesh,bannerSurface]],undefined,releaseBanner)
}
