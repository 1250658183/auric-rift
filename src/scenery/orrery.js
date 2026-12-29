// Eclipse court. Bearings, meridians, inset scales and shards all share the
// scenery atlas. Shell is the complete low setting, including every blocker.
import {rotor} from './machinery.js'
import {Masonry,TAU,PI,at,shade} from './craft.js'

const sable=[30,0xffffff],gold=[31,0xffffff],glass=[32,0xffffff]
const marble=[33,0xffffff],moon=[34,0xffffff]
const ice=[8,0x79e8ff,1.72],lilac=[8,0xb47aff,1.76],ink=shade(sable,.39)
const signs=[-1,1]
const {sin,cos,min,max}=Math

// Bake an inclined dial into the shared batch. Spin the orbital plane about
// its own X axis first, then roll it within the upright meridian. Apply the
// same basis to normals so the glass facets reflect the real scene light.
function plane(b,x,y,z,yaw,incline,roll,draw){
  const start=b.coords.length
  draw()
  const c=cos(yaw),s=sin(yaw),u=cos(incline),v=sin(incline),a=cos(roll),h=sin(roll)
  for(const p of [b.coords,b.normals]){
    const point=p===b.coords
    for(let i=start;i<p.length;i+=3){
      const U=p[i],V=u*p[i+1]-v*p[i+2],D=v*p[i+1]+u*p[i+2],X=a*U-h*V
      p[i]=c*X+s*D+(point?x:0)
      p[i+1]=h*U+a*V+(point?y:0)
      p[i+2]=c*D-s*X+(point?z:0)
    }
  }
}

// Pointed lozenges, with separated facets rather than a flat decal.
function cut(b,mat,x,y,z,w,h,depth){
  const ring=[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]]
  b.lid(mat,ring,[x,y,z+depth])
}
function prism(b,mat,x,y,z,r,h,n=5){
  const row=[]
  for(let i=0;i<n;i++)row.push([x+r*sin(i*TAU/n),y,z+r*cos(i*TAU/n)])
  b.lid(mat,row,[x,y+h,z])
  b.lid(shade(mat,.78),row,[x,y-h,z])
}
function needle(b,mat,x,y,z,a,r,length,width,depth){
  const p=(d,w)=>at(x,y,z,d,a+w)
  const half=width/r
  b.relief(mat,[p(r,-half),p(r+length,0),p(r,half)], [0,0,depth],
    at(x,y,z+depth*.33,r+length*.29,a))
}
// Inset gilt leaf has no visible inner or back wall. Only suspended rims
// need the four faces of a solid ring.
function leaf(b,mat,y,z,inner,outer,end){
  for(let i=0;i<14;i++){
    const a=i*end/14,d=(i+1)*end/14
    b.face(mat,at(0,y,z,outer,a),at(0,y,z,outer,d),at(0,y,z,inner,d),at(0,y,z,inner,a))
  }
}
function scale(b,mat,x,y,z,r,n,length,width){
  for(let i=0;i<n;i++){
    const a=i*TAU/n,d=length*(i%3?.47:1),w=width/r*(i%3?.68:1)
    b.face(mat,at(x,y,z,r,a-w),at(x,y,z,r+d,a-w),at(x,y,z,r+d,a+w),at(x,y,z,r,a+w))
  }
}

// Each face of a tower has a tall recessed lens. A split luminous seam leads
// the eye up from the plinth to the hour mark, even on the narrow faces.
function lens(b,t,r){
  const h=t.h,y=h*.59,k=min(r*.48,h*.105)
  cut(b,gold,0,y,.011,r*.754,h*.328,.035)
  cut(b,glass,0,y,.052,r*.66,h*.297,.015)
  for(const s of signs){
    const X=s*r*.813
    b.face(marble,[X-.049,h*.171,.019],[X+.049,h*.171,.019],[X+.049,h*.875,.019],[X-.049,h*.875,.019])
    b.face(gold,[X-.068,h*.853,.024],[X+.068,h*.853,.024],[X+.068,h*.878,.024],[X-.068,h*.878,.024])
  }
  leaf(b,gold,y,.092,k*.845,k,TAU)
  cut(b,moon,0,y,.08,k*.49,k*.73,.029)
  for(const s of signs){
    const end=y+s*h*.24,foot=y+s*k*.817
    b.face(s===1?lilac:ice,[-.048,foot,.073],[.048,foot,.073],[0,end,.073])
  }
}

// Thin ribbons lie on the chart face. Use a quad instead of a rod with
// hidden end caps for the many constellation lines and reticle graduations.
function ribbon(b,mat,x,y,u,v,z,width){
  const r=width/(2*Math.hypot(u-x,v-y))
  const dx=(v-y)*r,dy=(x-u)*r
  b.face(mat,[x+dx,y+dy,z],[u+dx,v+dy,z],[u-dx,v-dy,z],[x-dx,y-dy,z])
}
function chart(shell,t,r,side){
  const w=.846*r,y=t.h*.51,h=t.h*.331
  const field=(mat,q,z)=>{
    const a=w*q,b=h*q,k=min(a,b)*.386
    const p=(x,v)=>[x,y+v,z]
    shell.face(mat,p(-a,b-k),p(a,b-k),p(a,k-b),p(-a,k-b))
    for(const s of signs)shell.face(mat,p(-a,s*(b-k)),p(k-a,s*b),p(a-k,s*b),p(a,s*(b-k)))
  }
  field(gold,1,.013);field(ink,.921,.028);field(glass,.807,.039)
  const course=[[.42,.6],[-.37,.38],[-.16,.19],[.47,-.01],[-.38,-.39],[.19,-.6]]
  let prev
  const shift=side%2?-1:1
  for(const [i,[a,b]] of course.entries()){
    const x=w*a*shift,v=y+b*h
    if(prev)ribbon(shell,i%2?gold:moon,...prev,x,v,.053,i%2?.03:.019)
    const p=i%3?.061:.117
    cut(shell,ink,x,v,.056,p*1.38,p*1.86,.011)
    cut(shell,i%3?moon:ice,x,v,.07,p*.91,p*1.48,.031)
    if(!i||i===3)cut(shell,moon,x,v,.072,p*1.31,p*.4,.013)
    prev=[x,v]
  }
  for(const s of signs){
    for(let j=-1;j<=1;j++)cut(shell,gold,s*.69*w,y+j*.134,.045,.024,.036,.014)
  }
}
function alidade(shell,t,r){
  const y=t.h*.469,k=min(.42,r*.697)
  leaf(shell,gold,y,.04,.78*k,k,PI)
  leaf(shell,ink,y,.023,.52*k,.76*k,PI)
  const a=t.x*.749+t.z*.61
  ribbon(shell,moon,0,y,k*.893*sin(a),y+.835*k*Math.abs(cos(a)),.086,.039)
  for(const s of signs)ribbon(shell,gold,s*r*.901,y,s*.11,y,.082,.043)
  cut(shell,ice,0,y,.091,.1,.132,.017)
  for(let j=-4;j<=4;j++)cut(shell,j%2?glass:ink,r*j*.17,y-.177,.031,.033,j%2?.038:.072,.016)
}

// Keep the long parapets readable as the same object from any entrance.
// Recessed facets are confined to a narrow decorative skin on the solid.
function facade(shell,fine,t,side){
  const yaw=side*PI/2
  const r=side%2?t.d:t.w,dist=side%2?t.w:t.d
  const {h,district}=t
  const x=t.x+sin(yaw)*dist,z=t.z+cos(yaw)*dist
  const tall=district==='spire',low=district==='dial'
  const y=h*.59,k=r*.476
  plane(shell,x,t.base,z,yaw,0,0,()=>{
    if(tall)return lens(shell,t,r)
    if(low)alidade(shell,t,r)
    else chart(shell,t,r,side)
  })
  plane(fine,x,t.base,z,yaw,0,0,()=>{
    if(tall){
      scale(fine,moon,0,y,.102,k*.87,24,k*.22,.024)
      // A second, smaller compass at eye level, physically separate from
      // the enemy's circular weak point and the expedition's floating icon.
      const Y=h*.215
      for(const s of signs){
        fine.strut(gold,[s*r*.712,Y,.034],[0,Y-.349,.034],.033,.019,4,false)
        fine.strut(gold,[s*r*.712,Y,.034],[0,Y+.349,.034],.029,.019,4,false)
      }
      cut(fine,glass,0,Y,.032,r*.39,.324,.027)
      cut(fine,lilac,0,Y,.066,r*.081,.239,.018)
      for(const s of signs){
        // Paired rails and foot sockets at a height visible while aiming.
        fine.block(gold,s*r*.761,h*.487,.037,.051,h*.55,.059)
        fine.block(glass,s*r*.76,h*.213,.048,.138,h*.088,.066,0,.022)
        cut(fine,moon,s*r*.76,h*.213,.083,.042,.116,.021)
        fine.block(gold,s*r*.76,h*.264,.06,.155,.043,.064)
      }
    }
    const n=Math.ceil(r*7),g=tall?.143:.128
    for(let j=1-n;j<n;j++){
      const a=r*.894*j/n,dy=j%3?.042:.081
      fine.face(moon,[a-.014,h*g,.015],[a+.014,h*g,.015],
        [a+.014,h*g+dy,.015],[a-.014,h*g+dy,.015])
    }
  })
}

function cover(shell,fine,t){
  const {x,z,w,d,h,base,top,district}=t
  const spire=district==='spire',dial=district==='dial'
  // The guaranteed core reaches the exact collision top. Sink the plinth
  // into the slope instead of raising the top with the local corner height.
  shell.block(dial?marble:sable,x,top-h*.5-.73,z,2*w,h+1.46,2*d,0,.046)
  const band=(mat,y,size,lip)=>shell.block(mat,x,base+y,z,w*2+lip*2,size,d*2+lip*2,0,.052)
  band(ink,h*.049-.44,h*.098+.88,.026)
  band(gold,h*.101,max(.038,h*.018),.049)
  band(spire?marble:glass,h*.94+.003,.12*h+.006,.022)
  band(gold,h*.887,.023*h,.047)
  band(spire?ice:lilac,h*.928,.019*h,.034)
  for(let j=0;j<4;j++)facade(shell,fine,t,j)
  if(!dial)return
  const r=min(w,d)*.832
  // A flat sighting plate on the short cover, visible when jumping past it.
  plane(shell,x,top+.01,z,0,-PI/2,0,()=>{
    shell.arc(gold,0,0,0,.78*r,r,.018,0,TAU,18)
    shell.face(sable,[0,r*.74,0],[r*.74,0,0],[0,-r*.74,0],[-r*.74,0,0])
    cut(shell,glass,0,0,.006,.17*r,.66*r,.014)
  })
  plane(fine,x,top+.027,z,0,-PI/2,0,()=>scale(fine,ink,0,0,0,r*.81,24,r*.18,.017))
}

// The shadow and light halves of the hour wheel are individual voussoirs.
// Gaps expose the bright inner ring and keep the sky readable through it.
function hours(shell,fine,x,y,z,yaw,r){
  const hand=TAU/12
  plane(shell,x,y,z,yaw,0,0,()=>{
    for(let j=0;j<12;j++){
      const a=hand*j
      const mat=j%3?glass:marble
      shell.arc(sable,0,0,0,r-.82,r+.14,.71,a-.24,a+.24,5)
      shell.arc(mat,0,0,0,r-.674,r-.083,.831,a-.211,a+.211,5)
      shell.arc(gold,0,0,0,r-.041,r+.04,.849,a-.238,a+.238,5)
      needle(shell,j%3?gold:moon,0,0,.294,a,r+.161,j%3?.53:1.59,j%3?.15:.38,.588)
      prism(shell,lilac,...at(0,0,0,r-.392,a+hand*.5),.119,.16,4)
    }
    shell.arc(gold,0,0,0,r-1.084,r-.964,.179,0,TAU,56)
    shell.arc(ice,0,0,0,r-1.219,r-1.155,.102,0,TAU,56)
  })
  plane(fine,x,y,z,yaw,0,0,()=>{
    for(const s of signs)scale(fine,gold,0,0,s*.431,r-.65,108,.493,.043)
    for(let j=0;j<12;j++){
      const a=hand*j
      for(const s of signs){
        const [X,Y]=at(0,0,0,r-.4,a)
        fine.strut(ink,[X,Y,s*.42],[X,Y,s*.49],.224,.221,6)
        fine.strut(j%3?moon:ice,[X,Y,s*.49],[X,Y,s*.586],.18,.029,6,false)
      }
    }
  })
}

function instrument(shell,fine,map){
  const {x,y:floor,z:axis}=map.district.center
  const [p,q]=map.pads
  // The long axis is parallel to the launch chord. The two inclined orbits
  // remain on the southern side of the flight even as the player steers.
  const yaw=-Math.atan2(p.z-q.z,p.x-q.x)
  const y=floor+15.2,z=axis+2.37
  hours(shell,fine,x,y,z,yaw,6.56)
  for(const s of signs){
    const incline=s*1.134,roll=s*.636,r=s===1?5.03:4.18
    // Local +Z transformed by exactly the same inclination, roll and yaw
    // as the rim. Its teeth and orbiting stones stay rigid at every phase.
    const u=sin(incline)*sin(roll),v=cos(incline)
    const axis=[cos(yaw)*u+sin(yaw)*v,-cos(roll)*sin(incline),cos(yaw)*v-sin(yaw)*u]
    const track=(b,draw)=>rotor(b,[x,y,z],axis,s*.21,()=>plane(b,x,y,z,yaw,incline,roll,draw))
    track(shell,()=>{
      shell.arc(gold,0,0,0,r-.147,r+.144,.294,0,TAU,48)
      shell.arc(s>0?ice:lilac,0,0,0,r-.19,r-.114,.329,0,TAU,48)
      for(let i=0;i<3;i++){
        const a=i*TAU/3+s*.74
        const [u,v]=at(0,0,0,r,a)
        prism(shell,i?glass:moon,u,v,0,i?.262:.445,i?.422:.576,6)
      }
    })
    track(fine,()=>{
      for(let i=0;i<24;i++){
        const a=i*TAU/24
        needle(fine,moon,0,0,.102,a,r+.12,.228,.046,.204)
      }
    })
  }
  // The broken stone has two pointed ends and a bright slit between
  // independent crystal blades. Surround it with a displaced equator.
  prism(shell,ink,x,y,z,1.48,4.16,8)
  for(let i=0;i<8;i++){
    const a=i*PI/4
    const point=(r,h)=>[x+sin(a)*r,y+h,z+cos(a)*r]
    const h=i%2?1.87:2.98,w=i%2?.246:.361
    prism(shell,i%2?glass:gold,...point(1.36,0),w,h,4)
    prism(shell,i%2?moon:lilac,...point(1.51,0),w*.76,h*.842,4)
    for(const s of signs)fine.strut(moon,point(1.58,.437*s),point(.14,3.934*s),.047,.012,4,false)
  }
  plane(shell,x,y,z,yaw,1.39,.21,()=>{
    shell.arc(gold,0,0,0,2.016,2.184,.24,0,TAU,32)
    shell.arc(lilac,0,0,0,2.37,2.449,.11,0,TAU,32)
  })
}

// An open collar over the two southern pylons frames the sighting axis.
function transit(shell,fine,blocks){
  const left=blocks.find(t=>t.part==='spire1'),right=blocks.find(t=>t.part==='spire2')
  const r=(right.x-left.x)*.5,x=left.x+r,z=left.z,y=max(left.top,right.top)+1.47
  plane(shell,x,y,z,0,0,0,()=>{
    for(const s of signs){
      const a=s===1?.042:PI*.5+.096
      const end=s===1?PI*.5-.096:PI-.042
      shell.arc(glass,0,0,0,r-.23,r+.37,.62,a,end,14)
      shell.arc(gold,0,0,0,r+.27,r+.371,.763,a,end,14)
      shell.arc(lilac,0,0,0,r-.296,r-.226,.687,a,end,14)
      prism(shell,moon,s*r,0,0,.423,.663)
    }
    prism(shell,gold,0,r,0,.451,1.44)
    prism(shell,ice,0,r,.29,.321,.978)
    prism(shell,glass,0,r-2.19,0,.272,.634)
  })
  for(let i=1;i<32;i++){
    if(i===16)continue
    const a=i*PI/32
    needle(fine,moon,x,y,z+.42,a,r-.178,i%4?.314:.639,.043,.053)
  }
}

// A hollow astronomical sickle. It opens in the direction of the next site.
// Gilded ribs on the interior and one star on a plumb line read at distance.
function crescent(shell,fine,x,y,z,yaw,roll,r){
  plane(shell,x,y,z,yaw,0,roll,()=>{
    const a=PI*.39,end=TAU-a
    shell.arc(marble,0,0,0,r*.81,r,.46,a,end,22)
    shell.arc(gold,0,0,0,r*.94,r*1.01,.514,a,end,22)
    shell.arc(ice,0,0,0,r*.771,r*.811,.466,a,end,22)
    for(const s of signs){
      const [u,v]=at(0,0,0,.9*r,s*a)
      shell.strut(gold,[u,v,0],[u+.34*r,.704*v,0],.089*r,.009*r,5)
    }
    const moonX=r*.132
    shell.strut(gold,[moonX,r*.853,0],[moonX,-r*.284,0],.018,.021,4,false)
    prism(shell,glass,moonX,0,0,r*.241,r*.593,6)
    prism(shell,moon,moonX,0,.134*r,r*.146,r*.464,4)
    for(let j=0;j<=4;j++)needle(shell,sable,0,0,.16,PI+(j-2)*.42,r*1.015,r*(j===2?.624:.32),r*.117,.32)
  })
  plane(fine,x,y,z,yaw,0,roll,()=>{
    for(let i=0;i<32;i++){
      const a=PI*(.43+i*.036)
      needle(fine,moon,0,0,.242,a,r*.824,r*(i%4?.064:.12),.029,.034)
    }
  })
}

function hourglass(shell,fine,p){
  const {x,z}=p,y=p.y+15.32
  for(const s of signs){
    const U=y+s*3.46
    shell.drum(gold,x,U,z,2.94,.244,12)
    shell.drum(glass,x,U+s*.37,z,2.56,.42,12,.94)
    shell.drum(ice,x,U+s*.671,z,2.126,.111,12)
    prism(shell,moon,x,U+s*1.34,z,.29,.637)
    for(let j=0;j<8;j++){
      const a=TAU*j/8
      const point=(r,dy)=>[x+sin(a)*r,y+s*dy,z+cos(a)*r]
      shell.strut(j%2?glass:gold,point(.39,0),point(2.4,3.4),.128,.231,5,false)
      if(j%2)continue
      shell.strut(marble,point(2.8,0),point(2.8,3.42),.082,.167,5,false)
      fine.strut(lilac,point(.53,.16),point(2.06,3.35),.052,.083,4,false)
    }
    shell.profile(glass,x,y,z,[[s*.168,.073],[s*1.86,1.2],[s*3.313,1.813]],8)
  }
  shell.drum(moon,x,y,z,.46,.418,8)
  for(let i=0;i<18;i++){
    const a=i*2.4,h=(i-8.5)*.137,r=.21+.84*h*h
    prism(fine,ice,x+r*sin(a),y+h,z+r*cos(a),.045,.1,4)
  }
}

// A suspended horizon above the arena with the northern sector missing:
// the existing moving eclipse remains visible beyond the final gate.
function horizon(shell,fine,p){
  const {x,z}=p,y=p.y+16.4
  for(let j=0;j<16;j++){
    if(j>=11&&j<=13)continue
    const a=TAU*j/16,h=y+sin(a*4)*.48
    plane(shell,x,h,z,0,PI*.5,0,()=>{
      shell.arc(sable,0,0,0,17.24,19.11,1.12,a-.171,a+.171,5)
      shell.arc(gold,0,0,0,17.152,17.311,1.27,a-.156,a+.156,5)
      shell.arc(glass,0,0,0,17.54,18.63,1.29,a-.132,a+.132,5)
      shell.arc(lilac,0,0,0,17.72,17.875,1.31,a-.136,a+.136,5)
    })
    const X=x+19.9*cos(a),Z=z+19.9*sin(a)
    prism(shell,j%2?glass:moon,X,h,Z,.56,j%2?2.7:1.56,6)
    for(let k=0;k<4;k++){
      const b=a+(k-1.5)*.081
      prism(fine,gold,x+18.85*cos(b),h-.749,z+18.85*sin(b),.14,.423,4)
    }
  }
}

export function orrery(map){
  if(map.index!==3||!map.district)return
  const shell=new Masonry(),fine=new Masonry()
  const {blocks}=map.district
  for(const t of blocks)cover(shell,fine,t)
  instrument(shell,fine,map)
  transit(shell,fine,blocks)
  const [dawn,,west,summit,arena]=map.points
  // Opening paired sickles give way to the one great moon in the west.
  for(const s of signs){
    crescent(shell,fine,s*13.5,dawn.y+15.6,dawn.z-15,-s*.34,s>0?PI+.36:-.36,3.09)
  }
  for(const {high,gate:[a,b]} of map.pass.routes){
    const y=max(a.top,b.top)+6.15
    crescent(shell,fine,(a.x+b.x)*.5,y,(a.z+b.z)*.5,0,high?-.61:PI+.61,3.96)
  }
  crescent(shell,fine,west.x-6,west.y+17.9,west.z+3,.664,-.43,7.05)
  hourglass(shell,fine,summit)
  horizon(shell,fine,arena)
  return {shell,fine}
}
