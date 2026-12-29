import {heroes,guns,boons,runes} from '../shared/rules.js'
import {guardians} from '../shared/guardians.js'
import {icon,decorate,skillIcon,boonIcons} from './icons.js'
import {$,txt,html,show,click,clock,esc,toast,summary} from './hud.js'
import {touch} from './controls.js'
import {maps} from '../shared/maps.js'
import {tiers,buildTag,buildLink,draftCost,skipCoins} from '../shared/buildcraft.js'
import {weaponId} from '../shared/weapons.js'
import {disciplines,metaProgress} from '../shared/disciplines.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'
import {expeditionCollectibles,expeditionRegions,expeditionForks,expeditionEndings} from '../shared/expedition.js'
import {armory,spoils,peddler,smithy,talents,refreshQuartermaster} from './quartermaster.js'
const action=(id,label,light=true)=>'<button id="'+id+'" class="action '+(light?'warm':'')+'">'+label+'</button>'
const portrait=i=>'<i class="portrait h'+i+'"></i>'
const qualityNames={auto:'自适应',ultra:'极致',high:'高清',low:'流畅'}
const rows=arr=>arr.map(([a,b])=>'<div class="line"><span>'+a+'</span><b>'+b+'</b></div>').join('')
const via=()=>new URL('./',location.href).href
const help=touch?[
  ['左侧摇杆','移动'],['滑动屏幕右侧','瞄准'],['按住大准星并拖动','射击转向'],['轻触小准星','开镜或收镜'],['战术 / 终式','点按侧上方战技键'],['按住小地图','全图'],['靠近异象 / 倒地同伴','点按十字交互 / 长按十字救援'],['定位图标','标记目标或求救']
]:[
  ['移动 / 跳跃','WASD　空格'],['主射 / 瞄准 / 副射','左键　右键　V'],['换弹 / 切枪','R　1–3 或滚轮'],['冲刺 / 职业技能','Shift　F'],['战术技 / 终式','G　X'],
  ['交互 / 救援 / 全图','E　长按 E　长按 Tab'],['背包 / 拾取 / 分解 / 分享','B　E　G　Q'],['营地 · 圣匣 / 行商 / 工匠','H　J　K'],['组队标记 / 倒地求救','Q 或鼠标中键'],['战斗菜单 / 静音','Esc　M'],['性能信息 / 重新捕获鼠标','F3　L']
]
export class Menu{
  constructor(g){
    this.g=g;this.mode='';this.key='';this.forgeOffer='';this.forgePending=''
    decorate()
    for(let i=0;i<34;i++){
      const node=document.createElement('i')
      node.style.cssText='left:'+Math.random()*97+'%;animation-delay:-'+Math.random()*22+'s;animation-duration:'+(9+Math.random()*12)+'s'
      $('sparks').append(node)
    }
    this.homeHero();this.volumeIcon()
    this.art('squad')
    click('profile',()=>this.profile())
    click('volume',()=>this.mute())
    click('settings',()=>this.settings())
    click('records',()=>this.records())
    click('codex',()=>this.codex())
    click('archive',()=>this.archive())
    click('armory',()=>armory(this))
    click('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('浏览器当前无法全屏')}})
    click('host',()=>g.enter('create'))
    click('solo',()=>g.enter('create',true))
    click('join',()=>this.join())
    click('select',()=>this.characters())
    click('menu',()=>g.pause())
    for(const btn of document.querySelectorAll('[data-camp]'))btn.onclick=()=>this.station(btn.dataset.camp)
    document.addEventListener('click',e=>{
      if(e.target.closest('button')){g.audio.start();g.audio.action('click')}
    },true)
  }
  art(key){
    if(this[key+'Loading'])return
    const img=new Image()
    img.decoding='async';img.fetchPriority='low'
    img.src=key+'.webp'
    this[key+'Loading']=true
    img.decode().then(()=>{
      document.documentElement.style.setProperty('--'+key,'url('+key+'.webp)')
    }).catch(()=>{this[key+'Loading']=false})
  }
  homeHero(){
    const {hero,name}=this.g.opts,h=heroes[hero]
    txt('nickname',name)
    $('profile').firstElementChild.className='portrait h'+hero
    html('select',portrait(hero)+'<span><b>'+h.name+'</b><small>'+h.role+'　/　'+h.skill+'</small></span><em>切换行者</em>'+icon('next'))
  }
  open(mode,title,content,width='',canClose=true,keepLock=false){
    if(mode!=='forge'){this.clearForgePending();this.forgeOffer=''}
    this.mode=mode;this.key=''
    if(!keepLock)this.g.controls.release()
    $('panel').className=width
    $('curtain').dataset.mode=mode
    $('panel').innerHTML=(canClose?'<button id="close" aria-label="关闭">'+icon('close')+'</button>':'')+
      '<h2 id="dialogTitle">'+title+'</h2>'+content
    show('curtain');$('panel').scrollTop=0
    if(canClose)click('close',()=>this.back())
  }
  hide(){
    this.clearForgePending();this.forgeOffer=''
    this.mode='';this.key='';show('curtain',false);$('panel').replaceChildren()
  }
  back(){
    const g=this.g,combatLoot=this.mode==='spoils'&&g.state?.phase==='play'&&!g.state.paused
    if(g.state?.phase==='forge'){
      if(this.choosing||g.me?.choice!==null)return
      if(this.mode==='forge'&&this.nextStep){this.page(false);return}
      this.hide();g.controls.lock();return
    }
    if(['lobby','forge','result','ready','loading','failed','connecting'].includes(this.mode))return
    if(this.mode==='pause'){g.resume();return}
    if(this.mode==='join'&&g.invite)g.clearURL()
    this.hide()
    if(g.state?.phase==='lobby')this.lobby()
    else if(g.state?.phase==='play'){if(combatLoot)g.resume();else g.pause()}
    else if(g.state)this.result()
  }
  connection(){
    const g=this.g
    if(this.mode==='join')$('confirm').disabled=!g.online||g.busy
    for(const id of ['host','solo'])$(id).disabled=!g.online||g.busy
    if(this.mode==='forge')this.forgeControls()
  }
  volumeIcon(){html('volume',icon(this.g.opts.mute?'muted':'volume'))}
  mute(){
    const g=this.g;g.opts.mute=!g.opts.mute;g.save();this.volumeIcon()
    if($('toggle'))txt('toggle',g.opts.mute?'已静音':'已开启')
  }
  profile(){
    this.open('profile','行者名号','<form id="editName"><input id="name" maxlength="12" autocomplete="off" aria-label="昵称"><p>仅用于本局展示，请勿填写真实身份信息。</p>'+action('save','确认')+'</form>')
    $('name').value=this.g.opts.name;$('name').select()
    $('editName').onsubmit=e=>{e.preventDefault();if(this.changeName())this.hide()}
  }
  changeName(){
    const value=$('name').value.replace(/[^\p{L}\p{N} _-]/gu,'').trim()
    if(!value){toast('请输入中文、字母或数字');return false}
    this.g.opts.name=value;this.g.save();this.homeHero();return true
  }
  characters(){
    const g=this.g,h=g.me?.hero??g.opts.hero
    this.open('heroes','选择行者','<div class="roster">'+heroes.map((a,i)=>
      '<button class="heroCard '+(h===i?'current':'')+'" data-hero="'+i+'" style="--role:'+a.color+'">'+portrait(i)+'<span class="role">'+a.role+'</span><div><strong>'+a.name+'</strong><label>'+icon(skillIcon[i])+a.skill+'</label><p>'+a.info+'</p><small>'+a.trait+'</small><small class="disciplineSummary">'+disciplines[i].dash.name+' / '+disciplines[i].tactic.name+' / '+disciplines[i].ultimate.name+'</small></div></button>'
    ).join('')+'</div><p>三种武器随时切换。起始武器可在军械库配置。'+action('heroTuning','出征调校',false)+'</p>','wide')
    click('heroTuning',()=>this.tuning())
    for(const el of document.querySelectorAll('[data-hero]'))el.onclick=()=>{
      g.opts.hero=Number(el.dataset.hero);g.save();this.homeHero()
      if(g.state)g.send({type:'hero',hero:g.opts.hero})
      this.back()
    }
  }
  join(code=''){
    this.open('join',code?'收到远征邀请':'加入队伍','<form id="joinForm"><label>六位房间码<input id="code" aria-label="房间码" maxlength="6" autocomplete="off" placeholder="输入房间码" spellcheck="false"></label><label>你的昵称<input id="name" aria-label="昵称" maxlength="12" autocomplete="off"></label>'+action('confirm','加入队伍')+'<p id="joinNote">'+(code?'已填好房间码，入队后可切换行者。':'粘贴完整邀请链接也可以加入。')+'</p></form>')
    $('code').value=code;$('name').value=this.g.opts.name
    $('code').oninput=e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')
    $('code').onpaste=e=>{
      const m=e.clipboardData?.getData('text')?.match(/[?&]room=([a-z2-9]{6})/i)
      if(m){e.preventDefault();$('code').value=m[1].toUpperCase()}
    }
    if(!touch&&!code)$('code').focus()
    $('joinForm').onsubmit=e=>{
      e.preventDefault()
      const code=$('code').value.trim().toUpperCase()
      if(!/^[A-Z2-9]{6}$/.test(code))return toast('请核对六位房间码')
      if(this.changeName())this.g.enter('join',false,code)
    }
    this.connection()
  }
  inviteHTML(code){
    return '<div class="inviteRow"><div>房间码 <b id="roomCode">'+code+'</b></div><button id="copy">'+icon('copy')+'复制邀请链接</button></div><input hidden readonly id="inviteURL" aria-label="邀请链接">'
  }
  async copy(){
    const field=$('inviteURL')
    if(!field)return
    const link=via()+'?room='+this.g.state.code
    field.value=link
    try{
      if(!navigator.clipboard)throw 0
      await navigator.clipboard.writeText(link)
    }catch{
      field.hidden=false;field.focus();field.select();field.setSelectionRange(0,link.length)
      let copied=false
      try{copied=document.execCommand('copy')}catch{}
      if(!copied)return toast('已选中完整链接，请手动复制',4200)
      field.hidden=true
    }
    toast('邀请链接已复制，发送给好友即可')
  }
  lobby(){
    const g=this.g,s=g.state
    if(['heroes','armory','archive','tuning'].includes(this.mode)){refreshQuartermaster(this);return}
    const key=JSON.stringify([s.players,s.host,s.tier])
    if(this.mode==='lobby'&&this.key===key)return
    const slots=Array.from({length:4},(_,slot)=>{
      const p=s.players.find(p=>p.slot===slot)
      if(!p)return '<button class="slot empty" data-empty><span>'+icon('plus')+'</span>邀请好友</button>'
      const a=heroes[p.hero]
      return '<div class="slot" style="--role:'+a.color+'">'+portrait(p.hero)+'<label>'+(!p.online?'重连中':p.id===s.host?'房主':'已加入')+'</label><div><strong>'+esc(p.name)+'</strong><small>'+a.name+' · '+a.role+(g.id===p.id?'　我':'')+'</small></div></div>'
    })
    this.open('lobby','远征小队',this.inviteHTML(s.code)+'<div class="squad">'+slots.join('')+'</div>'+this.difficulty(s.tier,!g.host)+'<div class="actions">'+
      '<button class="plain" id="leave">离开</button>'+action('heroPick','切换行者',false)+action('kitPick','军械库',false)+action('tuningPick','调校',false)+
      (g.host?action('start','开始远征'):'<span>等待房主出发</span>')+'</div><p>队伍最多四人，战斗中也可以通过链接加入。</p>','wide',false)
    this.key=key
    click('copy',()=>this.copy());click('heroPick',()=>this.characters());click('kitPick',()=>armory(this));click('tuningPick',()=>this.tuning())
    this.difficultyEvents(true)
    click('leave',()=>g.leave());click('start',()=>g.start(s.tier))
    for(const el of document.querySelectorAll('[data-empty]'))el.onclick=()=>this.copy()
  }
  loading(){
    this.open('loading','正在穿越裂境','<div class="loading"><img src="mark.svg" alt=""></div><p>准备战场与装备</p>','',false,true)
  }
  loadFailed(){
    this.open('failed','战场资源加载失败','<p>请检查网络连接，刷新后会尝试恢复席位。</p>'+action('retry','刷新重连')+'<button class="plain exit" id="quit">离开队伍</button>','',false)
    click('retry',()=>location.reload());click('quit',()=>this.g.leave())
  }
  ready(){
    const g=this.g,s=g.state
    if(this.mode==='ready'){
      txt('readyCount',s.players.filter(p=>p.ready).length+' / '+s.players.length+' 已准备')
      return
    }
    this.open('ready',maps[s.zone].name,'<p id="readyCount">准备就绪</p>'+action('ready','进入战斗')+'<p>'+(touch?'建议横屏游玩。':'点击后捕获鼠标，按 Esc 打开菜单。')+'</p>','',false,true)
    click('ready',()=>{g.controls.lock();g.ready()})
  }
  pause(){
    const g=this.g,s=g.state
    this.open('pause',s.solo?'远征暂停':'战斗菜单',(s.solo?'':this.inviteHTML(s.code)+'<p>队伍仍在战斗</p>')+
      '<p>'+esc(summary(g.me))+'</p>'+action('resume','继续战斗')+action('spoils','军械战利品',false)+action('journal','裂境档案',false)+action('options','设置',false)+action('keys','操作指南',false)+'<button class="plain exit" id="quit">退出远征</button>','',false)
    click('copy',()=>this.copy());click('resume',()=>g.resume());click('keys',()=>this.guide());click('options',()=>this.settings());click('quit',()=>g.leave())
    click('spoils',()=>spoils(this));click('journal',()=>this.archive())
  }
  difficulty(tier,locked=false){
    return '<div class="routes difficulty"><b>远征难度</b>'+tiers.map((v,i)=>'<button data-tier="'+i+'" class="'+(i===tier?'chosen':'')+'" '+(locked?'disabled':'')+'>'+v.name+'</button>').join('')+'<small>'+tiers[tier].info+'</small></div>'
  }
  difficultyEvents(team=false){
    const g=this.g
    for(const el of document.querySelectorAll('[data-tier]'))el.onclick=()=>{
      const tier=+el.dataset.tier
      g.opts.tier=tier;g.save()
      if(team)g.send({type:'difficulty',tier})
      else{
        for(const b of el.parentNode.querySelectorAll('button'))b.classList.toggle('chosen',b===el)
        el.parentNode.querySelector('small').textContent=tiers[tier].info
      }
    }
  }
  settings(){
    const g=this.g,o=g.opts
    const slider=(id,label,min,max,scale=1)=>'<label class="line">'+label+'<input type="range" min="'+min+'" max="'+max+'" value="'+Math.round(o[id]*scale)+'" id="'+id+'" aria-label="'+label+'"><b id="'+id+'Text">'+Math.round(o[id]*scale)+'</b></label>'
    this.open('settings','设置',(!g.state?this.difficulty(o.tier):'')+'<div class="line"><span>画面品质</span><div class="qualities">'+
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
    desc();this.difficultyEvents()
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
    click('toggle',()=>this.mute());click('done',()=>this.back())
  }
  guide(){
    this.open('guide','操作指南',rows(help)+'<p>沿光柱前进，两侧据点任选先后。踏上风跃台跳到对岸，也可走桥面或桥下。桥心风泉能补满全队弹匣，刷新冲刺和技能。</p><p>清完前哨可绕行两翼。瞄准巡逻哨兵可远程开战。靠近猎钟并射击钟心，在高地挑战逐光鳐，或在谷地迎战刃卫。每张图全队只能选一处，也可直接通过。</p><p>绯翎隼侧飞时会连发三枚火羽，第二枚会预判走位。变向避开落点，或集火额晶打断连射。已经出手的火羽仍会落地。</p><p>山脊后方有三条路。金旗高路适合远射，青旗低路藏有全队风泉，中路直达首领。持续暴露会引来齐射，躲入掩体能消除警觉。</p><p>每张图深处都有首领。射击弱点打断蓄力，霸体时闪避。按提示跳过震波或旋转火刃，击落追踪弹，躲开光带。紫链出现时优先击杀守卫。</p><p>拾取绿色补给和金色增伤核心。队友倒地时靠近并持续救援。共享复起耗尽后，全队倒地将结束远征。</p>'+action('got','明白了'))
    click('got',()=>this.codex())
  }
  records(){
    const b=this.g.opts.records
    this.open('records','远征记录',rows([['完成远征',b.runs],['日蚀神像讨伐',b.wins],['累计击杀',b.kills],['救起队友',b.saves],['最快通关',b.best?clock(b.best):'—']])+'<p>战绩保存在本机浏览器，包含单人和组队远征。</p>')
  }
  codex(){
    this.open('codex','战斗手册',action('codexGuide','操作指南',false)+'<div class="subhead">武器</div>'+rows(guns.map(w=>[w.name+' · '+({shock:'电弧',ember:'灼焰',frost:'寒蚀'})[w.element],w.type+' / '+w.alt.name]))+
      '<p>蓝盾先于黄甲吸收伤害。短时间内改用另一种属性，或让队友接力：电弧＋灼焰过载破盾，灼焰＋寒蚀闪燃波及近处敌人，寒蚀＋电弧碎晶破甲。队友接连命中首领弱点也更容易破招。</p>'+
      '<div class="subhead">守卫</div>'+rows(Object.values(enemyRoles).map(m=>[m.name,m.summary]))+
      '<div class="subhead">精英词缀</div>'+rows(Object.values(enemyAffixes).map(m=>[m.name,m.description]))+
      '<div class="subhead">区域首领</div>'+rows(guardians.map(b=>[b.name,b.lesson]))+'<p>首领警觉时，距离至少 32 米，首枪命中弱点可额外削减 4% 生命，并打断齐射。远处连续开火会暴露阵地，红圈出现后立即换位，等第二击落下再回来。</p><p>金色光环代表精英。每拾取一枚太阳核心，全队增加 9.5% 基础伤害，持续到本局结束。紫色连线为首领提供减伤，优先击杀连线守卫。</p><p>焚轮会扫过桥面和桥下，看到起跳提示再跳，落地后留意第二次扫击。火刃转动时，集中射击熔锋的面甲可以打断焚轮。</p><p>蚀日裁决蓄力时，集中射击胸核可为全队打断。也可前往小地图标出的青色方框，躲在石柱后，直到「已遮蔽」倒计时结束。</p><p>赫曜残血时会召来追日镜。紫带追踪，转红后横移，第二次会预判走位。射中镜心三发，或用星轨命中一次，即可解除这面镜子的剩余攻击。队友也能帮忙。</p>','settings')
    click('codexGuide',()=>this.guide())
  }
  archive(){
    const {archive,endings}=this.g.opts
    const entries=expeditionRegions.map((r,i)=>{
      const ids=Object.keys(expeditionCollectibles).filter(id=>id.startsWith(r.key+':'))
      const count=ids.filter(id=>archive.includes(id)).length
      return '<details class="archiveLeaf" '+(count?'open':'')+'><summary>'+maps[i].name+' <small>'+count+' / '+ids.length+'</small></summary>'+
        ids.map(id=>archive.includes(id)?'<article><b>'+expeditionCollectibles[id].title+'</b><p>'+expeditionCollectibles[id].text+'</p></article>':
          '<article class="emptyLeaf">'+(id.endsWith(':lore')?'尚未完成区域求记':id.endsWith(':finale')?'尚未记录守关者终章':'沿途尚有残页')+'</article>').join('')+'</details>'
    })
    this.open('archive','裂境档案','<div class="archiveLead">风标 · 潮谱 · 炉火 · 星砂 <b>'+archive.length+' / '+Object.keys(expeditionCollectibles).length+'</b></div>'+
      '<p>前人留了几条回家的路。肃清支路、探查异象或击败守关者，就能补全地图。档案与结局记录保存在本机。</p>'+entries.join('')+
      '<div class="subhead">归路终章　'+endings.length+' / '+Object.keys(expeditionEndings).length+'</div>'+Object.entries(expeditionEndings).map(([id,e])=>
        endings.includes(id)?'<article class="endingNote"><b>'+e.name+'</b><p>'+e.text+'</p></article>':'<div class="emptyLeaf">未记录终章</div>').join(''),'settings')
  }
  tuning(){talents(this)}
  station(kind){
    const g=this.g
    if(!g.active()||!g.me.hp)return
    if(kind==='spoils')return spoils(this)
    if(g.state.phase!=='forge')return
    if(kind==='blessing'){g.audio.action('vault');this.forge()}
    else if(kind==='smithy')smithy(this)
    else if(kind==='peddler')peddler(this)
  }
  page(next){
    this.nextStep=next
    $('draftPage').hidden=next;$('routePage').hidden=!next
    $('panel').scrollTop=0
    txt('dialogTitle',next?'刻下归途':'启封圣匣')
    this.forgeControls()
  }
  highlight(i){
    const p=this.g.me
    if(this.choosing||!this.g.online||p?.choice!==null)return
    if(!Number.isInteger(i)||p.options[i]===undefined)return
    if(this.nextStep)return
    this.chosen=i;this.risk=false;this.forgeControls()
    document.querySelectorAll('[data-choice]').forEach(el=>{
      const chosen=+el.dataset.choice===i
      el.classList.toggle('chosen',chosen);el.setAttribute('aria-pressed',String(chosen))
    })
  }
  engrave(i){
    if(this.choosing||!this.g.online||this.g.me?.choice!==null||!(this.g.me.blueprints?.[i]>=0))return
    this.etch=this.g.me.blueprints[i]
    document.querySelectorAll('[data-rune]').forEach(el=>el.classList.toggle('chosen',+el.dataset.rune===i))
  }
  clearForgePending(){
    clearTimeout(this.forgeTimer)
    this.forgeTimer=null;this.forgePending='';this.choosing=false
  }
  waitForForge(type){
    this.clearForgePending()
    this.forgePending=type;this.choosing=true
    const offer=this.forgeOffer
    this.forgeControls();refreshQuartermaster(this)
    this.forgeTimer=setTimeout(()=>{
      if(this.mode!=='forge'||this.forgeOffer!==offer||this.forgePending!==type)return
      this.clearForgePending()
      if(this.g.state?.phase==='forge'&&this.g.me?.choice===null){
        this.g.controls.release()
        this.forgeControls();refreshQuartermaster(this)
        toast(type==='reroll'?'刷新尚未确认，请重试；剩余次数以服务器为准':'选择尚未确认，请重试',3600)
      }
    },6000)
  }
  forgeControls(){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||!p)return
    const selected=p.choice!==null,pending=!!this.forgePending,options=p.options||[],budget=Math.max(0,p.rerolls??0)
    const blocked=!g.online||p.online===false||selected||pending
    this.choosing=selected||pending
    document.querySelectorAll('[data-choice],[data-route],[data-rune]').forEach(el=>{
      el.disabled=blocked||(el.hasAttribute('data-rune')&&!(p.blueprints?.[+el.dataset.rune]>=0))
    })
    const refresh=$('reroll'),pick=$('pick')
    if(refresh){
      refresh.disabled=blocked||(!budget&&(g.inventory?.coins??0)<draftCost)||!options.length
      refresh.setAttribute('aria-busy',String(this.forgePending==='reroll'))
      html('reroll',icon('reload')+(this.forgePending==='reroll'?'刷新中':'刷新祝福')+(budget?' · 免费 ×'+budget:' · '+draftCost+' 铸币'))
    }
    if($('skipDraft'))$('skipDraft').disabled=blocked||!options.length
    if(pick){
      pick.disabled=blocked;pick.setAttribute('aria-busy',String(this.forgePending==='choice'))
      txt('pick',this.forgePending==='choice'?'确认中…':this.risk&&!this.nextStep?'再次确认 · 接受双刃代价':
        this.nextStep?(this.skipping?'放弃祝福，领取铸币并出发':'确认铭刻并出发'):s.cleared?'下一步 · 铭刻':options.length?'携带祝福继续战斗':'继续战斗')
    }
    txt('rerollHint',!g.online||p.online===false?'重连后可操作':selected?'已确认祝福':pending?'等待服务器确认…':!options.length?'已满级，无需刷新':'持有 '+(g.inventory?.coins??0)+' 铸币　·　同系 2 / 4 件触发共鸣')
    const hint=selected?'等待队友':this.forgePending==='reroll'?'正在刷新祝福':pending?'正在确认选择':!options.length?(touch?'可直接继续':'Enter 继续'):
      this.nextStep?(touch?'选择铭刻':'Z / X / C 铭刻　Enter 确认'):touch?'点选祝福':'1 / 2 / 3 祝福　Enter 确认'
    txt('timer',hint+(s.solo?'':'　·　'+s.left+' 秒'))
  }
  forge(){
    const g=this.g,s=g.state,p=g.me,selected=p.choice!==null,fork=!s.act&&s.cleared,options=p.options||[]
    // Offer identity deliberately excludes kit: smithing must not reset the draft.
    const offer=JSON.stringify([s.code,s.run,s.epoch,p.id,p.offerRev])
    if(this.mode!=='forge'||this.forgeOffer!==offer){
      this.clearForgePending();this.forgeOffer=offer
      this.chosen=0;this.route=p.vote||1;this.skipping=this.risk=this.nextStep=false
      const weapon=weaponId(p)
      this.etch=p.etch??(p.blueprints?.[weapon]>=0?p.blueprints[weapon]:p.blueprints?.find(n=>n>=0))
    }else if(selected)this.clearForgePending()
    this.choosing=selected||!!this.forgePending
    if(selected&&p.etch!=null)this.etch=p.etch
    const key=JSON.stringify([offer,options,p.choice,s.zone,s.group,p.offerRev,p.rerolls,p.mods])
    if(this.mode!=='forge'||this.key!==key){
      const roman=['0','I','II','III']
      const labels=options.map((n,i)=>{
        const b=boons[n],rank=p.mods?.[n]||0,next=Math.min(b.max,rank+1),awakening=b.kind==='awakening'
        const dual=b.kind==='relic',kind=awakening?'awakening':dual?'dual-edge':'common'
        const level=awakening?(rank>=b.max?'觉醒 '+roman[rank]+' 阶 · 满级':(rank?'觉醒 '+roman[rank]+' 阶':'未觉醒')+' → '+roman[next]+' 阶'):
          rank>=b.max?'等级 '+rank+' / '+b.max+' · 满级':'等级 '+rank+' → '+next+' / '+b.max
        const chosen=selected?n===p.choice:i===this.chosen
        const tag=buildTag(n),link=buildLink(p,n)
        return '<button type="button" data-choice="'+i+'" data-boon-kind="'+kind+'" aria-pressed="'+chosen+'" class="gift '+(chosen?'chosen':'')+'"><span>0'+(i+1)+'　·　'+(tag||b.category)+'</span>'+icon(boonIcons[n])+'<b>'+b.name+'</b><small class="boonKind">'+(awakening?'职业觉醒':dual?'双刃 · 需确认代价':rank?'进阶 · '+b.category:'祝福 · '+b.category)+'</small><small class="boonRank">'+level+'</small><p>'+b.info+'</p><small class="synergy">'+esc(link)+'</small></button>'
      })
      const routes=[1,2].map(i=>'<button data-route="'+i+'" class="'+(this.route===i?'chosen':'')+'">'+expeditionForks[i].name+' · '+maps[i].name+(i===1?' · 复起 +1':' · 增伤 +9.5%')+'</button>').join('')
      const gear=s.cleared?'<div class="engraveTitle">额外选择一项武器铭刻</div><div class="inscriptions">'+(p.blueprints||[]).map((n,i)=>{
        const text=n<0?'铭刻已满':runes[n].info
        return '<button data-rune="'+i+'" class="'+(this.etch===n?'chosen':'')+'"><b>'+(touch?'':'ZXC'[i]+'　')+guns[i].name+' · '+(runes[n]?.name||'完成')+'</b><small>'+text+'</small></button>'
      }).join('')+'</div>':''
      const gifts=options.length?'<div class="gifts">'+labels.join('')+'</div>':'<div class="forgeEmpty" role="status">'+icon('done')+'<b>祝福已满级</b><p>暂无可选祝福，仍可整理装备'+(s.cleared?'与铭刻':'')+'，然后继续远征。</p></div>'
      const waiting='<div class="forgeEmpty">'+icon('done')+'<b>'+(p.choice===-2?'已兑换铸币':boons[p.choice]?.name??'已准备')+'</b><p>等待队友完成选择</p></div>'
      const draft='<section id="draftPage"><div class="forgeRefresh"><p id="rerollHint" aria-live="polite"></p><button id="reroll" type="button" aria-describedby="rerollHint"></button></div>'+gifts+
        (options.length?'<button id="skipDraft">放弃本次祝福　+'+skipCoins+' 铸币</button>':'')+'</section>'
      const destination='<section id="routePage" hidden>'+gear+(fork?'<div class="routes"><b>路线投票</b>'+routes+'</div>':'')+
        '<button id="revise">← 返回祝福</button></section>'
      this.open('forge',selected?'整装待发':'启封圣匣',(selected?waiting:draft+destination+action('pick','确认祝福'))+'<p id="timer"></p>','wide',!selected,selected)
      this.key=key
      document.querySelectorAll('[data-rune]').forEach(el=>el.onclick=()=>this.engrave(+el.dataset.rune))
      document.querySelectorAll('[data-choice]').forEach(el=>el.onclick=()=>this.highlight(+el.dataset.choice))
      document.querySelectorAll('[data-route]').forEach(el=>{
        el.onclick=()=>{
          if(this.choosing||!g.online||g.me?.choice!==null)return
          this.route=+el.dataset.route;document.querySelectorAll('[data-route]').forEach(x=>x.classList.toggle('chosen',x===el))
        }
      })
      click('reroll',()=>this.reroll());click('pick',()=>this.pick())
      click('skipDraft',()=>this.pick(true));click('revise',()=>this.page(false))
      if(!selected)this.page(false)
    }
    this.forgeControls()
  }
  reroll(){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||p?.choice!==null||this.choosing||!g.online||p.online===false||(!p.rerolls&&(g.inventory?.coins??0)<draftCost)||!p.options?.length)return
    this.waitForForge('reroll')
    g.send({type:'reroll',paid:!p.rerolls,run:s.run,epoch:s.epoch,rev:p.offerRev})
  }
  pick(skip=false){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||p?.choice!==null||this.choosing||!g.online||p.online===false)return
    if(!this.nextStep)this.skipping=skip
    const n=this.skipping?-2:p.options?.length?p.options[this.chosen]:-1
    if(boons[n]?.kind==='relic'&&!this.risk){
      this.risk=true;this.forgeControls()
      toast('双刃 · '+boons[n].info,4200);return
    }
    if(s.cleared&&!this.nextStep){this.page(true);return}
    if(n===undefined)return
    this.waitForForge('choice');g.controls.lock()
    g.send({type:'choice',skip:this.skipping,run:s.run,epoch:s.epoch,rev:p.offerRev,n,route:this.route,etch:this.etch})
  }
  result(){
    const g=this.g,s=g.state,p=g.me
    if(['heroes','armory','archive','tuning'].includes(this.mode)){refreshQuartermaster(this);return}
    const key=JSON.stringify([s.host,s.players.map(q=>[q.id,q.online,q.hero])])
    if(this.mode==='result'&&key===this.key)return
    const won=s.phase==='won'
    const ending=won&&expeditionEndings[s.ending]
    this.open('result',ending?.name??(won?'日蚀消散':'远征失利'),'<p>'+maps[s.zone].name+'　·　'+clock(s.time)+'　·　'+tiers[s.tier].name+'</p>'+(ending?'<article class="endingNote"><b>归路终章</b><p>'+ending.text+'</p></article>':'')+
      '<div class="resultTable"><div><span>行者</span><span>击杀</span><span>伤害</span><span>破招</span><span>救援</span></div>'+
      s.players.map(q=>'<div><span>'+esc(q.name)+'</span><span>'+q.kills+'</span><span>'+q.damage+'</span><span>'+q.breaks+'</span><span>'+q.saves+'</span></div>').join('')+'</div>'+
      '<p>命中率 '+Math.round(100*p.hits/Math.max(1,p.shots))+'%　弱点命中 '+p.crits+'　技能 '+p.casts+'</p><p>'+summary(p)+'</p>'+
      (g.host?action('retry','再来一局')+(won&&s.tier<2?action('hard','挑战'+tiers[s.tier+1].name+'难度',false):''):'<p>等待房主开启下一局</p>')+
      '<div class="actions"><button id="change" class="plain">切换行者</button><button id="resultKit" class="plain">军械库</button><button id="resultTune" class="plain">调校</button><button id="resultArchive" class="plain">档案</button><button id="exit" class="plain">返回大厅</button></div>','settings',false)
    this.key=key
    click('retry',()=>g.start(s.tier));click('hard',()=>g.start(s.tier+1));click('change',()=>this.characters());click('resultKit',()=>armory(this));click('resultTune',()=>this.tuning());click('resultArchive',()=>this.archive());click('exit',()=>g.leave())
  }
}
