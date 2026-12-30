import {heroes,boons,runes,school} from '../shared/rules.js'
import {icon,decorate,skillIcon,boonIcons} from './icons.js'
import {$,txt,html,show,click,clock,esc,toast,summary} from './dom.js'
import {touch} from './controls.js'
import {nearCamp} from '../shared/camp.js'
import {tiers,buildTag,buildLink,draftCost,skipCoins} from '../shared/buildcraft.js'
import {equippedGun} from '../shared/weapons.js'
import {disciplines,metaProgress} from '../shared/disciplines.js'
const action=(id,label,light=true)=>'<button id="'+id+'" class="action '+(light?'warm':'')+'">'+label+'</button>'
const portrait=i=>'<i class="portrait h'+i+'"></i>'
const via=()=>new URL('./',location.href).href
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
    click('armory',()=>this.panel('armory'))
    click('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('浏览器当前无法全屏')}})
    click('host',()=>g.enter('create'))
    click('solo',()=>g.enter('create',true))
    click('join',()=>this.join())
    click('select',()=>this.characters())
    click('menu',()=>g.pause())
    click('campReady',()=>this.readyCamp())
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
    if(this.g.state?.phase==='forge'){
      show('announce',false);show('toast',false)
    }
    if(mode!=='forge'){this.clearForgePending();this.forgeOffer=''}
    this.mode=mode;this.key='';this.hiveReturn=null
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
    this.mode='';this.key='';this.hiveReturn=null;show('curtain',false);$('panel').replaceChildren()
  }
  back(){
    if(this.mode==='graphics')return
    const g=this.g,combatLoot=this.mode==='spoils'&&g.state?.phase==='play'&&!g.state.paused
    if(g.state?.phase==='forge'){
      if(this.mode==='forge'&&this.choosing)return
      if(this.mode==='forge'&&this.nextStep){this.page(false);return}
      this.hide();g.controls.lock();return
    }
    if(['lobby','forge','result','ready','loading','failed','connecting'].includes(this.mode))return
    if(this.mode==='pause'){g.resume();return}
    if(this.hiveReturn)return this.hiveReturn()
    if(this.mode==='hiveTrial')g.clearURL()
    if(this.mode==='join'&&g.invite)g.clearURL()
    this.hide()
    if(g.state?.phase==='lobby')this.lobby()
    else if(g.state?.phase==='play'){if(combatLoot)g.resume();else g.pause()}
    else if(g.state)this.result()
  }
  connection(){
    const g=this.g
    if(this.mode==='hiveTrial')this.panels.hiveConnection(this)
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
    this.open('profile','修改昵称','<form id="editName"><input id="name" maxlength="12" autocomplete="off" aria-label="昵称"><p>队友会看到你的昵称，请勿填写真实姓名。</p>'+action('save','确认')+'</form>')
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
    ).join('')+'</div><p>'+(g.state?.hiveTrial?'试炼中，所有人开局都用「蜂巢」。':'点击行者即可选用。军械库选起手枪，捡枪填满 2 号位。3 号固定手枪。')+action('heroTuning','出征星图',false)+'</p>','wide')
    click('heroTuning',()=>this.tuning())
    for(const el of document.querySelectorAll('[data-hero]'))el.onclick=()=>{
      g.opts.hero=Number(el.dataset.hero);g.save();this.homeHero()
      if(g.state)g.send({type:'hero',hero:g.opts.hero})
      this.back()
    }
  }
  join(code=''){
    this.open('join',code?'收到远征邀请':'加入队伍','<form id="joinForm"><label>六位房间码<input id="code" aria-label="房间码" maxlength="6" autocomplete="off" placeholder="输入房间码" spellcheck="false"></label><label>你的昵称<input id="name" aria-label="昵称" maxlength="12" autocomplete="off"></label>'+action('confirm','加入队伍')+'<p id="joinNote">'+(code?'房间码已填好。确认昵称后，点击「加入队伍」。':'也可以在房间码一栏粘贴邀请链接。')+'</p></form>')
    $('joinForm').insertAdjacentHTML('beforeend','<div class="version-row"><small id="join-version-label"></small><button id="join-version-action" type="button" aria-live="polite"></button></div>')
    this.g.showJoinVersion?.()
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
      if(!/^[A-Z2-9]{6}$/.test(code))return toast('房间码为 6 位，只能用字母和数字 2 至 9')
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
    if(['heroes','armory','archive','tuning'].includes(this.mode)){this.panels?.refreshQuartermaster(this);return}
    const key=JSON.stringify([s.players,s.host,s.tier,s.hiveTrial])
    if(this.mode==='lobby'&&this.key===key)return
    const slots=Array.from({length:4},(_,slot)=>{
      const p=s.players.find(p=>p.slot===slot)
      if(!p)return '<button class="slot empty" data-empty><span>'+icon('plus')+'</span>邀请好友</button>'
      const a=heroes[p.hero]
      return '<div class="slot" style="--role:'+a.color+'">'+portrait(p.hero)+'<label>'+(!p.online?'重连中':p.id===s.host?'房主':'已加入')+'</label><div><strong>'+esc(p.name)+'</strong><small>'+a.name+' · '+a.role+(g.id===p.id?'　我':'')+'</small></div></div>'
    })
    this.open('lobby',s.hiveTrial?'蜂巢试炼 · 远征小队':'远征小队',this.inviteHTML(s.code)+'<div class="squad">'+slots.join('')+'</div>'+this.difficulty(s.tier,!g.host)+'<div class="actions">'+
      '<button class="plain" id="leave">离开</button>'+action('heroPick','切换行者',false)+(s.hiveTrial?'':action('kitPick','军械库',false))+action('tuningPick','星图',false)+
      (g.host?action('start','开始远征'):'<span>等待房主开始</span>')+'</div><p>'+(s.hiveTrial?'开局武器固定为「蜂巢」。在第一个营地打开圣匣，选择改造。':'最多 4 人，房主选难度。朋友可用邀请链接中途加入。')+'</p>','wide',false)
    this.key=key
    click('copy',()=>this.copy());click('heroPick',()=>this.characters());click('kitPick',()=>this.panel('armory'));click('tuningPick',()=>this.tuning())
    this.difficultyEvents(true)
    click('leave',()=>g.leave());click('start',()=>g.start(s.tier))
    for(const el of document.querySelectorAll('[data-empty]'))el.onclick=()=>this.copy()
  }
  loading(){
    this.open('loading','正在穿越裂境','<div class="loading"><img src="mark.svg" alt=""></div><p>正在加载地图和装备</p>','',false,true)
  }
  graphicsLost(){
    this.open('graphics','画面暂时中断','<p>画面恢复后会自动重连。也可以点「刷新重连」，尝试回到本局。</p>'+action('retry','刷新重连'),'',false)
    click('retry',()=>location.reload())
  }
  loadFailed(slow=false){
    const detail=slow?'下载完成后会自动进入。等得太久，可以点「刷新重连」。':'请检查网络，再点「刷新重连」尝试回到本局。'
    this.open('failed',slow?'战场加载较慢':'战场资源加载失败','<p>'+detail+'</p>'+action('retry','刷新重连')+'<button class="plain exit" id="quit">离开队伍</button>','',false)
    click('retry',()=>location.reload());click('quit',()=>this.g.leave())
  }
  ready(){
    const g=this.g,s=g.state
    if(this.panels.favorReady?.(this))return true
    if(this.mode==='ready'){
      txt('readyCount',s.players.filter(p=>p.ready).length+' / '+s.players.length+' 已准备')
      return
    }
    this.open('ready',this.panels.maps[s.zone].name,'<p id="readyCount">准备就绪</p>'+action('ready','进入战斗')+'<p>'+(touch?'建议横屏游玩。':'进入后移动鼠标转身，按 Esc 打开菜单。')+'</p>','',false,true)
    click('ready',()=>{g.controls.lock();g.ready()})
  }
  pause(){
    const g=this.g,s=g.state
    this.open('pause',s.solo?'远征暂停':'战斗菜单',(s.solo?'':this.inviteHTML(s.code)+'<p>联机时打开菜单不会暂停战斗</p>')+
      '<p>'+esc(summary(g.me))+'</p>'+action('resume','继续战斗')+action('spoils','背包',false)+action('journal','裂境档案',false)+action('options','设置',false)+action('keys','操作指南',false)+'<button class="plain exit" id="quit">退出远征</button>','',false)
    this.panels.runDetails(g)
    click('copy',()=>this.copy());click('resume',()=>g.resume());click('keys',()=>this.guide());click('options',()=>this.settings());click('quit',()=>g.leave())
    click('spoils',()=>this.panel('spoils'));click('journal',()=>this.archive())
  }
  difficulty(tier,locked=false){
    return '<div class="routes difficulty" role="group" aria-label="远征难度"><b>远征难度</b><small aria-live="polite">'+tiers[tier].info+'</small>'+
      tiers.map((v,i)=>'<button data-tier="'+i+'" aria-pressed="'+(i===tier)+'" class="'+(i===tier?'chosen':'')+'" '+(locked?'disabled':'')+'>'+v.name+'</button>').join('')+'</div>'
  }
  difficultyEvents(team=false){
    const g=this.g
    for(const el of document.querySelectorAll('[data-tier]'))el.onclick=()=>{
      if(el.disabled||team&&!g.host)return
      const tier=+el.dataset.tier
      g.opts.tier=tier;g.save()
      if(team)g.send({type:'difficulty',tier})
      else{
        for(const b of el.parentNode.querySelectorAll('button')){
          b.classList.toggle('chosen',b===el)
          b.setAttribute('aria-pressed',String(b===el))
        }
        el.parentNode.querySelector('small').textContent=tiers[tier].info
      }
    }
  }
  async panel(name){
    if(this.panels)return this.panels[name](this)
    const mode=this.mode,phase=this.g.state?.phase,ticket=this.panelTicket={}
    try{await this.loadPanels()}
    catch{toast('界面加载失败，请刷新后重试');return}
    if(ticket===this.panelTicket&&mode===this.mode&&phase===this.g.state?.phase&&!this.g.busy)this.panels[name](this)
  }
  loadPanels(){
    return this.panelLoad??=import('./panels.js').then(mod=>{mod.cleanArchive(this.g.opts);return this.panels=mod})
  }
  hiveTrial(){return this.panel('hiveTrial')}
  settings(){this.panel('settings')}
  guide(){this.panel('guide')}
  archive(){this.panel('archive')}
  records(){this.panel('records')}
  codex(){this.panel('codex')}
  tuning(){this.panel('talents')}
  camp(previous){
    const g=this.g,p=g.me,s=g.state,claimed=p.choice!==null
    const team=s.players.filter(q=>q.online)
    txt('campTime',s.solo?'自由整备':'准备 '+team.filter(q=>q.campReady).length+'/'+team.length)
    txt('campWallet',(g.inventory?.coins??'—')+' 铸币')
    txt('campChest',claimed?'回顾':'圣匣')
    show('campReady',claimed)
    if(!claimed){
      if(this.mode==='forge')this.forge()
      return
    }
    // Only the original claim closes the draft. Later snapshots must leave
    // a shop, inventory or ground interaction alone, even while ready.
    if(this.mode==='forge'){this.hide();g.controls.lock()}
    const ready=$('campReady')
    txt('campAction',s.solo?'出发':p.campReady?'取消准备':'准备出发')
    ready.classList.toggle('waiting',!!p.campReady)
    if(previous?.choice===null){
      g.audio.action('vault')
      this.campReceipt()
    }else if(previous&&previous.campReady!==p.campReady){
      toast(p.campReady?'已准备 · 等候期间仍可走动和交易':'已取消准备 · 仍可购物和升级',1800)
    }
  }
  campReceipt(){
    const p=this.g.me,b=boons[p.choice],r=runes[p.etch]
    const reward=p.choice===-2?'已兑换 '+skipCoins+' 铸币':b?'已领取 '+b.name:'已完成整备'
    const route=this.g.state.cleared&&!this.g.state.solo?' · 已投给选项 '+p.vote:''
    toast(reward+(r?' · 铭刻 '+r.name:'')+route,2600)
  }
  readyCamp(){
    const g=this.g,p=g.me,s=g.state
    if(!g.active()||s.phase!=='forge'||!p.hp)return
    if(p.choice===null)return this.station('blessing')
    // Set, never invert on the server. Duplicate taps before a snapshot
    // arrives request the same state for this seat and draft revision.
    if(!p.campReady)g.controls.lock()
    g.send({type:'campReady',run:s.run,epoch:s.epoch,rev:p.offerRev,ready:!p.campReady})
  }
  station(kind){
    const g=this.g
    if(!g.active()||!g.me.hp)return
    if(kind==='spoils')return this.panel('spoils')
    if(g.state.phase!=='forge')return
    if(!nearCamp(g.me,g.me.stations,g.map)){
      toast('沿指引走到营地，再与摊位互动',1600)
      return
    }
    // Opening a panel stops input batching. Deliver the last predicted
    // step across the interaction boundary before any draft or purchase.
    g.flushInputs()
    if(kind==='blessing'){
      if(g.me.choice!==null)return this.campReceipt()
      g.audio.action('vault');this.forge()
    }
    else if(kind==='smithy')this.panel('smithy')
    else if(kind==='peddler')this.panel('peddler')
  }
  page(next){
    this.nextStep=next
    if(next&&$('forkToggle')?.getAttribute('aria-expanded')==='true')$('forkToggle').click()
    if($('forgeForks'))$(next?'routePage':'draftPage').prepend($('forgeForks'))
    if(!next)this.skipping=this.risk=false
    show('draftPage',!next);show('routePage',next)
    show('revise',next)
    show('reroll',!next);show('rerollHint',!next)
    if($('skipDraft'))show('skipDraft',!next)
    txt('dialogTitle',next?'抉择与铭刻':'启封圣匣')
    $('awBody').scrollTop=0
    this.forgeControls()
  }
  highlight(i){
    const p=this.g.me
    if(this.choosing||!this.g.online||p?.online===false||p?.choice!==null||this.nextStep)return
    if(!Number.isInteger(i)||p.options?.[i]===undefined)return
    this.chosen=i;this.risk=false
    document.querySelectorAll('[data-choice]').forEach(el=>{
      const chosen=+el.dataset.choice===i
      el.classList.toggle('chosen',chosen);el.setAttribute('aria-pressed',String(chosen))
    })
    this.forgeControls()
  }
  engrave(i){
    const p=this.g.me
    if(this.choosing||!this.nextStep||!this.g.online||p?.online===false||p?.choice!==null||!(p.blueprints?.[i]>=0))return
    this.etch=p.blueprints[i]
    document.querySelectorAll('[data-rune]').forEach(el=>{
      const chosen=+el.dataset.rune===i
      el.classList.toggle('chosen',chosen);el.setAttribute('aria-pressed',String(chosen))
    })
  }
  clearForgePending(){
    clearTimeout(this.forgeTimer)
    this.forgeTimer=null;this.forgePending='';this.choosing=false
  }
  waitForForge(type){
    this.clearForgePending()
    this.forgePending=type;this.choosing=true
    const offer=this.forgeOffer
    this.forgeControls();this.panels?.refreshQuartermaster(this)
    this.forgeTimer=setTimeout(()=>{
      if(this.mode!=='forge'||this.forgeOffer!==offer||this.forgePending!==type)return
      this.clearForgePending()
      if(this.g.state?.phase==='forge'&&this.g.me?.choice===null){
        this.forgeControls();this.panels?.refreshQuartermaster(this)
        toast(type==='reroll'?'未收到刷新结果，请先查看剩余次数':'未收到领取结果，请重试',3600)
      }
    },6000)
  }
  forgeControls(){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||!p)return
    const offline=!g.online||p.online===false,options=p.options||[],budget=Math.max(0,p.rerolls??0)
    this.choosing=p.choice!==null||!!this.forgePending
    const blocked=offline||this.choosing
    document.querySelectorAll('[data-choice],[data-route],[data-rune],.hiveOptions [data-hive]').forEach(el=>{
      el.disabled=blocked||(el.hasAttribute('data-rune')&&!(p.blueprints?.[+el.dataset.rune]>=0))
    })
    if($('forgeForks'))$('forgeForks').disabled=blocked
    if($('ballotCount'))this.panels.tally(s)
    $('close').disabled=this.choosing
    $('revise').disabled=this.choosing
    if($('skipDraft'))$('skipDraft').disabled=blocked
    const refresh=$('reroll'),roll=this.forgePending==='reroll',coins=g.inventory?.coins??0
    refresh.disabled=blocked||(!budget&&coins<draftCost)||!options.length
    refresh.setAttribute('aria-busy',String(roll))
    html('reroll',icon('reload')+(roll?'刷新中…':'刷新'+(budget?' · 免费 ×'+budget:' · '+draftCost+' 铸币')))
    txt('rerollHint',!budget&&coins<draftCost?'铸币不足':coins+' 铸币')
    const casting=this.forgePending==='choice',n=options[this.chosen],b=boons[n]
    const danger=this.risk&&!this.nextStep&&!this.skipping
    const pick=$('pick')
    pick.disabled=blocked
    pick.setAttribute('aria-busy',String(casting))
    pick.classList.toggle('awRisk',danger)
    txt('awAction',offline?'等待重连':casting?'领取中…':roll?'正在刷新':danger?'再次确认双刃代价':
      this.nextStep?'确认领取':s.cleared?'下一步 · 抉择与铭刻':b?'领取「'+b.name+'」':'返回营地')
    txt('awSelection',this.skipping?'放弃祝福 · +'+skipCoins+' 铸币':b?'已选 · '+b.name:'祝福已满级')
    txt('awAfter',danger?'请先核对双刃代价':s.solo?'领取后可购物，点「出发」继续':'领取后可购物，再点「准备出发」')
    txt('timer',s.solo?'':'全员准备后出发')
    txt('awKeys',this.nextStep?'Z / X / C 铭刻　Enter 确认':'1 / 2 / 3 选祝福　Enter 确认')
    if(b&&$('awDetail')){
      const detail=$('awDetail')
      detail.classList.toggle('awRisk',danger)
      if(detail.dataset.boon!==String(n)){
        detail.dataset.boon=n
        html('awIcon',icon(boonIcons[n]))
        txt('awName',b.name)
        txt('awEffect',b.info)
        txt('awLink',buildTag(n)+' · '+buildLink(p,n))
      }
    }
  }
  forge(){
    const g=this.g,s=g.state,p=g.me
    if(s?.phase!=='forge'||p?.choice!==null){this.clearForgePending();return}
    // A new offer invalidates the selection, not the independent weapon draft.
    const options=p.options||[],offer=JSON.stringify([s.code,s.run,s.epoch,s.group,s.cleared,p.id,p.offerRev])
    if(this.mode!=='forge'||this.forgeOffer!==offer){
      this.clearForgePending();this.forgeOffer=offer
      this.chosen=0;this.route=p.vote||1;this.skipping=this.risk=this.nextStep=false
      const weapon=school(equippedGun(p))
      this.etch=p.etch??(p.blueprints?.[weapon]>=0?p.blueprints[weapon]:p.blueprints?.find(n=>n>=0))
    }
    const key=JSON.stringify([offer,options,s.zone,p.rerolls,p.mods,p.loadout,p.forks,p.blueprints,p.gun])
    if(this.mode!=='forge'||this.key!==key){
      const cards=options.map((n,i)=>this.panels.boonCard({n,i,p,selected:i===this.chosen})).join('')
      const route=s.cleared?this.panels.ballot(s,this.route)+this.panels.engraving(p,this.etch,touch):''
      this.panels.openAwakening(this,cards,route)
      this.key=key
      this.page(this.nextStep)
      return
    }
    this.forgeControls()
  }
  reroll(){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||p?.choice!==null||this.nextStep||this.choosing||!g.online||p.online===false||(!p.rerolls&&(g.inventory?.coins??0)<draftCost)||!p.options?.length)return
    this.waitForForge('reroll')
    g.send({type:'reroll',paid:!p.rerolls,run:s.run,epoch:s.epoch,rev:p.offerRev})
  }
  pick(skip=false){
    const g=this.g,s=g.state,p=g.me
    if(this.mode!=='forge'||s?.phase!=='forge'||p?.choice!==null||this.choosing||!g.online||p.online===false)return
    if(!this.nextStep)this.skipping=skip
    const n=this.skipping?-2:p.options?.length?p.options[this.chosen]:-1
    if(n===undefined)return
    if(boons[n]?.kind==='relic'&&!this.risk){
      this.risk=true;this.forgeControls()
      $('awDetail').open=true
      $('awDetail').scrollIntoView({block:'nearest'})
      return
    }
    if(s.cleared&&!this.nextStep){this.page(true);return}
    this.waitForForge('choice')
    g.send({type:'choice',stay:true,skip:this.skipping,run:s.run,epoch:s.epoch,rev:p.offerRev,n,route:this.route,etch:this.etch,...(s.hiveTrial?this.panels.hiveChoice(this):this.panels.forkChoice(this))})
  }
  result(){
    const g=this.g,s=g.state,p=g.me
    if(['heroes','armory','archive','tuning'].includes(this.mode)){this.panels?.refreshQuartermaster(this);return}
    const key=JSON.stringify([s.host,s.players.map(q=>[q.id,q.online,q.hero])])
    if(this.mode==='result'&&key===this.key)return
    const won=s.phase==='won'
    const ending=won&&this.panels.expeditionEndings[s.ending]
    this.open('result',ending?.name??(won?'日蚀消散':'远征失利'),'<p>'+this.panels.maps[s.zone].name+'　·　'+clock(s.time)+'　·　'+tiers[s.tier].name+'</p>'+this.panels.epilogue(s)+(ending?'<article class="endingNote"><b>归路终章</b><p>'+ending.text+'</p></article>':'')+
      '<div class="resultTable"><div><span>玩家</span><span>击杀</span><span>伤害</span><span>破招</span><span>救援</span></div>'+
      s.players.map(q=>'<div><span>'+esc(q.name)+'</span><span>'+q.kills+'</span><span>'+q.damage+'</span><span>'+q.breaks+'</span><span>'+q.saves+'</span></div>').join('')+'</div>'+
      '<p>命中率 '+Math.round(100*p.hits/Math.max(1,p.shots))+'%　弱点命中 '+p.crits+' 次　职业技能 '+p.casts+' 次</p><p>'+summary(p)+'</p>'+
      (g.host?action('retry','再来一局')+(won&&tiers[s.tier+1]?action('hard','挑战'+tiers[s.tier+1].name+'难度',false):''):'<p>等待房主开启下一局</p>')+
      '<div class="actions"><button id="change" class="plain">切换行者</button>'+(s.hiveTrial?'':'<button id="resultKit" class="plain">军械库</button>')+'<button id="resultTune" class="plain">星图</button><button id="resultArchive" class="plain">档案</button><button id="exit" class="plain">返回首页</button></div>','settings',false)
    this.key=key
    this.panels.runDetails(g)
    click('retry',()=>g.start(s.tier));click('hard',()=>g.start(s.tier+1));click('change',()=>this.characters());click('resultKit',()=>this.panel('armory'));click('resultTune',()=>this.tuning());click('resultArchive',()=>this.archive());click('exit',()=>g.leave())
  }
}
