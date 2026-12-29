// Load secondary screens independently of WebGL. A slow renderer must not
// block checking a version, entering a room, or choosing a starting kit.
import {guns} from '../shared/weapons.js'
import {guardians} from '../shared/guardians.js'
import {maps} from '../shared/maps.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'
import {expeditionCollectibles,expeditionRegions,expeditionEndings} from '../shared/expedition.js'
import {$,txt,click,clock} from './dom.js'
import {touch} from './controls.js'
export {expeditionEndings}
import {storyArchive} from './chronicle.js'
export {dispatch,cleanArchive,ballot,tally,epilogue} from './chronicle.js'
export {hud} from './hud.js'
export {armory,spoils,peddler,smithy,talents,refreshQuartermaster} from './quartermaster.js'
const action=(id,label,light=true)=>'<button id="'+id+'" class="action '+(light?'warm':'')+'">'+label+'</button>'
const qualityNames={auto:'自适应',ultra:'极致',high:'高清',low:'流畅'}
const rows=arr=>arr.map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')
const help=touch?[
  ['左侧摇杆','移动'],['滑动屏幕右侧','瞄准'],['按住大准星并拖动','射击转向'],['轻触小准星','开镜或收镜'],['战术 / 终式','点按侧上方战技键'],['按住小地图','全图'],['靠近异象 / 倒地同伴','点按十字交互 / 长按十字救援'],['定位图标','标记目标或求救']
]:[
  ['移动 / 跳跃','WASD　空格'],['主射 / 瞄准 / 副射','左键　右键　V'],['换弹 / 切枪','R　1–3 或滚轮'],['冲刺 / 职业技能','Shift　F'],['战术技 / 终式','G　X'],
  ['交互 / 救援 / 全图','E　长按 E　长按 Tab'],['背包 / 拾取 / 分解 / 分享','B　E　G　Q'],['营地 · 圣匣 / 行商 / 工匠','H　J　K'],['组队标记 / 倒地求救','Q 或鼠标中键'],['战斗菜单 / 静音','Esc　M'],['性能信息 / 重新捕获鼠标','F3　L']
]

export function settings(menu){
  const g=menu.g,o=g.opts
  const slider=(id,label,min,max,scale=1)=>'<label class="line">'+label+'<input type="range" min="'+min+'" max="'+max+'" value="'+Math.round(o[id]*scale)+'" id="'+id+'" aria-label="'+label+'"><b id="'+id+'Text">'+Math.round(o[id]*scale)+'</b></label>'
  menu.open('settings','设置',(!g.state?menu.difficulty(o.tier):'')+'<div class="line"><span>画面品质</span><div class="qualities">'+
    Object.entries(qualityNames).map(([key,name])=>'<button data-quality="'+key+'" class="'+(key===o.quality?'chosen':'')+'">'+name+'</button>').join('')+'</div></div>'+
    '<p class="tip" id="qdesc"></p>'+slider('fov','垂直视野',58,95)+slider('sensitivity','灵敏度',20,220)+
    '<div class="subhead">瞄准 · 按投影自动匹配灵敏度</div>'+slider('adsSensitivity','ADS 灵敏度',25,200,100)+
    '<div class="line">鼠标瞄准<button id="adsMode">'+(o.adsMode==='toggle'?'点击切换':'按住')+'</button></div>'+
    (touch?'<div class="line">触屏瞄准<button id="touchAdsMode">'+(o.touchAdsMode==='hold'?'按住':'点击切换')+'</button></div><div class="line">触屏加速<button id="touchCurve" aria-pressed="'+o.touchCurve+'">'+(o.touchCurve?'开启':'关闭')+'</button></div>':'')+
    '<div class="line"><span>准星样式</span><div class="qualities">'+Object.entries({cross:'十字',dot:'圆点',ring:'圆环'}).map(([key,label])=>'<button data-crosshair="'+key+'" aria-pressed="'+(key===o.crosshairStyle)+'" class="'+(key===o.crosshairStyle?'chosen':'')+'">'+label+'</button>').join('')+'</div></div>'+
    '<label class="line">准星颜色<input id="crosshairColor" type="color" value="'+o.crosshairColor+'" aria-label="准星颜色"></label>'+
    '<div class="line">动态准星<button id="crosshairDynamic" aria-pressed="'+o.crosshairDynamic+'">'+(o.crosshairDynamic?'开启':'关闭')+'</button></div>'+
    '<div class="line">ADS 弹道<button id="adsTracers" aria-pressed="'+o.adsTracers+'">'+(o.adsTracers?'开启':'关闭')+'</button></div>'+
    '<div class="subhead">镜头 · 不影响真实后坐力</div>'+slider('cameraMotion','移动镜头',0,100,100)+slider('shake','打击震动',0,100,100)+
    '<div class="line">受击动作微停顿<button id="hitstop" aria-pressed="'+o.hitstop+'">'+(o.hitstop?'开启':'关闭')+'</button></div>'+
    '<p class="tip">仅影响敌人动作，不暂停移动、瞄准或联机。</p>'+
    '<div class="line">性能显示<button id="stats">'+(o.stats?'开启':'关闭')+'</button></div>'+
    '<div class="line">声音<button id="toggle">'+(o.mute?'已静音':'已开启')+'</button></div>'+
    slider('vol','战斗音量',0,100,100)+slider('music','音乐音量',0,100,100)+action('done','完成'),'settings')
  const desc=()=>txt('qdesc',({auto:'按实际帧率调整渲染分辨率，低帧率时简化阴影与特效。',ultra:'更高渲染分辨率，兼容设备启用多重采样抗锯齿。',high:'固定高清渲染，保留动态阴影、光晕与空间遮蔽。',low:'降低渲染分辨率，关闭后期和动态阴影。'})[o.quality])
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

export function guide(menu){
  menu.open('guide','操作指南',rows(help)+'<p>沿光柱前进，两侧据点任选先后。踏上风跃台跳到对岸，也可走桥面或桥下。桥心风泉能补满全队弹匣，刷新冲刺和技能。</p><p>清完前哨可绕行两翼。瞄准巡逻哨兵可远程开战。靠近猎钟并射击钟心，在高地挑战逐光鳐，或在谷地迎战刃卫。每张图全队只能选一处，也可直接通过。</p><p>绯翎隼侧飞时会连发三枚火羽，第二枚会预判走位。变向避开落点，或集火额晶打断连射。已经出手的火羽仍会落地。</p><p>山脊后方有三条路。金旗高路适合远射，青旗低路藏有全队风泉，中路直达首领。持续暴露会引来齐射，躲入掩体能消除警觉。</p><p>每张图深处都有首领。射击弱点打断蓄力，霸体时闪避。按提示跳过震波或旋转火刃，击落追踪弹，躲开光带。紫链出现时优先击杀守卫。</p><p>拾取绿色补给和金色增伤核心。队友倒地时靠近并持续救援。共享复起耗尽后，全队倒地将结束远征。</p>'+action('got','明白了'))
  click('got',()=>menu.codex())
}

export function records(menu){
  const b=menu.g.opts.records
  menu.open('records','远征记录',rows([['完成远征',b.runs],['日蚀神像讨伐',b.wins],['累计击杀',b.kills],['救起队友',b.saves],['最快通关',b.best?clock(b.best):'—']])+'<p>战绩保存在本机浏览器，包含单人和组队远征。</p>')
}

export function codex(menu){
  menu.open('codex','战斗手册',action('codexGuide','操作指南',false)+'<div class="subhead">武器</div>'+rows(guns.map(w=>[w.name+' · '+({shock:'电弧',ember:'灼焰',frost:'寒蚀'})[w.element],w.type+' / '+w.alt.name]))+
    '<p>蓝盾先于黄甲吸收伤害。短时间内改用另一种属性，或让队友接力：电弧＋灼焰过载破盾，灼焰＋寒蚀闪燃波及近处敌人，寒蚀＋电弧碎晶破甲。队友接连命中首领弱点也更容易破招。</p>'+
    '<div class="subhead">守卫</div>'+rows(Object.values(enemyRoles).map(m=>[m.name,m.summary]))+
    '<div class="subhead">精英词缀</div>'+rows(Object.values(enemyAffixes).map(m=>[m.name,m.description]))+
    '<div class="subhead">区域首领</div>'+rows(guardians.map(b=>[b.name,b.lesson]))+'<p>首领警觉时，距离至少 32 米，首枪命中弱点可额外削减 4% 生命，并打断齐射。远处连续开火会暴露阵地，红圈出现后立即换位，等第二击落下再回来。</p><p>金色光环代表精英。每拾取一枚太阳核心，全队增加 9.5% 基础伤害，持续到本局结束。紫色连线为首领提供减伤，优先击杀连线守卫。</p><p>焚轮会扫过桥面和桥下，看到起跳提示再跳，落地后留意第二次扫击。火刃转动时，集中射击熔锋的面甲可以打断焚轮。</p><p>蚀日裁决蓄力时，集中射击胸核可为全队打断。也可前往小地图标出的青色方框，躲在石柱后，直到「已遮蔽」倒计时结束。</p><p>赫曜残血时会召来追日镜。紫带追踪，转红后横移，第二次会预判走位。射中镜心三发，或用星轨命中一次，即可解除这面镜子的剩余攻击。队友也能帮忙。</p>','settings')
  click('codexGuide',()=>menu.guide())
}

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
