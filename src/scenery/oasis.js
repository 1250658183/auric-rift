import {PI,TAU,dice,shade,limestone,sandstone,rosy,ash,bronze,bone,lazuli} from './craft.js'
const reed=0x7aaf42,fern=0x3c963e,jade=0x278557,lichen=0x98af31
const leaflet=[0xa2be3b,0x7fb233,0x57aa41,0x409337,0x318347,0x257849,0x1a724b]
const bark=shade(sandstone,.53)
const petal=[0xffb025,0xff7022,0xff719c,0xffbead,0xc82f61]
const pair=[-1,1]

// The trunk curves toward open water. Each frond follows a separate arch with
// a raised midrib, pointed pinnae and a flexible edge for the breeze.
function palm(b,x,y,z,h,lean,random,small=false,rooted=false){
  const bend=(.12+random()*.21)*h
  const trunkCurve=.81*random()-.35
  const spread=.66+random()*.64
  const lift=-.062+.13*random()
  const k=h/7.9
  const vx=Math.cos(lean)*bend,vz=Math.sin(lean)*bend
  const rows=[]
  for(let j=0;j<=8;j++){
    const t=j/8,thick=j===0?.48:j===8?.44:.32-.09*t
    const sway=trunkCurve*Math.sin(PI*t)
    const curve=rooted?Math.max(0,(t-.53)/.47):1
    const ax=(vx*t*t+vz*sway)*curve,az=(vz*t*t-vx*sway)*curve
    rows.push([t*h,k*thick,k*thick,ax,az])
    if(j>0&&j<8&&!small)rows.push([(t+.027)*h,k*thick*1.19,k*thick*1.19,ax,az])
  }
  b.profile(bark,x,y,z,rows,7,lean,false)
  const cx=x+vx,cy=y+h,cz=z+vz
  const n=(small?8:11)+Math.floor(random()*5)
  const tone=random()*.54+.83
  for(let i=0;i<n;i++){
    const a=2.4*i+lean+random()*.23,co=Math.cos(a),sn=Math.sin(a)
    const baseLift=(i<5?-.03:i<9?.115:.27)+lift
    const length=(.37+random()*.25)*h*(i>8?.73:1)*spread
    const wave=(.14+random()*.13)*h
    const low=(i<5?.39:.24)*h
    const palette=Math.max(0,Math.min(6,6-Math.floor(i*.39+random()*2)))
    const leaf=[-2,leaflet[palette],tone],lit=shade(leaf,1.21)
    function blade(t,v=0,s=0){
      const ahead=t*length
      const rise=h*baseLift*t+wave*Math.sin(t*PI*.84)-low*t*t+s*k
      const width=k*v
      return [cx+ahead*co-width*sn,cy+rise,cz+ahead*sn+width*co]
    }
    const m=small?6:10
    for(let j=0;j<m;j++){
      const t=j/m,u=(j+1)/m
      const a=.06+.34*Math.sin(PI*t),f=.06+.34*Math.sin(PI*u)
      const past=blade(t),next=blade(u)
      for(const sign of pair){
        const edge=blade(t,sign*a,-.12*a),rim=blade(u,sign*f,-.12*f)
        b.face(sign>0?leaf:lit,past,edge,rim,next,.68+.51*t,.68+.51*u,undefined,t*.69,u*.69)
        if(j>0&&j<m-1){
          const point=blade(u+.12,sign*(a*1.73+.18*random()),-a*.63)
          b.face(sign>0?lit:leaf,rim,point,edge,null,1.19,.82+t*.28,undefined,u*.69,t*.69)
        }
      }
    }
  }
  if(!small)for(let i=0;i<7;i++){
    const a=TAU*i/7+lean
    b.profile(i%3?0xb4581b:0xe48b20,cx+.42*k*Math.cos(a),cy-.37*k,cz+.42*k*Math.sin(a),
      [[-.29*k,.04*k],[0,.19*k],[.38*k,.093*k]],5,a,false)
  }
}

function bloom(b,x,y,z,h,random,bush=true){
  const color=petal[Math.floor(random()*petal.length)]
  if(bush)b.strut(jade,[x,y,z],[x,y+h,z],.017,.011,4,false)
  for(let k=0;k<5;k++){
    const a=TAU*k/5,r=(.073+random()*.053)*(bush?1:.74)
    const point=(t,f,s)=>[x+r*t*Math.sin(a+s),y+h+f*r,z+r*t*Math.cos(a+s)]
    b.face(color,point(0,0,0),point(1,.55,-.46),point(1.26,.74,0),point(1,.55,.46),.85,1.65)
  }
}

function rosette(b,x,y,z,k,random,wet=false){
  const n=wet?12:9,leafColors=wet?[jade,fern,reed,0x488d5a]:[lichen,0x619154,0x53895d]
  for(let i=0;i<n;i++){
    const a=TAU*i/n+random()*.39,co=Math.cos(a),sn=Math.sin(a)
    const u=(.24+random()*.75)*k,v=(.38+random()*.64)*k
    const width=(.044+random()*.127)*k
    const point=(r,t,w)=>[x+u*r*co+w*sn,y+t*v,z+u*r*sn-w*co]
    const lift=.13+.23*random()
    const tip=point(1,.91-lift*.56,0)
    const color=[-2,leafColors[i%leafColors.length]]
    for(const side of pair){
      const shadeSide=side>0?shade(color,1.19):color
      if(k<.7){
        b.face(shadeSide,point(.05,0,0),point(.55,.59,side*width),tip,point(.48,.7,0),.47,1.12,undefined,0,.074)
        continue
      }
      const root=point(.03,0,0),a=point(.06,.01,width*.17*side)
      const mid=point(.32,.63,0),c=point(.37,.55,width*side)
      const high=point(.66,.73+lift*.42,0),d=point(.71,.71+lift*.37,width*.57*side)
      b.face(shadeSide,root,a,c,mid,.31,.91,undefined,0,.029)
      b.face(shadeSide,mid,c,d,high,.91,1.34,undefined,.029,.112)
      b.face(shadeSide,high,d,tip,null,1.34,1.56,undefined,.112,.177)
    }
  }
}

// A spreading umbrella of tiny leaf clusters breaks up the palm silhouettes.
// The branches fork at different heights, capped by distinct masses of flowers.
function acacia(b,x,y,z,h,random,blossom){
  const bark=shade(sandstone,.41),k=h/7
  const colors=blossom?[0xe97674,0xe74a63,0xed8569,0xf5a995]:[0xa3aa33,0x7cab42,0x50933d,0x56924d]
  const angles=TAU*random()
  const base=[x,y,z]
  const bend=[x+.76*k*Math.sin(angles),y+h*.37,z+.72*k*Math.cos(angles)]
  b.strut(bark,base,bend,.48*k,.35*k,7)
  for(let i=0;i<6;i++){
    const a=angles+2.4*i
    const u=Math.sin(a),v=Math.cos(a)
    const [dx,dy,dz]=bend
    const fork=[dx+u*k,dy+(1.13+random()*1.31)*k,dz+v*k]
    b.strut(bark,bend,fork,.24*k,.146*k,6,false)
    for(let j=0;j<2;j++){
      const r=k*(j?.87:2.39),w=k*(j?1.76:2.)
      const tx=fork[0]+u*r+(random()-.5)*1.53*k
      const ty=y+h*(.8+random()*.14)+k*j*.78
      const tz=fork[2]+v*r+(random()-.5)*1.53*k
      b.strut(bark,fork,[tx,ty,tz],.129*k,.064*k,5,false)
      const c=[-2,colors[Math.floor(random()*colors.length)]]
      const ring=[],top=[]
      for(let m=0;m<8;m++){
        const b=m*PI*.25,r=w*(.68+random()*.49)
        const ax=Math.sin(b)*r,az=Math.cos(b)*r
        ring.push([tx+ax,ty+(random()-.38)*k*.66,tz+az])
        top.push([tx+ax*.68,ty+(random()*.39+.39)*k,tz+az*.68])
      }
      b.lid(shade(c,.64),ring,[tx,ty-.59*k,tz])
      b.connect(c,top,ring)
      b.lid(shade(c,1.21),top,[tx,ty+.92*k,tz])
      for(let f=0;f<19;f++){
        const [a,p,d]=ring[f%8]
        const u=(random()-.5)*.69*k,v=(random()-.5)*.72*k
        const tint=[-2,colors[(i+f)%4]]
        for(const s of pair)b.face(tint,[a,p,d],[a+u*.7-s*v*.48,p+.18*k,d+v*.7+s*u*.48],
          [a+u*2,p-.19*k,d+v*2],[a+s*v*.7+u,p-.42*k,d-s*u*.7+v],.65,1.41,undefined,0,.26)
      }
    }
  }
}

function trailing(b,x,y,z,height,random,side){
  let last=[x,y,z]
  const n=Math.ceil(height*2.3)
  for(let i=1;i<=n;i++){
    const t=i/n
    const pivot=[x+Math.sin(t*12+x)*.13,y-t*height,z+.08*Math.cos(t*7)]
    b.strut(0x39734a,last,pivot,.027,.024,4,false)
    for(const k of pair){
      const f=(.27+random()*.31)*(1-t*.48)
      const [a,h,c]=pivot
      const tip=[a+k*f,h-.36*f,c+side*f*.21]
      b.face(i%3===0?fern:jade,pivot,[a+k*f*.43,h+f*.4,c],tip,[a+k*f*.54,h-.57*f,c+side*f*.23],1.17,.79)
    }
    if(random()<.23)bloom(b,pivot[0],pivot[1],pivot[2]+side*.17,.04,random,false)
    last=pivot
  }
}

function grove(b,index,map,random){
  const wet=index===1
  const {w,d}=map
  const crowns=dice(9653+index)
  const positions=wet?[
    [-15.7,-27.6,11.37,.76],[-17.8,-31.9,7.66,1.72],[16.4,-27.5,13.1,1.92],[24.3,-27.4,6.9,1.24],
    [-28.4,-11.7,12,.77],[29,-8,9.9,2.4],[-30,6,10.7,-1.33],[29,8.7,12.4,2.86],
    [-23.8,29,7.3,1.1],[5.8,30,13,2.8],[14.3,27,6.72,1.3],
    [-4.8,28,8.9,3.4],[28.2,23.8,7.1,-1.2],[-28.2,20,7.6,-.6]
  ]:[
    [-20.45,-28.2,9.87,1.18],[18.86,-28.5,8.56,3.3],[25.1,-29.6,4.13,.58],
    [-24.7,-10.3,7.7,1.87],[24.53,-6,10.7,1.11],[-24.3,15.6,9.9,-.55],[24.2,21,5.1,-1.42],
    [-14,31,11,.1],[22,30,7.3,3.45]
  ]
  for(const [i,[u,v,h,a]] of positions.entries()){
    const x=Math.abs(u)>22?Math.sign(u)*(w+2.66+Math.abs(u)*.078):u
    const z=Math.abs(u)>22?v*2.15:Math.sign(v)*(d+3.68)
    const y=wet?.05:-.41
    b.profile(wet?0x67803e:rosy,x,-2.2,z,[[0,2.53],[1.82,1.98],[2.42,1.38]],7,i*.3)
    if((wet?[1,3,6,8,10,13]:[2,6]).includes(i)){
      acacia(b,x,y,z,h,crowns,wet&&i!==8&&i!==6)
    }else palm(b,x,y,z,h,a,random,!wet&&i%4===2)
    for(let j=0;j<4;j++){
      const a=j*PI*.5
      rosette(b,x+Math.cos(a)*.87,y+.16,z+Math.sin(a)*.87,.85+random()*1.36,random,wet)
    }
  }
  for(const s of pair){
    // Plant against the outer face of the parapet so the leaves don't grow
    // through the gilded coping. Leave the entrance and its stairs open.
    for(let j=0;j<16;j++){
      const x=(j+random())*2*w/16-w
      const z=(j+random())*2*d/16-d
      if((wet||j%2)&&(s>0||Math.abs(x)>6)){
        rosette(b,x,.005,s*(d+1.74),.71+random()*1.19,random,wet)
      }
      rosette(b,s*(w+1.79),.013,z,.87+random()*1.12,random,wet)
      if(j%3===1)rosette(b,s*(w-.14),.008,z,.27+random()*.39,random,wet)
      if(wet&&j%3===0){
        for(let k=0;k<6;k++)bloom(b,s*(w+1+random()*.51),.13,z+random()*.67,.6+random()*.87,random)
      }
    }
  }
  if(!wet){
    acacia(b,-w-4.26,-2.47,-1.37,8.33,crowns,false)
    acacia(b,w+4.7,-2.47,8.1,8.21,crowns,false)
  }
  // Trunks on the playable surface have dedicated collision footprints.
  for(const [i,t] of map.blocks.entries()){
    if(t.type!=='palm')continue
    palm(b,t.x,-.1,t.z,t.h+.1,i*.867,random,i%3===0,true)
    b.profile(shade(rosy,.65),t.x,-.24,t.z,[[0,.74],[.53,.66],[.74,.44]],7,i)
  }
  for(const s of pair)for(let j=0;j<9;j++){
    const x=s*(w+3+random()*5),z=(j+random()*.9)*d/4.5-d
    const h=5+random()*8
    if(wet&&(j%3!==0))acacia(b,x,-.43,z,h,crowns,j%3===1)
    else palm(b,x,-.18,z,h,random()*TAU,random,true)
  }
}

function stoneChip(b,x,z,r,tint,a){
  const u=Math.sin(a)*r,v=Math.cos(a)*r
  const tip=[x-.11*v,.69*r,z+.11*u]
  const loop=[[x-v,.004,z+u],[x+u*.63,.004,z+v*.63],[x+v,.004,z-u],[x-u*.82,.004,z-v*.82]]
  b.lid(tint,loop,tip)
}

function litter(b,index,map,random){
  const {w,d,blocks}=map
  const icons=[[rosy,limestone,sandstone],[bone,limestone,jade],[ash,bronze,rosy],[bronze,blackstone,lazuli]][index]
  for(let i=0;i<870;i++){
    let x,z,scale
    if(i<370){
      const a=blocks[i%blocks.length]
      const s=random()>.5?1:-1
      if(i%3){
        x=a.x+(random()*2-1)*(a.w+.83)
        z=a.z+s*(a.d+random()**2*.97)
      }else{
        x=a.x+s*(a.w+random()**2*.97)
        z=a.z+(random()*2-1)*(a.d+.83)
      }
      scale=.145
    }else{
      x=(random()*2-1)*w;z=(random()*2-1)*d
      scale=Math.min(w-Math.abs(x),d-Math.abs(z))<2?.13:.051
    }
    const a=random()*TAU
    const r=.014+random()**2*scale
    if(index===1&&i%2){
      const c=petal[i%petal.length]
      b.face(c,[x,.011,z],[x+r,.042,z+r],[x+2*r,.012,z+r*.67],[x+r,.018,z-r*.24],.68,1.2)
    }else stoneChip(b,x,z,r,icons[i%3],a)
  }
}
const blackstone=shade(ash,.69)

export function greenery(b,small,index,map,random){
  if(index<2)grove(b,index,map,random)
  const wet=index===1
  if(wet){
    for(const s of pair){
      for(let j=0;j<9;j++){
        const x=s*(7.94+random()*10.39)
        const h=Math.abs(x)<11.47?5.66:Math.abs(x)<15.53?4.51:3.1
        trailing(b,x,h,-map.d-.56,h*(.39+random()*.51),random,1)
      }
    }
  }
  if(index<2){
    // Cluster grasses into pockets rather than scattering blades evenly.
    for(let i=0;i<(wet?138:79);i++){
      const s=i%2?1:-1
      const x=s*(map.w-1.2-random()**2*(map.w-12)),z=(random()*2-1)*(map.d-3)
      if(map.points.some(p=>Math.hypot(p.x-x,p.z-z)<10))continue
      for(let j=0;j<7;j++){
        const angle=j*2.4,r=random()*2.3,a=x+Math.cos(angle)*r,c=z+Math.sin(angle)*r
        const h=.25+random()*(wet?.67:.31)
        if(j<2)rosette(small,a,-.025,c,h,random,wet)
        for(let k=0;k<6;k++){
          const dx=Math.cos(k*1.12)*h*.4,dz=Math.sin(k*1.12)*h*.4
          small.face([-2,wet?leaflet[(i+k)%7]:k%2?0xaba541:0xcda159],
            [a+dx-.043,-.04,c+dz],[a+dx+.043,0,c+dz+.03],[a+dx*1.93,h*(.36+.54*random()),c+dz*1.91],
            null,.39,1.18,undefined,0,.22)
        }
        if(wet&&j<2)bloom(small,a+.26,.01,c,h*.83,random)
      }
    }
    for(let i=0;i<map.blocks.length;i++){
      const {x,z,w,d,h}=map.blocks[i]
      for(let j=0;j<(wet?6:3);j++){
        const a=x+(j%2?.94:-.96)*w+(random()-.5)*.47
        const c=z+(j%3?.98:-.98)*d+(random()-.5)*.43
        const k=(wet?.33:.15)+random()*(wet?.56:.36)
        rosette(small,a,.007,c,k,random,wet)
        if(wet)for(let k=0;k<3;k++)bloom(small,a+random()*.33,.01,c+random()*.27,.33+random()*.46,random)
      }
      if(wet&&i<4)for(const s of pair)trailing(small,x+s*w*.79,h-.07,z+d+.19,1.79+random()*1.86,random,1)
    }
  }
  litter(small,index,map,random)
}
