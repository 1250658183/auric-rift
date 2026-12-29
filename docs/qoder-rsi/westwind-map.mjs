// node docs/qoder-rsi/westwind-map.mjs — offline, no assets or browser required.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {maps} from '../../shared/maps.js'
import {ground} from '../../shared/terrain.js'
import {free,PAD_RADIUS} from '../../shared/rules.js'
import {enemyRoles} from '../../shared/enemy-roles.js'
import {formationSpot} from '../../server/director.js'

const map=maps[0],{site,shop,doors,gate,routes}=map.bazaar
const pad=map.pads.find(p=>p.site===site),height=(x,z)=>ground(map,x,z)
const X=x=>56+(x+45)*20,Y=z=>138+(z-54)*20
const sand='#ffd28a',ink='#071c22',pale='#fff2d7',soft='#b6d5d4',mint='#84f2d3'
const lanes=[
  ['shop','商铺低路',mint,'穿过前后门，或从侧门切回主街。'],
  ['street','中轴主街',sand,'从门楼直入，留一根门柱挡箭。'],
  ['slope','东侧坡道','#abd9ff','沿断墙外侧登高，回看主街。']
]
const samples=[
  ['slope','A','侧坡斜射',['banner','kestrel'],'#ffbd66',
    '旗将挥出风刃，弩鹞从侧面射出扇形弩箭。','先打断旗将，拆掉夹击。','弩箭已离弦时，借门柱挡箭或拉远穿缝。'],
  ['low','B','低路诱冲',['jackal','sapper'],'#ff9687',
    '豺沿直线突进，蝎沿沙痕锁定破土点。','等冲锋锁定后横闪，立即离开沙圈。','砂潜蝎刚露头时，射击前额可打断破土。']
]
// Sample the same entry twice. No simulation of subsequent movement: the
// second arrival rechecks visibility and occupancy against the first one.
const entry={x:routes.street[0].x,z:gate[0].z+1}
function pair(market,keys){
  const p={...entry,id:1,y:height(entry.x,entry.z),yaw:0}
  const r={online:[p],alive:[p],map,site,group:2,enemies:[],queue:[...keys],
    director:[{market,pair:1,lead:true,escort:1},{market,pair:1}]}
  return keys.map(key=>{
    assert.equal(r.queue.shift(),key)
    const pos=formationSpot(r,key)
    assert.ok(pos,'Missing sample position for '+key)
    r.enemies.push({...pos,base:pos.y,hp:1,squad:r.group,pair:1,side:1})
    return pos
  })
}
const svg=[]
const add=s=>svg.push(s)
const path=(d,attributes)=>add(`<path d="${d}" ${attributes}/>`)
const rect=(x,y,w,h,fill,attrs='')=>add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${attrs}/>`)
const text=(x,y,s,size,color=pale,weight=500,anchor='start',extra='')=>add(
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" ${extra}>${s}</text>`)
const pen=(color,w=1)=>`fill="none" stroke="${color}" stroke-width="${w}"`
const line=(d,color,w=1,extra='')=>path(d,pen(color,w)+' '+extra)
const circ=(x,y,r,fill,stroke=fill,w=1)=>add(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`)
const tint=(x,y,s,size=18,color=pale)=>text(x,y,s,size,color,650,'middle','class="label"')
const points=ps=>ps.map(({x,z})=>X(x)+','+Y(z)).join('L')
const a=(x,z)=>[X(x),Y(z),height(x,z)]
// Intersect the two real triangles in each one-metre terrain cell with a
// horizontal plane. Cancel shared edges to keep only compact vector rings.
function terrace(level){
  const edges=new Map()
  function tri(v){
    const polygon=[]
    for(const [i,[x,y,h]] of v.entries()){
      const [u,w,k]=v[(i+1)%3]
      if(h>=level)polygon.push(x+','+y)
      if((h>=level)===(k>=level))continue
      const f=(level-h)/(k-h)
      polygon.push((x+(u-x)*f).toFixed(2)+','+(y+(w-y)*f).toFixed(2))
    }
    for(const [i,p] of polygon.entries()){
      const q=polygon[(i+1)%polygon.length]
      if(p===q)continue
      if(!edges.delete(q+' '+p))edges.set(p+' '+q,[p,q])
    }
  }
  for(let x=-45;x<-3;x++)for(let z=54;z<96;z++){
    const p=a(x,z),q=a(x+1,z),r=a(x,z+1),s=a(x+1,z+1)
    tri([p,q,r]);tri([s,r,q])
  }
  const next=new Map()
  for(const [p,q] of edges.values()){
    if(!next.has(p))next.set(p,[])
    next.get(p).push(q)
  }
  let d=''
  while(next.size){
    const first=next.keys().next().value
    let v=first
    d+='M'+v
    do{
      const list=next.get(v),q=list.pop()
      if(!list.length)next.delete(v)
      if(q!==first)d+='L'+q
      v=q
    }while(v!==first)
    d+='Z'
  }
  return d
}
add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1520 1090" role="img" aria-labelledby="title desc">
<title id="title">${map.name} · ${map.points[site].name}通行与交战图</title>
<desc id="desc">上北下南。从南侧门楼进场，可走西侧三门商铺、中轴主街、东侧坡道。侧坡斜射先断旗，借柱挡箭。低路诱冲横闪后离开沙圈。两组编号分别示范两种开局。</desc>
<defs>
<style>text{font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}.label{paint-order:stroke;stroke:#09242b;stroke-width:6;stroke-linejoin:round}.serif{font-family:"Songti SC","STSong","Noto Serif CJK SC",serif}</style>
<linearGradient id="night" x2="1" y2="1"><stop stop-color="#102e34"/><stop offset=".6" stop-color="#061a22"/><stop offset="1" stop-color="#0e2a2e"/></linearGradient>
<pattern id="mesh" width="100" height="100" x="56" y="138" patternUnits="userSpaceOnUse"><path d="M0 100V0H100" fill="none" stroke="#d0e7d7" opacity=".16"/><path d="M0 5V0H5M95 0H100V5" fill="none" stroke="#d0e7d7" opacity=".6"/></pattern>
<pattern id="low" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="8" height="8" fill="#435458"/><path d="M0 0V8" stroke="#e1b984" stroke-width="4"/></pattern>
<clipPath id="frame"><rect x="56" y="138" width="840" height="840"/></clipPath>
</defs>`)
rect(0,0,1520,1090,'url(#night)')
line('M56 113H1464M56 1002H1464','#527575')
text(56,83,map.points[site].name,52,pale,800,'start','class="serif" letter-spacing="7"')
text(331,80,map.name+'   /   通行与交战',23,sand,600,'start','letter-spacing="3"')
text(1463,79,'从南侧门楼朝北看，左手商铺，右手坡道。',22,soft,500,'end')
add('<g clip-path="url(#frame)">')
const bands=['#0b2a32','#103039','#13363d','#163b41','#193f45','#1d4548','#224a4a','#254e4c','#28534f','#2e5853','#325d56','#365f56','#40685a','#466b5b','#4b715c','#547760']
rect(56,138,840,840,bands[0])
for(let i=1;i<bands.length;i++){
  const d=terrace(i*.5)
  if(d)path(d,`fill="${bands[i]}" stroke="#add9bc" stroke-opacity="${i%2?.10:.21}" stroke-width="1" fill-rule="evenodd"`)
}
rect(56,138,840,840,'url(#mesh)')
rect(X(shop.x-shop.w),Y(shop.z-shop.d),shop.w*40,shop.d*40,'#091f28','opacity=".78"')
for(const [id,,color] of lanes){
  const d='M'+points(routes[id])
  line(d,color,42,'opacity=".10" stroke-linejoin="round" stroke-linecap="round"')
  line(d,color,4,'stroke-dasharray="10 9" stroke-linejoin="round" stroke-linecap="round"')
}
const link=[{x:shop.x,z:doors.side.z},doors.side,{x:routes.street[0].x,z:doors.side.z}]
for(let x=link[0].x;x<=link[2].x;x+=.25)assert.ok(free(x,link[0].z,.5,map,height(x,link[0].z)))
line('M'+points(link),mint,3,'stroke-dasharray="5 8"')
for(const b of map.blocks){
  const x=Math.round(X(b.x-b.w)),y=Math.round(Y(b.z-b.d)),w=Math.round(40*b.w),h=Math.round(40*b.d)
  if(x>896||x+w<56||y>978||y+h<138)continue
  rect(x+3,y+5,w,h,'#061920','opacity=".55"')
  if(!b.market){
    rect(x,y,w,h,'#39474a','stroke="#80958c" stroke-width="1.4"')
    line(`M${x+5} ${y+h-6}V${y+5}h${w-10}`,'#60746e',3)
  }else{
    rect(x,y,w,h,b.h<1.5?'url(#low)':'#896d49','stroke="#f6d193" stroke-width="2"')
    if(b.market==='wall')continue
    if(b.h>=1.5)rect(x+5,y+5,w-10,h-10,'#624d36','stroke="#b99864"')
    if(b.market==='gate')path(`M${x+w/2} ${y+8}l11 11-11 11-11-11Z`,'fill="#edc073"')
    if(b.part==='awning'||b.part==='shelf')for(let i=13;i<h-6;i+=12)line(`M${x+6} ${y+i}h${w-12}`,'#d2a565',3)
  }
}
for(const [key,p] of Object.entries(doors)){
  const s=p.width*10
  add(`<g transform="translate(${X(p.x)} ${Y(p.z)}) rotate(${key==='side'?90:0})">`)
  line(`M${-s} -8v16M${s} -8v16M${-s} 0h11M${s} 0h-11`,mint,5)
  line(`M${-s+15} 0H${s-15}`,mint,1.5,'opacity=".65"')
  add('</g>')
}
add('</g>')
rect(56,138,840,840,'none','stroke="#86aaa0"')
for(const [x,y,r] of [[56,138,0],[896,138,90],[896,978,180],[56,978,270]])
  line('M0 30V0H30',sand,3,`transform="translate(${x} ${y}) rotate(${r})"`)
function label(name,x,y,tx,ty,color=pale){
  line(`M${x} ${y}L${tx} ${ty}`,'#10252a',4)
  line(`M${x} ${y}L${tx} ${ty}`,color,1.4)
  circ(tx,ty,2.5,color)
  tint(x,y+6,name,18,color)
}
label('后门',188,291,X(doors.back.x)-24,Y(doors.back.z),mint)
label('前门',183,608,X(doors.front.x)-26,Y(doors.front.z),mint)
label('侧门',445,390,X(doors.side.x),Y(doors.side.z),mint)
label('矮柜',129,468,222,468)
label('货架',438,531,370,531)
label('货车',460,315,444,348)
label('摊棚',573,512,628,543)
label('断墙',825,649,688,646)
label('矮墙',821,375,690,396)
tint(158,405,'商铺',22,sand)
tint(536,799,'门楼',21,sand)
const width=gate[1].x-gate[0].x-gate[0].w-gate[1].w

const px=X(pad.x),py=Y(pad.z)
circ(px,py,PAD_RADIUS*20,'#153e42',mint,2)
circ(px,py,24,'none',mint,1)
line(`M${px-12} ${py+8}l12 -10 12 10M${px-12} ${py-2}l12 -10 12 10`,mint,3)
tint(px,py+58,'风跃台',18,mint)
for(const [x,z] of [[-37.8,84.5],[-6.8,74.5]])tint(X(x),Y(z),'+'+height(x,z).toFixed(1)+' 米',17,'#cee6cd')
for(const [i,[id,name,c]] of lanes.entries()){
  const p=routes[id][0],x=X(p.x)
  rect(x-74,922,148,38,ink,`stroke="${c}" rx="4"`)
  text(x,948,'0'+(i+1)+'   '+name,19,c,650,'middle')
}
const ex=X(entry.x),ey=Y(entry.z)
path(`M${ex} ${ey-13}l11 24-11-5-11 5Z`,`fill="${pale}" stroke="${ink}" stroke-width="2"`)
tint(ex+55,ey+7,'进场',16)
function badge(x,y,code,c){
  path(`M${x-20} ${y-9}l8-9h24l8 9v18l-8 9h-24l-8-9Z`,`fill="${ink}" stroke="${c}" stroke-width="2"`)
  text(x,y+6,code,17,c,800,'middle')
}
function compass(x,y){
  circ(x,y,26,'#112e32',sand,1)
  line(`M${x-33} ${y}h66M${x} ${y-33}v66`,sand)
  path(`M${x} ${y-26}l9 35-9-6-9 6Z`,`fill="${sand}"`)
  text(x,y-43,'北',18,sand,700,'middle')
}
compass(117,219)
text(945,171,'三条进场线',30,pale,700)
text(1464,171,'门楼宽 '+width.toFixed(1)+' 米　店门各宽 '+doors.front.width+' 米',18,mint,600,'end')
for(const [i,[id,name,c,tip]] of lanes.entries()){
  const y=222+51*i
  text(946,y,'0'+(i+1),18,c,700)
  text(983,y,name,21,c,650)
  text(1093,y,tip,20,soft)
}
line('M946 355H1464','#527575')
text(946,405,'两种开局',30,pale,700)
text(1464,404,'编号只示范入场站位',18,soft,500,'end')
const marks=[]
for(const [i,[mode,letter,title,roles,c,pattern,answer,more]] of samples.entries()){
  const y=448+i*229
  rect(947,y-16,4,196,c)
  text(972,y+9,letter+'   '+title,25,c,750)
  const coords=pair(mode,roles)
  for(const [j,role] of roles.entries()){
    const p=coords[j],x=X(p.x),z=Y(p.z),code=letter+(j+1)
    assert.ok(marks.every(q=>Math.abs(q.x-x)>43||Math.abs(q.z-z)>40),'Overlapping enemy sample '+code)
    marks.push({x,z})
    badge(995+217*j,y+52,code,c)
    text(1030+217*j,y+59,enemyRoles[role].name,21,pale,600)
    // Do not cover the width of a doorway with a sample marker.
    if(Object.values(doors).some(d=>Math.hypot(p.x-d.x,p.z-d.z)<1.2)){
      line(`M${x} ${z}l-45 48`,c,2);circ(x,z,5,ink,c,2);badge(x-45,z+48,code,c)
    }else badge(x,z,code,c)
  }
  text(973,y+104,pattern,20,soft)
  text(973,y+140,answer,21,pale,700)
  text(973,y+173,more,20,soft)
}
line('M946 887H1464','#527575')
text(947,924,'A、B 分别示范单人从门楼进场的两种开局。',20,pale,600)
text(947,958,'实际落点随队伍位置、视线和场地占用变化。',20,soft)
for(let i=0;i<2;i++)rect(56+i*100,1030,100,9,i?ink:pale,`stroke="${pale}"`)
for(let i=0;i<3;i++)text(56+i*100,1063,i===2?'10 米':String(i*5),15,soft,500,'middle')
for(const [i,c] of bands.entries())rect(332+i*10,1025,10,17,c)
text(332,1064,'低',16,soft);text(412,1064,'每级 0.5 米',14,soft,500,'middle');text(492,1064,'高',16,soft,500,'end')
rect(570,1029,29,19,'#896d49','stroke="#ffd28a"')
text(612,1047,'高掩体',20,pale)
rect(732,1029,29,19,'url(#low)','stroke="#ffd28a"')
text(774,1047,'低掩体',20,pale)
line('M945 1039h54',mint,3,'stroke-dasharray="7 6"')
text(1012,1047,'可走路线',20,pale)
text(1464,1047,'风跃台上跳跃，可飞往'+map.points[pad.to].name+'。',19,mint,500,'end')
add('</svg>')
await writeFile(new URL('westwind-map.svg',import.meta.url),svg.join('\n')+'\n')
