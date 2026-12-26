import {TAU,PI,shade,limestone,sandstone,scarlet,lazuli,bronze,gold,bone,black,turquoise,ash,rosy,amber,celadon} from './craft.js'
import {standard,canopy} from './temple.js'

const both=[-1,1]
const dark=[5,0x4f3937]
const aqua=[9,0xffffff,1.66]
const rust=shade(scarlet,1.96)
const torch=[8,0xff5613,1.52]
const violet=[8,0xbd99ff,1.76]

// Eroded buttes step back in irregular horizontal strata. Use the same silhouette on
// neighbouring courses and occasionally leave a lighter lip hanging over the shadow.
function mesa(b,x,z,r,h,random,index,start=-12){
  const rock=[sandstone,rosy,ash,bronze][index]
  const n=10+Math.floor(random()*4),corners=[]
  for(let j=0;j<n;j++){
    const a=(j+random()*.66)*TAU/n,k=.49+random()*.59
    corners.push([Math.sin(a)*k,Math.cos(a)*k,random()*2.39])
  }
  const lean=(random()-.5)*r*.63,depth=.68+random()*.45
  const rings=[[0,1.29],[.31,1.1],[.48,.91],[.55,.96],[.72,.73],[.78,.77],[.85,.52],[.961,.47],[1,.36]]
  let last
  for(let i=0;i<rings.length;i++){
    const [f,outer]=rings[i]
    const row=corners.map(([a,d,t])=>{
      const k=(outer+.14*random())*r
      return [x+a*k+lean*f,start+f*(h-start)+t*f+.19*random(),z+d*k*depth]
    })
    if(last)b.connect(shade(rock,[0,.69,.89,.73,.95,.69,1.11,.88,1.23][i]),row,last)
    last=row
  }
  b.lid(index===1?0x69844c:index===3?dark:shade(rock,1.21),last,[x+lean,h+1.19,z])
  if(h>4&&index!==3){
    for(let j=0;j<5;j++){
      const a=j*2.37,v=Math.cos(a)*r,u=Math.sin(a)*r
      const k=(.16+.13*random())*r,top=.17*h+random()*.71*h
      b.profile(shade(rock,.81+.37*random()),x+.66*u,0,z+.62*v,
        [[start,k*1.62],[top*.44,k*1.07,k,.07*u],[top*.83,k*.72,k*.8],[top,k*.53,k*.41,-.058*u]],6,a)
    }
  }
}

function pyramid(b,x,z,k,rot=0){
  const rise=1.08*k
  b.block(sandstone,x,-4,z,3.03*k,8,3.03*k,rot,.5)
  for(let j=0;j<5;j++){
    const w=(2.48-.407*j)*k
    b.block(j%2?limestone:shade(limestone,.77),x,rise*(.1+j*.2),z,w,.201*rise,w,rot,.035,(w-.37*k)/w)
    b.block(bronze,x,rise*(.02+j*.2),z,w*1.002,.031*k,w*1.002,rot,.06,.98)
  }
  b.block(gold,x,1.21*rise,z,.46*k,.42*rise,.46*k,rot,.045,.023)
  b.block(amber,x,1.14*rise,z,.335*k,.014*k,.335*k,rot,.042)
}

function tower(b,x,z,y,r,index,fancy=true){
  const casing=[limestone,bone,ash,black][index]
  const cap=[lazuli,turquoise,bronzeGold,bronze][index]
  const hot=index===1?celadon:index===2?torch:amber
  const angle=PI/8
  const post=(c,h,w,t,upper=1)=>b.drum(c,x,y+h*r,z,w*r,t*r,8,upper,w*r,angle)
  b.drum(casing,x,(y-12)*.5,z,r*1.39,y+12,8,.8,r*1.39,angle)
  if(fancy){
    post(cap,-1.13,1.18,.22)
    post(bronzeGold,-1.27,1.2,.08)
    for(let i=0;i<8;i++){
      const a=PI*.25*i,s=Math.sin(a),c=Math.cos(a)
      const box=(color,dy,off,w,h)=>b.block(color,x+s*r*off,y+dy*r,z+c*r*off,r*w,r*h,r*.064,a,.031)
      box(shade(casing,.56),-.615,1.044,.51,.67)
      box(cap,-.62,1.09,.39,.55)
      box(gold,-.45,1.132,.09,.25)
    }
  }
  post(cap,-.09,1.21,.33)
  post(gold,.12,1.25,.085,.96)
  post(dark,.61,.856,.94)
  post(cap,1.13,1.04,.18,1.18)
  post(gold,1.27,1.27,.11,.91)
  for(let i=0;i<8;i++){
    const a=i*PI/4+angle
    b.drum(casing,x+r*.991*Math.sin(a),y+.617*r,z+r*.991*Math.cos(a),.106*r,.94*r,5,.81)
    if(fancy){
      const front=[Math.sin(a+angle),Math.cos(a+angle)]
      b.block(hot,x+r*.793*front[0],y+.56*r,z+r*.793*front[1],r*.183,r*.49,r*.04,a+angle)
    }
  }
  if(index===2){
    post(ash,1.94,.868,1.31,.82)
    post(gold,2.42,.911,.156)
    post(torch,2.61,.818,.21)
    return
  }
  const dome=index===1&&Math.sin(x*3.)<0?gold:cap
  b.profile(dome,x,y,z,[[1.32*r,1.1*r],[1.61*r,1.047*r],[1.83*r,.946*r],[2.05*r,.745*r],[2.24*r,.44*r],[2.51*r,.063*r]],12,0,false)
  post(gold,2.59,.174,.61,.12)
  if(fancy)for(let j=0;j<6;j++){
    const a=TAU*j/6,s=Math.sin(a),c=Math.cos(a)
    const point=(f,dy)=>[x+f*r*s,y+dy*r,z+f*r*c]
    b.strut(gold,point(1.104,1.33),point(.96,1.83),r*.031,r*.024,4,false)
    b.strut(gold,point(.96,1.83),point(.759,2.05),r*.027,r*.021,4,false)
    b.strut(gold,point(.759,2.05),point(.45,2.24),r*.023,r*.014,4,false)
  }
}

const bronzeGold=shade(gold,.52)
function span(b,x,z,h,count,k,style=limestone){
  const width=6*k
  b.block(style,x,h+3.71*k,z,width*count+1.3*k,k*1.68,2.69*k)
  b.block(lazuli,x,h+4.67*k,z,width*count+1.42*k,k*.48,2.81*k)
  const left=x-count*width*.5
  for(let i=0;i<=count;i++){
    const u=left+i*width
    b.block(style,u,(h-11)*.5,z,k*1.28,h+11,k*2.45,0,.19,.864)
    b.block(bronzeGold,u,h,z,k*1.29,k*.51,k*2.56)
    if(i%2===0){
      b.block(style,u,h+5.11*k,z,1.22*k,1.2*k,2.61*k,0,.13,.74)
      b.block(gold,u,h+5.92*k,z,k,.53*k,k,PI*.25,.017,.04)
    }
    if(i===count)continue
    b.arc(style,u+width*.5,h,z,2.458*k,2.939*k,2.46*k,0,PI,10)
    b.arc(gold,u+width*.5,h,z,2.41*k,2.52*k,2.56*k,0,PI,10)
    for(const s of both){
      const point=(x,y)=>[u+width*.5+k*x,h+k*y,z+1.201*s*k]
      for(let j=0;j<8;j++){
        const x=-3+j*.75,y=x+.75
        const arch=a=>Math.sqrt(Math.max(0,6.862-a*a))
        b.face(style,point(x,2.94),point(y,2.94),point(y,arch(y)),point(x,arch(x)),.82,.94)
      }
    }
  }
}

function quarry(b,map,index,random){
  const {w,d}=map
  for(const k of both){
    for(let i=0;i<16;i++){
      const z=((i+.32+random()*.31)/16*2-1)*(d+28)
      const x=k*(w+17+random()*22)
      const r=4+random()*6,h=5+random()*22
      mesa(b,x,z,r,h,random,index)
      if(i%3===1)tower(b,x,z,h+1.55,1.3+random()*1.65,index,false)
      if(i%5===1&&index<3)tower(b,k*(w+11),z+6,5+random()*9,2.3,index)
    }
    for(let i=0;i<10;i++){
      const x=(i-4.5)*14
      if(k<0&&Math.abs(x)<16)continue
      const z=k*(d+16+random()*18)
      const h=5+random()*25
      mesa(b,x,z,7.6,h,random,index)
      if(i%3===1)tower(b,x,z,h,2.2,index)
    }
  }
  if(index===0){
    for(const s of both){
      span(b,36*s,-d-12,10,8,1.34)
      pyramid(b,s*(w+39),s*43,17,s*.3)
      tower(b,24*s,-d-6,14,2.54,0)
    }
    span(b,1,d+24,7.5,12,1)
  }else if(index===1){
    span(b,0,-d-18,9,12,1.78,bone)
    span(b,0,d+22,5,10,1.45,bone)
  }
}

function curb(b,map,index,random){
  const {w,d}=map
  const masonry=[limestone,bone,ash,bronze][index]
  const band=[lazuli,turquoise,bronzeGold,lazuli][index]
  for(const s of both)for(const side of [true,false]){
    const n=side?12:10
    const zone=side?d:w,clear=!side&&s<0
    const point=(u,y,v)=>side?[s*(w+v),y,u]:[u,y,s*(d+v)]
    const box=(style,u,y,v,width,height,depth,k=0)=>{
      b.block(style,...point(u,y,v),width,height,depth,side?PI*.5:0,k)
    }
    // A broken parapet marks the playable lip, with a terrace descending beyond.
    const length=zone*2/n
    if(side){
      // Only short stretches still have cut-stone parapets. Rock shelves
      // carry the edge down to the basin and follow the height field.
      const layer=[sandstone,rosy,ash,black][index]
      const sections=zone*2
      let last
      for(let j=0;j<=sections;j++){
        const u=j-zone,a=1.5+Math.sin(u*.077+index+s),c=.54*Math.cos(u*.43)
        const row=[point(u,-.03,-.06),point(u,.12*a+.07*c,.54+c*.55),
          point(u,.24*a,.96+a+c*.7),point(u,-1.5+c,2.5+a*1.1+c),
          point(u,-3.5+c,2.35+a*1.3+c),point(u,-9+c,5.4+a*1.48+c),point(u,-34,8+a*2)]
        if(last)b.connect(shade(layer,.85+.11*c),row,last,false)
        last=row
      }
      for(let j=0;j<28;j++){
        const u=(j+random()*.86)*zone/14-zone
        const r=1.41+random()*3.12
        const height=(.3+random()*3.21)*(1.04+.95*Math.sin(.072*u+s*1.6))
        const [x,,z]=point(u,0,1.47+r*1.25)
        const top=j%4===0?height*2.82:height
        b.profile(shade(layer,.74+.39*random()),x,-5,z,
          [[0,r*1.24],[4.37,r*1.16],[5+top*.48,r,.98*r],[5+top*.59,r*.82,r*.88,.08*r],
            [5+top*.68,r*.89,r*.9],[5+top,r*.43,r*.63,-.2*r]],7,j*.71)
        if(j%4!==0)b.profile(shade(layer,1.24),...point(u-.6,.012,.89),
          [[-.52,.87],[.22,.73],[.44+random()*.33,.46,.65]],5,j)
      }
    }
    for(let i=0;i<n;i++){
      const u=(i-n*.5+.5)*length
      if(side&&((i+(s<0?1:3)+index)%5>1))continue
      box(masonry,u,-.93,.88,length-.02,1.85,1.9)
      if(clear&&Math.abs(u)<length)continue
      const h=index===1?.23:index===3?.45:.56
      if((i+side*2)%4!==1){
        box(masonry,u,h*.48,.48,length-.037,h,.91,.057)
        box(band,u,h,.48,length-.014,.152,.956,.065)
        box(bronzeGold,u,h+.096,.48,length-.023,.05,.99,.054)
        box(masonry,u,h+.151,.48,length-.047,.069,.87,.076)
        box(band,u,h+.193,.48,length-.42,.021,.42,.09)
        for(const side of both)box(gold,u+.41*length*side,h+.21,.48,.056,.033,.77)
      }else{
        // Fallen fragments replace a missing length of wall with a worn threshold.
        box(masonry,u,.057,.59,length*.99,.132,1.11,.13)
        box(band,u,.126,.59,length*.94,.048,.14)
        for(let j=0;j<4;j++){
          const a=u+(random()-.5)*length*.9
          const r=.14+random()*.32
          b.profile(j%2?masonry:band,...point(a,.06,1.08+random()*.33),
            [[0,r],[r*.53,r*1.17,r*.78],[r,r*.57,r*.44,.11]],5,j)
        }
      }
      if(i%2!==0)continue
      const a=u-length*.5
      box(masonry,a,h+.035,.61,.87,2*h+.071,.9,.1)
      box(band,a,2*h+.14,.61,.94,.21,.93,.12)
      box(gold,a,2*h+.279,.61,.91,.091,.95,.11)
      box(bronzeGold,a,h+.26,.61,.899,.089,.932,.11)
      if(index===1||index===3){
        b.drum(index===1?celadon:violet,...point(a,h*2+.547,.61),.27,.46,6,.78)
        b.drum(gold,...point(a,h*2+.81,.61),.28,.16,6,.02)
      }
    }
    if(index===0&&!side){
      for(let k=0;k<4;k++){
        box(k%2?rosy:sandstone,0,-.55-k*.55,2.01+k*.67,2*zone+4+k*1.24,.58,1.21)
      }
      for(let j=0;j<6;j++){
        const x=(random()-.5)*zone*1.91
        if(clear&&Math.abs(x)<7)continue
        b.profile(rosy,...point(x,-9,3.84),[[0,1.39],[7.2,1.56],[7.41+random()*1.83,1.18]],6,j*.7)
      }
    }
  }
}

function platforms(b,index,{w,d}){
  if(index===0){
    // Crimson shade sails drape over the two market balconies behind the party.
    for(const s of both){
      const z=d+1.72
      b.block(sandstone,s*12,-.42,z+2,15,1.34,8,0,.89)
      for(let i=0;i<3;i++){
        const x=(6+i*6)*s
        b.drum(limestone,x,3.1,z,.51,6.2,8,.81)
        for(const y of [.74,5.51])b.drum(lazuli,x,y,z,.56,.65,8)
        b.drum(gold,x,6.2,z,.42,.69,8,.11)
        if(i!==2){
          canopy(b,[x,5.77,z+1.81],[x+s*6,5.77,z+1.81],4.66,1.5,i?rust:aqua)
          b.strut(bronze,[x,5.57,z],[x,5.57,z-.71],.069)
          standard(b,x,5.58,z-.71,1.64,3.6,PI,i?aqua:rust,1)
        }
      }
      tower(b,s*(w+4.52),18,5.32,1.57,index)
      for(const z of [-13,11]){
        b.drum(limestone,s*(w+1.73),2.45,z,.51,6.2,9,.82)
        b.drum(gold,s*(w+1.73),5.56,z,.412,.79,8,.08)
        b.strut(bronze,[s*(w+1.73),4.97,z],[s*(w+.65),4.97,z],.063)
        standard(b,s*(w+.65),4.97,z,1.68,3.05,-s*PI*.5,rust,1)
      }
    }
  }
}

export function skyline(far,near,index,map,random){
  quarry(far,map,index,random)
  curb(near,map,index,random)
  platforms(near,index,map)
}
