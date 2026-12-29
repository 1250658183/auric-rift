// node docs/qoder-rsi/realms-map.mjs — self-contained SVG, sampled offline.
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {maps} from '../../shared/maps.js'
import {ground} from '../../shared/terrain.js'
import {RADIUS,PAD_RADIUS,dist,free} from '../../shared/rules.js'
import {enemyRoles} from '../../shared/enemy-roles.js'
import {districtPlace,districtColor,tacticName} from '../../shared/district-guide.js'
import {inFormation} from '../../shared/factions.js'
import {Run} from '../../server/run.js'

const guides=[
  {origin:[5,63],entry:[30,101],step:.5,dark:'#0c2931',light:'#387e79',
    motto:'借柱躲索，过水再横切',
    roads:[
      ['gallery',1,'从南面双柱间登上长廊，换柱时留意水索。'],
      ['canal',6,'沿低渠贴近战区，借东岸屏墙隔开远敌。'],
      ['cross',0,'从池边横穿两条纵路，向东上岸抬高枪线。']
    ],
    labels:[['column5','廊柱',-82,4],['screen2','屏墙',78,5],['basin3','矮池',77,10]],
    pairs:[
      ['angler','crab','disc','水索把人拉向蟹钳的落点。','看准索线横闪，双钳横剪时再后撤。'],
      ['angler','jelly','ring','水索之后，落点周围会亮起环带。','横切出环。来不及就进环心。']
    ]},
  {origin:[-49,60],entry:[-25,94],step:1,dark:'#291f27',light:'#975942',
    motto:'争高看火线，下槽防折返',
    roads:[
      ['high',6,'贴主炉东侧一路上坡，在炉脊俯瞰西槽。'],
      ['low',0,'走主炉西侧，绕过北端再向右切回炉脊。'],
      ['loop',2,'沿东侧烟囱外绕，从北面包抄炉脊。']
    ],
    labels:[['furnace1','主炉',0,5],['stack2','烟囱',-72,-18],['shield3','挡墙',134,-58]],
    pairs:[
      ['bellows','kiln','disc','热浪过后，炮甲向脚下补一发熔弹。','横穿火线，借主炉遮挡，提防连爆。'],
      ['bellows','wheelhound','lane','锯轮从侧面补上一道斜向热轨。','闪出交叉口，等轨迹熄灭再折返。']
    ]},
  {origin:[0,63],entry:[25,99],step:1,dark:'#171c38',light:'#615993',
    motto:'内圈反切，外圈不回头',
    roads:[
      ['inner',3,'绕高台走短环，贴星柱挡住另一侧的光束。'],
      ['outer',5,'从外侧绕过柱群，沿东边长直道拉开距离。'],
      ['chord',8,'穿过双柱登顶，沿中轴在两道星环间换线。']
    ],
    labels:[['spire1','星柱',-91,-8],['veil1','屏障',-83,-63],['dial3','矮盘',-73,-30]],
    pairs:[
      ['prismid','warden','lane','棱使先照直线，剑侍预判你的去路。','等剑痕锁定再反切，打断一端可拆招。'],
      ['prismid','dial','disc','光束过后，时晷在旧位置引爆。','绕柱离开光路，时晷单独连爆时别回头。']
    ]}
]

// Play both openings from the same position. Pin the actual spawn ticks,
// then capture the first linked cast, before movement can move its owner.
function sample(map,guide,variant){
  const zone=map.index,[x,z]=guide.entry
  const run=new Run('ATLAS',true,100+(variant+1+zone)%2)
  const rider=run.join('行者',0)
  run.start()
  run.act=zone
  run.begin()
  assert.equal(run.map,map)
  Object.assign(rider,{x,z,y:ground(map,x,z),yaw:0})
  assert.ok(free(x,z,RADIUS,map,rider.y))
  run.wave(map.district.site)
  const mode=guide.roads[variant][0]
  assert.equal(run.tempo.district,mode)
  const positions=new Map()
  const [a,b,shape,first,second]=guide.pairs[variant]
  for(let tick=0;tick<180;tick++){
    run.step(new Map())
    for(const e of run.enemies)if(e.district===mode&&!positions.has(e.id))
      positions.set(e.id,{role:e.role,x:e.x,z:e.z})
    const link=run.danger.filter(h=>h.district===mode)
    if(!link.length)continue
    const lead=run.danger.find(h=>h.owner===link[0].owner&&!h.partner)
    assert.equal(lead.role,a)
    assert.equal(lead.shape,'lane')
    assert.equal(link.map(h=>h.shape).join(' '),shape)
    const pair=[positions.get(lead.owner),positions.get(link[0].partner)]
    assert.deepEqual(pair.map(q=>q.role),[a,b])
    assert.ok(dist(rider,{x,z})<.1)
    const lag=link.map(h=>(h.span-lead.span).toFixed(2)).join(' / ')
    return {title:tacticName(zone,mode),pair,first,second,lead,link,lag}
  }
  throw Error('No linked attack for '+mode)
}

// Each turn uses the same floor triangles as player movement. Sample the
// route at most every ten centimetres, including both sides of each bend.
function road(map,key){
  const route=map.district.routes[key],heights=[],names=new Map()
  let length=0
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],d=dist(a,b),count=Math.ceil(d*10)
    length+=d
    for(let j=0;j<=count;j++){
      const x=a.x+(b.x-a.x)*j/count,z=a.z+(b.z-a.z)*j/count,y=ground(map,x,z)
      assert.ok(free(x,z,RADIUS,map,y),key+' obstructed at '+x+','+z)
      heights.push(y)
      const name=districtPlace(map,{x,z})
      names.set(name,(names.get(name)||0)+1)
    }
  }
  // Prefer the HUD name covering most of the route over a shared crossing.
  const [name]=[...names].sort((a,b)=>b[1]-a[1])[0]
  assert.ok(name)
  return {route,name,length:length.toFixed(1),peak:Math.max(...heights).toFixed(1)}
}

const page=[],add=s=>page.push(s),round=n=>Math.round(n*10)/10
const ink='#071820',cream='#fbefd3',muted='#b3c9cc',gold='#ffd18a'
const colors=['#88ffe0','#ffe194','#abcfff'],pins=['#ffbd67','#ff9990']
const line=(d,c,w=1,attr='')=>add(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${attr}/>`)
const box=(x,y,w,h,c,stroke='none',r=0)=>add(`<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" fill="${c}" stroke="${stroke}" rx="${r}"/>`)
const dot=(x,y,r,fill,stroke='none',w=1)=>add(`<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`)
const word=(x,y,s,size,c=cream,weight=500,align='start',style='')=>add(
  `<text x="${round(x)}" y="${round(y)}" font-size="${size}" font-weight="${weight}" fill="${c}" text-anchor="${align}" class="${style}">${s}</text>`)
const mid=(x,y,s,size,c,w=600,style)=>word(x,y,s,size,c,w,'middle',style)
const group=(x,y)=>add(`<g transform="translate(${x} ${y})">`)
const close=()=>add('</g>')
const W=44,S=17,size=W*S,ox=52,oy=99
function mix(dark,light,t){
  const rgb=s=>s.slice(1).match(/../g).map(v=>parseInt(v,16))
  return '#'+rgb(dark).map((v,i)=>Math.round(v+(rgb(light)[i]-v)*t).toString(16).padStart(2,'0')).join('')
}

// Slice the two triangles of each real metre cell. Removing reversed edges
// leaves just the contour and the piece of the neatline it encloses.
function terrain(map,{origin:[u,v],step,dark,light}){
  const mesh=Array.from({length:W+1},(_,j)=>Array.from({length:W+1},(_,i)=>[i*S,j*S,ground(map,u+i,v+j)]))
  const heights=mesh.flat().map(p=>p[2])
  const start=Math.floor(Math.min(...heights)/step),end=Math.floor(Math.max(...heights)/step)
  const ramp=[]
  for(let n=start;n<=end;n++){
    const h=n*step,c=mix(dark,light,(n-start)/(end-start))
    ramp.push(c)
    if(n===start){box(0,0,size,size,c);continue}
    const edges=new Map()
    function triangle(t){
      const pts=[]
      for(let i=0;i<3;i++){
        const [x,y,a]=t[i],[X,Y,b]=t[(i+1)%3]
        if(a>=h)pts.push(x+','+y)
        if((a>=h)===(b>=h))continue
        const f=a<b?(h-a)/(b-a):(h-b)/(a-b)
        const clip=(u,v)=>round(a<b?u+(v-u)*f:v+(u-v)*f)
        pts.push(clip(x,X)+','+clip(y,Y))
      }
      for(let i=0;i<pts.length;i++){
        const a=pts[i],b=pts[(i+1)%pts.length]
        if(a===b)continue
        const key=a+' '+b,rev=b+' '+a
        const pair=edges.get(rev)
        if(pair){if(--pair.count===0)edges.delete(rev)}
        else edges.set(key,{a,b,count:(edges.get(key)?.count||0)+1})
      }
    }
    for(let j=0;j<W;j++)for(let i=0;i<W;i++){
      const a=mesh[j][i],b=mesh[j][i+1],c=mesh[j+1][i],d=mesh[j+1][i+1]
      triangle([a,b,c]);triangle([d,c,b])
    }
    const next=new Map()
    for(const {a,b,count} of edges.values()){
      if(!next.has(a))next.set(a,[])
      for(let i=0;i<count;i++)next.get(a).push(b)
    }
    let d=''
    while(next.size){
      const first=next.keys().next().value
      let p=first
      d+='M'+p
      do{
        const list=next.get(p),q=list.pop()
        if(!list.length)next.delete(p)
        if(q!==first)d+=' '+q
        p=q
      }while(p!==first)
      d+='Z'
    }
    if(d)add(`<path d="${d}" fill="${c}" fill-rule="evenodd" stroke="#ffedc6" stroke-opacity=".23"/>`)
  }
  return {ramp,start:start*step,end:end*step}
}

function drawMap(map,guide,roads,samples){
  const {origin:[u,v],entry:[x,z]}=guide
  const X=x=>round((x-u)*S),Y=z=>round((z-v)*S),coord=q=>X(q.x)+','+Y(q.z)
  group(ox,oy)
  add('<g clip-path="url(#neatline)">')
  const {ramp,start,end}=terrain(map,guide)
  box(0,0,size,size,'url(#grid)')
  for(const [i,{route}] of roads.entries()){
    const d='M'+route.map(coord).join('L')
    line(d,ink,15,'opacity=".53"')
    line(d,colors[i],5,['','stroke-dasharray="14 8"','stroke-dasharray="3 8"'][i])
  }
  for(const b of map.blocks){
    const w=b.w*S,d=b.d*S,x=X(b.x),y=Y(b.z)
    if(x+w<0||y+d<0||x-w>size||y-d>size)continue
    const low=b.h<1.5,edge=b.type==='district'?'#f5dba9':'#a1bbbf'
    box(x-w,y-d,2*w,2*d,low?'url(#stripe)':ink,edge)
    if(!low){
      box(x-w+4,y-d+4,2*w-8,2*d-8,'#294047',edge)
      if(['spire','column','stack'].includes(b.district))dot(x,y,Math.min(w,d)*.35,edge)
    }
  }
  const pad=map.pads.find(p=>p.site===map.district.site)
  group(X(pad.x),Y(pad.z))
  dot(0,0,S*PAD_RADIUS,'none','#7af3ff',2)
  dot(0,0,18,'#062a32','#7af3ff',2)
  line('M-9 0L0-7 9 0M-9 8L0 1 9 8','#7af3ff',3)
  close()
  for(const [part,label,dx,dy] of guide.labels){
    const q=map.district.blocks.find(b=>b.part===part),x=X(q.x),y=Y(q.z)
    if(dx)line(`M${x} ${y}l${dx} ${dy}`,cream,1.5)
    mid(x+dx,y+dy+5,label,19,cream,600,'halo')
  }
  for(const [i,{route,name}] of roads.entries()){
    const q=route[guide.roads[i][1]],x=X(q.x),y=Y(q.z)
    box(x-23,y-16,46,32,ink,colors[i],4)
    mid(x,y+7,'0'+(i+1),19,colors[i],700)
  }
  for(const [i,{pair}] of samples.entries())for(const [j,q] of pair.entries()){
    const x=X(q.x),y=Y(q.z)
    assert.ok(Math.min(x,y,size-x,size-y)>20)
    dot(x,y,19,pins[i],ink,3)
    mid(x,y+6,'AB'[i]+(j+1),17,ink,800)
  }
  group(X(x),Y(z))
  dot(0,0,20,ink,'#fff',2)
  add('<path d="M0-14L11 11 0 6-11 11Z" fill="white"/>')
  mid(0,46,'入场',19,'#fff',600,'halo')
  close()
  group(map.index===3?60:0,0)
  mid(45,39,'北',20,cream,600,'halo')
  add('<path fill="#ffe8b2" d="M45 46L59 87 45 77 31 87Z"/><path fill="#a28b61" d="M45 46V77L31 87Z"/>')
  close()
  box(536,687,195,48,ink,'none',4)
  line('M548 712H718','#f8eed7',6)
  line('M633 712H718','#6b9198',6)
  for(let i=0;i<3;i++)word(548+i*85,704,['0','5','10 m'][i],14,cream,500,['start','middle','end'][i])
  close()
  box(0,0,size,size,'none','#87a5ac')
  for(const [x,y,dx,dy] of [[0,0,1,1],[size,0,-1,1],[size,size,-1,-1],[0,size,1,-1]])
    line(`M${x+dx*25} ${y}H${x}v${dy*25}`,gold,3)
  word(0,790,'地面',19,muted)
  word(62,790,start+' m',18)
  ramp.forEach((c,i)=>box(114+i*142/ramp.length,776,143/ramp.length,15,c))
  word(271,790,end+' m',18)
  box(383,773,20,20,ink,cream)
  word(414,790,'高掩体',19)
  box(507,773,20,20,'url(#stripe)',cream)
  word(538,790,'矮掩体',19)
  dot(649,783,13,'none','#7af3ff',2)
  word(675,790,'跃台',19)
  close()
}


// Insets use unmodified damage radii and lock points, north up. Crop them
// around the player instead of rescaling the less conspicuous second hit.
function inset(map,[x,z],{lead,link}){
  const px=12,scale=n=>round(n*px),X=q=>scale(q.x-x),Y=q=>scale(q.z-z)
  const path=h=>`M${X(h)} ${Y(h)}L${X(h.end)} ${Y(h.end)}`
  box(-84,-84,168,168,'#081923','#36515a',8)
  add('<g clip-path="url(#warning)">')
  for(const n of [-60,0,60])line(`M${n} -84V84M-84 ${n}H84`,'#1e3440')
  for(const h of [lead,...link]){
    const color=h===lead?'#ff756e':'#ffbf5d'
    if(h.shape==='lane'){
      const w=scale(2*h.r)
      line(path(h),color,w,'opacity=".33"')
      line(path(h),color,2,'stroke-dasharray="6 6"')
    }else{
      const inner=h.inner||0
      add(`<circle cx="${X(h)}" cy="${Y(h)}" r="${scale((h.r+inner)/2)}" fill="none" stroke="${color}" opacity=".28" stroke-width="${scale(h.r-inner)}"/>`)
      for(const r of [h.r,inner])if(r)dot(X(h),Y(h),scale(r),'none',color,1.8)
    }
  }
  close()
  // Verify each five-metre example clears both warnings on walkable ground.
  const [dx,dz]={gallery:[5,0],canal:[-5,0],high:[4,3],low:[5,0],inner:[-5,0],outer:[5,0]}[link[0].district]
  for(let i=0;i<=50;i++){
    const u=x+dx*i/50,v=z+dz*i/50
    assert.ok(free(u,v,RADIUS,map,ground(map,u,v)),link[0].district)
  }
  for(const h of [lead,...link])assert.ok(!inFormation(h,{x:x+dx,z:z+dz}))
  add(`<g transform="rotate(${round(Math.atan2(dz,dx)*180/Math.PI)})">`)
  dot(0,0,8,'white',ink,2)
  line('M10 0H60M48 -10L60 0 48 10',ink,8)
  line('M10 0H60M48 -10L60 0 48 10',colors[0],4)
  close()
}

function chapter(map,guide){
  const n=map.index,site=map.district.site,pad=map.pads.find(p=>p.site===site)
  const tint=districtColor(map),roads=guide.roads.map(([key])=>road(map,key))
  const samples=[0,1].map(i=>sample(map,guide,i))
  for(const a of samples[0].pair)for(const b of samples[1].pair)
    assert.ok(dist(a,b)*S>42,"Overlapping spawn labels in "+map.name)
  group(0,126+(n-1)*982)
  box(28,0,1444,961,`url(#chapter${n})`,'#284148',12)
  group(86,51)
  dot(0,0,32,ink,tint,1.5)
  line([
    'M-20 -1Q-10 -10 0 -1T20 -1M-20 9Q-10 0 0 9T20 9M-8 -12A9 9 0 0 1 9 -10',
    'M0 20C-20 18 -21 2 -13 -8L-8 1Q1 -11 -4 -23Q11 -16 11 -3L16 -9Q24 12 0 20ZM0 20Q-8 12 2 2Q9 13 0 20',
    'M0 -24L6 -6 22 0 6 6 0 24-6 6-22 0-6 -6ZM-14 -14L-9 -9M9 9L14 14M14 -14L9 -9M-9 9L-14 14'
  ][n-1],tint,2.4)
  close()
  word(141,67,map.points[site].name,44,cream,800,'start','serif')
  word(347,64,`0${n}   /   ${map.name}`,24,tint,600)
  word(1445,64,guide.motto,28,cream,600,'end','serif')
  drawMap(map,guide,roads,samples)
  group(838,0)
  word(0,122,'三路走法',25,cream,700)
  word(604,122,'平面路程   /   最高地面',18,muted,500,'end')
  for(const [i,{name,length,peak}] of roads.entries()){
    const y=171+i*84
    line(`M0 ${y-33}H604`,'#42575d')
    box(0,y-20,42,27,ink,colors[i],4)
    mid(21,y,'0'+(i+1),17,colors[i],700)
    word(58,y,name,24,colors[i],700)
    word(604,y,`${length} m   /   ${peak} m`,20,cream,500,'end')
    word(0,y+32,guide.roads[i][2],21,muted)
  }
  word(0,436,'两种开局',25,cream,700)
  for(const [i,s] of ['首攻','接招','闪避'].entries()){
    const x=337+i*96,c=['#ff756e','#ffbf5d',colors[0]][i]
    line(`M${x} 428h19`,c,5)
    word(x+28,435,s,18,muted)
  }
  for(const [i,sample] of samples.entries()){
    group(0,454+i*205)
    const {pair,first,second,title,lag}=sample,c=pins[i]
    box(0,0,608,188,'#0b202a','#324957',8)
    word(18,37,title,26,c,700)
    word(399,36,'接招  +'+lag+' 秒',18,c,500,'end')
    for(const [j,q] of pair.entries()){
      const x=34+j*183
      dot(x,72,17,c)
      mid(x,78,'AB'[i]+(j+1),16,ink,800)
      word(x+29,79,enemyRoles[q.role].name,21,cream,600)
    }
    word(18,124,first,20,muted)
    word(18,159,second,20,cream,600)
    group(514,94)
    inset(map,guide.entry,sample)
    close();close()
  }
  word(0,891,'踏上风跃台后跳跃，可飞往'+map.points[pad.to].name+'。',20,'#7af3ff')
  close()
  line('M52 909H1448','#36505c')
  word(52,943,'站位示例  /  A、B 为同一入口的两次单人开场。敌人会随队伍位置、视野和占位调整。',18,muted)
  word(1446,943,'小图以入场点为中心，绿箭头长 5 米。',18,muted,500,'end')
  close()
}

add(`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title desc" viewBox="0 0 1500 3072" style="width:100%;height:auto;display:block">
<title id="title">三境战术图 · 白鹭浅滩、烈火工坊、星陨祭坛</title>
<desc id="desc">上北下南。每张图标出三条可通行路线与两组敌人站位，旁边按战斗预警绘出合击范围和横移方向。亮色地面较高。</desc>
<defs>
<style>text{font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums}.serif{font-family:"Songti SC","STSong","Noto Serif CJK SC",serif}.halo{paint-order:stroke;stroke:#081923;stroke-width:6;stroke-linejoin:round}path{stroke-linejoin:round;stroke-linecap:round}</style>
<pattern id="grid" width="85" height="85" patternUnits="userSpaceOnUse"><path d="M0 85V0H85" stroke="#fff" opacity=".24" fill="none"/><path d="M0 5V0H5M80 0H85V5" stroke="#fff" opacity=".65" fill="none"/></pattern>
<pattern id="stripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="8" height="8" fill="#273d44"/><path d="M0 0V8" stroke="#e6bf8c" stroke-width="5"/></pattern>
<clipPath id="neatline"><rect width="${size}" height="${size}"/></clipPath>
<clipPath id="warning"><rect x="-84" y="-84" width="168" height="168" rx="8"/></clipPath>`)
for(const [i,g] of guides.entries())add(`<linearGradient id="chapter${i+1}" x2=".95" y2=".5"><stop stop-color="${mix(g.dark,g.light,.26)}"/><stop offset=".84" stop-color="#0d2029"/></linearGradient>`)
add('</defs>')
box(0,0,1500,3072,ink)
word(51,84,'三 境 战 术 图',55,cream,800,'start','serif')
line('M427 29V95','#52686a')
word(463,54,'白鹭浅滩    /    烈火工坊    /    星陨祭坛',25,gold,600)
word(463,91,'上北下南，每格 5 米。地面越亮越高，彩线标出可走路线。',21,muted)
word(1445,53,'AURIC   RIFT',21,gold,600,'end')
word(1445,90,'战区手册    02 — 04',20,muted,500,'end')
guides.forEach((g,i)=>chapter(maps[i+1],g))
add('</svg>')
const svg=page.join('\n')+'\n'
assert.ok(Buffer.byteLength(svg)<350000)
await writeFile(new URL('realms-map.svg',import.meta.url),svg)
