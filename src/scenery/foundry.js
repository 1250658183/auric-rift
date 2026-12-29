// The casting hall, ore hoists and distant foundries use two indexed batches.
// All contact surfaces, machinery silhouettes and flowing metal survive low.
import {rotor} from './machinery.js'
import {ground} from '../../shared/terrain.js'
import {Masonry,PI,TAU,dice} from './craft.js'

const plate=[25,0xffffff],iron=[28,0xffffff],coal=[28,0x9095af],steel=[28,0xffffff,1.64]
const copper=[26,0xffffff],oxide=[26,0xc9673b],brass=[26,0xffedb9,1.55]
const lava=[27,0xffffff],vent=[29,0xffffff],slag=[27,0xff6927,.72],spark=[8,0xffc04e,2.5]
const both=[-1,1]
const {max,min,sin,cos}=Math

// Author a mechanism in the vertical XY plane, then bake its bearings into
// the shared mesh. Rotate normals too; no scene nodes or matrix updates.
function frame(b,x,y,z,yaw,roll,build){
  const batches=Array.isArray(b)?b:[b],starts=batches.map(q=>q.coords.length)
  const c=cos(yaw),s=sin(yaw),u=cos(roll),v=sin(roll)
  build()
  for(const [k,q] of batches.entries())for(const p of [q.coords,q.normals]){
    const position=p===q.coords
    for(let i=starts[k];i<p.length;i+=3){
      const X=p[i]*u-p[i+1]*v,Y=p[i]*v+p[i+1]*u,Z=p[i+2]
      p[i]=(position?x:0)+X*c+Z*s
      p[i+1]=(position?y:0)+Y
      p[i+2]=(position?z:0)+Z*c-X*s
    }
  }
}
function panel(b,t,x,y,z,w,h){
  b.face(t,[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],[x-w/2,y-h/2,z])
}
function rod(b,t,a,c,r,n=6){b.strut(t,a,c,r,r,n,false)}
function bolt(b,x,y,z,r){
  b.strut(brass,[x,y,z],[x,y,z+.65*r],r,.86*r,6)
}
function wheel(b,x,y,z,r,n=14,phase=0){
  const point=(angle,l,d)=>[x+r*l*cos(angle),y+r*l*sin(angle),z+d*r]
  b.arc(oxide,x,y,z,.69*r,.88*r,r*.154,0,TAU,n*2)
  for(let j=0;j<n*2;j++){
    const a=PI*j/n,d=PI*(j+1)/n
    b.face(brass,point(a,.73,.081),point(a,.79,.081),point(d,.79,.081),point(d,.73,.081))
  }
  for(let j=0;j<n;j++){
    const a=phase+TAU*j/n,k=PI/n
    b.relief(steel,[point(a-.69*k,.85,.067),point(a-.43*k,1,.067),
      point(a+.43*k,1,.067),point(a+.69*k,.85,.067)],[0,0,.134*r])
    if(j%2)continue
    b.relief(iron,[point(a-.46,.14,.06),point(a-.095,.71,.06),
      point(a+.095,.71,.06),point(a+.46,.14,.06)],[0,0,.12*r])
    b.face(copper,point(a-.021,.28,.062),point(a-.021,.69,.062),point(a+.021,.69,.062),point(a+.021,.28,.062))
  }
  b.strut(copper,[x,y,z-.16*r],[x,y,z+.14*r],r*.251,r*.212,10)
  b.strut(coal,[x,y,z+.12*r],[x,y,z+.201*r],.16*r,.14*r,8)
  b.strut(lava,[x,y,z+.2*r],[x,y,z+.214*r],.08*r,.087*r,8)
}

// A riveted Warren truss, with open triangles rather than solid flat bars.
function truss(b,x,y,z,w,h,n){
  const edge=w/2,depth=h*.37
  for(const s of both)b.block(steel,x,y+s*h*.5,z,w,h*.17,depth)
  for(let i=0;i<n;i++){
    const a=x-edge+i*w/n,k=i%2?1:-1
    rod(b,i%2?iron:oxide,[a,y+k*h*.5,z],[a+w/n,y-k*h*.5,z],h*.092,4)
    if(i%2===0)b.block(copper,a,y-h*.5,z,h*.21,h*.27,depth*1.1)
  }
}

// The elbows of a steam return pipe are sampled as actual bends.
function pipe(b,f,x,y,z,w,h,r){
  const k=w*.5,s=min(k*.65,h*.24)
  let end
  function link(px,py){
    const p=[px,py,z]
    if(end)rod(b,copper,end,p,r,8)
    end=p
  }
  link(x-k,y)
  for(const d of both){
    for(let i=0;i<=4;i++){
      const a=(d<0?4-i:i)*PI/8
      link(x+d*(k-s+s*sin(a)),y+h-s+s*cos(a))
    }
    for(const v of [.13,.62])f.drum(steel,x+d*k,y+v*h,z,r*1.38,r*.72,8)
  }
  link(x+k,y)
}

function sparks(b,x,y,z,r,seed){
  const rnd=dice(seed)
  for(let i=0;i<26;i++){
    const a=rnd()*TAU,u=rnd(),t=r*(rnd()*.72+.19),l=r*(.025+rnd()*.058)
    const X=x+t*cos(a)+u*r*.91,Y=y+.11+u*u*r*2.83,Z=z+t*sin(a)
    const wind=.18+u*.53
    b.face(i%4?spark:slag,[X-l*.42,Y,Z],[X+l*.42,Y,Z],[X+l,Y+l*2.1,Z+l],null,1,.38,undefined,wind)
  }
}
function chimney(b,f,x,y,z,r,h,seed){
  const ring=(m,v,radius,H)=>b.drum(m,x,y+v*h,z,r*radius,H*r,10)
  b.profile(plate,x,y,z,[[-.2,r],[.21*h,.92*r],[.28*h,.78*r],[.78*h,.64*r],
    [.84*h,.82*r],[.98*h,.87*r],[h,.69*r],[h-.33*r,.56*r]],10,0,false)
  ring(copper,.21,1,.26);ring(iron,.78,.81,.34)
  ring(lava,.92,.869,.23)
  b.profile(oxide,x,y+h,z,[[-.28*r,.93*r],[0,.93*r],[0,.69*r]],10,0,false)
  ring(lava,1-.024*r/h,.67,.04)
  for(let i=0;i<10;i++){
    const a=TAU*i/10,s=sin(a)*r,c=cos(a)*r
    const p=(k,u)=>[x+s*k,y+h*u,z+c*k]
    rod(b,i%2?iron:copper,p(.79,.28),p(.68,.78),r*.049,5)
    if(i%2===0)b.block(steel,...p(.9,.94),r*.23,r*.76,r*.24,a)
    if(f)rod(f,brass,p(.94,.215),p(.82,.279),r*.072)
    if(f)rod(f,iron,p(.87,.85),p(.92,.97),r*.056)
  }
  if(f)sparks(f,x,y+h,z,min(r,h*.16),seed)
}

function crucible(b,r){
  b.profile(iron,0,0,0,[[-r,.61*r],[-r*.68,.86*r],[r*.55,r],[r*.71,1.13*r],
    [r*.79,.94*r],[r*.57,.83*r]],12)
  b.drum(lava,0,.625*r,0,.84*r,.071*r,12)
  for(const s of both)b.drum(s===1?brass:copper,0,s*r*.51,0,r*(.992+s*.063),r*.13,12)
  for(let i=0;i<8;i++){
    const a=i*PI/4,X=r*sin(a),Z=r*cos(a)
    rod(b,oxide,[X*.8,-r*.76,Z*.8],[X*1.02,r*.57,Z*1.02],.053*r)
  }
  b.strut(copper,[0,0,-1.15*r],[0,0,1.15*r],.23*r,.23*r,8)
  bolt(b,0,0,r*1.15,.145*r)
}

// Pour from the lower lip under gravity into a refractory receiver. Narrow
// the hot core as it falls, with a cooler curled edge and a splash fan.
function pouring(b,f,x,y,z,r,fall){
  frame(b,x,y,z,0,-1.07,()=>crucible(b,r))
  const path=(t,u)=>[x+r*(1.08+.62*t+u*(.27-.12*t)),y-r*.5-fall*(.16*t+.84*t*t),
    z+r*(.06*sin(PI*t)+.18*(1-u*u))]
  for(let i=0;i<9;i++){
    const a=i/9,d=(i+1)/9
    for(const [m,u,v] of [[slag,-1,-.66],[lava,-.66,.53],[spark,.53,.79],[slag,.79,1]])
      b.face(m,path(a,u),path(a,v),path(d,v),path(d,u))
  }
  const [X,Y,Z]=path(1,0)
  b.profile(steel,X,Y,Z,[[-.75*r,.48*r],[0,.88*r],[.06*r,.72*r]],10)
  b.drum(copper,X,Y-.11*r,Z,.88*r,.13*r,10)
  b.drum(lava,X,Y+.069*r,Z,.73*r,.04*r,10)
  if(!f)return
  sparks(f,X,Y,Z,r*.5,632)
  for(let i=0;i<8;i++){
    const a=TAU*i/8
    rod(f,slag,[X,Y,Z],[X+r*.44*sin(a),Y+r*(.21+i%3*.12),Z+r*.44*cos(a)],.031*r,4)
  }
}

// A false recess: the iron shell remains solid behind the hot arch. The
// grating stands less than a hand's width proud of the collision plane.
function firebox(b,f,r,base){
  const y=base+.94*r
  panel(b,coal,0,y-.22*r,.018,2.46*r,1.89*r)
  panel(b,lava,0,y-.49*r,.03,1.94*r,1.02*r)
  for(let i=0;i<12;i++){
    const p=a=>[.98*r*cos(a),y+.98*r*sin(a),.03]
    b.face(lava,[0,y,.03],p(i*PI/12),p((i+1)*PI/12))
  }
  b.arc(copper,0,y,.047,.93*r,1.14*r,.049,0,PI,14)
  for(let i=-4;i<=4;i++){
    const x=.186*i*r
    b.block(coal,x,y+r*(Math.sqrt(1-(x/r)**2)-1)*.5,.067,.064*r,
      r*(1+Math.sqrt(1-(x/r)**2)),.045)
  }
  for(const s of both){
    b.block(steel,s*1.047*r,y-.48*r,.048,.21*r,r,.058)
    for(let i=0;i<3;i++)bolt(f,s*1.04*r,y-r*.39*i,.079,.045)
  }
  b.block(iron,0,y-.72*r,.079,2.35*r,.14*r,.045)
  for(let i=0;i<=8;i++){
    const a=i*PI/8
    bolt(f,1.036*r*cos(a),y+1.036*r*sin(a),.079,.053)
  }
}

// Use the lowest *vertex* of the terrain cells touched by the footprint.
// The smelter spans a slope, so a centre-height skirt can leave it floating.
function foundation(b,map,t){
  const {x,z,w,d,base,top}=t
  let low=base
  for(let i=Math.floor(x-w);i<=Math.ceil(x+w);i++)
    for(let j=Math.floor(z-d);j<=Math.ceil(z+d);j++)low=min(low,ground(map,i,j))
  low-=.16
  const anvil=t.district==='anvil'
  b.block(plate,x,(low+top)/2,z,2*w,top-low,2*d,0,.042)
  function band(mat,y,h,span){
    b.block(mat,x,y,z,2*w+span,h,2*d+span,0,.065)
  }
  band(iron,base+.09,.24,.091)
  band(anvil?steel:coal,top-.124,.248,anvil?.02:.123)
  band(anvil?slag:copper,top-.29,.072,.134)
  if(!anvil)band(oxide,base+.44,.145,.086)
  else{
    // The casting seam is visible while vaulting or looking down from the bank.
    const a=d>w?PI/2:0
    for(const s of both)b.block(copper,x+s*w*.71,top,z+s*d*.71,.32,.022,.32,a,.063)
    b.block(iron,x,top+.007,z,max(w,d)*1.18,.018,.48,a)
    b.block(lava,x,top+.017,z,max(w,d),.014,.091,a)
  }
}

// Cast end caps on the narrow approach faces. The chevrons also make a
// low anvil readable end-on when its glowing long edge is out of view.
function endCap(b,f,t,sign){
  const {x,z,w,d,h,base}=t,k=min(w,d),r=max(w,d)
  const a=(w>d?PI/2:0)+(sign<0?PI:0),short=t.district==='anvil'
  frame([b,f],x+r*sin(a),base,z+r*cos(a),a,0,()=>{
    const y=h*.51
    panel(b,coal,0,y,.009,1.51*k,h*.51)
    if(!short)panel(b,vent,0,y,.016,1.21*k,h*.27)
    for(const s of both){
      if(short){
        const u=s*k
        b.face(copper,[0,y+.031,.02],[0,y-.11,.02],[u*.56,y+.047,.02],[u*.56,y+.184,.02])
      }else{
        b.block(steel,.713*s*k,y,.028,.121,h*.575,.087)
        for(const v of both)bolt(f,s*.71*k,y+v*h*.223,.072,.054)
      }
    }
    if(!short)for(const v of [-1,0,1])b.block(iron,0,y+v*.18,.038,k*1.21,.073,.062)
  })
}

function longFace(b,f,t,sign){
  const {x,z,w,d,h,base}=t,k=min(w,d),r=max(w,d)
  const yaw=(d>w?PI/2:0)+(sign<0?PI:0),short=t.district==='anvil'
  const at=(batch,emit)=>frame(batch,x+k*sin(yaw),base,z+k*cos(yaw),yaw,0,emit)
  at(b,()=>{
    if(short){
      // Wedge-shaped ram and central dovetail, inset into a solid plinth.
      const p=(a,v)=>[r*a,h*v,.056]
      b.relief(steel,[p(-.74,.69),p(.74,.69),p(.36,.22),p(-.36,.22)],[0,0,.048])
      panel(b,vent,0,h*.49,.059,r*.68,h*.22)
      for(const s of both)b.block(copper,s*r*.83,h*.48,.037,.12,h*.47,.065)
      return
    }
    const height=h-1.01
    panel(b,coal,0,h*.531,.012,1.71*r,height)
    for(let i=-3;i<=3;i++){
      const a=i*r*.194
      panel(b,vent,a,h*.549,.027,.149*r,height*(.72-.114*Math.abs(i)))
      b.block(steel,a+r*.093,h*.536,.046,.058,height*.82,.049)
    }
    for(const s of both){
      b.block(copper,s*r*.86,h*.53,.029,.173,height+.24,.086)
      b.block(iron,0,h*.548+s*height*.202,.072,r*1.49,.11,.047)
    }
  })
  at(f,()=>{
    for(const s of both)for(const v of (short?[.45]:[.29,.57,.81]))
      bolt(f,s*r*(short?.83:.86),h*v,.071,.062)
  })
}

function tower(b,f,t,j){
  const {x,z,w,d,base,top,h}=t,k=min(w,d)
  for(let i=0;i<4;i++){
    const a=i*PI/2,u=i%2?d:w,X=x+(i%2?w:d)*sin(a),Z=z+(i%2?w:d)*cos(a)
    frame([b,f],X,base,Z,a,0,()=>{
      panel(b,coal,0,.49*h,.014,1.54*u,.713*h)
      for(const s of both){
        panel(b,vent,s*.29*u,.47*h,.019,.26*u,h*.51)
        b.block(steel,s*.758*u,.49*h,.043,.16,h*.755,.094)
      }
      pipe(b,f,0,.57,0,1.17*u,.82*h,.077)
      for(const v of [.29,.66,.75])b.block(copper,0,h*v,.066,1.7*u,.095,.059)
    })
    frame(f,X,base,Z,a,0,()=>{
      for(const s of both)for(let v=0;v<4;v++)bolt(f,u*.758*s,1.29+v*1.59,.091,.039)
    })
  }
  // The rear, eastern chimney lies under the wind launch arc. Keep its
  // opening and wind-displaced sparks below the steepest approach.
  chimney(b,f,x,top,z,k*.94,t.part==='stack3'?3.5:5.4+(j%3)*1.88,j*281)
}

function hall(b,f,t){
  const {x,z,w,d,base,top,h}=t
  for(let i=0;i<4;i++){
    const a=i*PI/2,r=i%2?d:w,u=i%2?w:d
    const X=x+u*sin(a),Z=z+u*cos(a)
    // Leave a reveal at the rear arris so the shallow shot from the ore
    // channel to the wind pad clears both steel and rivet heads.
    const pillar=r*(i===2?.858:.914)
    const side=(mesh,emit)=>frame(mesh,X,base,Z,a,0,emit)
    side([b,f],()=>{
      for(const s of both){
        b.block(iron,s*pillar,h*.489,.022,.364,h*.91,.108)
        b.block(oxide,s*(pillar-.25),h*.489,.011,.084,h*.91,.083)
        for(const v of [.27,.46,.83])b.block(copper,s*pillar,h*v,.024,.655,.211,.125)
      }
      if(i===3){
        for(let j=-2;j<=2;j++)panel(b,vent,j*.71,1.64,.021,.48,1.97)
        pipe(b,f,0,.36,0,4.01,4.34,.078)
      }
      b.block(steel,0,4.86,.02,r*1.86,.26,.146)
      if(i===0){
        b.block(iron,.64,5.19,.81,2.19,.36,1.65)
        for(const s of both)rod(b,copper,[.64+s*.68,4.69,0],[.64+s*.68,5.18,1.59],.093)
        b.strut(iron,[-.89,8.35,0],[-.89,8.35,1.13],.35,.21,8)
      }else if(i===2){
        for(const s of both)pipe(b,f,1.13*s,5.13,.082,1.46,3.96,.187)
        for(let j=-1;j<=1;j++)panel(b,vent,j*.38,7.25,.074,.234,2.53)
      }else{
        wheel(b,.16,7.21,.277,1.98,14,i*.24)
        wheel(b,-1.85,5.66,.169,.77,8)
      }
      truss(b,0,h-.91,.22,2*r,.825,8)
    })
    if(i!==3)side([b,f],()=>firebox(b,f,r*.61,i===2?1.18:i===0?-.45:.42))
    side(f,()=>{
      for(const s of both){
        for(let j=0;j<14;j++)bolt(f,s*pillar,.861+j*.628,.079,.055)
        rod(f,copper,[s*r*.868,5.12,.37],[s*r*.868,8.77,.37],.087)
      }
    })
  }
  pouring(b,f,x-.89,base+8.35,z+d+1.07,.956,1.82)
  // The crank rides in a triangular bearing, its free half breaking the sky.
  for(const v of both){
    for(const s of both)rod(b,steel,[x+s*2.21,top-.43,z+v*1.47],[x,top+2.07,z+v*1.47],.264,5)
  }
  rod(b,copper,[x,top+2,z-1.82],[x,top+2,z+2.13],.46,10)
  rotor(b,[x,top+2,z+1.83],[0,0,1],.38,()=>wheel(b,x,top+2,z+1.83,3.54,20))
  chimney(b,f,x-1.35,top,z-1.69,1.08,8.12,145)
  chimney(b,f,x+1.28,top,z-1.71,.86,5.99,244)
}

function castingLine(b,f,blocks){
  const a=blocks.find(t=>t.district==='furnace')
  const c=blocks.find(t=>t.district==='stack'&&t.z===a.z)
  if(!c)return
  const w=c.x-a.x,x=(a.x+c.x)*.5,y=max(a.top,c.top)+.51,z=a.z
  truss(b,x,y,z,w,1.09,12)
  for(const s of both){
    const p=[a.x,y+.86,z+s*.35],q=[c.x,y+.86,z+s*.35]
    rod(b,copper,p,q,.154,8)
    rod(f,steel,[a.x,y+1.16,p[2]],[c.x,y+1.16,p[2]],.043)
  }
  const u=x+w*.128
  b.block(iron,u,y-.55,z,1.26,.66,1.18)
  for(const s of both)rod(b,brass,[u+s*.47,y-.77,z],[u+s*.47,y-2.29,z],.043)
  frame(b,u,y-2.21,z,0,0,()=>crucible(b,.521))
}

export function foundry(map){
  if(map.index!==2||!map.district)return
  const shell=new Masonry(),fine=new Masonry(),{blocks}=map.district
  for(const [j,t] of blocks.entries()){
    foundation(shell,map,t)
    if(t.district==='furnace')hall(shell,fine,t)
    else if(t.district==='stack')tower(shell,fine,t,j)
    else for(const s of both){
      longFace(shell,fine,t,s)
      endCap(shell,fine,t,s)
    }
  }
  castingLine(shell,fine,blocks)
  for(const [x,z,s] of [[-13.5,110,1],[13.5,110,-1],[41.6,43.7,-1],[-10.6,-8.6,-1]]){
    const t=map.blocks.find(p=>Math.abs(p.x-x)<.1&&Math.abs(p.z-z)<.1)
    if(t)hoist(shell,fine,map,t,s)
  }
  return {shell,fine}
}

// A counterweight, flywheel and ladle above an existing solid pier. Each
// boom faces into its own arena; all suspended loads are above jump height.
function hoist(b,f,map,t,side){
  const {x,top,z}=t
  let floor=top
  for(let j=0;j<=6;j++)floor=max(floor,ground(map,x+j*side,z)+7.1)
  const rise=floor-top
  frame([b,f],x,top,z,side===1?0:PI,0,()=>{
    b.block(iron,0,rise*.5+.23,0,2.12,rise+1.03,2.07,0,.18,.84)
    const y=rise+2.46
    truss(b,1.33,y,0,8.03,.89,10)
    for(const s of both){
      rod(b,steel,[s,0,0],[0,y+2.04,0],.19)
      rod(b,copper,[0,y+1.96,0],[s===1?5.25:-2.64,y+.39,0],.073)
      rod(f,brass,[s*.23,y+1.76,.17],[s*1.84,y+.43,.17],.034)
      rod(b,copper,[4.85+s*.49,y-.42,0],[4.85+s*.49,y-2.55,0],.041)
    }
    b.block(plate,-2.08,y-.62,0,1.25,1.34,1.26,0,.069)
    b.block(brass,-2.08,y-.934,0,1.32,.154,1.32)
    wheel(b,0,y-.71,.48,1.27,10)
    frame(b,4.85,y-2.55,0,0,0,()=>crucible(b,.55))
    sparks(f,4.85,y-2.22,0,.32,91)
  })
}

// These tall cast houses and the throne's great drive wheel stand beyond
// the playable rim, so their larger silhouettes cannot cut any sightline.
export function foundryHorizon(b,map){
  if(map.index!==2)return
  for(const side of both){
    const z=side===1?58:84,x=side*(map.w+15),y=ground(map,x,z)
    frame(b,x,y,z,-side*PI/2,0,()=>{
      for(const s of both){
        b.block(plate,9*s,5,0,7.8,24,8.4,0,.81,.86)
        chimney(b,null,9*s,16.9,0,3.19,s===side?23:16,s+19)
        for(const v of [3,14.6])b.block(iron,9*s,v,0,8,1.36,8.7)
      }
      truss(b,0,15.63,0,20,2.61,12)
      truss(b,0,3.62,0,19,1.34,10)
      pouring(b,null,-1.28,15.5,1.4,2.63,7.81)
    })
  }
  const throne=map.points[4],z=-map.d-13,y=ground(map,throne.x,z)
  frame(b,throne.x,y,z,0,0,()=>{
    for(const s of both){
      b.block(plate,16*s,6,-1,6.6,31,8,0,.69,.69)
      rod(b,steel,[16*s,19,-1],[0,26,-1],1.63,8)
      rod(b,copper,[16*s,7,-1],[0,26,-1],1,8)
      for(const q of [8,17,21])b.block(copper,16*s,q,-1,7,1.07,8.3)
      chimney(b,null,16*s,21,-1,2.21,8.37,116+s)
    }
    wheel(b,0,26,1.29,13.7,26,.13)
    b.arc(lava,0,26,2.51,8.53,8.95,1.19,0,TAU,42)
    b.arc(brass,0,26,2.52,8.32,8.55,1.24,0,TAU,42)
    for(let i=0;i<13;i++){
      const a=.13+i*TAU/13
      bolt(b,10.39*cos(a),26+10.39*sin(a),2.64,.52)
    }
  })
}
