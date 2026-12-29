import {gold,pale,bronze,black,bone,sides,TAU as tau} from './forge.js'
import {enamel} from './cast-tools.js'
const {cos,sin,PI}=Math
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


export function dressBanner(f){
  headdress(f)
  regalia(f)
  embroideredSail(f)
}

const plum=enamel(0x481c73),violet=enamel(0xbb44d8,.16)
const filament=enamel(0xff76e9,1.32)

// Use existing wing and rail bones. The inner end of the string is fully
// weighted to the moving shuttle, the outer end to the recurved limb.
export function dressKestrel(f){
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    f.on('focus')
    for(let j=0;j<3;j++){
      const x=.335+.044*j,y=.52-.122*j,z=.22+j*.051
      f.plate([plum,feather,lapis][j],[p(.114,.208,.032),p(x-.096,y,z),p(x,y+.048,z+.047),
        p(x-.003,y-.082,z),p(.195,.127,.062)],[0,.01,-.066],gold)
      f.rod(j===1?jade:pale,p(.205,.156,-.026),p(x-.032,y-.028,z-.036),.018,.003,6)
    }
    f.plate(lapis,[p(.189,.105,-.027),p(.413,.301,.109),p(.327,.014,.021),
      p(.148,-.165,-.026)],p(.043,0,-.083),gold)
    f.rod(pale,p(.213,.065,-.09),p(.364,.223,.044),.014,.003,6)
    f.on('wing'+s)
    // Armoured vanes project below the leading edge in a head-on attack.
    for(let j=0;j<5;j++){
      const x=.041+.137*j,y=.109+j*.036,z=-.267+.052*Math.abs(2-j)
      f.plate([lapis,plum,violet,plum,lapis][j],[p(x-.042,y-.118,z),p(x-.047,y+.038,z),
        p(x+.116,y+.076,z-.021),p(x+.168,y+.001,z),p(x+.077,y-.256,z+.04)],p(.025,.003,-.068),gold)
      f.rod(j%2?pale:feather,p(x+.01,y+.009,z-.061),p(x+.074,y-.168,z-.044),.019,.002,5)
      f.orb(pale,p(x+.069,y+.027,z-.078),.019,7,4)
    }
    f.on('feathers'+s)
    for(let j=0;j<7;j++){
      const a=j*.191-.12,r=1.103-.034*j,x=r*cos(a),y=.112-.091*j,z=r*sin(a)
      f.plate(j%2?plum:jade,[p(.097,.021,-.132),p(x*.54,y*.55+.044,z*.56-.153),
        p(x*.84,y*.87+.014,z*.84-.145),p(x*.53,y*.53-.053,z*.53-.082)],
        [0,.018,-.02],pale)
      f.rod(j%2?filament:pale,p(x*.59,y*.59+.02,z*.59-.154),p(x*.77,y*.77+.017,z*.77-.144),.012,.004,5)
    }
    f.on('bow'+s)
    f.ring(bronze,[0,0,-.21],.091,.014,'z',10,5)
    f.ring(pale,[0,0,-.235],.086,.008,'z',10,4)
    for(const j of sides){
      const dx=s*j*.073,dy=j*.396
      f.plate(lapis,[[0,0,-.394],[dx*.48,dy*.51,-.518],[dx,dy,-.192],
        [dx*.58,dy*.61,-.231]],p(.051,0,-.051),gold)
      f.ring(gold,[dx,dy,-.192],.047,.01,'x',10,4)
      f.grid(filament,5,1,(u,v)=>{
        const radius=.007,a=u*tau
        return [dx*(1-v)+radius*cos(a),dy*(1-v)+radius*sin(a),-.192+.358*v,1,['bolt'+s,v]]
      })
    }
    f.on('bolt'+s)
    f.ring(gold,[0,0,.167],.034,.013,'z',9,4)
    for(let j=0;j<3;j++){
      const a=tau*j/3,x=cos(a),y=sin(a)
      f.plate(feather,[[0,0,-.721],[.099*x,.099*y,-.54],[.021*x,.021*y,-.501]],
        [-.022*y,.022*x,0],gold)
    }
  }
}
