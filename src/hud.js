import {heroes,moves,cap,lifeMax,shieldMax,dist,rescueTarget,guns,boons,runes,engraved,padAt} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {visibleBell,sideRoute,huntCore} from '../shared/bells.js'
import {onBridge} from '../shared/terrain.js'
import {exposed} from '../shared/lance.js'
import {guardians,callouts} from '../shared/guardians.js'
import {icon,skillIcon} from './icons.js'
import {touch} from './controls.js'
import {approaching,ringCue} from './dodge.js'
import {channeling,covered,secondsLeft} from '../shared/eclipse.js'
import {forging} from '../shared/wheel.js'
import {burnsFeet} from '../shared/feather.js'
import {inCut,cutLeft} from '../shared/prism.js'
import {noticeTime,passRoad,firstShotRange} from '../shared/pass.js'
export const $=id=>document.getElementById(id)
export const show=(id,yes=true)=>$(id).hidden=!yes
export const html=(id,v)=>{const el=$(id);if(el._last!==v){el.innerHTML=v;el._last=v}}
export const txt=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
export const click=(id,fn)=>{if($(id))$(id).onclick=fn}
export const esc=s=>String(s).replace(/[&<>"']/g,'')
export const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
export const summary=p=>[...(p?.mods||[]).map((m,i)=>m?boons[i].name+(m>1?' ×'+m:''):''),
  ...runes.map((r,i)=>p&&engraved(p,i)?guns[i>>1].name+'·'+r.name:'')].filter(Boolean).join('　')||'尚未获得祝福'
export function announce(label,detail,life=1800){
  clearTimeout(announce.timer)
  $('announce').innerHTML=label+'<small>'+detail+'</small>';show('announce')
  announce.timer=setTimeout(()=>show('announce',false),life)
}
export function toast(message,life=2500){
  clearTimeout(toast.timer);txt('toast',message);show('toast')
  toast.timer=setTimeout(()=>show('toast',false),life)
}
export function hud(g,p){
  const s=g.state,m=maps[s.zone],stats=g.opts.stats
  const boss=s.mobs.find(e=>e.kind==='titan'&&e.hp&&!e.post)
  const lookout=s.mobs.find(e=>e.post===4&&e.hp),road=passRoad(m,p)
  const lenses=s.hazards.filter(a=>a.type==='prism'&&a.facets)
  const ownLens=lenses.find(q=>q.to===p.id)
  const cuts=lenses.filter(q=>q.locked&&inCut(q,p,m))
  const cut=cuts[0]
  const sun=channeling(boss),safe=sun&&covered(m,boss,p)
  const remain=Math.max(0,s.total-s.fallen)
  const upper=onBridge(m,p.x,p.z,p.y,.37),route=sideRoute(m,p)
  const place=p.flight?'风跃中':upper?m.bridge.street:road?.name||route?.name
  txt('location',('0'+(s.act+1))+'　'+m.name+(place?' · '+place:''))
  const walking=s.travel?.length
  const leader=s.hunt&&s.mobs.find(e=>e.id===s.hunt.leader&&e.hp)
  const core=huntCore(s)
  const goal=lookout?'接近'+m.points[4].name+'　'+Math.round(dist(p,lookout))+' m':
    walking&&leader?'猎钟 · 讨伐'+(leader.kind==='ray'?'精英逐光鳐':'精英刃卫'):
    walking&&core?'太阳核心 · '+Math.round(dist(p,core))+' 米　'+Math.ceil(core.life)+' 秒':
    walking?s.travel.length>1?'任选一路，依次清剿':'前往'+m.points[s.travel[0]].name:
    s.site===4?'击败区域首领':m.points[s.site].name+'　剩余 '+remain
  txt('objective',goal+'　·　'+clock(s.time))
  txt('reviveCount','复起 × '+s.revives+(s.hard?'　·　炽日':''))
  document.querySelector('[data-key=mark]').hidden=s.solo
  const gap=g.arrivals?.peak
  const network=g.ping+' ms'+(gap?'　最大间隔 '+gap+' ms':'')
  txt('ping',stats?(g.view.post.fps+' FPS　'+network+'　'+g.view.renderer.domElement.width+' × '+g.view.renderer.domElement.height):'')
  show('boss',!!boss)
  if(boss){
    const title=guardians[s.zone]
    $('boss').querySelector('b').textContent=title.name
    $('boss').classList.toggle('warded',!!boss.ward)
    $('boss').querySelector('i').style.transform='scaleX('+boss.hp/boss.max+')'
    $('boss').querySelector('span').textContent=sun?'蚀日裁决　射击胸核破招 '+Math.floor(100*(boss.disruption||0))+'%':
      forging(boss)&&boss.phase==='strike'?'焚轮　射击面甲破招 '+Math.floor(100*(boss.disruption||0))+'%':
      lenses.length?'追日镜 × '+lenses.length+'　击碎镜心或闪出红带':
      boss.phase==='wind'?(boss.steadfast||boss.ward?'霸体 · ':'')+moves[boss.action].name+'　'+
        (boss.landing?'落点已锁定':boss.action==='seek'&&boss.aspect===1?'优先击落金弹':callouts[boss.action]):
      boss.ward?'优先击败灵链守卫 × '+boss.ward:boss.phase==='stun'?'防御瓦解':(boss.hp/boss.max<.34?'狂暴　':'')+'弱点 · '+title.spot
  }
  const team=s.players.filter(q=>q.id!==p.id)
  html('team',team.map(q=>'<div style="--c:'+heroes[q.hero].color+'"><i class="portrait h'+q.hero+'"></i><span>'+esc(q.name)+'<b>'+(!q.online?'离线':q.hp?'':s.revives&&q.down?'倒地 '+Math.ceil(q.down)+'s':'等待救援')+'</b><em><i style="width:'+(q.hp/lifeMax(q)*100)+'%"></i></em></span></div>').join(''))
  $('vitals').firstElementChild.className='portrait h'+p.hero
  txt('life',Math.ceil(p.hp)+' / '+lifeMax(p))
  html('armor',icon('shield')+Math.ceil(p.sh))
  $('vitals').querySelector('.red i').style.transform='scaleX('+p.hp/lifeMax(p)+')'
  $('vitals').querySelector('.blue i').style.transform='scaleX('+p.sh/shieldMax(p)+')'
  const w=guns[p.gun]
  const key=touch?'':(p.gun+1)+'　'
  const perks=runes.filter((r,i)=>p.gun===(i>>1)&&engraved(p,i)).map(r=>r.name).join(' · ')
  html('gun',(perks?'<small>'+perks+'</small>':'')+'<div class="'+(p.ammo[p.gun]/cap(p)<.24?'low':'')+'"><strong>'+p.ammo[p.gun]+'</strong> / '+cap(p)+'</div><span>'+key+w.name+'　'+(p.rank?'+'+p.rank+'　':'')+w.type+'</span>')
  const ally=rescueTarget(p,team,m),pad=padAt(p,m),bell=visibleBell(m,s,p)
  const prompt=!p.hp?(s.players.some(q=>q.online&&q.hp)?'等待救援　'+(p.revive?Math.round(p.revive*100)+'%':s.revives?Math.ceil(p.down)+' 秒后复起':'需要队友靠近救起'):'正在复起'):
    ally?'长按 '+(touch?'救援':'E')+' 救起 '+ally.name+'　'+Math.round(ally.revive*100)+'%':
    !touch&&!g.controls.locked&&!g.controls.failed?'点击画面捕获鼠标':
    pad?'风跃台　'+(touch?'点按跳跃':'按空格')+'飞往'+m.points[pad.to].name:
    p.reload?'换弹　'+Math.max(.1,p.reload).toFixed(1)+'s':
    p.flight?'飞往'+m.points[p.flight].name+'　可瞄准射击、冲刺闪避':
    lookout&&dist(p,lookout)>firstShotRange?(p.ads?'':road?.high?'先射'+guardians[s.zone].spot+'　打断首领齐射':
      road?(s.drops.some(d=>d.pass)?'靠近青色风泉　全队补给':'沿低路接近首领'):
      '金旗高路可远射　青旗低路有补给　中路直达'):
    bell?'射击钟心　挑战'+(bell.high?'远程精英':'近战精英')+'，夺取太阳核心':
    walking&&leader?'击败猎钟精英，拾取太阳核心':
    walking&&core?'靠近金色核心　全队基础伤害 +9.5%':
    walking&&route?.high&&s.mobs.some(e=>e.post===route.site)?p.ads?'':'俯瞰'+m.points[route.site].name+'　命中哨兵可远程开战':
    walking&&s.travel.length===1&&m.pads.some(q=>q.to===s.travel[0]&&dist(p,q)<23)?'踏上青色风跃台，跳跃飞往对岸':
    walking?(touch?'沿光柱前进　按住小地图查看全图':'沿光柱前进　按住 Tab 查看全图　Shift 冲刺'):
    !touch&&g.controls.failed&&s.time<9?'按住右键拖动瞄准 · 左键射击 · L 重试捕获':
    s.time<7&&!touch?'WASD 移动　空格 跳跃　Shift 冲刺　F 技能　1–3 切枪　Esc 菜单':
    s.time<11&&!touch?'瞄准发光弱点　打断蓄力攻击':
    s.time<16&&!touch&&!s.solo?'Q 或鼠标中键　标记敌人和位置':''
  txt('hint',prompt)
  for(const [name,key,ico] of [['dash','SHIFT','dash'],['skill','F',skillIcon[p.hero]]]){
    const cd=p[name],el=touch?document.querySelector('[data-key='+name+']'):$(name)
    const l=cd?Math.max(.1,cd).toFixed(1):ico
    if(l!==el.dataset.rendered){
      el.innerHTML=(cd?'<b>'+l+'</b>':icon(ico))+(touch?'':'<small>'+key+'</small>')
      el.classList.toggle('spent',!!cd)
      el.dataset.rendered=l
    }
  }
  document.querySelector('[data-key=use]').hidden=!ally
  const cue=ringCue(s,p,g.ping,g.pending?.at(-1))
  const echo=s.hazards.some(a=>a.type==='echo')
  const brand=s.hazards.find(a=>a.type==='brand'&&a.owner!==p.id&&dist(p,a)<a.r&&Math.abs(p.y-a.y)<4.4)
  const danger=s.hazards.find(a=>a.type==='storm'&&dist(p,a)<a.r+.14&&Math.abs(p.y-a.y)<4.5)
  const ember=s.hazards.find(a=>a.type==='feather'&&burnsFeet(a,p,m))
  const track=s.shots.some(a=>a.seek===p.id&&dist(a,p)<15&&approaching(a,p))
  const gold=s.shots.find(a=>a.seek===p.id&&a.cutoff&&dist(a,p)<20&&approaching(a,p))
  const pinned=boss?.landing&&(dist(p,boss.landing)<moves.leap.r+.28||boss.victim===p.id&&boss.phase==='wind')
  const lane=s.hazards.some(a=>{
    if(a.type!=='line')return false
    const x=p.x-a.x,z=p.z-a.z,s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    return Math.abs(x*c+z*s)<a.r+.16&&x*s-z*c>=0&&x*s-z*c<a.len
  })
  const attack=s.mobs.find(e=>e.victim===p.id&&e.phase==='wind'&&e.hp&&e.kind!=='titan')
  const sniper=s.mobs.find(e=>e.hp&&e.beam&&e.beam.locked&&exposed(p,e.beam))
  const action=cue&&(cue.stage==='jump'||cue.stage==='dash')
  const alert=$('alert')
  const remainSun=sun?Math.max(0,secondsLeft(s,boss)-(g.ping||0)/1000):0
  const sight=lookout?.exposed&&lookout.watch>0&&lookout.victim
  const warning=sight&&Math.max(0,(1-lookout.watch)*noticeTime(s.hard)-(g.ping||0)/1000).toFixed(1)
  if(action&&!alert.classList.contains('react'))g.audio?.action('vault')
  alert.classList.toggle('react',!!action||!!cut||!!sight||!!danger?.reply)
  const concealed=lookout?.watch>0&&!lookout.exposed
  alert.classList.toggle('shelter',(!!safe||concealed)&&!action&&!cut&&p.hp>0&&!brand&&!danger&&!lane&&!sniper&&!ember)
  txt('alert',!p.hp?'':action?cue.stage==='dash'?(touch?'立即冲刺':'Shift　立即冲刺'):(touch?'现在起跳':'空格　现在起跳'):
    cut?(cuts.length>1?'交叉光带　':'闪出红带　')+Math.max(0,cutLeft(cut)-(g.ping||0)/1000).toFixed(1)+' s':
    sight?(sight===p.id?'首领警觉':'队友暴露')+'　'+warning+' s':concealed?'已脱离视线':
    sniper?'狙线锁定　横移！':pinned?'扑击锁定　变向或侧闪':brand?'远离队友　'+brand.life.toFixed(1)+' s':
    danger?.reply?(danger.reply===1?'阵地暴露　移出红圈':'余震　离开红圈')+'　'+Math.max(0,danger.life-(g.ping||0)/1000).toFixed(1)+' s':
    lane?'离开光带':danger?'天坠　撤离':
    cue?.feather?'掠火　离开红圈　'+cue.t.toFixed(1)+' s':ember?'掠火　保持移动':
    gold?(gold.spent?'金弹锁定　立即变向':'优先击落金弹'):
    sun?(safe?'已遮蔽　':'躲到柱后　')+remainSun.toFixed(1)+' s':track?'击落追踪弹':
    ownLens&&!ownLens.locked?(ownLens.cut===1?'预判追踪　准备变向':s.solo?'追日镜　瞄准镜心':'击碎镜心　可替队友解围'):
    cue?(cue.wheel?'火刃将至　':'震波将至　')+cue.t.toFixed(1)+' s':
    attack?.action==='strafe'?'掠火　射击额晶打断':
    attack?.action==='lance'?(attack.beam?.locked?'':'发现狙线　击破光瞳'):
    echo?'下一道震波即将袭来':attack&&attack.action!=='shot'?moves[attack.action].name+'　侧闪':'')
  g.view.ui.warning=alert.textContent
}
