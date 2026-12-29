import {heroes,guns,boons,runes,imprints,school,schools} from '../shared/rules.js'
import {icon,decorate,skillIcon,boonIcons} from './icons.js'
import {$,txt,html,show,click,clock,esc,toast,summary} from './dom.js'
import {touch} from './controls.js'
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
      if(this.choosing||g.me?.choice!==null)return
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
    ).join('')+'</div><p>'+(g.state?.hiveTrial?'试炼全员使用蜂巢起手。':'三种武器随时切换。起始武器可在军械库配置。')+action('heroTuning','出征调校',false)+'</p>','wide')
    click('heroTuning',()=>this.tuning())
    for(const el of document.querySelectorAll('[data-hero]'))el.onclick=()=>{
      g.opts.hero=Number(el.dataset.hero);g.save();this.homeHero()
      if(g.state)g.send({type:'hero',hero:g.opts.hero})
      this.back()
    }
  }
  join(code=''){
    this.open('join',code?'收到远征邀请':'加入队伍','<form id="joinForm"><label>六位房间码<input id="code" aria-label="房间码" maxlength="6" autocomplete="off" placeholder="输入房间码" spellcheck="false"></label><label>你的昵称<input id="name" aria-label="昵称" maxlength="12" autocomplete="off"></label>'+action('confirm','加入队伍')+'<p id="joinNote">'+(code?'已填好房间码，入队后可切换行者。':'粘贴完整邀请链接也可以加入。')+'</p></form>')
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
      '<button class="plain" id="leave">离开</button>'+action('heroPick','切换行者',false)+(s.hiveTrial?'':action('kitPick','军械库',false))+action('tuningPick','调校',false)+
      (g.host?action('start','开始远征'):'<span>等待房主出发</span>')+'</div><p>'+(s.hiveTrial?'全员以蜂巢起手，首营在圣匣选择改造。试炼配装已锁定。':'队伍最多四人，战斗中也可以通过链接加入。')+'</p>','wide',false)
    this.key=key
    click('copy',()=>this.copy());click('heroPick',()=>this.characters());click('kitPick',()=>this.panel('armory'));click('tuningPick',()=>this.tuning())
    this.difficultyEvents(true)
    click('leave',()=>g.leave());click('start',()=>g.start(s.tier))
    for(const el of document.querySelectorAll('[data-empty]'))el.onclick=()=>this.copy()
  }
  loading(){
    this.open('loading','正在穿越裂境','<div class="loading"><img src="mark.svg" alt=""></div><p>准备战场与装备</p>','',false,true)
  }
  graphicsLost(){
    this.open('graphics','画面暂时中断','<p>图形设备恢复后会自动重连。也可以现在刷新，尝试恢复原席位。</p>'+action('retry','刷新重连'),'',false)
    click('retry',()=>location.reload())
  }
  loadFailed(slow=false){
    const detail=slow?'资源仍在下载，完成后会自动进入。若长时间没有进展，可以刷新重连。':'请检查网络连接，刷新后会尝试恢复席位。'
    this.open('failed',slow?'战场加载较慢':'战场资源加载失败','<p>'+detail+'</p>'+action('retry','刷新重连')+'<button class="plain exit" id="quit">离开队伍</button>','',false)
    click('retry',()=>location.reload());click('quit',()=>this.g.leave())
  }
  ready(){
    const g=this.g,s=g.state
    if(this.mode==='ready'){
      txt('readyCount',s.players.filter(p=>p.ready).length+' / '+s.players.length+' 已准备')
      return
    }
    this.open('ready',this.panels.maps[s.zone].name,'<p id="readyCount">准备就绪</p>'+action('ready','进入战斗')+'<p>'+(touch?'建议横屏游玩。':'点击后捕获鼠标，按 Esc 打开菜单。')+'</p>','',false,true)
    click('ready',()=>{g.controls.lock();g.ready()})
  }
  pause(){
    const g=this.g,s=g.state
    this.open('pause',s.solo?'远征暂停':'战斗菜单',(s.solo?'':this.inviteHTML(s.code)+'<p>队伍仍在战斗</p>')+
      '<p>'+esc(summary(g.me))+'</p>'+action('resume','继续战斗')+action('spoils','军械战利品',false)+action('journal','裂境档案',false)+action('options','设置',false)+action('keys','操作指南',false)+'<button class="plain exit" id="quit">退出远征</button>','',false)
    this.panels.runDetails(g)
    click('copy',()=>this.copy());click('resume',()=>g.resume());click('keys',()=>this.guide());click('options',()=>this.settings());click('quit',()=>g.leave())
    click('spoils',()=>this.panel('spoils'));click('journal',()=>this.archive())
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
  station(kind){
    const g=this.g
    if(!g.active()||!g.me.hp)return
    if(kind==='spoils')return this.panel('spoils')
    if(g.state.phase!=='forge')return
    if(kind==='blessing'){g.audio.action('vault');this.forge()}
    else if(kind==='smithy')this.panel('smithy')
    else if(kind==='peddler')this.panel('peddler')
  }
  page(next){
    if(next&&this.risk)show('toast',false)
    this.nextStep=next
    $('draftPage').hidden=next;$('routePage').hidden=!next
    $('panel').scrollTop=0
    txt('dialogTitle',next?'抉择与铭刻':'启封圣匣')
    this.forgeControls()
  }
  highlight(i){
    const p=this.g.me
    if(this.choosing||!this.g.online||p?.choice!==null)return
    if(!Number.isInteger(i)||p.options[i]===undefined)return
    if(this.nextStep)return
    if(this.risk)show('toast',false)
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
    this.forgeControls();this.panels?.refreshQuartermaster(this)
    this.forgeTimer=setTimeout(()=>{
      if(this.mode!=='forge'||this.forgeOffer!==offer||this.forgePending!==type)return
      this.clearForgePending()
      if(this.g.state?.phase==='forge'&&this.g.me?.choice===null){
        this.g.controls.release()
        this.forgeControls();this.panels?.refreshQuartermaster(this)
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
    document.querySelectorAll('[data-choice],[data-route],[data-rune],.hiveOptions [data-hive]').forEach(el=>{
      el.disabled=blocked||(el.hasAttribute('data-rune')&&!(p.blueprints?.[+el.dataset.rune]>=0))
    })
    if($('forgeForks'))$('forgeForks').disabled=blocked
    if($('ballotCount'))this.panels.tally(s)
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
        this.nextStep?(this.skipping?'放弃祝福，领取铸币并出发':'确认抉择与铭刻'):s.cleared?'下一步 · 抉择与铭刻':options.length?'携带祝福继续战斗':'继续战斗')
    }
    if(refresh)txt('rerollHint',!g.online||p.online===false?'重连后可操作':selected?'已确认祝福':pending?'等待服务器确认…':!options.length?'已满级，无需刷新':'持有 '+(g.inventory?.coins??0)+' 铸币　·　同系 2 / 4 件触发共鸣')
    const hint=selected?'等待队友':this.forgePending==='reroll'?'正在刷新祝福':pending?'正在确认选择':!options.length?(touch?'可直接继续':'Enter 继续'):
      this.nextStep?(touch?'选择铭刻':'Z / X / C 铭刻　Enter 确认'):touch?'点选祝福':'1 / 2 / 3 祝福　Enter 确认'
    txt('timer',hint+(s.solo?'':'　·　'+s.left+' 秒'))
  }
  forge(){
    const g=this.g,s=g.state,p=g.me,selected=p.choice!==null,options=p.options||[]
    // Offer identity deliberately excludes kit: smithing must not reset the draft.
    const offer=JSON.stringify([s.code,s.run,s.epoch,p.id,p.offerRev])
    if(this.mode!=='forge'||this.forgeOffer!==offer){
      this.clearForgePending();this.forgeOffer=offer
      this.chosen=0;this.route=p.vote||1;this.skipping=this.risk=this.nextStep=false
      const weapon=school(equippedGun(p))
      this.etch=p.etch??(p.blueprints?.[weapon]>=0?p.blueprints[weapon]:p.blueprints?.find(n=>n>=0))
    }else if(selected)this.clearForgePending()
    this.choosing=selected||!!this.forgePending
    if(selected&&p.etch!=null)this.etch=p.etch
    const key=JSON.stringify([offer,options,p.choice,s.zone,s.group,p.offerRev,p.rerolls,p.mods,p.loadout,p.forks])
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
      const gear=s.cleared?'<div class="engraveTitle">额外选择一项武器铭刻</div><div class="inscriptions">'+(p.blueprints||[]).map((n,i)=>{
        const owned=p.loadout.filter(id=>school(guns[id])===i)
        const label=owned.length?owned.map(id=>guns[id].name).join('、'):schools[i]+' · 未携带'
        const starter=owned.includes(i),others=owned.some(id=>id!==i)
        const text=n<0?'铭刻已满':starter&&others?guns[i].name+' · '+runes[n].info+' 其余 · '+imprints[n]:starter?runes[n].info:imprints[n]
        return '<button data-rune="'+i+'" class="'+(this.etch===n?'chosen':'')+'"><b>'+(touch?'':'ZXC'[i]+'　')+label+' · '+(runes[n]?.name||'完成')+'</b><small>'+text+'</small></button>'
      }).join('')+'</div>':''
      const gifts=options.length?'<div class="gifts">'+labels.join('')+'</div>':'<div class="forgeEmpty" role="status">'+icon('done')+'<b>祝福已满级</b><p>暂无可选祝福，仍可整理装备'+(s.cleared?'与铭刻':'')+'，然后继续远征。</p></div>'
      const waiting='<div class="forgeEmpty">'+icon('done')+'<b>'+(p.choice===-2?'已兑换铸币':boons[p.choice]?.name??'已准备')+'</b><p>等待队友完成选择</p>'+(s.cleared&&!s.solo?'<small id="ballotCount"></small>':'')+'</div>'
      const draft='<section id="draftPage"><div class="forgeRefresh"><p id="rerollHint" aria-live="polite"></p><button id="reroll" type="button" aria-describedby="rerollHint"></button></div>'+gifts+
        (options.length?'<button id="skipDraft">放弃本次祝福　+'+skipCoins+' 铸币</button>':'')+'</section>'
      const destination='<section id="routePage" hidden>'+this.panels.ballot(s,this.route)+gear+
        '<button id="revise">← 返回祝福</button></section>'
      this.open('forge',selected?'整装待发':'启封圣匣',(selected?waiting:draft+destination+action('pick','确认祝福'))+'<p id="timer"></p>','wide',!selected,selected)
      this.key=key
      if(!selected){
        if(s.hiveTrial)this.panels.mountHive(this)
        else this.panels.mountForks(this)
      }
      document.querySelectorAll('[data-rune]').forEach(el=>el.onclick=()=>this.engrave(+el.dataset.rune))
      document.querySelectorAll('[data-choice]').forEach(el=>el.onclick=()=>this.highlight(+el.dataset.choice))
      document.querySelectorAll('[data-route]').forEach(el=>{
        el.onclick=()=>{
          if(this.choosing||!g.online||g.me?.choice!==null)return
          this.route=+el.dataset.route
          document.querySelectorAll('[data-route]').forEach(x=>{
            x.classList.toggle('chosen',x===el);x.setAttribute('aria-pressed',String(x===el))
          })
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
    g.send({type:'choice',skip:this.skipping,run:s.run,epoch:s.epoch,rev:p.offerRev,n,route:this.route,etch:this.etch,...(s.hiveTrial?this.panels.hiveChoice(this):this.panels.forkChoice(this))})
  }
  result(){
    const g=this.g,s=g.state,p=g.me
    if(['heroes','armory','archive','tuning'].includes(this.mode)){this.panels?.refreshQuartermaster(this);return}
    const key=JSON.stringify([s.host,s.players.map(q=>[q.id,q.online,q.hero])])
    if(this.mode==='result'&&key===this.key)return
    const won=s.phase==='won'
    const ending=won&&this.panels.expeditionEndings[s.ending]
    this.open('result',ending?.name??(won?'日蚀消散':'远征失利'),'<p>'+this.panels.maps[s.zone].name+'　·　'+clock(s.time)+'　·　'+tiers[s.tier].name+'</p>'+this.panels.epilogue(s)+(ending?'<article class="endingNote"><b>归路终章</b><p>'+ending.text+'</p></article>':'')+
      '<div class="resultTable"><div><span>行者</span><span>击杀</span><span>伤害</span><span>破招</span><span>救援</span></div>'+
      s.players.map(q=>'<div><span>'+esc(q.name)+'</span><span>'+q.kills+'</span><span>'+q.damage+'</span><span>'+q.breaks+'</span><span>'+q.saves+'</span></div>').join('')+'</div>'+
      '<p>命中率 '+Math.round(100*p.hits/Math.max(1,p.shots))+'%　弱点命中 '+p.crits+'　技能 '+p.casts+'</p><p>'+summary(p)+'</p>'+
      (g.host?action('retry','再来一局')+(won&&s.tier<2?action('hard','挑战'+tiers[s.tier+1].name+'难度',false):''):'<p>等待房主开启下一局</p>')+
      '<div class="actions"><button id="change" class="plain">切换行者</button>'+(s.hiveTrial?'':'<button id="resultKit" class="plain">军械库</button>')+'<button id="resultTune" class="plain">调校</button><button id="resultArchive" class="plain">档案</button><button id="exit" class="plain">返回大厅</button></div>','settings',false)
    this.key=key
    this.panels.runDetails(g)
    click('retry',()=>g.start(s.tier));click('hard',()=>g.start(s.tier+1));click('change',()=>this.characters());click('resultKit',()=>this.panel('armory'));click('resultTune',()=>this.tuning());click('resultArchive',()=>this.archive());click('exit',()=>g.leave())
  }
}
