import {generateTerrain,ground} from './terrain.js'
import {extendFlanks} from './flanks.js'
import {stretch} from './pass.js'
import {installBazaar} from './bazaar.js'
import {installDistrict} from './districts.js'

// Hand-laid outdoor expeditions. XZ half extents are in metres. Sites 1 and 2
// can be taken in either order, with an unbroken playable flank between them.
function expedition(index,name,w,d,sites,path,cross,scenery){
  const points=sites.map(([x,z,name])=>({x,z,name}))
  const blocks=[],spawns=[]
  const [x,lo,hi,y,street]=[
    [2.2,-22,30,9.46,'逐风栈桥'],[-21.4,-27,42,9.36,'沧浪水道'],
    [16,-22,41,10.31,'铸铁飞梁'],[37.8,-32,42,11.44,'观星廊']
  ][index]
  const bridge={x,lo,hi,y,w:2.17,bank:16.4,street}
  const map={index,name,w,d,points,blocks,spawns,cross,bridge}
  const add=(x,z,sx,sz,h,type='')=>{
    if(Math.abs(x)+sx>w-1.8||Math.abs(z)+sz>d-1.8)return
    if(Math.abs(x-bridge.x)<sx+bridge.w+2.64&&z+sz>bridge.lo-3&&z-sz<bridge.hi+3)return
    if(blocks.some(b=>Math.abs(x-b.x)<sx+b.w+2.45&&Math.abs(z-b.z)<sz+b.d+2.45))return
    if(points.some(p=>Math.abs(x-p.x)<sx+3.3&&Math.abs(z-p.z)<sz+3.3))return
    blocks.push({x,z,w:sx,d:sz,h,type})
  }
  for(const k of [-1,1])add(8.4*k,d-14,1.25,1.25,8.6,'pier')
  for(const k of [-1,1])add(13.5*k,d-36,1.37,1.37,10.6,'pier')
  const side=index%2?-1:1
  // The frame of the starting vista does not close either of its sides.
  for(const k of [-1,1]){
    add(k*16.5,d-9,2.3,.92,1.22)
    add(k*5.8,d-24+(k<0?1.5:-2.1),2.06,.81,1.07)
    add(k*24.6,d-25,2.13,3.06,3.52,'ruin')
    add(k*32,d-12,1.71,2.41,2.53)
  }
  for(const row of scenery)add(...row)
  // Districts are laid out like two ridgelines curling around the central
  // landmark. No continuous fences across the traversable space.
  for(let i=0;i<5;i++){
    const t=i/4,z=Math.round((.49-.95*t)*d)
    for(const k of [-1,1]){
      const outer=(w-7.4-i%2*3)*k
      const mid=(13.3+Math.sin(2*i+index)*5)*k
      add(outer,z+k*3.7,1.5+(i%2)*1.2,2.31,4+(i+1)%3*2.7,(i+index)%2?'rock':'ruin')
      add(mid,z-k*3.35,1.36,1.48,i%2?4.6:7.5,i%2?'ruin':'pier')
      add(k*(23+Math.cos(i*5+index)*3),z+7,2.47,.88,1.19)
      add(k*(30.2-3*Math.sin(i+index)),z-6.5,1.11,2.46,i%2?1.2:2.36)
    }
    add(side*Math.cos(2*i)*4.8,z-6.2,1.66,1.05,i%2?1.28:2.44)
  }
  const boss=points[4]
  for(const k of [-1,1]){
    add(boss.x+19*k,boss.z+14.4,1.57,1.57,8.6,'pier')
    add(boss.x+18.5*k,boss.z-12.6,1.57,1.57,11.26,'pier')
    add(boss.x+10.5*k,boss.z-15.3,2.25,.91,1.2)
    add(boss.x+8.6*k,boss.z+15,2.07,.83,1.21)
    add(boss.x+15.8*k,boss.z,.96,1.65,3.96)
    add(k*(w-10),boss.z-3.5,2.28,4.17,8.46,'rock')
  }
  if(index<2){
    const palms=[[-19,d-16],[22,d-19],[-32,d-34],[31,d-41],[-20,d-43],
      [-31,33],[34,42],[-25,16],[26,7],[32,14],[-16,7],[-34,5],[-32,-15],
      [30,-24],[-25,-34],[27,-42],[w-7,boss.z+10],[-w+8,boss.z-11]]
    for(const [i,[x,z]] of palms.entries())add(x,z,.68,.68,7.95+Math.sin(i*7.08)*1.63,'palm')
  }
  generateTerrain(map,path)
  // Both launches use the same parabolic path over the skyline in reverse.
  // Keep this independent of the navigation mesh and the encounter RNG.
  const [first,second,ticks]=[
    [[-27,46],[15,14],173],[[32,53],[-15,13],182],
    [[-25,40],[24,-4],177],[[29,36],[-28,1],186]
  ][index]
  map.pads=[first,second].map(([x,z],i)=>({x,y:ground(map,x,z),z,site:i+1,to:2-i,ticks}))
  for(const z of [lo+bridge.bank/2,hi-bridge.bank/2]){
    blocks.push({type:'abutment',x,z,w:bridge.w,d:bridge.bank/2,base:-.3,h:y+.3,top:y})
  }
  const valid=(x,z)=>Math.abs(x)<w-2.7&&Math.abs(z)<d-2.7
    &&!blocks.some(b=>Math.abs(b.x-x)<b.w+2.1&&Math.abs(b.z-z)<b.d+2.1)
  const spawn=(x,z)=>{
    if(valid(x,z)&&spawns.every(s=>Math.hypot(s.x-x,s.z-z)>3.32))
      spawns.push({x,y:ground(map,x,z),z})
  }
  for(const p of points){
    spawn(p.x,p.z)
    for(let i=0;i<18;i++){
      const a=2.4*i,r=10+3*(i%4)
      spawn(Math.round(p.x+Math.cos(a)*r),Math.round(p.z+Math.sin(a)*r))
    }
  }
  for(let z=d-11;z>-d+3;z-=16)for(let x=-w+7;x<w-2;x+=17)spawn(x,z)
  stretch(extendFlanks(map))
  if(index===0)installBazaar(map)
  else installDistrict(map)
  return map
}
export const maps=[
  expedition(0,'晨曦裂谷',46,94,[
    [0,73,'曜门古道'],[-23,36,'西风集市'],[25,14,'断桥水渠'],[-8,-25,'日轮山脊'],[1,-67,'苍牙巢穴']
  ],[[0,0],[.128,0],[.33,6.4],[.51,3.3],[.682,10.2],[.785,6.7],[1,6.7]],3.3,[
    [1,41,3.65,5.4,12.5,'monolith'],[-8.5,22,3.02,3.25,6.28,'rock'],[9.3,10.1,2.9,5.61,7.6,'ruin'],
    [27,34,1.42,1.42,9,'pier'],[18.5,-9.1,2.93,4.3,7.6,'rock'],[-24,-14,2.7,3.8,5.7,'ruin'],[-6,-36,1.49,1.49,7.9,'pier']
  ]),
  expedition(1,'碧水花庭',52,102,[
    [0,81,'海风长廊'],[29,44,'白鹭浅滩'],[-26,9,'翡翠水院'],[13,-31,'悬瀑台'],[-3,-74,'澄海镜湖']
  ],[[0,0],[.15,0],[.27,4],[.42,2.6],[.63,9.2],[.775,3.3],[1,3.3]],3.5,[
    [-3,44,4.5,3.75,10.47,'monolith'],[-21.3,50,3.7,1.8,2.4,'ruin'],[20,20,2.4,3.4,6.1,'ruin'],
    [3,2,2.66,4.83,6.25,'ruin'],[-10,-12,1.77,1.77,11.8,'pier'],[12,-12,1.77,1.77,11.8,'pier'],
    [-17,-35,4.67,2.52,7.3,'rock'],[33,-28,2.17,5.4,3.35,'ruin']
  ]),
  expedition(2,'暮砂锻炉',49,108,[
    [0,87,'赤铁矿场'],[-27,42,'烈火工坊'],[26,-1,'熔脉栈道'],[-13,-38,'炽日垭口'],[4,-81,'百炼王座']
  ],[[0,0],[.135,0],[.31,8.67],[.45,6.6],[.61,4.8],[.775,12.4],[1,12.4]],4.25,[
    [-1,58,2.1,2.1,10.78,'pier'],[6,33,3.1,7.2,11.3,'rock'],[-6,11,3.4,4.9,9.8,'monolith'],
    [10,-12,2.55,3.79,9.23,'ruin'],[-26,-23,3.67,3.21,8.83,'rock'],[25,-36,2.4,6.5,5.67,'ruin'],
    [26,52,1.77,1.77,11.7,'pier'],[-31,18,1.77,1.77,11.7,'pier']
  ]),
  expedition(3,'日蚀圣坛',54,112,[
    [0,91,'破晓天阶'],[27,40,'星陨祭坛'],[-31,0,'月影圣所'],[6,-39,'长明之巅'],[0,-84,'蚀日神庭']
  ],[[0,0],[.137,0],[.32,7.8],[.52,4.5],[.65,9.1],[.782,14.2],[1,14.2]],3.65,[
    [-11.6,54,2.5,4.61,6.81,'ruin'],[4,39,3.2,4.97,14.64,'monolith'],[-4,13,3.47,2.7,10.5,'ruin'],
    [18.9,6,1.72,1.72,11.9,'pier'],[-18.5,-16,1.72,1.72,11.9,'pier'],[12,-12,3.8,4.73,9.33,'rock'],
    [32,-36,2.33,2.33,9.24,'ruin'],[-31,-41,3.55,2.3,7.22,'rock']
  ])
]
export {ground}
