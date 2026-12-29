import {PI,TAU,gold,shade} from './craft.js'

// These material numbers are local to the corresponding regional skin.
// All relief stays inside the last 10 cm of the existing collision box.
const tile=[20,0xffffff],wood=[21,0xffffff],plaster=[22,0xffffff],paper=[23,0xfff3cb]
const iron=[25,0xffffff],brass=[26,0xffffff],coal=[28,0xffffff],heat=[29,0xffffff]
const glass=[30,0xffffff],dial=[31,0xffffff],violet=[32,0xffffff],ivory=[33,0xffffff],moon=[34,0xffffff]
const ink=0x182c37,both=[-1,1]
const {min,max,cos,sin,abs}=Math

// Author one face in XY at z=0, facing out. Rotate both positions and normals
// into the world batch. No per-building mesh, transparency or wind displacement.
function facade(b,q,i,draw){
  const start=b.coords.length,u=[0,1,0,-1][i],v=[1,0,-1,0][i]
  draw(b,i%2?q.d:q.w,q.h,q.type,(q.x<0?-1:1)*(i%2?-1:1))
  const p=b.coords,n=b.normals
  for(let k=start;k<p.length;k+=3){
    const x=p[k],z=p[k+2],a=n[k],c=n[k+2]
    p[k]=q.x+u*(q.w+z)+v*x
    p[k+1]+=q.base
    p[k+2]=q.z+v*(q.d+z)-u*x
    n[k]=v*a+u*c
    n[k+2]=v*c-u*a
  }
}

function panel(b,mat,x,y,z,w,h){
  b.face(mat,[x-w,y+h,z],[x+w,y+h,z],[x+w,y-h,z],[x-w,y-h,z],1,.83)
}
function band(b,mat,x,y,X,Y,z,r){
  const s=r/Math.hypot(X-x,Y-y),a=(Y-y)*s,c=(x-X)*s
  b.face(mat,[x+a,y+c,z],[X+a,Y+c,z],[X-a,Y-c,z],[x-a,y-c,z])
}
function circle(b,mat,x,y,z,r,n=16){
  b.lid(mat,Array.from({length:n},(_,k)=>[x+r*cos(TAU*k/n),y+r*sin(TAU*k/n),z]),[x,y,z])
}
function ring(b,mat,x,y,z,r,width,n=20){
  const p=(j,k)=>[x+k*cos(TAU*j/n),y+k*sin(TAU*j/n),z]
  for(let i=0;i<n;i++)b.face(mat,p(i,r),p(i+1,r),p(i+1,r-width),p(i,r-width),1,.72,[i/n,0,(i+1)/n,1])
}

// Jiangnan gallery. Swept blue tile edges shade a round fanlight. Its
// radial lattice is backed by silk, so the opening never suggests a shot.
function eave(b,w,y,rise){
  const point=(k,h,z)=>[w*k,y+rise*(h+.47*k**4),z]
  for(let j=-5;j<5;j++){
    const a=j/5,c=(j+1)/5
    b.face(tile,point(a,.5,-.099),point(c,.5,-.099),point(c,-.32,0),point(a,-.32,0),1,.78)
    b.face(wood,point(a,-.32,0),point(c,-.32,0),point(c,-.51,0),point(a,-.51,0),1,.67)
    b.face(gold,point(a,-.51,0),point(c,-.51,0),point(c,-.56,-.1),point(a,-.56,-.1))
  }
}
function gallery(b,w,h,type){
  const low=!type
  if(low){
    // Continuous red fretwork between the white piers of a balustrade.
    panel(b,ink,0,h*.5,-.082,w-.14,.27*h)
    const bays=w>1.6?5:2,step=(w-.19)*2/bays
    for(let i=0;i<bays;i++){
      const x=(i+.5-bays/2)*step
      for(const s of both)for(const t of both)
        band(b,wood,x,h*(.5+s*.23),x+t*step*.47,h*.5,-.045,.03)
      panel(b,gold,x,h*.5,-.04,.045,.045)
    }
    for(const s of both)b.block(wood,0,h*(.5+s*.27),-.05,2*w-.19,.073,.094)
    return
  }
  const r=min(.57*w,.188*h),y=.47*h
  for(const s of both){
    b.block(wood,s*(w-.185),.5*h,-.055,.103,.75*h,.088)
    b.block(gold,s*(w-.185),.21*h,-.05,.11,.061,.1)
    // Vertical strips flanking the round opening.
    for(let j=0;j<2;j++)panel(b,wood,s*(r+.15+.09*j),y,-.08,.017,.235*h)
  }
  panel(b,wood,0,.738*h,-.065,w-.2,.035*h)
  panel(b,paper,0,.738*h,-.054,w*.53,.027*h)
  if(type==='pier'){
    circle(b,ink,0,y,-.082,r*1.09,24)
    circle(b,paper,0,y,-.069,r*.96,24)
    for(let j=-4;j<=4;j++){
      const angle=PI*.5+j*.31
      band(b,wood,0,y-.23*r,.9*r*cos(angle),y+.9*r*sin(angle),-.049,.022)
    }
    for(const s of both)panel(b,wood,0,y+r*(-.42+s*.11),-.043,.8*r,.025)
    ring(b,wood,0,y,-.028,r*1.04,.13*r,24)
    ring(b,gold,0,y,-.017,r*.94,.035*r,24)
  }else{
    // Folded silk screens on the broad storehouses, with a second tile
    // course below the central terrace that carries the great sky ring.
    const count=type==='monolith'?5:3,step=w*1.38/count
    panel(b,wood,0,y,-.091,.713*w,.212*h)
    for(let j=0;j<count;j++){
      const x=step*(j-(count-1)/2)
      panel(b,paper,x,y,-.069,.433*step,.187*h)
      for(const s of both){
        band(b,wood,x,y+s*h*.14,x+step*.37,y,-.041,.032)
        band(b,wood,x,y+s*h*.14,x-step*.37,y,-.041,.032)
      }
    }
    if(type==='monolith')eave(b,w,.206*h,.73)
  }
  eave(b,w,.787*h,min(.098*h,.84))
  if(type==='pier'&&h>9)eave(b,w,.255*h,.54)
}

// Furnace casings. The large channels have a recessed glowing core behind
// sloping iron louvers, with a pair of copper coolant lines on either side.
function foundry(b,w,h,type){
  const low=!type
  if(low){
    panel(b,coal,0,h*.5,-.085,w-.1,.24*h)
    panel(b,heat,0,h*.5,-.07,w*.73,.125*h)
    const bays=w>1.6?9:4
    for(let j=0;j<bays;j++){
      const x=w*1.38*((j+.5)/bays-.5)
      band(b,iron,x-.096,h*.31,x+.096,h*.69,-.045,.066)
    }
    for(const s of both)b.block(brass,s*(w-.16),h*.5,-.05,.195,.72*h,.099)
    return
  }
  const broad=type!=='pier'
  const count=broad?3:1
  for(const s of both){
    const x=s*(w-.21)
    b.strut(brass,[x,.133*h,-.097],[x,.865*h,-.097],.096,.096,8,false)
    for(const t of [.17,.51,.85])b.block(iron,x,t*h,-.048,.29,.13,.096)
  }
  for(const t of [.24,.77])b.block(brass,0,t*h,-.051,w*1.43,.079,.098)
  for(let k=0;k<count;k++){
    const pitch=1.29*w/count,x=(k-(count-1)/2)*pitch
    panel(b,coal,x,.51*h,-.083,.46*pitch,.226*h)
    panel(b,heat,x,.51*h,-.065,.34*pitch,.19*h)
    for(let j=-2;j<=2;j++){
      const y=(.51+j*.073)*h
      // Broad sloped steel brows cast real shadows over the slots.
      b.face(iron,[x-pitch*.41,y+h*.024,-.094],[x+pitch*.41,y+h*.024,-.094],
        [x+pitch*.41,y-h*.012,-.005],[x-pitch*.41,y-h*.012,-.005],1,.69)
      panel(b,coal,x,y-h*.018,-.005,.41*pitch,.006*h)
    }
    for(const t of [.18,.825]){
      const r=min(.19*pitch,.046*h)
      circle(b,coal,x,t*h,-.065,r,8)
      circle(b,brass,x,t*h,-.042,.81*r,8)
      circle(b,iron,x,t*h,-.019,.39*r,6)
    }
  }
}

// Observatory. The pale crescent, gilded transit scale and long violet
// facets catch light on different planes. Small rails show a lunar cycle.
function stars(b,w,h,type,hand){
  if(!type){
    const count=w>1.6?5:1,r=.158*h
    panel(b,violet,0,h*.5,-.084,w-.092,.31*h)
    panel(b,dial,0,h*.5,-.068,w-.135,.027*h)
    for(let j=0;j<count;j++){
      const offset=j-(count-1)/2,x=offset*w*.35
      circle(b,moon,x,.5*h,-.053,r,14)
      if(offset)circle(b,glass,x+Math.sign(offset)*r*(1.35-.51*abs(offset)),.5*h,-.037,.91*r,14)
      ring(b,gold,x,.5*h,-.019,r*1.12,.027,14)
    }
    return
  }
  const r=min(.632*w,.211*h),y=.527*h
  for(const s of both){
    const a=[s*(w-.098),h*.134,-.094],c=[s*w*.693,h*.51,-.017],d=[s*(w-.098),h*.88,-.094]
    const outer=[s*(w-.049),h*.51,-.094]
    b.face(violet,a,c,outer)
    b.face(ivory,outer,c,d,null,.67,.96)
    band(b,gold,s*(w-.098),h*.134,s*w*.693,h*.51,-.016,.026)
    for(const sign of both){
      const Y=y+sign*min(r*1.14,h*.248)
      band(b,dial,0,Y,s*.51*w,h*(.51+.343*sign),-.072,.039)
    }
  }
  if(type==='ruin'){
    // A small constellation replaces the crescent on the way stations.
    const path=[[-.86,.03],[-.41,.57],[-.11,.28],[.14,-.48],[.53,-.59],[.78,-.08],[.24,.16],[-.11,.28]]
    let last
    for(const [i,[u,v]] of path.entries()){
      const point=[hand*r*u,y+r*v]
      if(last)band(b,dial,...last,...point,-.064,.024)
      if(i<path.length-1)circle(b,moon,...point,-.036,.075*r,6)
      last=point
    }
    return
  }
  ring(b,dial,0,y,-.058,r,.118*r,28)
  if(type==='monolith'){
    // A needle and concentric azimuth rings distinguish the central clock.
    ring(b,moon,0,y,-.052,r*.68,.03*r,24)
    ring(b,dial,0,y,-.044,r*.51,.026*r,24)
    b.relief(ivory,[[.29*r,y+.8*r,-.023],[.14*r,y,-.023],[-.29*r,y-.8*r,-.023],[-.14*r,y,-.023]],
      [0,0,.02],[0,y,-.007])
    circle(b,moon,0,y,-.004,r*.13,12)
  }else{
    circle(b,moon,0,y,-.046,r*.678,24)
    circle(b,glass,hand*r*.176,y+.088*r,-.031,r*.622,24)
  }
  for(let j=0;j<12;j++){
    const k=TAU*j/12,u=cos(k),v=sin(k),R=j%3?.927:1.14
    band(b,j%3?gold:moon,.79*r*u,y+.79*r*v,R*r*u,y+R*r*v,-.015,.028)
  }
  for(const s of both){
    const Y=y+s*.293*h
    b.relief(gold,[[0,Y+.04*h,-.039],[.103,Y,-.039],[0,Y-.04*h,-.039],[-.103,Y,-.039]],
      [0,0,.04],[0,Y,-.003])
  }
}

const styles=[null,[plaster,tile,wood,gallery],[iron,coal,brass,foundry],[glass,violet,dial,stars]]
export function regionalCover(b,index,q){
  if(!index||q.district||q.market||q.flank)return false
  // Preserve the natural rock strata, palms, causeway and trail silhouettes.
  // Only the larger storehouses, marked piers and long transverse rails
  // receive the regional architecture. Each reuses the original full cap.
  const {type,x,z,w,d,h,base}=q
  if(!(type==='pier'||type==='monolith'||type==='ruin'&&h>=3.4&&max(w,d)>=2.3||!type&&h<1.6&&w>=2))return false
  const [body,trim,seam,draw]=styles[index]
  const course=(mat,lower,upper,inset=0)=>b.block(mat,x,base+(lower+upper)*.5,z,2*(w-inset),upper-lower,2*(d-inset))
  // The height field is slope-limited to .412 m per horizontal metre.
  // Bury the downhill edge without crossing the bottom of the ray volume.
  course(shade(trim,.79),max(-2-base,-.415*(w+d)),h*.101)
  course(seam,h*.101,h*.125,.01)
  course(body,h*.125,h*.889,.1)
  // Corner posts close the rebates from either side, including glancing
  // shots which skim the outermost centimetre of a wall.
  for(const s of both)for(const t of both){
    b.block(index===1?wood:trim,x+s*(w-.063),base+.507*h,z+t*(d-.063),.126,.764*h,.126)
  }
  course(seam,h*.889,h*.91,.01)
  course(trim,h*.91,h)
  for(let face=0;face<4;face++)facade(b,q,face,draw)
  return true
}
