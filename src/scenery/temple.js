import {marketCover} from './bazaar.js'
import {regionalCover} from './regional-cover.js'
import {PI,TAU,shade,limestone,sandstone,scarlet,lazuli,bronze,gold,bone,black,turquoise,ash,amber,celadon} from './craft.js'

const blue=[9,0xffffff,1.35]
const cardinal=[-1,1]
const trim=shade(gold,1.26)
const bronzeGold=shade(gold,.61)

// Twin swallowtails share the weaving of the scarlet sheet. The weight on
// the hem grows quadratically while every eyelet along the rail stays fixed.
export function standard(b,x,y,z,width,height,yaw=0,colour=scarlet,kind=0){
  const co=Math.cos(yaw),sn=Math.sin(yaw)
  const nx=10,ny=12
  const point=(u,v)=>{
    const end=Math.abs(u-.5)*2
    const nick=kind===0?.24*(1-end):kind===1?.21*end:.08*Math.sin(u*PI*3)
    const h=y-height*v*(1-nick*v**6)-.018*Math.sin(PI*u)
    const a=(u-.5)*width+.095*width*v*v
    const rip=.06*width*Math.sin(13.4*u+2.54*v+x)*(.057+v)+.17*v*v
    return [x+a*co+rip*sn,h,z-a*sn+rip*co]
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const s=i/nx,t=j/ny,u=(i+1)/nx,v=(j+1)/ny
    b.face(colour,point(s,t),point(u,t),point(u,v),point(s,v),1,1,[s,t,u,v],t*t,v*v)
  }
  for(const k of cardinal){
    const ext=width*.56*k
    b.strut(bronzeGold,[x,y,z],[x+ext*co,y,z-ext*sn],.049,.048,6,false)
    b.drum(trim,x+ext*co,y,z-ext*sn,.086,.16,7)
    for(const f of [.32,.81]){
      const a=ext*f
      b.strut(gold,[x+a*co,y+.073,z-a*sn],[x+a*co,y-.142,z-a*sn],.041,.025,4)
    }
  }
}

// A canopy is secured along both sides and sags in the span between them.
export function canopy(b,start,end,w,sag,colour=scarlet){
  const [x,y,z]=start,tx=end[0]-x,ty=end[1]-y,tz=end[2]-z
  const k=w/Math.hypot(tx,tz)
  const depth=(u,v)=>Math.sin(u*PI)*(.76+.21*Math.sin(v*PI))
  const point=(u,v)=>{
    const swing=depth(u,v),rise=.087*Math.sin(v*13.+u*6.2)
    return [x+tx*u+(v-.5)*tz*k,y+ty*u-swing*(sag+rise),z+tz*u-(v-.5)*tx*k]
  }
  for(let j=0;j<6;j++)for(let i=0;i<12;i++){
    const s=i/12,t=j/6,u=(i+1)/12,v=(j+1)/6
    b.face(colour,point(s,t),point(s,v),point(u,v),point(u,t),.86,1,[t,s,v,u],.36*Math.sin(s*PI),.36*Math.sin(u*PI))
  }
}

function emblem(b,x,y,z,k,hot,wide=true){
  // The outstretched wings feather into three tapered metal feathers on either side.
  if(wide)for(const s of cardinal)for(let j=0;j<3;j++){
    const feather=(u,v)=>[x+u*s*k,y+v*k,z]
    const a=.62-.43*j,d=3.15-j*.58
    b.relief(j===1?bronzeGold:trim,[feather(.71,a),feather(d,a+.53),feather(d-.38,a+.1),feather(.69,a-.34)],[0,0,.17*k])
  }
  b.strut(black,[x,y,z-.18*k],[x,y,z+.14*k],1.03*k,.97*k,12)
  b.arc(gold,x,y,z+.2*k,k*.69,k*.94,.19*k,0,TAU,14)
  b.strut(hot,[x,y,z+.13*k],[x,y,z+.29*k],.58*k,.42*k,10)
  b.relief(trim,[[x,y+.62*k,z+.31*k],[x+.34*k,y,z+.31*k],[x,y-.62*k,z+.31*k],[x-.34*k,y,z+.31*k]],
    [0,0,.11*k],[x,y,z+.53*k])
}

function shaft(b,block,index,which){
  const {x,z,w:r,h}=block
  const wall=[limestone,bone,ash,bronze][index],tile=[lazuli,turquoise,bronzeGold,lazuli][index]
  const glow=index===1?celadon:amber
  const band=(style,p,span,radius,taper=1)=>b.drum(style,x,p*h,z,r*radius,span*h,12,taper)
  b.block(wall,x,.06*h,z,2*r,.12*h,2*r,0,.22*r,.92)
  b.block(shade(wall,.68),x,.016*h,z,2*r,.031*h,2*r,0,.21*r,.98)
  b.block(bronzeGold,x,.038*h,z,1.973*r,.009*h,1.973*r,0,.207*r)
  b.block(tile,x,.148*h,z,r*1.89,h*.061,r*1.89,0,.24*r,.96)
  b.block(gold,x,.182*h,z,r*1.83,h*.018,r*1.83,0,.24*r)
  band(wall,.215,.062,.93,.87)
  band(wall,.53,.6,.785,.89)
  band(tile,.325,.152,.817,.976)
  for(const u of [.263,.398,.715,.801])band(gold,u,.017,.846-u*.08)
  band(tile,.765,.099,.764,1.05)
  const groove=index===2?bronzeGold:index===3?turquoise:shade(wall,.61)
  // Collared corner joints and a recessed sunburst at ankle height.
  for(let i=0;i<4;i++){
    const a=PI*.5*i,co=Math.cos(a),sn=Math.sin(a)
    const face=(u,t,f)=>[x+r*(u*co+f*sn),h*t,z+r*(f*co-u*sn)]
    const ledge=(style,u,t,f,w,v,d)=>b.block(style,...face(u,t,f),w*r,v*h,d*r,a,.018)
    ledge(bronzeGold,0,.08,.938,.71,.067,.091)
    ledge(tile,0,.08,.967,.636,.059,.065)
    b.relief(gold,[face(0,.119,1.),face(.185,.08,1.),face(0,.041,1.),face(-.185,.08,1.)],
      [.043*sn,0,.043*co],face(0,.08,1.042))
    for(const s of cardinal){
      ledge(bronzeGold,.65*s,.096,.924,.105,.11,.099)
      ledge(gold,.65*s,.121,.978,.066,.054,.029)
    }
    const p=face(.793,.125,.811),q=face(.861,.038,.859)
    b.strut(bronzeGold,p,q,.086,.114,5,false)
  }
  for(let k=0;k<12;k++){
    const a=k*TAU/12,xp=Math.sin(a),zp=Math.cos(a)
    const corner=(r1,dy)=>[x+xp*r*r1,dy*h,z+zp*r*r1]
    b.strut(groove,corner(.765,.409),corner(.716,.709),.048*r,.04*r,4,false)
    if(k%3===0){
      b.strut(gold,corner(.803,.266),corner(.79,.386),.047,.045,5,false)
      b.strut(gold,corner(.79,.385),corner(.754,.43),.079,.026,5,false)
    }
  }
  // Dressed collars and flared palm capital. The highest cap matches the collision top.
  b.profile(wall,x,0,z,[[h*.797,.755*r],[h*.852,.855*r],[h*.89,.991*r]],12,0,false)
  for(let i=0;i<12;i++){
    const a=TAU*i/12
    const v=(t,k,dh)=>[x+Math.sin(a+t)*k*r,dh*h,z+Math.cos(a+t)*k*r]
    b.relief(i%3?gold:tile,[v(-.19,1,.89),v(.19,1,.89),v(0,.817,.817)],
      [Math.sin(a)*.06,0,Math.cos(a)*.06],v(0,1.01,.866))
  }
  band(gold,.9,.026,1)
  b.block(tile,x,h*.941,z,2*r,h*.059,2*r,0,.11)
  b.block(wall,x,h*.982,z,2*r,h*.036,2*r,0,.11,.93)
  // A double-faced bronze crest sits just above the eye. Plinth faces remain legible across the courtyard.
  for(const s of cardinal){
    b.block(gold,x,h*.565,z+s*r*.766,r*1.055,h*.266,.104,0,.029)
    b.block(tile,x,h*.565,z+s*r*.801,r*.994,h*.251,.097,0,.029)
    const center=h*.539
    b.relief(black,[[x,center+.38*r,z+s*r*.86],[x+.26*r,center,z+s*r*.86],[x,center-.38*r,z+s*r*.86],[x-.26*r,center,z+s*r*.86]],
      [0,0,s*.07],[x,center,z+s*r*.91])
    b.relief(glow,[[x,center+.245*r,z+s*r*.90],[x+.122*r,center,z+s*r*.90],[x,center-.245*r,z+s*r*.90],[x-.122*r,center,z+s*r*.90]],
      [0,0,s*.047],[x,center,z+s*r*.94])
  }
  if(!block.pass&&!block.lookout&&(index===0||index===1)){
    const s=Math.sign(x),xx=x+s*r*1.9,zz=z+.35
    b.strut(bronze,[x,h-.76,zz],[xx+s*1.52,h-.76,zz],.065,.062)
    b.strut(bronzeGold,[x+s*r*.75,h-.23,zz],[xx+s*1.28,h-.76,zz],.042,.034,5)
    b.drum(gold,xx+s*1.52,h-.72,zz,.137,.42,6,.017)
    standard(b,xx,h-.81,zz,2.37,Math.min(h-5.37,which<2?3.97:4.48),-s*.09,index===1?blue:shade(scarlet,1.91),1)
  }
  if(index===2)for(const s of cardinal){
    b.strut(bronzeGold,[x+s*r*.91,h*.22,z],[x+s*r*.91,h*.831,z],.17,.14,8)
    for(const lift of [.41,.69])b.drum(amber,x+s*r*.91,h*lift,z,.195,h*.043,10)
  }
}

function shrine(b,block,index){
  const {x,z,w,d,h}=block,isLong=d>w
  const wall=[sandstone,limestone,ash,lazuli][index]
  const support=index===3?black:bronze
  const hot=index===1?celadon:amber
  const slab=(style,t,dy,k=1,bevel=.15,taper=1)=>b.block(style,x,h*t,z,2*w*k,h*dy,2*d*k,0,bevel,taper)
  slab(support,.083,.166,1,.18,.96)
  slab(gold,.166,.033,.96)
  slab(wall,.51,.692,.93,.19,.931)
  slab(support,.858,.166,.97,.17,1.026)
  slab(gold,.843,.042,1)
  slab(index===1?bone:wall,.954,.092,1,.115,.95)
  for(const s of cardinal)for(const v of cardinal){
    const a=x+s*(w*.89-.109),u=z+v*(d*.89-.108)
    b.block(shade(gold,.78),a,.506*h,u,.172,.63*h,.173,PI*.25)
  }
  // The central plate aligns to the longest and most visible face.
  for(const side of cardinal){
    const atLong=(a,t,f)=>isLong?[x+w*f*side,h*t,z+a*d]:[x+a*w,h*t,z+d*f*side]
    const r=Math.min(w,d)*.98
    const ring=(c,f,a,y,rx,ry)=>b.block(c,...atLong(a,y,f),rx,ry,.096,isLong?PI*.5:0,.035)
    ring(gold,.92,0,.515,1.08*r,h*.52)
    ring(lazuli,.937,0,.515,r,h*.48)
    b.strut(gold,atLong(0,.519,.963),atLong(0,.519,.986),.175*r,.166*r,8)
    b.strut(hot,atLong(0,.519,.986),atLong(0,.519,.997),.102*r,.092*r,8)
    if(index===2){
      for(let j=0;j<3;j++)for(const k of cardinal)ring(j===1?amber:bronze,.924,k*.55,.345+j*.165,.88*r,.094*h)
    }else for(const q of cardinal){
      ring(bronzeGold,.93,.69*q,.5,.083*r,h*.615)
      ring(bronze,.917,.578*q,.5,.049*r,h*.616)
    }
  }
}

function stele(b,{x,z,w,d,h},index){
  const hot=index===1?celadon:index===3?[8,0xb284ff,2]:amber
  const style=[limestone,bone,sandstone,black][index]
  const piece=(s,y,t,a,taper=1)=>b.block(s,x,h*y,z,2*w*a,h*t,2*d*a,0,.143*a,taper)
  piece(style,.088,.176,1,.968)
  piece(gold,.19,.041,.96)
  piece(lazuli,.298,.194,.924,.89)
  piece(style,.591,.44,.84,.91)
  piece(gold,.424,.029,.87)
  piece(bronzeGold,.801,.053,.799)
  piece(hot,.858,.077,.763)
  piece(lazuli,.918,.067,.88,.845)
  piece(gold,.974,.056,.748,.53)
  for(const s of cardinal){
    const t=z+s*.816*d
    b.block(black,x,h*.604,t,.582*w,.33*h,.073)
    b.block(gold,x,h*.591,t+s*.042,.154*w,.278*h,.048)
    b.block(hot,x,h*.647,t+s*.074,.098*w,.119*h,.034)
    for(const q of cardinal)b.block(gold,x+q*.69*w,.592*h,z+s*.72*d,.17*w,.442*h,.17*d,PI*.25)
  }
}

function parapet(b,{x,z,w,d,h},index){
  const wall=[limestone,bone,sandstone,bronze][index]
  const trim=[lazuli,turquoise,bronzeGold,black][index]
  const long=d>w,L=Math.max(w,d),R=Math.min(w,d)
  const plank=(c,t,dy,len,depth,along=0,across=0,yaw=0,bevel=0)=>{
    b.block(c,x+(long?across:along),t*h,z+(long?along:across),
      len*2,dy*h,depth*2,yaw+(long?PI*.5:0),bevel)
  }
  plank(shade(wall,.66),.132,.264,L,R,0,0,0,.127)
  plank(wall,.543,.638,L*.963,R*.941,0,0,0,.092)
  for(const s of cardinal){
    plank(trim,.475,.428,L*.95,.037,0,s*(R-.044))
    for(const y of [.261,.693])plank(gold,y,.051,L*.955,.043,0,s*(R-.04))
    for(const k of cardinal){
      plank(wall,.56,.734,.196,R*.974+.005,k*(L-.27),0,0,.044)
      plank(gold,.558,.694,.057,R*.993,k*(L-.27))
      const pos=(L-.62)*k
      plank(bronzeGold,.473,.352,.04,.044,pos,s*(R-.019))
    }
    const f=(q,y)=>[x+(long?s*R:q),h*y,z+(long?q:s*R)]
    b.relief(gold,[f(0,.74),f(.28,.48),f(0,.22),f(-.28,.48)],
      [long?s*.039:0,0,long?0:s*.039],f(.01,.48).map((v,k)=>v+(k===(long?0:2)?s*.061:0)))
    // Short ends remain visible from the flanking lanes.
    plank(bronzeGold,.521,.54,.024,.68*R,(L*.965)*s,0,0,.018)
    plank(trim,.521,.479,.026,.613*R,(L*.972)*s,0,0,.016)
    for(const side of cardinal){
      plank(gold,.52,.536,.033,.028,L*.98*s,R*.52*side)
      plank(bronzeGold,.195,.108,.116,.124,(L-.134)*s,(R-.119)*side,0,.034)
      plank(bronzeGold,.788,.119,.118,.128,(L-.134)*s,(R-.119)*side,0,.034)
    }
    const end=(q,t,k=0)=>[x+(long?q*R:s*(L*.99+k)),t*h,z+(long?s*(L*.99+k):q*R)]
    b.relief(gold,[end(0,.703),end(.244,.521),end(0,.338),end(-.244,.521)],
      [long?0:s*.046,0,long?s*.046:0],end(0,.521,.036))
  }
  plank(shade(wall,1.08),.901,.198,L,R,0,0,0,.152)
  plank(bronzeGold,.997,.017,L*.856,R*.591,0,0,0,.12)
  plank(trim,1.003,.014,L*.83,R*.516,0,0,0,.11)
  for(const s of cardinal){
    plank(gold,1.011,.009,.043,R*.558,s*L*.686)
    plank(gold,1.011,.009,L*.83,.019,0,s*R*.42)
  }
  if(index===1)plank(celadon,1.01,.016,L*.597,R*.061)
  if(index===2)for(let j=-2;j<=2;j++)plank(amber,1.01,.016,.071,R*.31,j*L*.25)
}

// Ruined storehouses, banded rock and the spire that marks the divergence of
// two trails have different silhouettes. Keep their bases on the collision pad.
function outcrop(b,index,{x,z,w,d,h,type},i){
  const stone=[sandstone,bone,ash,black][index]
  const glaze=[lazuli,turquoise,bronze,lazuli][index]
  const energy=[amber,celadon,[8,0xff4619,2],[8,0xbd8bff,2]][index]
  const box=(style,t,height,f=1,taper=1,bias=0)=>{
    b.block(style,x+w*bias,h*t,z,2*w*f,h*height,2*d*f,0,Math.min(.49,w*.16),taper)
  }
  if(type==='rock'){
    // Eroded beds follow a shared, irregular outline. Square off the lower
    // courses just enough to preserve the readable footprint of hard cover.
    const strata=[[-.04,1],[.16,1],[.22,.95],[.42,.99],[.48,.9],[.73,.82],[.77,.91],[.9,.8],[1,.65]]
    let last
    for(const [j,[t,k]] of strata.entries()){
      const tint=shade(stone,[.73,.78,.66,1.09,.85,.97,.63,1.14,.89][j])
      const ring=Array.from({length:14},(_,n)=>{
        const a=TAU*(n+.21*Math.sin(n*11+i))/14,tilt=.09*t*Math.sin(a*2.2+i)
        const curve=v=>Math.sign(v)*Math.abs(v)**(.43+t*.31)
        const f=k*(.942+.058*Math.cos(i+5*n+j*.55))
        return [x+w*(curve(Math.sin(a))*f+.19*t*t*Math.sin(i)),
          h*(t+tilt-.046*t),z+d*(curve(Math.cos(a))*f+.13*t*t*Math.cos(i))]
      })
      if(last)b.connect(tint,ring,last)
      last=ring
    }
    b.lid(index===1?0x598754:shade(stone,1.24),last,[x,h,z])
    return
  }
  box(shade(stone,.68),.073,.19,1)
  if(type==='monolith'){
    box(stone,.28,.49,1,.79);box(glaze,.538,.079,.86)
    for(const u of [.139,.167,.48,.579])box(gold,u,.017,u<.3?1:.861)
    for(const s of [-1,1]){
      const zz=z+s*d*.93
      b.block(black,x,h*.34,zz,w*.77,h*.24,.1,0,.036)
      b.block(energy,x,h*.34,zz+s*.064,w*.067,h*.22,.08)
      for(const t of [-1,1])b.strut(gold,[x+t*w*.58,.1,zz],[x+t*w*.43,h*.51,zz],.146,.062,6)
    }
    b.profile(black,x,h*.59,z,[[0,w*.76],[h*.3,w*.55],[h*.41,.015]],6)
    b.drum(gold,x,h*.77,z,w*.69,.14,6)
    b.drum(energy,x,h*.78,z,w*.687,.14,6)
    return
  }
  box(stone,.438,.875,1,.963)
  for(const [mat,t,g] of [[glaze,.177,.084],[gold,.234,.024],[glaze,.853,.126],[gold,.922,.027],[stone,.969,.06]])box(mat,t,g)
  for(const k of cardinal){
    const xx=x+k*(w-.19)
    b.block(shade(stone,.77),xx,h*.517,z,.24,h*.554,2*d)
    const zz=z+k*(d-.027)
    for(let j=-1;j<=1;j++){
      const u=x+j*w*.489
      b.block(black,u,h*.538,zz,w*.225,h*.383,.083,0,.036)
      b.block(energy,u,h*.532,zz+.049*k,w*.045,h*.21,.062)
    }
  }
}
export function cover(b,index,map){
  for(const [i,block] of map.blocks.entries()){
    const start=b.coords.length
    if(block.district)continue
    if(block.market){marketCover(b,block);continue}
    if(regionalCover(b,index,block))continue
    if(block.type==='palm')continue
    if(block.flank){
      const mat=[sandstone,bone,ash,black][index]
      const depth=.45*(block.w+block.d)+.2
      b.block(shade(mat,.66),block.x,-depth*.5,block.z,block.w*1.94,depth+.14,block.d*1.94,0,.28)
    }
    if(block.type==='abutment'){
      const style=[limestone,bone,ash,black][index]
      b.block(style,block.x,block.h*.5,block.z,2*block.w,block.h,2*block.d,0,.06)
      for(const s of cardinal)for(let j=-3;j<=3;j++){
        const v=block.z+j*block.d*.297
        b.block(j%2?bronzeGold:shade(style,.73),block.x+s*(block.w-.01),block.h*.46,v,.16,block.h*.88,.29)
      }
    }else if(block.type==='pier')shaft(b,block,index,i)
    else if(block.type==='rock'||block.type==='monolith'||block.type==='ruin')outcrop(b,index,block,i)
    else if(block.h>3.01)stele(b,block,index)
    else if(block.h>1.66)shrine(b,block,index)
    else parapet(b,block,index)
    for(let j=start+1;j<b.coords.length;j+=3)b.coords[j]+=block.base
  }
  if(index===0||index===1){
    for(const s of cardinal){
      const [a,c]=map.blocks.filter((v,i)=>i<4&&Math.sign(v.x)===s)
      const start=[a.x,a.top-.3,a.z],end=[c.x,c.top-.4,c.z]
      canopy(b,start,end,2.02,index===0?2.28:1.24,index===0?blue:shade(scarlet,2.1))
      const [x,y,z]=start
      b.strut(gold,[x-1.31,y,z],[x+1.31,y,z],.06)
    }
  }
}

export function northernGate(b,index,map){
  const z=-map.d-1.58
  const high=[9.36,10.1,9.24,10.55][index]
  const stone=[limestone,bone,ash,black][index]
  const metal=[lazuli,turquoise,bronzeGold,lazuli][index]
  const hot=index===1?celadon:amber
  const veil=index===1||index===3?blue:shade(scarlet,2.2)
  for(const s of cardinal){
    const x=s*5.36
    b.block(stone,x,high*.46,z,4.1,high*.92,2.74,0,.37,.805)
    b.block(metal,x,.88,z,4.28,1.76,2.83,0,.4,.93)
    b.block(gold,x,1.83,z,4,.18,2.59,0,.29)
    b.block(metal,x,high-.77,z,3.91,1.43,2.53,0,.35)
    b.block(stone,x,high-.25,z,4.1,.49,2.83,0,.32)
    b.block(gold,x,high,z,4.31,.21,2.95,0,.29)
    b.block(metal,x,high+.49,z,3.56,.84,2.51,0,.24,.67)
    b.block(gold,x,high+.98,z,2.53,.26,1.91,0,.16,.68)
    for(const q of cardinal){
      const u=x+q*1.41
      b.strut(gold,[u,1.78,z+1.284],[x+q*1.22,high-.34,z+1.16],.098,.086,6)
    }
    standard(b,x,high-1.08,z+1.71,2.37,high-4.77,0,veil,1)
    for(const side of cardinal){
      b.strut(bronzeGold,[x+side*1.18,high-1.08,z+1.05],[x+side*1.18,high-1.08,z+1.71],.071)
    }
    emblem(b,x,2.73,z+1.38,.675,hot,false)
    b.strut(black,[3.37*s,0,z+1.42],[3.37*s,6.96,z+1.42],.32,.25,8)
    b.strut(gold,[3.37*s,0,z+1.62],[3.37*s,7.83,z+1.62],.119,.089,8)
    b.strut(hot,[3.42*s,.49,z+1.67],[3.42*s,5.8,z+1.67],.05,.05,7)
    // Side chambers step down to leave the distant skyline unobstructed.
    for(let i=0;i<3;i++){
      const h=[5.31,4.12,2.69][i],xx=s*(9.45+4.07*i)
      b.block(stone,xx,h*.5-1,z-1,4.16,h+2,2.74,0,.23)
      b.block(metal,xx,h,z-1,4.17,.52,2.91,0,.19)
      b.block(gold,xx,h+.28,z-1,4.27,.086,2.99,0,.16)
      b.block(shade(stone,.53),xx,h*.45,z+.48,2.44,.74*h,.36,0,.11,.81)
      b.block(metal,xx,h*.45,z+.67,1.76,.61*h,.21,0,.08,.89)
    }
  }
  b.block(metal,0,7.24,z,9.66,1.6,2.52,0,.21)
  b.block(gold,0,6.56,z,9.85,.31,2.84,0,.24)
  b.block(stone,0,8.02,z,10.19,.67,2.87,0,.34,1.045)
  b.block(gold,0,8.37,z,10.61,.16,3.07,0,.19)
  emblem(b,0,8.13,z+1.59,1.3,hot)
  b.block(stone,0,-.24,z,7.08,.46,3.61)
  for(let i=1;i<=9;i++){
    b.block(i%3?stone:bronzeGold,0,-.19*i,z-1.42*i,6.85,.38,1.53,0,.1)
  }
}
