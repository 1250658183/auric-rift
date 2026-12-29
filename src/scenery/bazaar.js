// Westwind souk. The solid parts belong to the regular collision-aligned
// cover pass. Open spans, fabric and ornaments are batched independently so
// detail can disappear on low settings without changing a single sightline.
import {Masonry,PI,TAU,amber,bone,shade} from './craft.js'


const stone=[14,0xffffff],blue=[15,0xffffff],cloth=[16,0xffffff],gold=[17,0xffffff]
const wood=[18,0xffffff],glaze=[19,0xffffff],ivory=[14,0xfff6dc,1.24]
const shadow=[18,0x614644],ebony=[18,0x51484e],wine=[19,0xad2726]
const dark=[15,0x8094ac],honey=[17,0xffcf71,1.4],lapis=[19,0x0d6687]
const red=[19,0xeb6236],mint=[19,0x33ada0]
const both=[-1,1]
const {sin,cos,min,max,abs}=Math

// Author facades in local XY (+Z looks out of the shop). Bake both normals
// and positions into the same shared batch, with no per-object draw calls.
function at(b,x,y,z,yaw,emit){
  const start=b.coords.length
  emit()
  const c=cos(yaw),s=sin(yaw)
  for(let i=start;i<b.coords.length;i+=3){
    const p=b.coords,n=b.normals
    const a=p[i],d=p[i+2],u=n[i],v=n[i+2]
    p[i]=x+a*c+d*s;p[i+1]+=y;p[i+2]=z+d*c-a*s
    n[i]=u*c+v*s;n[i+2]=v*c-u*s
  }
}
function diamond(b,t,x,y,z,w,h,d){
  b.relief(t,[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]],[0,0,d],[x,y,z+d*.45])
}
function vessel(b,x,y,z,r,h,t){
  const lip=.51*r
  b.profile(t,x,y,z,[[0,.62*r],[.14*h,.8*r],[.55*h,r],[.72*h,.88*r],
    [.87*h,.44*r],[.99*h,lip]],9)
  b.drum(gold,x,y+h*.966,z,lip*1.14,h*.059,9)
  b.drum(shadow,x,y+h*.995,z,lip*.8,h*.01,9)
  b.drum(gold,x,y+h*.536,z,r*1.014,h*.065,9)
  b.drum(bone,x,y+h*.432,z,r*.969,h*.045,9)
  for(const s of both){
    const p=[x+s*r*1.16,y+h*.76,z]
    b.strut(t,[x+s*lip,y+h*.92,z],p,r*.106,r*.101,5,false)
    b.strut(t,p,[x+s*r*.86,y+h*.58,z],r*.1,r*.13,5,false)
  }
}

function goods(b,t){
  const {x,z,w,d,h,top}=t
  const a=max(w,d),k=min(w,d),span=2*a
  const count=max(2,Math.floor(a/.47)),cell=span/count
  const lift=min(.54,h*.34),shelf=h-lift
  at(b,x,top-h,z,d>w?PI*.5:0,()=>{
    b.block(wood,0,(shelf-1.2)*.5,0,span-.04,shelf+1.2,2*k-.04,0,.06)
    b.block(gold,0,shelf-.108,0,span,.07,2*k,0,.036)
    b.block(shadow,0,shelf-.035,0,span,.07,2*k,0,.04)
    for(const s of both)at(b,0,0,s*k,s<0?PI:0,()=>{
      if(shelf>1.42){
        wares(b,0,.228,span-.38,shelf-.463,s<0?2:1)
        return
      }
      b.block(t.market==='counter'?blue:wine,0,shelf*.46,0,span-.32,shelf*.75,.033)
      for(let i=0;i<count;i++){
        const u=(i+.5)*cell-a
        diamond(b,gold,u,shelf*.46,.035,cell*.201,shelf*.302,.016)
        diamond(b,shadow,u,shelf*.46,.054,cell*.12,shelf*.197,.014)
      }
    })
    for(const s of both)at(b,a*s,0,0,s*PI/2,()=>{
      if(shelf>1.48)tapestry(b,0,shelf*.5,k*1.684,shelf*.806,[2,0xffcca3,2.23])
      else b.block(blue,0,shelf*.38,.001,k*1.805,.318,.04)
    })
    for(let i=0;i<count;i++){
      const u=(i+.5)*cell-a,r=min(cell*.39,k*.86)
      if(t.market==='counter'||i===1){
        vessel(b,u,shelf,0,r*.71,lift*(i===0?1:.84),[lapis,red,glaze,mint][i%4])
        continue
      }
      b.drum(wood,u,shelf+lift*.21,0,r*.78,lift*.42,10,1.26)
      b.drum(gold,u,shelf+lift*.39,0,r,lift*.09,10)
      b.profile([0xef7321,0xca3032,0xffbe35,0x80a753,0xc94a24][i%5],u,shelf,0,
        [[lift*.43,r*.92],[lift*.78,r*.47],[lift,.07*r]],10)
    }
  })
}

// Any part below vault height stays within a finger's width of the real
// blocker. Tops and skirting are absolute world heights, not site averages.
export function marketCover(b,t){
  const {x,z,w,d,h,top,base,market}=t
  if(market==='stall'||market==='counter')return goods(b,t)
  const gate=market==='gate',screen=market==='screen'
  const W=2*w,D=2*d
  b.block(screen?wood:stone,x,top-h*.5-.78,z,W,h+1.56,D,0,gate?.157:.035)
  const band=(mat,y,height,over=0,bevel=.04)=>b.block(mat,x,y,z,W+over,height,D+over,0,bevel)
  band(gate?dark:blue,base-.32,2.13,.046)
  band(blue,base+.79,.27,.068)
  band(gold,base+.943,.045,.079)
  band(screen?gold:ivory,top-.109,.218,.068)
  band(screen?ebony:blue,top-.332,.23,.088)
  band(gold,top-.475,.062,.1)
  const dims=gate?[0,1,2,3]:w>d?[0,2]:[1,3]
  for(const j of dims){
    const a=j*PI*.5,r=j%2?w:d,u=j%2?d:w
    at(b,x+r*sin(a),base,z+r*cos(a),a,()=>{
      const n=max(1,Math.round(u/.53))
      for(let i=0;i<n;i++){
        const cx=(2*(i+.5)/n-1)*u
        diamond(b,glaze,cx,.586,.053,.129,.18,.017)
        diamond(b,gold,cx,.586,.071,.08,.123,.012)
      }
      if((screen||gate)&&h>2){
        const y=h*.5+.161
        b.block(gate?blue:ebony,0,y,.017,u*1.31,h-1.7,.049)
        for(const s of both)b.block(gold,u*.657*s,y,.045,.046,h-1.61,.041)
        if(gate&&j%2===0)return
        for(let i=0;i<(gate?4:1);i++){
          const v=gate?1.79+i*1.17:y
          diamond(b,gold,0,v,.071,min(.343,u*.54),gate?.57:.36,.034)
          diamond(b,gate?lapis:blue,0,v,.089,min(.236,u*.43),gate?.456:.25,.012)
        }
      }
    })
  }
}

// The inner edge of each voussoir follows two rising arcs. There is never
// a face across the arch opening, even from inside or above the courtyard.
function vault(b,span,spring,rise,depth,style){
  const n=10
  for(const side of both){
    const p=(u,r,z)=>[side*(span+r)*cos(u*PI/2),spring+(rise+r)*(.63*sin(u*PI/2)+.37*u),z]
    for(let j=0;j<n;j++){
      const u=j/n,v=(j+1)/n
      const t=j%2===0?style:ivory
      for(const s of both){
        const z=s*depth
        b.face(t,p(u,0,z),p(v,0,z),p(v,.36,z),p(u,.36,z))
        b.face(blue,p(u,.36,z),p(v,.36,z),p(v,.71,z),p(u,.71,z))
        b.face(gold,p(u,.68,z+s*.017),p(v,.68,z+s*.017),p(v,.739,z+s*.017),p(u,.739,z+s*.017))
        b.strut(gold,p(u,.367,z),p(v,.367,z),.045,.045,5,false)
      }
      b.face(t,p(u,0,-depth),p(v,0,-depth),p(v,0,depth),p(u,0,depth),.66,.73)
      b.face(blue,p(u,.71,-depth),p(v,.71,-depth),p(v,.71,depth),p(u,.71,depth))
    }
  }
}
function lamp(b,x,y,z,k,length){
  b.strut(gold,[x,y,z],[x,y-length,z],.025*k,.025*k,5,false)
  const h=y-length-1.02*k
  b.profile(amber,x,h,z,[[.17*k,.186*k],[.39*k,.303*k],[.79*k,.227*k]],6)
  for(let j=0;j<6;j++){
    const a=j*TAU/6
    const v=(r,dy)=>[x+r*k*sin(a),h+dy*k,z+r*k*cos(a)]
    b.strut(wood,v(.312,.379),v(.236,.82),.029*k,.037*k,4,false)
  }
  b.profile(gold,x,h,z,[[0,.018*k],[.22*k,.217*k],[.39*k,.337*k]],6)
  b.profile(gold,x,h,z,[[.77*k,.334*k],[.9*k,.227*k],[1.04*k,.048*k]],6)
}
function cupola(b,x,y,z,r){
  b.drum(blue,x,y+.32*r,z,r,.64*r,12)
  b.profile(lapis,x,y,z,[[.55*r,.89*r],[.78*r,1.03*r],[1.04*r,1.01*r],
    [1.36*r,.84*r],[1.57*r,.54*r],[1.78*r,.2*r],[2.08*r,.01]],16)
  for(const h of [.06,.53,.73])b.drum(gold,x,y+h*r,z,r*1.042,r*.075,16)
  for(let i=0;i<8;i++){
    const a=TAU*i/8
    const p=(k,h)=>[x+sin(a)*r*k,y+r*h,z+cos(a)*r*k]
    b.strut(gold,p(1.036,.79),p(1.023,1.04),.021,.021,5,false)
    b.strut(gold,p(1.023,1.04),p(.849,1.37),.021,.019,5,false)
    b.strut(gold,p(.849,1.37),p(.21,1.79),.019,.006,5,false)
  }
  b.profile(honey,x,y,z,[[1.88*r,.09],[2.11*r,.18],[2.43*r,.031],[2.84*r,.002]],8)
}

function sun(b,x,y,z,r){
  b.strut(blue,[x,y,z-.095],[x,y,z],r,r,24)
  b.arc(gold,x,y,z,r*.897,r,.147,0,TAU,24)
  for(let i=0;i<12;i++){
    const p=(k,t=0)=>[x+r*k*cos(i*PI/6+t),y+r*k*sin(i*PI/6+t),z+.046]
    b.relief(i%2?glaze:honey,[p(.262,-.248),p(i%2?.65:.856),p(.262,.248)],
      [0,0,.04],p(.51,.014).map((v,k)=>k===2?v+.128:v))
  }
  b.strut(gold,[x,y,z],[x,y,z+.12],r*.33,r*.27,12)
  b.strut(amber,[x,y,z+.103],[x,y,z+.168],r*.249,r*.175,12)
}

function entrance(b,f,m){
  const [a,c]=m.gate,x=(a.x+c.x)/2,z=a.z,y=max(a.base,c.base)
  const span=abs(c.x-a.x)*.5-max(a.w,c.w)
  for(const t of [a,c]){
    const neck=y+6.56-t.top
    if(neck>0){
      b.block(blue,t.x,t.top+neck*.5,t.z,1.881,neck+.06,1.911,0,.104)
      b.block(gold,t.x,t.top+neck*.57,t.z,2.025,.157,2.04,0,.106)
    }
    for(const side of both)at(b,t.x,t.base,t.z+side*.969,side<0?PI:0,()=>{
      tapestry(b,0,3.881,1.111,4.162,[2,0xffe2ba,2.3])
    })
    b.block(ivory,t.x,y+6.631,t.z,2.33,.55,2.34,0,.135,.93)
    b.block(blue,t.x,y+7.09,t.z,2.51,.47,2.46,0,.171,1.08)
    b.block(gold,t.x,y+7.39,t.z,2.68,.13,2.614,0,.18)
    b.block(stone,t.x,y+7.79,t.z,2.256,.711,2.1,0,.157)
    cupola(b,t.x,y+8.13,t.z,1.148)
    for(const s of both){
      const u=t.x+s*.758
      b.drum(ivory,u,t.base+3.64,z+.843,.173,5.422,8,.79)
      for(const h of [1.08,1.32,5.98,6.21])b.drum(gold,u,t.base+h,z+.845,.206,.103,8)
    }
  }
  at(b,x,y,z,0,()=>{
    vault(b,span,5.25,3.42,.68,stone)
    for(const s of both){
      // Deep stepped shoulders, inset timber grille, high-level cornice.
      const X=(span+1.4)*.5*s
      b.block(wood,X,8.58,0,span-.834,.33,1.05,0,.057)
      b.block(blue,X,8.583,0,span-.775,.393,1.48,0,.053)
      for(let j=0;j<5;j++){
        const u=(1.305+.425*j)*s
        b.block(gold,u,8.18,.581,.098,.56,.103)
        b.block(wood,u,8.764,0,.17,.17,1.86)
      }
    }
    b.block(ivory,0,9.004,0,span*2+1.81,.325,1.47,0,.074)
    b.block(honey,0,9.21,0,span*2+1.88,.078,1.536)
    for(const s of both)at(b,0,0,0,s===1?0:PI,()=>sun(b,0,9.122,.816,1.225))
  })
  lamp(b,x,y+8.664,z,1.11,1.089)
  for(const s of both)lamp(f,x+s*1.75,y+7.894,z,.806,.82)
  for(const s of both){
    const u=x+s*(span+1.73)
    b.strut(wood,[u,y+7.08,z],[u+1.746*s,y+7.08,z],.117,.088)
    b.strut(gold,[u,y+6.46,z],[u+1.32*s,y+7.09,z],.061)
    lamp(b,u+1.56*s,y+7.066,z,.988,.245)
    at(f,u+s*.924,y+7,z,0,()=>{
      for(let i=0;i<4;i++){
        const a=(i-2)*.25,c=a+.25,d=-2.4+abs(c)*1.24
        f.face(cloth,[a,0,0],[c,0,0],[c,d,.12],[a,-2.4+abs(a)*1.24,.12],
          1,1,[i/4,0,(i+1)/4,1],0,.246)
      }
    })
  }
}

// An open-sided sunshade is stitched to a raised roller. The main cloth
// is taut, only the scalloped fringe can blow back towards the wall.
function awning(b,w,d,h,slope=.7){
  const half=w*.5
  b.strut(wood,[-half-.09,h,0],[half+.09,h,0],.086)
  b.strut(gold,[-half-.08,h-slope,d],[half+.08,h-slope,d],.058)
  for(const s of both){
    const u=(half-.14)*s
    b.strut(wood,[u,h-slope-.34,0],[u,h-slope,d],.077,.048)
    b.strut(gold,[u,h,0],[u,h-slope,d],.022)
  }
  const pt=(u,v)=>[(u-.5)*w,h-.112*sin(v*PI)+.041*cos(u*TAU*5)-v*slope,d*v]
  for(let j=0;j<20;j++){
    const a=j/20,c=(j+1)/20
    for(let i=0;i<4;i++){
      const t=i/4,u=(i+1)/4
      b.face(cloth,pt(a,t),pt(c,t),pt(c,u),pt(a,u),1,1,[a,t,c,u])
    }
    const hem=(u,lift=0)=>[(u-.5)*w,h-slope-.263+.107*cos(u*TAU*5)+lift,d+.035]
    b.face(cloth,pt(a,1),pt(c,1),hem(c),hem(a),1.1,.91,[a,.31,c,1],0,.13)
    b.face(honey,hem(a),hem(c),hem(c,-.051),hem(a,-.051),1,1,undefined,.13,.13)
    if(j%4===2)b.strut(gold,hem(a),hem(a,-.174),.026,.038,5)
  }
}

function lattice(b,u,y,w,h,palette){
  // Closed, carved shutters have a dark wood back rather than a false
  // window onto the shop. Use deep colour at the sill and pierced gold above.
  b.block(shadow,u,y,0,w,h,.084)
  const r=w*.5
  b.arc(wood,u,y+h*.5,.036,0.008,r,.061,0,PI,12)
  b.arc(blue,u,y+h*.5,.054,r,r+.123,.062,0,PI,14)
  b.arc(gold,u,y+h*.5,.078,r-.029,r+.022,.028,0,PI,14)
  for(const s of both)b.block(blue,u+s*(r+.047),y,.048,.106,h,.064)
  for(let i=0;i<7;i++){
    const v=(i-3)*w/7
    b.block(i%2?wood:palette,u+v,y,.049,w*.122,h,.036)
    const ray=PI*(i+.5)/7
    b.strut(gold,[u,y+h*.5,.077],[u+r*cos(ray),y+h*.5+r*sin(ray),.077],.021,.016,4,false)
  }
  for(const v of [y-h*.377,y+h*.339,y+h*.5]){
    b.block(wood,u,v,.072,w,.087,.04)
    for(const s of both)b.strut(gold,[u+s*w*.38,v,.091],[u+s*w*.38,v,.109],.025,.022,6)
  }
  b.block(ivory,u,y-h*.5,.036,w+.34,.152,.114,0,.026)
  diamond(b,gold,u,y,.08,w*.203,h*.301,.034)
  diamond(b,lapis,u,y,.102,w*.155,h*.246,.018)
}

function portal(b,door,yaw,top){
  const {x,z,width}=door
  at(b,x,top,z,yaw,()=>{
    vault(b,width*.5,-.97,1.68,.345,lapis)
    for(const side of both){
      const u=side*(width*.5+.16)
      b.block(blue,u,.027,0,.428,2.341,.71)
      b.block(gold,u,.822,0,.456,.12,.75)
      b.block(ivory,u,1.059,0,.576,.37,.844,0,.054,.72)
    }
    b.block(wood,0,1.472,0,width+1.01,.164,.782)
    b.block(gold,0,1.59,0,width+.83,.084,.813)
    sun(b,0,1.068,.399,.674)
  })
}

function shopHouse(b,f,m){
  const {x,z,w,d,top}=m.shop
  for(const t of m.blocks){
    if(t.market!=='wall')continue
    const along=t.d>t.w,len=2*max(t.w,t.d)
    const yaw=along?PI/2:0
    b.block(blue,t.x,top+.179,t.z,2*t.w+.198,.366,2*t.d+.198,0,.059)
    b.block(gold,t.x,top+.404,t.z,2*t.w+.224,.081,2*t.d+.224,0,.058)
    b.block(stone,t.x,top+.757,t.z,2*t.w,.639,2*t.d,0,.041)
    const count=Math.round(len/.74)
    for(let i=0;i<count;i++){
      const u=len*((i+.5)/count-.5)
      b.block(ivory,t.x+u*cos(yaw),top+1.263,t.z-u*sin(yaw),.51,.447,.52,yaw,.055,.74)
    }
    for(const s of both){
      const a=yaw+(s<0?PI:0)
      at(b,t.x+.3*sin(a),t.base,t.z+.3*cos(a),a,()=>{
        const n=Math.max(1,Math.round(len/2.89))
        for(let j=0;j<n;j++){
          const u=len*((j+.5)/n-.5)
          const rear=t.part.startsWith('back')
          const inside=along?(t.part==='west'?s>0:s<0):rear?s>0:s<0
          if((inside&&j%2===0)||(!inside&&t.part==='frontEast')){
            const display=()=>wares(b,u,1.274,len/n*.726,2.05,j+1)
            // Retain pottery at the entrance, interior corner and side
            // opening even when the atmospheric detail batch is culled.
            if(t.part==='frontEast'||t.part==='sideNorth'||(t.part==='west'&&j===2))display()
            else at(f,t.x+.3*sin(a),t.base,t.z+.3*cos(a),a,()=>wares(f,u,1.274,len/n*.726,2.05,j+1))
          }else if(j%2===1||t.part==='backEast'){
            tapestry(b,u,2.747,len/n*.614,3.064,[2,0xffddaa,2.27])
          }else lattice(b,u,2.29,min(1.67,len/n*.619),2.09,(n+j)%2?lapis:wine)
        }
        for(const k of both){
          const u=k*(len*.5-.173)
          b.block(ivory,u,2.138,.043,.268,6.264,.087)
          for(const h of [1.16,t.h-.966,t.h-.77])
            b.block(blue,u,h,.051,.31,.117,.103)
        }
      })
    }
  }
  for(const [name,a] of [['front',0],['back',PI],['side',PI/2]])portal(b,m.doors[name],a,top)
  // Keep the centre of the shop open to the sky. The shades follow the
  // shelves. Their supports stay above the reachable edge of each shelf.
  for(const s of both){
    const X=x+s*(w-.38)
    const Z=z+d-.322
    b.block(blue,X,top+1.338,Z,1.092,1.35,1.092,0,.089)
    b.block(wood,X,top+2.077,Z,1.462,.218,1.439,0,.092)
    cupola(b,X,top+2.196,Z,.776)
    at(b,x+s*3.442,top,z+d,0,()=>awning(b,2.984,1.659,-.828,.548))
    at(f,x+s*3.442,top,z+d,0,()=>lamp(f,0,-1.108,.73,.63,.362))
    at(b,X,top,z+3.2,s*PI/2,()=>awning(b,5.062,1.956,-.087,.316))
  }
  at(b,x-w+.59,top,z+.207,PI/2,()=>awning(b,8.374,2.37,.071,.457))
  at(b,x+w-.59,top,z+3.322,-PI/2,()=>awning(b,4.481,1.693,.042,.211))
  for(const s of both){
    b.strut(wood,[x-w,top+.042,z+s*3.7],[x+w,top+.042,z+s*3.7],.143,.143,8)
    for(const j of [-1,0,1])lamp(j?f:b,x+j*1.842,top+.021,z+s*3.7,.58,.116+.179*abs(j))
  }
  // A stepped, three-level wind tower rises from the rear corner.
  const X=x-w+.345,Z=z-d+.345
  b.block(ivory,X,top+1.928,Z,2.011,4.066,2.012,0,.147,.863)
  b.block(blue,X,top+3.741,Z,2.123,.47,2.117,0,.15)
  for(let i=0;i<4;i++)at(b,X,top,Z,PI*i*.5,()=>{
    for(let j=-1;j<=1;j++){
      b.block(shadow,j*.43,2.574,.939,.261,1.551,.123)
      b.block(gold,j*.43,3.217,1.011,.271,.173,.069)
    }
  })
  cupola(b,X,top+3.973,Z,1.147)
}

function sellers(b,f,m){
  const t=m.blocks.find(p=>p.part==='awning')
  if(!t)return
  const {x,z,top,w,d}=t
  // End each cable on the street-side roller. A line running to the ridge
  // would pass through the canvas while it rises towards the stall.
  chain(b,[m.shop.x+m.shop.w,m.shop.top+.94,m.shop.z+4.8],[x-2.858,top+1.073,z+d*.85],.61)
  chain(f,[m.shop.x+m.shop.w,m.shop.top+.94,m.shop.z+1.66],[x-2.858,top+1.073,z-d*.85],.62)
  for(const s of both){
    const u=x+s*w*.837
    for(const k of both){
      const v=z+k*d*.848
      b.drum(wood,u,top+.26,v,.102,1.69,8)
      b.drum(gold,u,top+.898,v,.16,.17,8)
    }
    at(b,x,top,z,s*PI/2,()=>awning(b,2*d+.68,2.858,1.784,.713))
    at(f,u,top,z,s*PI/2,()=>lamp(f,0,.971,.522,.582,.194))
  }
  // The steep ridge and opposing shade posts are visible on the hill route.
  b.strut(wood,[x,top+1.749,z-d-.532],[x,top+1.749,z+d+.532],.111)
  for(const s of both)b.strut(wood,[x-w*.84,top+.968,z+s*d*.845],[x,top+1.735,z+s*d*.845],.087)
  for(const s of both)at(b,x,top,z+s*d,s===1?0:PI,()=>{
    diamond(b,wood,0,.47,.08,.866,.77,.134)
    sun(b,0,.491,.13,.52)
  })
}

export function bazaar(map){
  const m=map.bazaar
  if(!m)return
  const shell=new Masonry(),fine=new Masonry()
  entrance(shell,fine,m)
  shopHouse(shell,fine,m)
  sellers(shell,fine,m)
  return {shell,fine}
}

// Copper-framed spice chest built into the face of a solid rack. The
// narrow visible gap behind the merchandise is closed by a timber back.
function wares(b,x,y,width,h,kind){
  const k=width*.5
  b.block(shadow,x,y+h*.5,.01,width,h,.071)
  for(const s of both)b.block(wood,x+s*k,y+h*.5,.052,.072,h,.095)
  const levels=h>1.48?3:2
  for(let j=0;j<levels;j++){
    const shelfY=y+j*h/levels
    b.block(wood,x,shelfY,.044,width,.094,.115)
    b.block(gold,x,shelfY+.028,.102,width,.039,.015)
    const n=Math.max(2,Math.floor(width/.426))
    for(let i=0;i<n;i++){
      const u=x+width*((i+.5)/n-.5),a=(i+3*j+kind)%5
      const style=[mint,wine,honey,glaze,lapis][a]
      const height=(h/levels-.111)*(.72+.066*a)
      const r=min(.182,width/n*.432)
      if(j===1&&i%3===1){
        for(let l=0;l<3;l++)b.block([wine,blue,glaze][l],u,shelfY+.091+l*.088,.069,r*1.94,.078,.08,0,.029)
      }else{
        b.profile(style,u,shelfY+.045,.059,[[0,r*.71,.037],[height*.27,r,.044],
          [height*.66,r*.92,.04],[height*.87,.42*r,.024],[height,.53*r,.022]],6)
        b.block(gold,u,shelfY+height*.32+.045,.097,r*1.63,.036,.016)
        b.block(gold,u,shelfY+height+.048,.065,r*1.14,.035,.064)
      }
    }
  }
  b.block(gold,x,y+h,.044,width+.15,.06,.121)
  b.block(wood,x,y+h+.089,.038,width+.206,.121,.126)
}

function tapestry(b,x,y,w,h,style){
  const tip=(u,v)=>[x+(u-.5)*w,y+h*.5-h*v+.23*abs(u-.5)*2*v**4,
    .066+sin(u*PI*7+.15*v)*(.014+.006*v)]
  for(let i=0;i<14;i++)for(let j=0;j<4;j++){
    const a=i/14,c=(i+1)/14,v=j/4,t=(j+1)/4
    b.face(style,tip(a,v),tip(c,v),tip(c,t),tip(a,t),1,1.21,[a,v,c,t])
    if(j===3&&i%2===0){
      const p=tip(a,1)
      b.strut(gold,p,[p[0],p[1]-.139,p[2]],.016,.022,5)
    }
  }
  b.strut(gold,[x-w*.576,y+h*.5,.056],[x+w*.576,y+h*.5,.056],.037)
}
function chain(b,start,end,sag){
  const p=(u,h=0)=>[start[0]+u*(end[0]-start[0]),start[1]+u*(end[1]-start[1])-sag*4*u*(1-u)+h,start[2]+u*(end[2]-start[2])]
  for(let j=0;j<15;j++){
    const a=j/15,v=(j+1)/15,u=(j+.5)/15
    b.strut(wood,p(a),p(v),.024,.024,4,false)
    if(j%5===2)lamp(b,...p(u),.66,.109)
    else{
      b.face([cloth,[2,0xffffff,1.6],[9,0xfff7e6,1.7]][j%3],p(a+.005),p(v-.005),p(u,-.62),null,1,1.1,undefined,0,.35)
      b.face(gold,p(a+.005),p(a+.011),p(u,-.62),null,1,1.1,undefined,0,.35)
    }
  }
}
