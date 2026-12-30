import {starObjective} from './star-objective.js'
import {branch} from '../shared/forks.js'
import {sightData} from './field-sights.js'
import {forkedHive,hiveCue} from './hive-cues.js'
import {districtPlace,tacticName} from '../shared/district-guide.js'
import {assistLabel,formationRole,threat,warning as formationWarning,relayCue,relayWarning} from './formation-cues.js'
import {objective} from './chronicle.js'
import {heroes,school,moves,cap,lifeMax,shieldMax,dist,rescueTarget,guns,boons,runes,engraved,padAt,line,point,EYE} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {visibleBell,sideRoute,huntCore} from '../shared/bells.js'
import {onBridge} from '../shared/terrain.js'
import {exposed} from '../shared/lance.js'
import {guardians,callouts} from '../shared/guardians.js'
import {icon,skillIcon,boonIcons} from './icons.js'
import {touch} from './controls.js'
import {approaching,ringCue} from './dodge.js'
import {channeling,covered,secondsLeft} from '../shared/eclipse.js'
import {forging} from '../shared/wheel.js'
import {burnsFeet} from '../shared/feather.js'
import {inCut,cutLeft} from '../shared/prism.js'
import {noticeTime,passRoad,firstShotRange} from '../shared/pass.js'
import {activeAwakening,awakeningRank,tiers} from '../shared/buildcraft.js'
import {equippedGun} from '../shared/weapons.js'
import {gearAltAmmo,gearItem,rarities} from '../shared/loot.js'
import {pairCue} from './resonance-cue.js'
import {campGuide} from './camp-guide.js'
import {wallContact} from '../shared/rules.js'
import {disciplines,ultimateLevel} from '../shared/disciplines.js'
import {expeditionMarkers,expeditionPrompt,expeditionTuning,nearbyExpedition} from '../shared/expedition.js'
import {enemyRoles} from '../shared/enemy-roles.js'
export * from './dom.js'
import {$,txt,show,html,clock,esc,summary} from './dom.js'
const counter={burrow:'潜沙破土　跳起或离开沙圈',tide:'潮汐护罩　进圈射击或打掉潮音螺',anvil:'震砧三连　横移避开落点',omen:'蚀相预判　折返或躲到掩体后'}
// Update the caption in place so an active pointer stays captured when a
// second host becomes available. Restore the stock icon on weapon changes.
function hiveButton(cue){
  const button=document.querySelector('[data-key=alt]')
  const caption=cue?.action
  if(button.dataset.hiveAction===caption&&(!cue||button.dataset.hiveReady===String(cue.ready)))return
  if(cue){
    button.dataset.hiveAction=caption
    button.dataset.hiveReady=String(cue.ready)
    button.innerHTML='<b>'+caption+'</b>'
  }else{
    delete button.dataset.hiveAction
    delete button.dataset.hiveReady
    button.innerHTML=icon(button.dataset.ico)
  }
  button.setAttribute('aria-label',cue?'副射 · '+caption:'副射')
  button.classList.toggle('spent',!!cue&&!cue.ready)
}
let compass
function showCamp(cue){
  const nav=$('campNav')
  $('play').classList.toggle('camping',!!cue)
  nav.hidden=!cue||!cue.near&&!cue.claimed
  if(compass)compass.hidden=!cue?.route
  if(!cue)return
  for(const kind of ['blessing','peddler','smithy'])nav.querySelector('[data-camp='+kind+']').hidden=!cue.near
  if(!cue.route)return
  if(!compass){
    compass=document.createElement('div')
    compass.id='campGuide'
    compass.innerHTML='<i aria-hidden="true"><svg viewBox="0 0 32 32"><path fill="#ffe3a1" d="M16 2 26 26 16 21 6 26Z"/><path fill="#df9650" d="M16 2 16 21 26 26Z"/></svg></i><b id="campLabel"></b><span id="campBearing"></span>'
  }
  const parent=cue.claimed?nav:$('hud')
  if(compass.parentNode!==parent)parent.append(compass)
  const {direction,turn,meters}=cue.route
  compass.style.setProperty('--turn',turn+'deg')
  txt('campLabel',(cue.claimed?'营地':'前往营地')+' · '+meters+' 米')
  txt('campBearing',direction)
}
function showInteraction(cue,button,station){
  show('starGoal',!!cue?.show)
  if(cue?.show){
    txt('starLabel',cue.step+'/3 '+cue.label)
    txt('starTask',cue.task)
    txt('starClock',cue.timer)
    $('starGoal').classList.toggle('urgent',cue.urgent)
  }
  if(!touch||button.dataset.star===cue?.button&&button.dataset.station===station)return
  delete button.dataset.station
  if(station){
    delete button.dataset.star
    button.textContent=button.dataset.station=station
    button.setAttribute('aria-label',station)
  }else if(cue?.button){
    button.dataset.star=cue.button
    button.textContent=cue.button
    button.setAttribute('aria-label',cue.prompt)
  }else{
    delete button.dataset.star
    button.innerHTML=icon(button.dataset.ico)
    button.setAttribute('aria-label','交互 / 救援')
  }
}
export function hud(g,p){
  const s=g.state,m=maps[s.zone],stats=g.opts.stats
  const boss=s.mobs.find(e=>e.kind==='titan'&&e.hp&&!e.post)
  const relay=relayCue(s,p,m),h=relay?.h
  const lookout=s.mobs.find(e=>e.post===4&&e.hp),road=passRoad(m,p)
  const lenses=s.hazards.filter(a=>a.type==='prism'&&a.facets)
  const ownLens=lenses.find(q=>q.to===p.id)
  const cuts=lenses.filter(q=>q.locked&&inCut(q,p,m))
  const cut=cuts[0]
  const sun=channeling(boss),safe=sun&&covered(m,boss,p)
  const remain=Math.max(0,s.total-s.fallen)
  const upper=onBridge(m,p.x,p.z,p.y,.37),route=sideRoute(m,p)
  const place=p.flight?'风跃中':upper?m.bridge.street:districtPlace(m,p)||road?.name||route?.name
  txt('location',('0'+(s.act+1))+'　'+m.name+(place?' · '+place:''))
  const walking=s.travel?.length
  const leader=s.hunt&&s.mobs.find(e=>e.id===s.hunt.leader&&e.hp)
  const core=huntCore(s)
  const tactic=tacticName(s.zone,s.tempo?.district||s.tempo?.market)
  const site=tactic||m.points[s.site]?.name
  const goal=lookout?'接近'+m.points[4].name+'　'+Math.round(dist(p,lookout))+' 米':
    walking&&leader?'猎钟 · 击败'+(leader.kind==='ray'?'精英逐光鳐':'精英刃卫'):
    walking&&core?'拾取太阳核心　'+Math.round(dist(p,core))+' 米　'+Math.ceil(core.life)+' 秒':
    walking?s.travel.length>1?'清除两处据点的敌人，顺序任选':'前往'+m.points[s.travel[0]].name:
    s.lootLeft?'拾取战利品　'+s.lootLeft+' 秒后结算':s.site===4?'击败区域首领':site+'　剩余 '+remain+' 个敌人'
  const camp=campGuide(s,p,m,touch)
  showCamp(camp)
  txt('objective',camp?camp.objective:goal+'　·　'+clock(s.time))
  txt('storyGoal',objective(s,p))
  txt('reviveCount',(s.solo?'':'全队')+'自动复起 × '+s.revives+(s.tier?'　·　'+tiers[s.tier].name:''))
  document.querySelector('[data-key=mark]').hidden=s.solo
  const gap=g.arrivals?.peak
  const network=g.ping+' ms'+(gap?'　最大间隔 '+gap+' ms':'')
  txt('ping',stats?(g.view.post.fps+' FPS　'+network+'　'+g.view.renderer.domElement.width+' × '+g.view.renderer.domElement.height):'')
  show('boss',!!boss)
  if(boss){
    const title=guardians[s.zone]
    $('boss').querySelector('b').textContent=title.name
    const ally=h&&h.to!==p.id
    const inside=h?.shape==='ring'&&dist(h,p)<h.inner
    const mark=relay?.danger?'协攻':ally?'队友被点名':inside?'内圈':'灵链'
    txt('relayClock',h?mark+' '+Math.max(0,h.life-(g.ping||0)/1000).toFixed(1)+' s':boss.ward?'灵链 × '+boss.ward:'')
    $('relayClock').classList.toggle('incoming',!!relay?.danger)
    $('boss').classList.toggle('relaying',!!h)
    $('boss').querySelector('i').style.transform='scaleX('+boss.hp/boss.max+')'
    $('boss').querySelector('span').textContent=sun?'蚀日裁决　射击胸核打断 '+Math.floor(100*(boss.disruption||0))+'%':
      forging(boss)&&boss.phase==='strike'?'焚轮　射击面甲打断 '+Math.floor(100*(boss.disruption||0))+'%':
      lenses.length?'追日镜 × '+lenses.length+'　击碎镜心或闪出红带':
      boss.phase==='wind'?(boss.steadfast||boss.ward?'无法打断 · ':'')+moves[boss.action].name+'　'+
        (boss.landing?'落点锁定，立即变向':boss.action==='seek'&&boss.aspect===1?'优先击落金弹':callouts[boss.action]):
      h?(inside?'留在内圈':ally&&!relay.danger?'掩护队友':'灵链协攻')+' · 命中守卫弱点可打断':
      boss.ward?'首领抗打断 · 可绕开守卫打'+title.spot:boss.phase==='stun'?'首领眩晕 · 集火'+title.spot:(s.bossStage===3?'狂暴　':'')+'弱点 · '+title.spot
  }
  const team=s.players.filter(q=>q.id!==p.id)
  html('team',team.map(q=>'<div style="--c:'+heroes[q.hero].color+'"><i class="portrait h'+q.hero+'"></i><span>'+esc(q.name)+'<b>'+(!q.online?'离线':camp?q.campReady?'已准备':q.choice===null?'未领取':'整备中':q.hp?'':s.revives&&q.down?'倒地 '+Math.ceil(q.down)+'s':'等待救援')+'</b><em><i style="width:'+(q.hp/lifeMax(q)*100)+'%"></i></em></span></div>').join(''))
  $('vitals').firstElementChild.className='portrait h'+p.hero
  txt('life',Math.ceil(p.hp)+' / '+lifeMax(p))
  html('armor',icon('shield')+Math.ceil(p.sh))
  $('vitals').querySelector('.red i').style.transform='scaleX('+p.hp/lifeMax(p)+')'
  $('vitals').querySelector('.blue i').style.transform='scaleX('+p.sh/Math.max(1,shieldMax(p))+')'
  const w=equippedGun(p),awakened=activeAwakening(p),rank=awakeningRank(p)
  const skillName=boons[awakened]?.name||heroes[p.hero].skill,skillRank=rank?['','I','II','III'][rank]:''
  const skillLabel=skillName+(skillRank?' · 觉醒 '+skillRank+' 阶':'')
  const skillInfo=boons[awakened]?.info||heroes[p.hero].info
  const key=touch?'':(p.gun+1)+'　'
  const perks=runes.filter((r,i)=>school(w)===(i>>1)&&engraved(p,i)).map(r=>r.name)
  const element={shock:'电弧 · 破盾',ember:'灼焰 · 对生命增伤',frost:'寒蚀 · 破甲'}[w.element]
  const ammo=p.ammo[p.gun],altCost=gearAltAmmo(p),gear=gearItem(p),capacity=cap(p)
  const reserve=p.stock?.[p.gun]
  const supply=reserve===-1?'备弹 ∞':reserve===0&&!ammo?(touch?'用手枪':'按 3 拔手枪'):'备弹 '+reserve
  const stock=reserve==null?'':'<em class="stock">'+supply+'</em>'
  const fields=w.id>=12?s.traces.filter(f=>f.by===p.id&&f.gun===w.id):[]
  const hive=forkedHive(w,p)?hiveCue(p,s,m,touch):null
  if(touch)hiveButton(hive)
  const special=hive?hive.status:w.id===12?'寄针 '+fields.reduce((n,f)=>f.mode==='sting'?n+f.r:n,0):
    w.id===13?'浮炮 '+fields.length+' / 2':w.id===15&&fields.length?'屏风 '+fields[0].left+' / 6':
    w.id===16?'烙印 '+fields.length+' / 4':w.id===17?'霜潮 '+(fields[0]?.r||0)+' / 6':w.id===11?(p.vent>0?'爆发 '+p.vent.toFixed(1)+' s':ammo>0&&ammo<=2?(touch?'换弹':'R')+' · 完美散热':'持续聚焦') :
    w.id===9?'剑意 '+(p.edge??0)+' / 3':[3,14].includes(w.id)&&p.charging?'蓄力 '+Math.floor(100*p.weaponCharge)+'%':
    w.id===6?'印记 '+s.mobs.reduce((n,e)=>n+(Number(e.sigils?.[p.id])||0),0):''
  const path=branch(w.id,p.forks?.[w.id])
  const remote=path?.id==='undertow'&&sightData(w,p,s,m).remote
  const altName=hive?.action??(remote?'逆汐远爆':w.alt.name)
  const title=path?'<b style="color:'+path.color+'">'+path.name+'</b>':''
  const status=[special||element,...perks].join('　')
  const info=path&&!hive?(touch?title+' · '+(special||path.short):title+' · '+path.short):status
  const model=gear&&reserve!==-1?rarities[gear.rarity].name+' +'+gear.level:w.type
  const spent=ammo<altCost||hive&&!hive.hasTarget
  const mode=hive?' data-mode="'+hive.mode+'"':''
  const pair=pairCue(g,p)
  html('gun',(pair?'<small class="pairCue"'+(pair.hit?' data-hit':'')+'>'+pair.text+'</small>':'')+'<small>'+info+'</small><div class="'+(ammo/capacity<.24?'low':'')+'"><strong>'+ammo+'</strong> / '+capacity+stock+'</div><span>'+key+w.name+'　'+model+(path&&!hive?' · '+status:'')+'</span>'+
    '<small class="altCue"'+mode+(spent?' data-spent':'')+'>'+(touch?'副射　':'<kbd>V</kbd>')+altName+' · 耗 '+altCost+' 发</small>')
  const ally=rescueTarget(p,team,m),pad=padAt(p,m),bell=visibleBell(m,s,p),loot=g.view?.loot.target
  const markers=s.expedition.markers,reader=!camp&&nearbyExpedition(m,markers,p),near=markers.find(q=>
    dist(q,p)<10&&Math.abs(q.y-p.y)<3&&line(point(p,EYE),point(q,1),m))
  const reading=reader&&expeditionMarkers[reader.id],nearInfo=near&&expeditionMarkers[near.id]
  const timer=q=>q.until===undefined?'':' · '+Math.max(0,q.until-s.time).toFixed(1)+' s'
  const star=starObjective(s,p,{touch,ally,loot}),use=document.querySelector('[data-key=use]')
  showInteraction(star,use,ally||loot?.ready?undefined:camp?.button)
  const fieldCue=s.zone===3?'':reading?(touch?'点按十字':'E')+' · '+expeditionPrompt(reader.id,p,touch)+timer(reader):
    nearInfo?(near.by&&near.by!==p.id?'队友正在操作 · '+nearInfo.label:near.state==='armed'?nearInfo.label+timer(near):
      near.state==='fog'?'等雾散后读数'+timer(near):near.state==='closing'?'雾快合上了，等下次雾散':
      near.state==='locked'?'清完'+m.points[3].name+'后解锁'+nearInfo.label:nearInfo.hint):''
  const prompt=!p.hp?(s.players.some(q=>q.online&&q.hp)?'等待救援　'+(p.revive?Math.round(p.revive*100)+'%':s.revives?Math.ceil(p.down)+' 秒后复起':'需要队友靠近救起'):'正在复起'):
    ally?'长按 '+(touch?'十字键':'E')+' 救起 '+ally.name+'　'+Math.round(ally.revive*100)+'%':
    !camp&&!touch&&!g.controls.locked&&!g.controls.failed?'点击画面，用鼠标瞄准':
    star?.button?(touch?'':star.prompt+(star.step===3?' · '+expeditionPrompt(reader.id,p,touch):'')):
    loot?.ready?'':camp?camp.hint:loot?'':
    wallContact(p,m)?(touch?'跳跃':'空格')+' · 蹬墙':
    pad?'风跃台　'+(touch?'点按跳跃':'按空格')+'飞往'+m.points[pad.to].name:
    fieldCue|| (p.reload?'换弹　'+Math.max(.1,p.reload).toFixed(1)+'s':
    p.flight?'飞往'+m.points[p.flight].name+'　可瞄准射击、冲刺闪避':
    lookout&&dist(p,lookout)>firstShotRange?(p.ads?'':road?.high?firstShotRange+' 米外首枪命中'+guardians[s.zone].spot+'，可击晕首领':
      road?(s.drops.some(d=>d.pass)?'靠近风泉，全队补满弹匣、刷新冲刺和职业技':'沿低路接近首领'):
      '金旗高路可远射　青旗低路'+(s.drops.some(d=>d.pass)?'有风泉':'可绕行')+'　中路直达'):
    bell?'射击钟心　挑战'+(bell.high?'远程精英':'近战精英')+'，夺取太阳核心':
    walking&&leader?'击败猎钟精英，靠近太阳核心让全队增伤':
    core&&s.site!==4?(walking?'靠近金色核心　全队基础伤害 +9.5%':
      '猎钟核心 · '+Math.round(dist(p,core))+' 米　'+Math.ceil(core.life)+' 秒'):
    star?.timer&&!star.teammate?'':
    walking&&route?.high&&s.mobs.some(e=>e.post===route.site)?p.ads?'':'俯瞰'+m.points[route.site].name+'　命中哨兵可远程开战':
    walking&&s.travel.length===1&&m.pads.some(q=>q.to===s.travel[0]&&dist(p,q)<23)?'踏上青色风跃台，跳跃飞往对岸':
    walking?(touch?'沿光柱前进　按住小地图查看全图':'沿光柱前进　按住 Tab 查看全图　Shift 冲刺'):
    !touch&&g.controls.failed&&s.time<9?'按住右键拖动瞄准 · 左键射击 · L 重试锁定鼠标':
    s.time<7&&!touch?'WASD 移动　空格 跳跃　Shift 冲刺　F / G / X 技能　Esc 菜单':
    s.time<11&&!touch?'射击发光弱点，可打断敌人蓄力':
    s.time<16&&!touch&&!s.solo?'Q 或鼠标中键　标记敌人和位置':'')
  txt('hint',prompt)
  const kit=disciplines[p.hero],charge=ultimateLevel(p),ready=charge===1&&!p.ultTarget
  const tactics=['focus','shield','dash'],finals=['chain','flame','blade']
  for(const [name,key,ico,label,info] of [['dash','Shift','dash',kit.dash.name,kit.dash.info],['skill','F',boonIcons[awakened]||skillIcon[p.hero],skillLabel,skillInfo],
    ['tactic','G',tactics[p.hero],kit.tactic.name,kit.tactic.info],['ultimate','X',finals[p.hero],kit.ultimate.name,kit.ultimate.info]]){
    const end=name==='ultimate',cd=end?p.ultWind:p[name],el=touch?document.querySelector('[data-key='+name+']'):$(name)
    const value=cd?Math.max(.1,cd).toFixed(1):end&&!ready?Math.floor(charge*100)+'%':''
    const rendered=(value||ico)+'/'+label+'/'+info
    if(end){
      el.classList.toggle('ready',ready)
      el.style.setProperty('--charge',ready?'#fff0ba':'#d9a94d5e')
    }
    if(rendered!==el.dataset.rendered){
      el.innerHTML=value?'<b>'+value+'</b>':icon(ico)
      if(!touch){
        const caption=document.createElement('small')
        caption.textContent=key+' · '+(name==='skill'?skillName:label)
        if(name==='skill'&&skillRank){
          const level=document.createElement('em')
          level.textContent='觉醒 '+skillRank+' 阶';caption.append(level)
        }
        el.append(caption)
      }else if(name==='skill'&&skillRank){
        const level=document.createElement('small')
        level.className='awakeningRank';level.textContent=skillRank;level.setAttribute('aria-hidden','true')
        el.append(level)
      }
      el.classList.toggle('spent',!!cd||end&&!ready)
      el.setAttribute('aria-label',label)
      el.setAttribute('aria-description',info)
      if(name==='skill'&&!touch)el.tabIndex=0
      el.title=label+' · '+info
      el.dataset.rendered=rendered
    }
  }
  use.hidden=!ally&&!(s.zone===3?star?.button:reader)&&!loot&&!camp?.station
  const cue=ringCue(s,p,g.ping,g.pending?.at(-1))
  const echo=s.hazards.some(a=>a.type==='echo')
  const brand=s.hazards.find(a=>a.type==='brand'&&a.owner!==p.id&&dist(p,a)<a.r&&Math.abs(p.y-a.y)<4.4)
  let danger,stationary
  for(const a of s.hazards)if(a.type==='storm'&&dist(p,a)<a.r+.14&&Math.abs(p.y-a.y)<4.5){
    if(a.reply===3)stationary=a
    else if(!danger||a.life<danger.life)danger=a
  }
  const ember=s.hazards.find(a=>a.type==='feather'&&burnsFeet(a,p,m))
  const track=s.shots.some(a=>a.seek===p.id&&dist(a,p)<15&&approaching(a,p))
  const gold=s.shots.find(a=>a.seek===p.id&&a.cutoff&&dist(a,p)<20&&approaching(a,p))
  const pinned=boss?.landing&&(dist(p,boss.landing)<moves.leap.r+.28||boss.victim===p.id&&boss.phase==='wind')
  const lane=s.hazards.some(a=>{
    if(a.type!=='line')return false
    const x=p.x-a.x,z=p.z-a.z,s=Math.sin(a.yaw),c=Math.cos(a.yaw)
    return Math.abs(x*c+z*s)<a.r+.16&&x*s-z*c>=0&&x*s-z*c<a.len
  })
  const formation=threat(s,p,m)
  const attack=s.mobs.find(e=>!formationRole(e.action)&&e.victim===p.id&&e.phase==='wind'&&e.hp&&e.kind!=='titan')
  const sniper=s.mobs.find(e=>e.hp&&e.beam&&e.beam.locked&&exposed(p,e.beam))
  const vent=markers.find(q=>q.id==='forge-vent'&&q.state==='armed'&&q.by===p.id&&
    dist(q,p)<expeditionTuning.blast&&Math.abs(q.y-p.y)<expeditionTuning.blastHeight&&line(point(q,1),point(p,1),m))
  const action=cue&&(cue.stage==='jump'||cue.stage==='dash')
  const incoming=relay?.danger&&relayWarning(h,p,g.ping)
  const alert=$('alert'),assist=assistLabel(g.view.ui.assist,p.id,s.players)
  const remainSun=sun?Math.max(0,secondsLeft(s,boss)-(g.ping||0)/1000):0
  const sight=lookout?.exposed&&lookout.watch>0&&lookout.victim
  const warning=sight&&Math.max(0,(1-lookout.watch)*noticeTime(s.hard)-(g.ping||0)/1000).toFixed(1)
  if(action&&!g.view.ui.vaultCue)g.audio?.action('vault')
  g.view.ui.vaultCue=!!action
  alert.classList.toggle('react',!!action||!!cut||!!sight||!!danger?.reply||!!vent||!!formation||!!incoming||!!stationary)
  const concealed=lookout?.watch>0&&!lookout.exposed
  alert.classList.toggle('shelter',(!!safe||concealed)&&!action&&!cut&&p.hp>0&&!brand&&!danger&&!lane&&!sniper&&!ember&&!vent&&!formation&&!incoming&&!stationary)
  txt('alert',!p.hp?'':action?cue.stage==='dash'?(touch?'立即冲刺':'Shift　立即冲刺'):(touch?'现在起跳':'空格　现在起跳'):
    cut?(cuts.length>1?'交叉光带　':'闪出红带　')+Math.max(0,cutLeft(cut)-(g.ping||0)/1000).toFixed(1)+' s':
    sight?(sight===p.id?'首领发现你了，躲到掩体后':'队友暴露，准备迎战')+'　'+warning+' s':
    vent?'回压将至　退到圈外或找掩体'+timer(vent):
    sniper?(sniper.role==='jammer'?'缚步锁定　横移！':'狙线锁定　横移！'):pinned?'扑击锁定　变向或侧闪':brand?'远离队友　'+brand.life.toFixed(1)+' s':
    danger?.reply?(danger.reply===1?'阵地暴露　移出红圈':'余震　离开红圈')+'　'+Math.max(0,danger.life-(g.ping||0)/1000).toFixed(1)+' s':
    lane?'离开光带':danger?'天坠　离开红圈':
    formation?formationWarning(formation,s.zone,g.ping):concealed?'已脱离视线':
    cue?.feather?(ember?.role?enemyRoles[ember.role]?.name||'燃殉引信':'掠火')+'　离开红圈　'+cue.t.toFixed(1)+' s':ember?'离开火圈':
    gold?(gold.spent?'金弹锁定　立即变向':'优先击落金弹'):
    sun?(safe?'已遮蔽　':'躲到柱后　')+remainSun.toFixed(1)+' s':track?'击落追踪弹':
    ownLens&&!ownLens.locked?(ownLens.cut===1?'预判追踪　准备变向':s.solo?'追日镜　瞄准镜心':'击碎镜心　可替队友解围'):
    cue?(cue.wheel?'火刃将至　':'震波将至　')+cue.t.toFixed(1)+' s':
    incoming?incoming:stationary?'换位 · 移出红圈　'+Math.max(0,stationary.life-(g.ping||0)/1000).toFixed(1)+' s':
    p.ultTarget?'绝影裁决　保持瞄准':g.view.ui.spotted>0?'被斥候标记　躲到掩体后':attack?.action==='strafe'?'掠火　射击额晶打断':
    attack?.action==='lance'?(attack.beam?.locked?'':'发现狙线　击破光瞳'):
    attack?.committed?(attack.action==='pounce'?'精英跃扑 · 侧闪或跳起':'精英突斩 · 横移出扇面'):
    echo?'下一道震波即将袭来':attack&&attack.action!=='shot'&&moves[attack.action]?counter[attack.action]??moves[attack.action].name+'　侧闪':
    assist||(g.view.ui.comboBroken>0?'已打断合击':''))
  g.view.ui.warning=alert.textContent
}
