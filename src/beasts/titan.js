import {Forge,TAU,sides,joint,iris,ribbon,black,steel,bronze,gold,pale,bone,jade,azur,glyph,crimson,silk,fire,coal,sun} from './forge.js'
const {cos,sin}=Math

function aureole(f){
  // Rotating outer calendar, inner counterweight and folding corona. Leave
  // large negative spaces around the head so the silhouette stays readable.
  f.bone('ring','base',[0,4.049,.842])
  f.ring(black,[0,0,.046],1.69,.127,'z',64,6)
  f.ring(pale,[0,0,-.028],1.782,.039,'z',64,5)
  f.ring(gold,[0,0,-.086],1.626,.051,'z',64,5)
  f.ring(fire,[0,0,-.081],1.541,.018,'z',64,4)
  for(let j=0;j<24;j++){
    const a=j*TAU/24
    const at=(r,b,z)=>[cos(a+b)*r,sin(a+b)*r,z]
    f.plate(glyph,[at(1.63,-.12,-.112),at(1.781,-.119,-.112),
      at(1.847,0,-.086),at(1.776,.119,-.114),at(1.63,.124,-.117)],
      [0,0,-.06],gold,.114)
    f.plate(j%3?gold:sun,[at(1.656,-.053,-.189),at(1.766,0,-.169),
      at(1.655,.054,-.189)],[0,0,-.034],pale,0)
    if(j%2===0){
      f.bone('ray'+(j/2),'ring',at(1.841,0,0))
      f.plate(j%6?jade:bone,[[-.178,-.057,.054],[0,-.181,0],[.177,-.053,.054],
        [.068,.111,.037],[0,j%6?.347:.646,.064],[-.091,.102,.04]],
        [0,0,-.158],gold,.19)
      f.plate(fire,[[0,-.064,-.114],[.034,.048,-.101],[0,j%6?.264:.437,-.029],
        [-.034,.049,-.101]],[0,0,-.048],pale,0)
      f.on('ring')
    }
  }
  f.bone('gear','base',[0,4.049,.823])
  for(const [r,m] of [[1.423,bronze],[1.374,fire],[1.24,gold]])
    f.ring(m,[0,0,.169],r,.032,'z',48,5)
  for(let i=0;i<12;i++){
    const a=i*TAU/12
    const at=(r,t,z)=>[cos(a+t)*r,sin(a+t)*r,z]
    f.plate(gold,[at(1.435,-.063,.112),at(1.434,.071,.097),at(.887,.136,.158),
      at(.625,0,.341),at(.951,-.121,.25)],[0,0,-.106],jade,.21)
    f.rod(sun,at(1.14,.003,.073),at(1.384,.004,.076),.022,.027,5)
  }
}

function helm(f){
  f.bone('head','chest',[0,1.076,.011])
  f.shell(black,[[-.506,.16,.27],[-.366,.33,.337],[.036,.49,.421],
    [.273,.43,.416],[.48,.308,.308],[.563,.079,.143]],16,.82)
  for(const s of sides){
    // Narrow sun mask backed by a broad lapis-lazuli nemes headdress.
    f.plate(bone,[[s*.004,.384,-.432],[s*.362,.128,-.333],
      [s*.392,-.116,-.343],[s*.232,-.336,-.417],
      [s*.054,-.431,-.433],[0,-.218,-.554]],[s*.067,-.014,-.107],gold,.085)
    f.plate(black,[[s*.027,.061,-.552],[s*.263,.132,-.479],[s*.428,.167,-.376],
      [s*.281,-.027,-.508],[s*.056,-.083,-.548]],[0,0,-.061],gold,.131)
    f.path(fire,[[s*.054,-.013,-.612,.024],[s*.147,.011,-.602,.054],
      [s*.312,.091,-.513,.041],[s*.455,.132,-.419,.001]],.024,7)
    f.orb(sun,[s*.161,.021,-.646],[.062,.034,.031],8,4)
    f.plate(black,[[s*.071,-.118,-.548],[s*.287,-.042,-.511],[s*.152,-.286,-.509],
      [s*.057,-.22,-.558]],[0,0,-.036],bronze,.14)
    for(let j=0;j<4;j++)
      f.rod(gold,[s*(.067+j*.043),-.16+.011*j,-.58+.011*j],
        [s*(.067+j*.028),-.338+.039*j,-.493],.009,.018,5)
    f.plate(glyph,[[s*.245,.446,-.267],[s*.563,.31,-.094],[s*.702,.013,.017],
      [s*.829,-.654,.112],[s*.603,-.56,-.165],[s*.352,-.14,-.278]],
      [.072*s,0,-.177],gold,.093)
    for(let j=0;j<6;j++){
      f.path(j%2?gold:azur,[[s*(.402+.033*j),.168-.119*j,-.347+.014*j],
        [s*(.559+.027*j),.194-.104*j,-.277+.027*j],
        [s*(.676+.027*j),.116-.144*j,-.036+.012*j,.017]],.024)
    }
    f.path(gold,[[s*.302,.219,-.206,.172],[s*.557,.411,-.097,.129],
      [s*.736,.725,.063,.094],[s*.706,1.047,.099,.053],[s*.581,1.249,.088,.004]],.087,9)
    f.path(bone,[[s*.405,.281,-.269,.067],[s*.722,.668,-.039,.061],
      [s*.737,.877,.018,.043],[s*.627,1.179,.041,.002]],.047)
    f.path(gold,[[s*.407,.036,-.333,.078],[s*.51,-.093,-.317,.064],[s*.616,-.398,-.291,.001]],.052)
  }
  f.plate(gold,[[0,.363,-.523],[.079,.162,-.532],[.049,-.228,-.547],
    [0,-.309,-.558],[-.044,-.236,-.554],[-.088,.146,-.533]],[0,0,-.15],pale,.181)
  f.plate(jade,[[0,.955,-.226],[.258,.361,-.421],[0,.112,-.602],[-.265,.361,-.434]],
    [0,0,-.163],gold,.182)
  iris(f,[0,.399,-.547],.117,8)
  for(let j=0;j<4;j++){
    const y=-.413-j*.087,r=.118-j*.014
    f.shell(j%2?gold:steel,[[y-.086,r*.86,r*.86,0,-.354],[y,r,r,0,-.372]],8,.81)
  }
}

function breastplate(f){
  f.bone('hips','base',[0,2.13,0])
  f.shell(black,[[-.309,.297,.299],[.036,.582,.387],[.322,.51,.353],[.801,.452,.317]],14,.88)
  for(let j=0;j<5;j++){
    const y=.133+j*.131,r=.584-j*.021
    f.shell(j===0?gold:j%2?jade:steel,
      [[y,r,.434],[y+.072,r+.038,.481],[y+.127,r,.436]],12,.76)
  }
  for(const s of sides){
    f.on('hips')
    f.plate(glyph,[[s*.025,.32,-.492],[s*.593,.341,-.261],[s*.627,.148,-.299],
      [s*.128,-.081,-.463]],[.055*s,0,-.187],gold,.144)
    f.bone('skirt'+s,'hips',[s*.492,.199,0])
    for(let j=0;j<4;j++){
      const y=-.204*j,x=s*(.044+.076*j)
      f.plate(j%2?glyph:jade,[[x,y,-.342],[x,y,.367],[x+s*.173,y-.262,.427],
        [x+s*.179,y-.422,-.067],[x+s*.108,y-.217,-.349]],
        [s*.179,-.03,-.041],gold,.142)
    }
    ribbon(f,'tabard'+s,'hips',[s*.171,-.051,-.527],1.038,.173,4,glyph)
    ribbon(f,'robe'+s,'hips',[s*.244,.279,.316],1.592,.301,5,crimson)
  }
  f.on('hips')
  iris(f,[0,.104,-.542],.16,8)
  // Telescoping spine keeps the belt and upper body mechanically connected
  // even when the idol stands at full extension to call down the fire rain.
  f.bone('column','base',[0,3.332,0])
  f.shell(black,[[-1.15,.274,.293],[-.827,.372,.322],[-.236,.413,.366],[0,.316,.33]],12)
  for(let j=0;j<6;j++){
    const y=-1.021+j*.147
    f.shell(j%2?bronze:steel,[[y,.332,.341],[y+.071,.426,.377],[y+.109,.413,.311]],12,.84)
    f.ring(j===2?coal:gold,[0,y+.068,0],.393,.021,'y',12,4)
  }
  const breastStart=f.xyz.length
  f.bone('chest','base',[0,3.56,0])
  f.shell(black,[[-.841,.392,.298],[-.642,.712,.512],[-.051,1.018,.652],
    [.312,.891,.577],[.534,.557,.493],[.893,.326,.301]],16,.82)
  for(const s of sides){
    f.plate(glyph,[[s*.07,.446,-.559],[s*.858,.451,-.389],[s*1.029,.276,-.312],
      [s*.964,-.237,-.317],[s*.443,-.73,-.51],[s*.104,-.449,-.553]],
      [.141*s,0,-.305],gold,.109)
    for(let j=0;j<3;j++){
      f.path(j===1?bone:gold,[[s*.326,.264-j*.089,-.784,.063],
        [s*.633,.323-.102*j,-.727,.058],[s*1.042,.457-j*.105,-.389,.006]],.037)
      f.path(j===1?coal:gold,[[s*.313,-.353-j*.118,-.777,.029],
        [s*.629,-.274-j*.086,-.748,.044],[s*.801,-.143-j*.099,-.562,.01]],.041)
    }
    f.plate(jade,[[0,.391,.601],[s*.876,.429,.296],[s*.946,-.129,.309],
      [s*.381,-.711,.446],[0,-.574,.447]],[.096*s,0,.231],gold,.107)
    f.path(gold,[[s*.943,.234,.456],[0,-.113,.842],[s*.426,-.61,.512]],.063)
  }
  for(let j=0;j<4;j++){
    const y=.424+j*.096,w=.848-j*.091
    f.shell(j%2?gold:jade,[[y,w,.689-j*.056],[y+.048,w+.014,.7-j*.061],
      [y+.097,w-.073,.65-j*.057]],16,.87)
  }
  f.bone('focus','chest',[0,0,-.78])
  iris(f,[0,0,.101],.438,12,true)
  f.bone('irisRing','focus')
  for(let j=0;j<12;j++){
    const a=TAU*j/12
    const at=(r,t,z)=>[cos(a+t)*r,sin(a+t)*r,z]
    f.plate(j%2?bone:gold,[at(.533,-.168,-.024),at(.59,-.064,.018),
      at(.614,.151,.044),at(.469,.259,-.003)],[0,0,-.101],bronze,.112)
  }
  // Bring the lens face back to the simulation's 78 cm focus. Bake only
  // the breastplate relief so the neck and shoulder sockets stay unscaled.
  for(let i=breastStart+2;i<f.xyz.length;i+=3)f.xyz[i]*=.78/(.78+.438-.101)
}

function gauntlet(f,s){
  // Twin crescent hammers. The sockets are centred on the palms. Local -Z
  // points down the haft with the heavy head balanced across the X axis.
  f.bone('hammer'+s,'hand'+s)
  f.rod(steel,[0,0,.601],[0,0,-1.319],.108,.12,10)
  for(let i=0;i<8;i++)f.ring(i%2?bronze:gold,[0,0,.483-i*.204],.112,.021,'z',10,5)
  f.orb(gold,[0,0,.611],[.142,.148,.172],9,5)
  f.shell(gold,[[-1.576,.163,.196],[-1.309,.289,.341],[-1.089,.29,.347],[-.937,.124,.123]],10,.69,'z')
  for(const side of sides){
    const span=side===s?.979:.584
    const edge=(u,t,d)=>{
      const a=(u-.5)*2.91
      const r=.236+t*span
      return [side*(.126+.674*r*cos(a)),r*.879*sin(a),-1.286+d]
    }
    for(const face of sides){
      for(const [a,b,m,d,o] of [[0,.26,jade,.211,.222],[.26,.71,glyph,.222,.112],
        [.71,.827,bronze,.112,.087],[.827,.901,fire,.087,.062],[.901,1,pale,.062,0]])
        f.grid(m,13,1,(u,v)=>edge(u,a+(b-a)*v,face*(d+(o-d)*v)))
    }
    for(const u of [0,1])
      f.grid(gold,4,1,(t,v)=>edge(u,t,(v*2-1)*(.213-t*.198)))
    for(let i=0;i<4;i++){
      const u=i*.233+.097
      f.path(gold,[edge(u,.112,-.231),edge(u+.041,.47,-.201),
        [...edge(u+.068,.81,-.106),.004]],.023)
    }
  }
  iris(f,[0,0,-1.492],.218,6)
}

export function titanForm(){
  const f=new Forge()
  breastplate(f);helm(f);aureole(f)
  for(const s of sides){
    f.bone('thigh'+s,'base',[s*.393,2.103,.046])
    joint(f,1.05,.326,steel)
    f.bone('shin'+s,'base',[s*.527,1.24,-.157])
    joint(f,1.08,.314,glyph,true)
    f.plate(bone,[[0,.196,-.277],[s*.272,.002,-.241],[s*.215,-.364,-.296],
      [0,-.632,-.356],[-s*.157,-.294,-.288],[-s*.213,.025,-.237]],[0,0,-.191],gold,.172)
    f.path(gold,[[0,.14,-.344],[0,-.178,-.485],[0,-.562,-.427,.006]],.034)
    f.bone('foot'+s,'base',[s*.672,.246,-.014])
    f.shell(black,[[-.242,.013,.021,0,-.126],[-.242,.348,.529,0,-.126],[-.169,.361,.561,0,-.119],
      [.148,.302,.368],[.238,.247,.254]],11,.67)
    f.shell(bronze,[[-.219,.362,.554,0,-.126],[-.179,.364,.559,0,-.124]],11,.67)
    f.plate(glyph,[[-.27,.137,-.201],[0,.221,-.136],[.279,.134,-.213],
      [.294,-.051,-.402],[0,-.071,-.633],[-.266,-.064,-.398]],[0,.136,-.103],gold)
    for(let j=-1;j<=1;j++){
      f.orb(gold,[j*.191,-.114,-.506],[.12,.117,.236],9,4)
      f.orb(bone,[j*.206,-.141,-.661],[.086,.088,.164],7,4)
    }
    f.bone('arm'+s,'base',[s*.983,3.753,0])
    joint(f,.96,.292,steel)
    f.bone('pauldron'+s,'arm'+s)
    f.orb(jade,[0,.044,.027],[.504,.469,.478],14,8)
    for(let j=0;j<3;j++){
      const y=.378-.201*j
      f.plate(j===0?bone:glyph,[[s*-.322,y,-.284],[s*.269,y+.173,-.407],
        [s*.628,y+.031,-.133],[s*.606,y,.289],[s*.124,y+.044,.413],[-s*.329,y,.113]],
        [s*.114,.239,-.097],gold,.165)
      f.path(gold,[[s*.289,y+.081,-.286,.103],[s*.593,y+.194,-.126,.067],
        [s*.873,y+.367,.113,.002]],.046)
    }
    iris(f,[s*.201,.084,-.417],.138,6)
    ribbon(f,'band'+s,'pauldron'+s,[s*.457,.014,.223],1.082,.116,4,crimson)
    f.bone('fore'+s,'base',[s*1.293,2.871,.043])
    joint(f,.936,.353,glyph,true)
    for(let i=0;i<3;i++)f.ring(i===1?coal:gold,[0,-.481-i*.093,0],.362,.032,'y',14)
    f.bone('hand'+s,'base',[s*1.304,2.166,-.376])
    f.orb(black,[0,0,0],[.253,.256,.306],10,6)
    for(let i=0;i<4;i++){
      const z=.137*(i-1.5)
      f.path(i===0?gold:steel,[[s*.143,.042,z,.081],[s*.229,-.114,z,.074],
        [s*.049,-.261,z,.066],[-s*.075,-.148,z,.041]],.072,7)
    }
    f.orb(gold,[-s*.146,.073,-.178],[.148,.163,.093])
    gauntlet(f,s)
  }
  return f.finish('titan',5.91,5.36)
}
