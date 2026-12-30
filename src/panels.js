// Load secondary screens independently of WebGL. A slow renderer must not
// block checking a version, entering a room, or choosing a starting kit.
import {maps} from '../shared/maps.js'
import {mountInfo} from './run-info.js'
// Keep the terrain and collision tables out of the invitation entry point.
export {maps}
import {expeditionCollectibles,expeditionRegions,expeditionEndings} from '../shared/expedition.js'
import {$,txt,click,clock} from './dom.js'
import {touch} from './controls.js'
import {skipCoins} from '../shared/buildcraft.js'
export {expeditionEndings}
import {storyArchive} from './chronicle.js'
export {dispatch,cleanArchive,ballot,tally,epilogue} from './chronicle.js'
export {hud} from './hud.js'
export {boonCard} from './boon-card.js'
export {engraving} from './engraving.js'
export {openAwakening} from './awakening.js'
export {favorReady} from './favor-choice.js'
export {mountForks,forkChoice} from './forge-forks.js'
export {hiveTrial,hiveConnection,mountHive,hiveChoice} from './hive-trial.js'
export {armory,spoils,peddler,smithy,talents,refreshQuartermaster} from './quartermaster.js'
const action=(id,label,light=true)=>'<button id="'+id+'" class="action '+(light?'warm':'')+'">'+label+'</button>'
const qualityNames={auto:'自适应',ultra:'极致',high:'高清',low:'流畅'}
export function runDetails(g){mountInfo(g,touch,qualityNames[g.opts.quality])}
const rows=arr=>arr.map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')
const help=onTouch=>onTouch?[
  ['左侧摇杆','移动'],['滑动屏幕右侧','瞄准'],['按住大准星拖动','边开火边瞄准'],['小准星','开镜或收镜'],['右侧技能键','战术技 / 终式'],['按住小地图','全图'],['十字键','点按交互，长按救援'],['定位图标','标记目标或求救'],
  ['走进营地后点顶栏','圣匣 / 行商 / 工匠'],['领奖后','点「出发」或「准备出发」']
]:[
  ['移动 / 跳跃','WASD　空格'],['主射 / 开镜 / 副射','左键　右键　V'],['换弹 / 切枪','R　1、2 或滚轮　3 手枪'],['冲刺 / 行者技能','Shift　F'],['战术技 / 终式','G　X'],
  ['交互 / 救援 / 全图','E　长按 E　长按 Tab'],['背包 / 拾取 / 分解 / 分享','B　E　G　Q'],['营地内 · 圣匣 / 行商 / 工匠','H　J　K'],['领奖后出发或准备','P'],['组队标记 / 倒地求救','Q 或鼠标中键'],['战斗菜单 / 静音','Esc　M'],['帧率和延迟 / 重新锁定鼠标','F3　L']
]

export function settings(menu){
  const g=menu.g,o=g.opts
  const slider=(id,label,min,max,scale=1)=>'<label class="line">'+label+'<input type="range" min="'+min+'" max="'+max+'" value="'+Math.round(o[id]*scale)+'" id="'+id+'" aria-label="'+label+'"><b id="'+id+'Text">'+Math.round(o[id]*scale)+'</b></label>'
  menu.open('settings','设置',(!g.state?menu.difficulty(o.tier):'')+'<div class="line"><span>画面品质</span><div class="qualities">'+
    Object.entries(qualityNames).map(([key,name])=>'<button data-quality="'+key+'" class="'+(key===o.quality?'chosen':'')+'">'+name+'</button>').join('')+'</div></div>'+
    '<p class="tip" id="qdesc"></p>'+slider('fov','垂直视野（度）',58,95)+slider('sensitivity','转向灵敏度',20,220)+
    '<div class="subhead">开镜后，视野越窄，转向越慢</div>'+slider('adsSensitivity','开镜灵敏度（%）',25,200,100)+
    '<div class="line">右键开镜<button id="adsMode">'+(o.adsMode==='toggle'?'点击切换':'按住')+'</button></div>'+
    (touch?'<div class="line">触屏开镜<button id="touchAdsMode">'+(o.touchAdsMode==='hold'?'按住':'点击切换')+'</button></div><div class="line">快速滑动时加速转向<button id="touchCurve" aria-pressed="'+o.touchCurve+'">'+(o.touchCurve?'开启':'关闭')+'</button></div>':'')+
    '<div class="line"><span>准星样式</span><div class="qualities">'+Object.entries({cross:'十字',dot:'圆点',ring:'圆环'}).map(([key,label])=>'<button data-crosshair="'+key+'" aria-pressed="'+(key===o.crosshairStyle)+'" class="'+(key===o.crosshairStyle?'chosen':'')+'">'+label+'</button>').join('')+'</div></div>'+
    '<label class="line">准星颜色<input id="crosshairColor" type="color" value="'+o.crosshairColor+'" aria-label="准星颜色"></label>'+
    '<div class="line">移动或开火时准星扩张<button id="crosshairDynamic" aria-pressed="'+o.crosshairDynamic+'">'+(o.crosshairDynamic?'开启':'关闭')+'</button></div>'+
    '<div class="line">开镜时显示弹道<button id="adsTracers" aria-pressed="'+o.adsTracers+'">'+(o.adsTracers?'开启':'关闭')+'</button></div>'+
    '<div class="subhead">镜头效果不改变后坐力</div>'+slider('cameraMotion','移动时晃动',0,100,100)+slider('shake','战斗时震动',0,100,100)+
    '<div class="line">敌人中弹时短暂停顿<button id="hitstop" aria-pressed="'+o.hitstop+'">'+(o.hitstop?'开启':'关闭')+'</button></div>'+
    '<p class="tip">只改变敌人的受击动画。移动、瞄准和攻击照常。</p>'+
    '<div class="line">显示帧率和延迟<button id="stats">'+(o.stats?'开启':'关闭')+'</button></div>'+
    '<div class="line">声音<button id="toggle">'+(o.mute?'已静音':'已开启')+'</button></div>'+
    slider('vol','战斗音量',0,100,100)+slider('music','音乐音量',0,100,100)+action('done','完成'),'settings')
  const desc=()=>txt('qdesc',({auto:'自动调整清晰度。画面卡顿时，减少阴影和特效。',ultra:'画面最清晰，设备支持时边缘更平滑。对显卡要求较高。',high:'保持高清画面，保留动态阴影和光晕。',low:'降低清晰度，关闭光晕和动态阴影。画面卡顿时可选。'})[o.quality])
  desc();menu.difficultyEvents()
  for(const el of document.querySelectorAll('[data-quality]'))el.onclick=()=>{
    o.quality=el.dataset.quality
    for(const e of el.parentNode.children)e.classList.toggle('chosen',e===el)
    desc();g.view?.resize(o);g.save()
  }
  for(const el of document.querySelectorAll('.line input[type="range"]'))el.oninput=()=>{
    const pct=['shake','cameraMotion','adsSensitivity','vol','music'].includes(el.id)
    o[el.id]=Number(el.value)/(pct?100:1);txt(el.id+'Text',el.value);g.save()
  }
  for(const el of document.querySelectorAll('[data-crosshair]'))el.onclick=()=>{
    o.crosshairStyle=el.dataset.crosshair
    for(const e of el.parentNode.children){e.classList.toggle('chosen',e===el);e.setAttribute('aria-pressed',String(e===el))}
    g.save()
  }
  $('crosshairColor').oninput=e=>{if(/^#[0-9a-f]{6}$/i.test(e.target.value)){o.crosshairColor=e.target.value;g.save()}}
  click('adsMode',()=>{o.adsMode=o.adsMode==='hold'?'toggle':'hold';txt('adsMode',o.adsMode==='toggle'?'点击切换':'按住');g.save()})
  if(touch)click('touchAdsMode',()=>{o.touchAdsMode=o.touchAdsMode==='toggle'?'hold':'toggle';txt('touchAdsMode',o.touchAdsMode==='hold'?'按住':'点击切换');g.save()})
  for(const id of ['crosshairDynamic','adsTracers',...(touch?['touchCurve']:[])])click(id,()=>{
    o[id]=!o[id];txt(id,o[id]?'开启':'关闭');$(id).setAttribute('aria-pressed',String(o[id]));g.save()
  })
  click('hitstop',()=>{o.hitstop=!o.hitstop;txt('hitstop',o.hitstop?'开启':'关闭');$('hitstop').setAttribute('aria-pressed',String(o.hitstop));g.save()})
  click('stats',()=>{o.stats=!o.stats;txt('stats',o.stats?'开启':'关闭');g.save()})
  click('toggle',()=>menu.mute());click('done',()=>menu.back())
}

export function guide(menu,onTouch=touch){
  const routes=[
    ['跃台与风泉','沿光柱前进，两侧据点任选先后。踏上风跃台跳到对岸，也可走桥面或桥下。桥心风泉能补满全队弹匣，刷新冲刺和技能。'],
    ['猎钟与支路','清完前哨可绕行两翼。瞄准巡逻哨兵可远程开战。靠近猎钟并射击钟心，在高地挑战逐光鳐，或在谷地迎战刃卫。每张图全队只能选一处，也可直接通过。'],
    ['躲避火羽','绯翎隼侧飞时会连发三枚火羽，第二枚会预判走位。变向避开落点，或集火额晶打断连射。已经出手的火羽仍会落地。'],
    ['山脊岔路','山脊后方有三条路。金旗高路适合远射，青旗低路藏有全队风泉，中路直达首领。持续暴露会引来齐射，躲入掩体能消除警觉。'],
    ['首领破招','射击弱点打断蓄力，霸体时闪避。按提示跳过震波或旋转火刃，击落追踪弹。紫链让首领抗打断，射守卫弱点可打断协攻，也可避开紫纹继续打首领。'],
    ['补给与救援','拾取绿色补给和金色增伤核心。队友倒地时靠近并持续救援。共享复起耗尽后，全队倒地将结束远征。'],
  ]
  const enter=onTouch?'清场后，滑动屏幕右侧转向，走进下一个安全营地。点顶栏按钮，或面向摊位点十字键。随时可点「背包」。':
    '清场后，移动鼠标转向，走进下一个安全营地。面向摊位按 E，或按 H、J、K 直接打开。按 B 打开背包，不限距离。'
  const leave=onTouch?'领奖后，单人点「出发」，组队点「准备出发」。等待时可点「取消准备」。':
    '领奖后按 P，单人直接出发，组队表示准备好了。等待时再按 P 可取消准备。'
  const camp='<p><b>星约</b>　蚀刻及以上难度，开局从随机 3 项中免费选 1 项，仅本局生效。可在背包回看。</p>'+
    '<p><b>进营</b>　'+enter+'</p>'+
    '<p><b>圣匣</b>　首个营地首次展示本行者的两种觉醒和一张普通祝福。刷新后改为常规三选一。</p>'+
    '<p>选祝福，或放弃祝福换 '+skipCoins+' 铸币。双刃卡有代价，先看详情。武器改造要在领取前选好。</p>'+
    '<p>领取后仍可找行商买枪、找工匠升级或开启双枪共鸣。打开背包查看属性和套装。</p>'+
    '<p><b>出发</b>　'+leave+'营地不限时。所有在线队员都准备好后，全队才出发。</p>'
  menu.open('guide','操作指南','<div class="fieldGuide"><section>'+rows(help(onTouch))+camp+'</section><section>'+
    routes.map(([title,body])=>'<details><summary>'+title+'</summary><p>'+body+'</p></details>').join('')+
    '</section></div>'+action('got','查看战斗手册'),'fieldGuidePanel')
  click('got',()=>menu.codex())
}

export function records(menu){
  const b=menu.g.opts.records
  menu.open('records','远征记录',rows([['完成远征',b.runs],['日蚀神像讨伐',b.wins],['累计击杀',b.kills],['救起队友',b.saves],['最快通关',b.best?clock(b.best):'—']])+'<p>战绩保存在本机浏览器，包含单人和组队远征。</p>')
}

export {codex} from './field-manual.js'

export function archive(menu){
  const {archive,endings}=menu.g.opts
  const entries=expeditionRegions.map((r,i)=>{
    const ids=Object.keys(expeditionCollectibles).filter(id=>id.startsWith(r.key+':'))
    const count=ids.filter(id=>archive.includes(id)).length
    return '<details class="archiveLeaf" '+(count?'open':'')+'><summary>'+maps[i].name+' <small>'+count+' / '+ids.length+'</small></summary>'+
      ids.map(id=>archive.includes(id)?'<article><b>'+expeditionCollectibles[id].title+'</b><p>'+expeditionCollectibles[id].text+'</p></article>':
        '<article class="emptyLeaf">'+(id.endsWith(':lore')?'尚未完成区域求记':id.endsWith(':finale')?'尚未记录守关者终章':'沿途尚有残页')+'</article>').join('')+'</details>'
  })
  menu.open('archive','裂境档案',storyArchive(menu.g.opts.letters)+'<div class="archiveLead">风标 · 潮谱 · 炉火 · 星砂 <b>'+archive.length+' / '+Object.keys(expeditionCollectibles).length+'</b></div>'+
    '<p>前人留了几条回家的路。肃清支路、探查异象或击败守关者，就能补全地图。档案与结局记录保存在本机。</p>'+entries.join('')+
    '<div class="subhead">归路终章　'+endings.length+' / '+Object.keys(expeditionEndings).length+'</div>'+Object.entries(expeditionEndings).map(([id,e])=>
      endings.includes(id)?'<article class="endingNote"><b>'+e.name+'</b><p>'+e.text+'</p></article>':'<div class="emptyLeaf">未记录终章</div>').join(''),'settings')
}
