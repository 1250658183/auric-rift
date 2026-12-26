import {Masonry,PI,TAU,at,dice,shade,limestone,scarlet,lazuli,bronze,gold,bone,black,turquoise,ash,amber,celadon} from './craft.js'
import {canopy} from './temple.js'

const spring=[10,0xffffff],magma=[11,0xffffff],both=[-1,1]
const fire=[8,0xff670e,2.35],violet=[8,0xbb8fff,2],fuse=[8,0x93eaff,1.53]
const copper=shade(gold,.77)
const teardrop=[9,0x9fffff,1.62]

function jar(b,x,y,z,k,tile){
  b.profile(tile,x,y,z,[[0,.236*k],[.24*k,.403*k],[.67*k,.467*k],[.85*k,.251*k],[1.01*k,.229*k]],8)
  b.drum(gold,x,y+.622*k,z,.469*k,.115*k,8)
  b.drum(copper,x,y+k,z,.28*k,.098*k,8)
  b.drum(black,x,y+1.052*k,z,.203*k,.02*k,8)
  for(const s of both){
    const p=(u,v)=>[x+s*k*u,y+k*v,z]
    b.strut(copper,p(.232,.951),p(.529,.84),k*.043,k*.053,4,false)
    b.strut(copper,p(.529,.84),p(.43,.593),k*.053,k*.047,4,false)
  }
}

function market(b,{d,w},random){
  // Date merchants and dye stalls sit on the outer pier. Keep the central
  // landing clear to reveal the bridge from the upper end of the court.
  for(const s of both){
    const z=d+2.86
    for(const j of [0,1]){
      const x=s*(j?15:9)
      b.block(limestone,x,.74,z,4.49,1.012,1.47,0,.14)
      b.block(copper,x,1.23,z,4.67,.16,1.62,0,.07)
      b.block(j?teardrop:shade(scarlet,1.91),x,.85,z-.801,3.17,.98,.064)
      b.block(gold,x,.394,z-.806,3.27,.061,.084)
      for(let i=0;i<4;i++){
        const u=x+(i-1.5)*1.06
        if((i+j)%3===0){
          jar(b,u,1.306,z,.73+random()*.54,i?lazuli:0xaf5021)
        }else{
          b.drum(copper,u,1.46,z,.43,.31,8,1.2)
          b.drum(gold,u,1.62,z,.54,.062,8)
          b.drum([0xcf472c,0xee842a,0xdfb235,0x9d2446][(i+j)%4],u,1.76,z,.514,.36,8,.14)
        }
      }
      // A suspended bronze lamp and a cable hanging between the shade posts.
      const left=x-3,right=x+3
      for(const u of [left,right]){
        b.strut(bronze,[u,4.51,d+1.69],[x,3.71,d+1.49],.034,.034,5,false)
      }
      b.drum(bronze,x,3.58,d+1.49,.053,.293,5)
      b.profile(gold,x,3.39,d+1.49,[[-.127,.311],[.05,.197],[.108,.05]],8)
      b.drum(amber,x,3.01,d+1.49,.214,.547,8,.84)
      b.drum(gold,x,2.68,d+1.49,.095,.168,8,2.8)
    }
    jar(b,s*5.43,.219,z-.634,1.51,lazuli)
    jar(b,s*6.94,.221,z-.712,1.27,0xb55731)
    for(let i=0;i<3;i++){
      const x=s*(w+1.25),z=(s>0?-18:17)+i*1.22
      jar(b,x,-.017,z,1.07+random()*.66,i===1?lazuli:0xc16334)
    }
  }
}

function cascade(b,x,z,y,h,w,angle,style){
  const co=Math.cos(angle),sn=Math.sin(angle)
  const point=(u,v)=>{
    const r=(u-.5)*w*(.88+v*.17)
    const q=.97*(1-Math.exp(-7*v))+.096*Math.sin(16*u-2*v)+.179*v*v
    return [x+r*co+q*sn,y-h*v,z-r*sn+q*co]
  }
  for(let i=0;i<8;i++)for(let j=0;j<5;j++){
    const u=i/8,v=j*.2,s=(i+1)/8,t=v+.2
    b.face(style,point(u,v),point(s,v),point(s,t),point(u,t),1,1,[u,v,s,t],v*.16,t*.16)
  }
  const beam=(c,dy,width,height,depth,offset)=>b.block(c,x+offset*sn,y+dy,z+offset*co,width,height,depth,angle,.073)
  beam(bronze,-.27,w*1.38,.54,1.91,-.62)
  beam(gold,-.11,w*1.47,.17,1.98,-.63)
  beam(style,.01,w*.88,.038,1.49,-.67)
}

function hangingGarden(b,{w,d,blocks}){
  // Raised canals feed the channels on the play surface. Every mouth is outside the rim.
  for(const s of both){
    for(const z of [-16.86,-1.63,14.52]){
      const x=s*(w+5.13)
      const h=z<0?4.37:5.24
      b.block(limestone,x,h*.45,z,3.83,h*1.1,6.11,0,.44,.87)
      b.block(turquoise,x,h-.41,z,4.12,.62,6.43,0,.24)
      b.block(gold,x,h-.04,z,4.26,.11,6.57,0,.24)
      cascade(b,x-s*2.01,z,h,h+1.1,3.72,-s*PI*.5,spring)
      for(const q of both){
        const xx=x-s*1.8,zz=z+q*2.66
        b.drum(limestone,xx,h+.54,zz,.41,1.1,10,.71)
        b.drum(gold,xx,h+1.13,zz,.31,.09)
        b.profile(celadon,xx,h+1.13,zz,[[0,.17],[.38,.28],[.78,.012]],6)
        b.drum(0x377540,x,h+.21,z+q*2.2,1.1,.47,7,.71)
      }
    }
    for(const x of [11.8,20.2]){
      const z=-d-3.55
      b.block(limestone,s*x,3.94,z,3.63,9.71,3.63,0,.29,.81)
      b.block(turquoise,s*x,8.18,z,3.91,.76,3.82,0,.23)
      b.block(gold,s*x,8.67,z,3.99,.23,3.89,0,.19)
      b.drum(bone,s*x,9.5,z,1.61,1.47,8,.93)
      b.profile(turquoise,s*x,10.14,z,[[0,1.97],[.89,1.42],[1.78,.061]],12)
      cascade(b,s*x,z+2.03,8.58,9.52,2.58,0,spring)
    }
    canopy(b,[s*11.82,10.12,-d-3.4],[s*20.1,10.12,-d-3.4],2.34,1.88,teardrop)
    canopy(b,[s*20.1,10.12,-d-3.4],[s*(w+5.1),5.48,-17],2.34,1.44,shade(scarlet,1.76))
  }
  for(let j=-2;j<=2;j++){
    const x=9.54*j,z=d+3.25
    b.block(bone,x,2.73,z,4.14,7.37,2.8,0,.34,.69)
    b.block(lazuli,x,6.63,z,3.18,.96,3.35,0,.084)
    b.block(gold,x,7.14,z,3.25,.21,3.43,0,.09)
    cascade(b,x,z-1.39,6.65,7.56,2.19,PI,spring)
    if(j!==2)canopy(b,[x,7.17,z],[x+9.54,7.17,z],2.83,2.11,j%2?teardrop:shade(scarlet,1.77))
  }
  // Low braziers of water distinguish the two large square shrines from supply crates.
  for(const {x,z,h,w,d} of blocks.slice(8,10)){
    for(const s of both){
      const a=x+s*w*.954
      b.block(turquoise,a,h*.541,z,.126,.58*h,1.61*d,0,.042)
      b.block(gold,a+s*.041,h*.527,z,.084,.47*h,1.42*d,0,.028)
      b.block(black,a+s*.067,h*.525,z,.082,.42*h,1.37*d,0,.03)
      b.block(spring,a+s*.095,h*.537,z,.049,.32*h,1.21*d)
    }
  }
}

function chain(b,x,z,top,bottom,k){
  const n=Math.max(3,Math.ceil((top-bottom)/(.56*k)))
  const size=(top-bottom)/n
  for(let i=0;i<n;i++){
    const y=top-size*i
    const point=(a,u)=>[x+(i%2?0:a*k),y+u*size,z+(i%2?a*k:0)]
    for(const s of both){
      b.strut(bronze,point(.17*s,-.77),point(.17*s,.13),.053*k,.053*k,5,false)
      b.strut(copper,point(.17*s,.13),point(0,.37),.057*k,.057*k,5,false)
      b.strut(bronze,point(.17*s,-.77),point(0,-1.06),.052*k,.052*k,5,false)
    }
  }
}

function furnaceStack(b,x,z,h,r,s){
  const top=(style,y,width,t,taper=1)=>b.drum(style,x,y,z,r*width,t,12,taper)
  b.profile(ash,x,0,z,[[-4,1.2*r],[2.3,r],[h-3,.69*r],[h-2,.85*r],[h,.91*r]],12)
  for(let i=0;i<10;i++){
    const a=i/10*TAU
    const p=(y,t)=>[x+t*r*Math.sin(a),y,z+t*r*Math.cos(a)]
    b.strut(copper,p(.85,1.08),p(h-2.08,.74),.213,.19,7)
    b.strut(fire,p(1.43,1.19),p(h-2.28,.83),.071,.058,5)
  }
  top(black,2.5,1.1,.62)
  top(gold,2.82,1.11,.132)
  top(copper,h-2.11,.92,.46)
  top(bronze,h-.55,.97,1.03)
  top(gold,h+.04,.99,.22)
  top(magma,h+.23,.86,.18)
  cascade(b,x-s*(r*.92+.22),z,h-.41,h+3.41,1.36*r,-s*PI*.5,magma)
}

function forge(b,{w,d}){
  for(const s of both){
    // The silhouettes of the furnaces run low on the sunlit side of the court.
    for(const j of [-1,0,1]){
      const x=s*(w+5.1),z=j*(d-7)
      const h=j===0?8.41:s>0?6.61:11.24
      furnaceStack(b,x,z,h,3.22,s)
      const p=x-s*1.86
      b.strut(bronze,[p,h-3.8,z],[x-s*.67,h+3.83,z],.34,.34,8)
      b.strut(copper,[x-s*.67,h+3.83,z],[x-s*4.4,h+3.83,z],.19,.19,8)
      chain(b,x-s*4.04,z,h+3.83,h+.51,.73)
    }
    const x=s*14.9,z=-d-3.23
    b.block(ash,x,6.17,z,5.74,16.38,4.65,0,.43,.76)
    for(const dy of [7.11,11.42,14.16]){
      b.block(bronze,x,dy,z,5.9,.86,4.79,0,.28)
      b.block(gold,x,dy+.47,z,6,.141,4.89,0,.28)
    }
    cascade(b,x,z+2.46,14.36,17.99,3.32,0,magma)
    for(const q of both){
      b.strut(black,[x+q*2.27,.76,z+2.3],[x+q*2.32,15.77,z+2.3],.27,.21,8)
      b.strut(gold,[x+q*2.32,15.77,z+2.3],[x+q*2.72,17.66,z+2.3],.34,.033,8)
    }
    b.strut(bronze,[x,12.23,z],[s*(w+5.1),10,-d+7],.63,.64,8)
    chain(b,x*.68,z,12.38,8.4,1.12)
    b.block(bronze,x*.82,12.42,z,6.34,.63,.98)
    b.block(copper,x*.68,8.18,z,2.11,.91,1.78,0,.19,.83)
    b.block(amber,x*.68,7.73,z,2.36,.24,1.94,0,.16)
  }
  // Counterweights over the southern retaining wall, away from lines of fire.
  for(const x of [-17,-8,8,17]){
    const z=d+2.31
    b.block(ash,x,7.1,z,2.41,17,2.85,0,.35,.79)
    b.block(bronze,x,14.51,z,3.44,1.2,3.69,0,.28)
    b.block(gold,x,15.31,z,3.63,.34,3.81,0,.28)
  }
  b.block(bronze,0,13.21,d+2.35,36.86,1.13,2.45)
  b.block(fire,0,12.77,d+2.35,36.99,.19,2.5)
  for(const x of [-13,0,13]){
    chain(b,x,d+2.3,12.84,6.34,1.44)
    b.profile(copper,x,5,d+2.3,[[-1,2],[-.84,2.41],[.47,2.03],[1.11,1],[1.61,.64]],10)
    b.drum(fire,x,4.35,d+2.3,2.48,.25,10)
  }
}

function orbit(b,{w,d},random){
  const columns=17
  for(let i=0;i<columns;i++){
    const a=TAU*i/columns,dx=Math.sin(a),dz=Math.cos(a)
    const sx=1/Math.max(Math.abs(dx),Math.abs(dz))
    const x=(w+13)*dx*sx,z=(d+13)*dz*sx
    const h=7+random()*15.8
    const thick=1.64+random()
    // The missing section of the wall opens onto the sun disc.
    if(dz<0&&Math.abs(dx)<.45)continue
    b.profile(black,x,0,z,[[-12,thick*.9],[-2,thick],[h*.59,thick*.84],[h*.91,thick*.44]],5,a)
    b.drum(lazuli,x,h*.608,z,thick*.94,h*.123,5,.93,thick*.94,a)
    for(const t of [.552,.666,.89]){
      const r=t>.78?.58:1.
      b.drum(gold,x,h*t,z,thick*r,.31,5,.92,thick*r,a)
      b.drum(t>.78?amber:violet,x,h*t+.17,z,thick*r*.95,.14,5,.93,thick*r*.95,a)
    }
    b.drum(lazuli,x,h*.994,z,thick*.55,h*.204,5,.02,thick*.55,a)
    if(i%2){
      b.strut(violet,[x,h*.94,z],[x,h+58,z],.11,.024,6)
      b.strut(fuse,[x,h*.94,z],[x,h+31,z],.036,.009,4)
    }
  }
  // A pair of giant suspended astrolabe needles frame the final encounter.
  for(const s of both){
    const x=s*19.8,z=-d-3
    for(const [r,g,w] of [[6.2,lazuli,.57],[5.42,gold,.19],[4.77,violet,.068]]){
      b.arc(g,x,10.3,z,r-w,r,.75,0,TAU,42)
    }
    for(let i=0;i<12;i++){
      const a=TAU*i/12
      b.strut(gold,at(x,10.3,z+.4,5.02,a),at(x,10.3,z+.4,i%3?6.1:7.37,a),.18,.041,5)
    }
    b.profile(bronze,x,10.3,z,[[ -8.6,.088],[-1.68,1.39],[0,1.87],[1.68,1.39],[8.6,.066]],5)
    b.profile(gold,x,10.3,z,[[ -5.28,.031],[0,1.23],[5.28,.053]],4,PI*.25)
    b.profile(violet,x,10.3,z+1.81,[[ -2.71,.023],[0,.954],[2.71,.036]],4)
    b.strut(gold,[x,9.72,z],[x,10.3,z+.38],.21,.21)
  }
}

export function landmarks(root,b,index,map,context){
  const random=dice(index+192)
  if(index===0)return market(b,map,random)
  if(index===1)return hangingGarden(b,map)
  if(index===2)return forge(b,map)
  orbit(b,map,random)
  // A single mesh of hovering satellites follows a gentle procession far above the play area.
  const fleet=new Masonry()
  for(let i=0;i<104;i++){
    const a=TAU*i/104,R=45+random()*12
    const r=.41+random()**4*2.46
    const x=Math.cos(a)*R,z=R*Math.sin(a)
    const y=map.peak+11+random()*16
    if(z<0&&Math.abs(x)<15)continue
    fleet.profile(i%3?black:bronze,x,y,z,[[-r*2.21,.11*r],[0,r],[.34*r,.85*r]],5,a)
    if(r>1.41){
      fleet.drum(i%2?amber:violet,x,y+.35*r,z,.887*r,.14,5,1,.887*r,a)
      fleet.drum(lazuli,x,y+1.26*r,z,.614*r,r*1.82,5,.062,.614*r,a)
    }
  }
  const rocks=fleet.mesh(context.skin,'Eclipse fleet')
  root.add(rocks)
  return t=>{
    rocks.position.y=1.42*Math.sin(t*.4)
    rocks.rotation.y=.08*Math.cos(t*.15)
  }
}
