// Loaded only through the secondary panel bundle. Text and diagrams use
// local game definitions, never a player name, save file or network string.
import {guns} from '../shared/weapons.js'
import {guardians} from '../shared/guardians.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'
import {maps} from '../shared/maps.js'
import {factions} from '../shared/factions.js'
import {$} from './dom.js'

const lessons=[
  ['元素接力','蓝盾先于黄甲吸收伤害。短时间内改用另一种属性，或让队友接力：电弧＋灼焰过载破盾，灼焰＋寒蚀闪燃波及近处敌人，寒蚀＋电弧碎晶破甲。队友接连命中首领弱点也更容易破招。'],
  ['远射开战','首领警觉时，距离至少 32 米，首枪命中弱点可额外削减 4% 生命，并打断齐射。远处连续开火会暴露阵地，红圈出现后立即换位，等第二击落下再回来。'],
  ['猎钟与精英','金色光环代表精英。猎钟头目可能朝你的落脚点投火弹，移出红圈或起跳。拾取太阳核心，全队基础伤害增加 9.5%，持续到本局结束。'],
  ['白线与换招','白线标出首领在 70% 和 34% 生命时的换招时机。集中火力可越过阶段，直接击杀。持续站定开火会引来反击，看到脚下红圈就换位。'],
  ['灵链协攻','紫链让首领抵抗打断。你仍能直接击杀首领。守卫点名时，任何队员射中该守卫弱点就能取消这次追击。击杀所有连线守卫，解除灵链。'],
  ['躲开紫纹','亮起的紫纹会固定在原地。赤獠的直线横闪躲开，蜃后的环带留在内圈或退到环外。熔锋的圆圈可以跳过或移出，赫曜的直线预判走向，看到后立即变向。'],
  ['焚轮','焚轮会扫过桥面和桥下，看到起跳提示再跳，落地后留意第二次扫击。火刃转动时，集中射击熔锋的面甲可以打断焚轮。'],
  ['蚀日裁决','蚀日裁决蓄力时，集中射击胸核可为全队打断。也可前往小地图标出的青色方框，躲在石柱后，直到「已遮蔽」倒计时结束。'],
  ['追日镜','赫曜残血时会召来追日镜。紫带追踪，转红后横移，第二次会预判走位。射中镜心三发，或用星轨命中一次，即可解除这面镜子的剩余攻击。队友也能帮忙。'],
]

// A schematic, not spawn coordinates. The marks need enough separation
// for four independent touch targets on a small landscape phone.
const tactics={
  sapper:[18,56,'破土突袭','从沙圈外侧转身，等它破土后再拉开。'],
  banner:[35,21,'挥旗合击','别退进两敌之间。第一刀落下后，留意侧后方。'],
  kestrel:[72,21,'扇形弩阵','靠石柱侧边输出，留出退进掩体的空间。'],
  jackal:[81,56,'直线奔袭','让它冲向空地，别把后背贴在墙上。'],
  conch:[34,21,'潮罩护卫','想保留远射位置就瞄螺，想打近战就进罩。'],
  angler:[18,56,'水索牵引','被拉走就横闪出伏击圈，别沿水索后退。'],
  crab:[81,56,'双钳横剪','留一条前后通道，别沿着钳刃横跑。'],
  jelly:[72,21,'环带封锁','被环带包住时先稳住，别急着往外冲。'],
  smith:[18,56,'落锤地火','与队友错开站位，让地火只逼退一人。'],
  bellows:[34,21,'风道引燃','第一团火炸开后继续横移，避开前方第二团。'],
  kiln:[72,21,'余火溅射','带开圆心，继续退过外圈，或爆炸后回到圆心。'],
  wheelhound:[81,56,'热轨切割','往没有地火的一侧闪，等热轨烧尽再回头。'],
  oracle:[34,21,'预判点名','被点名就拉开队形，别把落点带回队友脚下。'],
  prismid:[72,21,'借位折光','第二束会预判走位。先避过直射，再反向横移。'],
  dial:[18,56,'旧位回响','第二圈比第一圈大，再往外多走两步。'],
  warden:[81,56,'截路剑气','横移诱出剑痕，再往没被回响覆盖的一侧闪。']
}

// Original monochrome seals, designed to read at 24 px.
const seals={
  sapper:'M7 11 2 4v12l9 7 3-7zM33 11l5-7v12l-9 7-3-7zM14 12l6-5 6 5-2 11-4 6-4-6zM6 25l13 8 15-8-4 8-11 5-9-5z',
  banner:'M7 4h4v32H7zM14 6l10 2 13-3-7 10 7 7-13 3-10-3zM17 11l4 8 7-6-6 2z',
  kestrel:'M1 7l15 6 4 10 4-10 15-6-5 10-9 4 9 1-6 5-5-1-3 12-3-12-5 1-6-5 9-1-9-4zM17 10l3-6 3 6-3 7z',
  jackal:'M4 2l11 9 5-3 5 3 11-9-3 17-7 12-6 6-6-6-7-12zM9 16l6 7 3-2zM31 16l-6 7-3-2zM16 28l4 4 4-4z',
  conch:'M5 16 13 5l17 1 8 13-7 14-14 3L2 26l2-5 11 5 12 1 4-9-6-7-10 1-3 7 9 4 4-6-6 1-3-2 7-2 5 5-3 6-11-1z',
  angler:'M4 24q13-22 28-5l6-6v19l-7-6Q20 38 4 28l11-4zM21 19l-3 3 3 3 3-3zM23 12Q21 0 10 5L8 9l4 1q3-6 8 3zM6 9l4 4-4 4-4-4z',
  crab:'M4 4l6 8 3-7 4 11-6 6-8-5zM36 4l-6 8-3-7-4 11 6 6 8-5zM5 35l4-10 11-6 11 6 4 10-7-6-8 6-8-6zM15 25l5 4 5-4z',
  jelly:'M2 21Q3 4 20 3q17 1 18 18l-8-2-10 3-10-3zM13 14l7-4 7 4-7-8zM9 22h5l-4 9 3 5-7-4zM18 24h4l-2 14-3-5zM27 22h5l3 9-8 5 3-6z',
  smith:'M14 3h12l7 7-7 7H14l-7-7zM18 18h4v5h-4zM2 22l15 3h6l15-3-5 8-9 1 3 6H13l3-6-9-1z',
  bellows:'M2 6l13 5 4 10-4 13-9-4 6-9-9-4zM38 6l-13 5-4 10 4 13 9-4-6-9 9-4zM17 9l3-6 3 6-3 7zM18 30l2-5 2 5-2 8z',
  kiln:'M14 3h12l-1 13 9-6 4 18-18 10L2 28l4-18 9 6zM20 18l-8 10 8 5 8-5-6-7-1 5-4 2z',
  wheelhound:'M20 2l3 6 10-4-1 10 7 4-6 6 2 10-11-2-4 7-5-7-11 2 3-10-6-6 7-4-1-10 10 4zM20 11a9 9 0 1 0 .1 0zM20 15l5 5-5 5-5-5z',
  oracle:'M1 20Q20-5 39 20 20 45 1 20zM8 20q12 16 24 0-12-16-24 0zM20 12l6 8-6 8-6-8zM16 6l4-5 4 5zM16 34l4 5 4-5z',
  prismid:'M20 1l15 27-15-6-15 6zM20 10l-5 10 5-2 5 2zM19 25l-1 13-7-9zM21 25l8 4-7 9z',
  dial:'M20 3a17 17 0 1 0 .1 0zM20 7a13 13 0 1 0 .1 0zM20 8l2 10 10 2-10 2-2 10-2-10-10-2 10-2z',
  warden:'M20 1l5 7-3 17 13-8-3 9-10 3v8h-4v-8L8 26l-3-9 13 8-3-17zM19 8l1 11 1-11z'
}
const seal=id=>'<svg class="fm-seal" aria-hidden="true" viewBox="0 0 40 40"><path fill="currentColor" fill-rule="evenodd" d="'+seals[id]+'"/></svg>'
const colors=['#ffca7d','#77f7de','#ff9774','#c7a4ff']
const accent=role=>'--unit:#'+enemyRoles[role].color.toString(16).padStart(6,'0')
const tabs=['军团图鉴','武器','守卫','精英词缀','区域首领']

const pages=[
  null,
  ()=>facts([lessons[0]])+cards(guns.map(w=>[w.name+' · '+({shock:'电弧',ember:'灼焰',frost:'寒蚀'})[w.element],w.type+' / '+w.alt.name])),
  ()=>cards(Object.values(enemyRoles).map(m=>[m.name,m.summary])),
  ()=>facts([lessons[2]])+cards(Object.values(enemyAffixes).map(m=>[m.name,m.description])),
  ()=>cards(guardians.map(b=>[b.name,b.lesson]))+facts([lessons[1],...lessons.slice(3)])
]
const facts=rows=>rows.map(([a,b])=>'<details><summary>'+a+'</summary><p>'+b+'</p></details>').join('')
const cards=rows=>'<div class="fm-cards">'+rows.map(([a,b])=>'<article><b>'+a+'</b><p>'+b+'</p></article>').join('')+'</div>'

const field='<svg aria-hidden="true" class="fm-plan" viewBox="0 0 100 100" preserveAspectRatio="none">'+
  '<path d="M0 82H100M50 0V100M0 58Q50 8 100 58M0 25Q50-13 100 25M24 82Q50 40 76 82" />'+
  '<path stroke-width="2" opacity=".6" d="M4 31l9-8 7 1M90 32l7 8M32 67l-5 6M61 63l5 8"/>'+
  '<g class="fm-attack"></g><path class="fm-player" d="M50 77l4 11-4-3-4 3z"/></svg>'

// Attack sketches are deliberately not to scale. The distinct broken
// stroke marks a follow-up, never a player's suggested escape route.
const disc=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
const lane=(x,y,a=50,b=82)=>'<path d="M'+x+' '+y+'L'+a+' '+b+'"/>'
const follow=body=>'<g class="fm-later">'+body+'</g>'
function sketch(id){
  if(!tactics[id])return ''
  const [x,y]=tactics[id],strike=lane(x,y)
  switch(id){
    case 'sapper':return strike+disc(50,82,10)
    case 'banner':return strike+follow(lane(81,56))
    case 'kestrel':return strike+lane(x,y,36,76)+lane(x,y,65,86)
    case 'conch':return disc(x,y,21)
    case 'angler':return strike+follow(disc(41,75,8))
    case 'crab':return lane(41,69,59,95)+follow(lane(32,76,50,102))
    case 'jelly':return disc(50,82,15)+disc(50,82,6)
    case 'smith':return disc(34,69,6)+follow(disc(42,76,6)+disc(50,82,6))
    case 'bellows':return strike+follow(disc(50,82,8)+disc(44,92,8))
    case 'kiln':return disc(50,82,7)+follow(disc(50,82,15))
    case 'wheelhound':return strike+follow(lane(x-3,y-3,47,79)+lane(x+3,y+3,53,85))
    case 'oracle':return disc(61,81,10)
    case 'prismid':return strike+follow(lane(18,56,61,81))
    case 'dial':return disc(50,82,9)+follow(disc(50,82,13))
    case 'warden':return lane(x,y,41,82)
    default:return strike
  }
}

function positions(f){
  return '<div class="fm-map" role="group" aria-label="主力阵形示意">'+field+
    f.roles.map(id=>{
      const [x,y]=tactics[id]
      return '<button data-unit="'+id+'" style="left:'+x+'%;top:'+y+'%;'+accent(id)+'">'+seal(id)+
        '<span>'+enemyRoles[id].name+'</span></button>'
    }).join('')+'<span class="fm-you">你</span><small>阵形示意</small><small class="fm-key">虚线 · 后续</small></div>'
}

function formation(index){
  const f=factions[index]
  return '<div class="fm-zones" role="group" aria-label="选择区域">'+
    factions.map((r,i)=>'<button data-zone="'+i+'" style="--area:'+colors[i]+'" aria-pressed="'+(i===index)+'">'+
      '<i>0'+(i+1)+'</i><span>'+maps[i].name+'<small>'+r.name+'</small></span></button>').join('')+
    '</div><div class="fm-spread" style="--area:'+colors[index]+'">'+positions(f)+
    '<section class="fm-notes"><div class="fm-profile" aria-live="polite"></div>'+
    '<article class="fm-combo"><b>主力联动 · '+f.combo+'</b><p>'+f.tip+'</p>'+
    '<small>'+enemyRoles[f.roles[1]].name+'发起 · 击晕一方或隔断两敌视线可破招。</small></article>'+
    '<div class="fm-support" role="group" aria-label="查看随行守卫"><span>随行守卫</span>'+
      f.support.map(id=>'<button data-unit="'+id+'" style="'+accent(id)+'">'+enemyRoles[id].name+'</button>').join('')+
    '</div></section></div>'
}

function inspect(root,index,id){
  const f=factions[index],r=enemyRoles[id],n=f.roles.indexOf(id),t=tactics[id]
  const attack=root.querySelector('.fm-attack')
  attack.innerHTML=sketch(id)
  root.querySelector('.fm-key').hidden=!attack.querySelector('.fm-later')
  root.querySelectorAll('[data-unit]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.unit===id)))
  const profile=root.querySelector('.fm-profile')
  profile.style.cssText=accent(id)
  profile.innerHTML='<div class="fm-head">'+(t?seal(id):'')+'<div><small>'+
    (n===0?'原有主力':n>0?'新增主力':'随行守卫')+(t?' · '+t[2]:'')+'</small><h3>'+r.name+'</h3></div></div>'+
    '<p><b>拆招</b>'+r.summary+'</p>'+(t?'<p><b>站位</b>'+t[3]+'</p>':'')
}

export function codex(menu){
  const state=menu.g?.state
  let zone=factions[state?.zone]?state.zone:0
  let id=factions[zone].roles[1]
  menu.open('codex','战斗手册','<div class="fm"><div role="navigation" class="fm-nav" aria-label="手册章节">'+
    tabs.map((name,i)=>'<button data-chapter="'+i+'">'+name+'</button>').join('')+
    '<button id="codexGuide">操作指南</button></div><div class="fm-body"></div></div>','fieldBook')
  const root=document.querySelector('#panel .fm'),body=root.querySelector('.fm-body')
  function chapter(i){
    root.querySelectorAll('[data-chapter]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.chapter===i)))
    body.innerHTML=i?pages[i]():formation(zone)
    if(!i)inspect(root,zone,id)
  }
  chapter(0)
  $('codexGuide').onclick=()=>menu.guide()
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {chapter:page,zone:index,unit}=b.dataset
    if(page!==undefined)chapter(+page)
    if(index!==undefined){
      const focus=document.activeElement===b
      zone=+index;id=factions[zone].roles[1]
      chapter(0)
      if(focus)root.querySelector('[data-zone="'+index+'"]').focus({preventScroll:true})
    }
    if(unit){id=unit;inspect(root,zone,id)}
  }
  root.onkeydown=e=>{
    const b=e.target.closest('button')
    if(!b||b.id==='codexGuide'||e.altKey||e.metaKey||e.ctrlKey)return
    const buttons=[...b.parentElement.querySelectorAll('button:not(#codexGuide)')]
    const step=({ArrowLeft:-1,ArrowRight:1})[e.key]
    const i=e.key==='Home'?0:e.key==='End'?buttons.length-1:
      step?(buttons.indexOf(b)+step+buttons.length)%buttons.length:null
    if(i===null)return
    e.preventDefault()
    buttons[i].focus()
    buttons[i].click()
  }
}
