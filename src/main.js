import {PROTOCOL,DT,motor,cycle,FIRE,RELOAD,SWAP,ALT,clamp,skillCD,cap,boons,rescueTarget,IDLE,padAt,cancelTrigger} from '../shared/rules.js'
import {equippedGun,arsenal as guns} from '../shared/weapons.js'
import {validateLoadout} from '../shared/loot.js'
import {activeAwakening,awakeningRank,build,omens,tierOf} from '../shared/buildcraft.js'
import {guardians} from '../shared/guardians.js'
import {advanceDisciplineTimers,localTuning} from '../shared/disciplines.js'
import {Controls,touch} from './controls.js'
import {ArrivalMeter} from './motion.js'
import {Delivery} from './delivery.js'
import {watchVersion} from './version-check.js'
import {Menu} from './menu.js'
import {Sound} from './sound.js'
import {sanitizeTree,treeBudget} from '../shared/constellation-tree.js'
import {focusStation,campMove} from '../shared/camp.js'
import {$,show,txt,toast,announce} from './dom.js'

const storageKey='auric-profile-1',ticketKey='auric-session-1'
const read=(key,local=true)=>{try{return JSON.parse((local?localStorage:sessionStorage).getItem(key))}catch{return null}}
function store(key,value,local=true){
  try{const db=local?localStorage:sessionStorage;value?db.setItem(key,JSON.stringify(value)):db.removeItem(key)}catch{}
}
function configuration(){
  const p=read(storageKey)||{}
  const budget=treeBudget(p.records?.runs),treePage=[0,1,2].includes(p.treePage)?p.treePage:0
  const trees=[0,1,2].map(i=>sanitizeTree(p.trees?.[i],budget))
  trees[treePage]=sanitizeTree(p.tree??trees[treePage],budget)
  return {name:typeof p.name==='string'?p.name.slice(0,12):'旅者'+(1000+Math.floor(Math.random()*9000)),hero:[0,1,2].includes(p.hero)?p.hero:0,
    quality:['ultra','low','high','auto'].includes(p.quality)?p.quality:touch?'low':'auto',
    sensitivity:clamp(+p.sensitivity||100,20,220),fov:clamp(+p.fov||74,58,95),shake:clamp(p.shake??.72,0,1),hitstop:p.hitstop!==false,
    adsSensitivity:Number.isFinite(p.adsSensitivity)?clamp(p.adsSensitivity,.25,2):1,
    adsMode:p.adsMode==='toggle'?'toggle':'hold',touchAdsMode:p.touchAdsMode==='hold'?'hold':'toggle',touchCurve:p.touchCurve===true,
    crosshairStyle:['cross','dot','ring'].includes(p.crosshairStyle)?p.crosshairStyle:'cross',
    crosshairColor:typeof p.crosshairColor==='string'&&/^#[0-9a-f]{6}$/i.test(p.crosshairColor)?p.crosshairColor:'#edf6ec',
    crosshairDynamic:p.crosshairDynamic!==false,adsTracers:p.adsTracers===true,
    cameraMotion:Number.isFinite(p.cameraMotion)?clamp(p.cameraMotion,0,1):.72,
    vol:clamp(p.vol??.75,0,1),music:clamp(p.music??.32,0,1),mute:!!p.mute,stats:!!p.stats,tier:tierOf(p.tier??p.hard),map:false,
    tree:trees[treePage],trees,treePage,loadout:validateLoadout(p.loadout),tuning:localTuning(p.tuning,p.records?.runs),
    archive:Array.isArray(p.archive)?p.archive.slice(0,32):[],endings:Array.isArray(p.endings)?p.endings.slice(0,8):[],
    letters:Number.isInteger(p.letters)?p.letters&511:0,records:{runs:0,wins:0,best:0,kills:0,saves:0,...p.records}}
}
const parseRoom=()=>new URL(location.href).searchParams.get('room')?.slice(0,6).toUpperCase().replace(/[^A-Z0-9]/g,'')||''
const clone=p=>({...p,stock:p.stock?.slice(),ammo:[...p.ammo],ammoRescue:[...(p.ammoRescue??[0,0,0])],
  backgroundReload:[...(p.backgroundReload??[0,0,0])],backgroundSpan:[...(p.backgroundSpan??[0,0,0])]})
const contextAlt=new Set(['recall','detonate','ember-patch','surface-burst','backstep-shot','swarm','scuttle','bulwark','kindle'])
const contextPrimary=new Set(['return','mine','tether','sentry'])

class Game{
  constructor(){
    this.opts=configuration()
    this.audio=new Sound(this.opts,true)
    this.controls=new Controls(this);this.menu=new Menu(this)
    this.ping=0;this.sequence=0;this.pending=[];this.unsent=[];this.clock=DT/2
    this.stride={x:0,y:0,z:0}
    this.arrivals=new ArrivalMeter()
    this.privateStates=new WeakMap()
    this.delivery=new Delivery(s=>this.update(s))
    this.online=false;this.busy=false;this.retries=0;this.last=performance.now()
    this.predicted=new Map();this.lastFrame=0
    this.invite=parseRoom()
    const ticket=read(ticketKey,false)
    const reload=performance.getEntriesByType('navigation')[0]?.type==='reload'
    if(reload&&ticket&&ticket.code&&(!this.invite||ticket.code===this.invite)&&ticket.token){
      this.token=ticket.token;this.code=ticket.code;this.menu.loading()
    }else if(this.invite)this.menu.join(this.invite)
    else if(new URLSearchParams(location.search).get('trial')==='hive')this.menu.hiveTrial()
    else this.menu.art('title')
    watchVersion(this)
    if(this.menu.mode==='join')this.showJoinVersion?.()
    this.save();this.menu.connection();this.connect()
    let checked=performance.now(),stalled=checked
    setInterval(()=>{
      const now=performance.now()
      // A delayed callback cannot distinguish network silence from queued messages.
      if(now-checked>8000)stalled=now
      checked=now
      if(this.online){
        if(now-Math.max(this.received,stalled)>16000)this.drop(this.ws)
        else this.send({type:'ping',t:now})
      }
    },4000)
    document.addEventListener('visibilitychange',()=>this.audio.sync())
    addEventListener('resize',()=>this.view?.resize(this.opts))
    $('scene').addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      if(this.graphicsLost)return
      if(this.active()&&this.state.solo)this.send({type:'pause',pause:true})
      this.delivery.clear()
      this.graphicsLost=true
      this.waiting=null
      this.menu.graphicsLost()
    })
    $('scene').addEventListener('webglcontextrestored',()=>location.reload())
    requestAnimationFrame(t=>this.frame(t))
    setTimeout(()=>this.preload(),this.token?0:350)
  }
  get map(){return this.menu.panels.maps[this.state.zone]}
  get host(){return this.id===this.state?.host}
  active(){return this.online&&!this.busy&&!this.graphicsLost&&(this.state?.phase==='play'||this.state?.phase==='forge')&&!this.state.wait&&!this.state.paused&&!this.menu.mode&&this.me}
  save(){store(storageKey,{...this.opts,map:false});this.audio.sync()}
  interactLoot(action='take'){
    if(!this.active()||!this.me.hp||rescueTarget(this.me,this.state.players,this.map))return false
    if(this.view?.loot.interact(this,action))return true
    if(action==='take'&&this.state.phase==='forge'){
      const q=focusStation(this.me,this.me.stations,this.map)
      if(q){this.menu.station(q.kind);return true}
    }
    return false
  }
  preload(){
    // Invitations, seats, hero picks and reconnects work before WebGL loads.
    if(!this.library){
      this.library=Promise.all([import('./renderer.js'),this.menu.loadPanels()]).then(([engine])=>engine)
      this.library.then(mod=>{
        const assets=mod.warm()
        // Prioritize navigation and drawing. The menu click and the fallback
        // shot sounds are synthesized, so they do not need a network roundtrip.
        Promise.race([assets,new Promise(resolve=>setTimeout(resolve,1300))]).finally(()=>{
          this.audio.defer=false;this.audio.sync()
        }).catch(()=>{})
        return assets
      }).catch(()=>{})
    }
    return this.library
  }
  async prepare(s){
    // Keep only the most recent frame while downloading the engine. A
    // disconnect, a different phase or a new seat invalidates this frame.
    const pending=this.waiting
    this.waiting=s
    if(pending)return
    if(this.menu.mode!=='loading')this.menu.loading()
    // Keep the request alive on a slow connection. Offer a way out even
    // when a stalled module never resolves or rejects.
    const socket=this.ws,seat=this.token
    const currentSeat=()=>this.waiting&&this.ws===socket&&this.token===seat&&!this.graphicsLost
    const timer=setTimeout(()=>{if(currentSeat())this.menu.loadFailed(true)},18000)
    let engine
    try{engine=await this.preload()}
    catch{
      if(currentSeat())this.menu.loadFailed()
      return
    }finally{clearTimeout(timer)}
    if(!currentSeat())return
    try{
      if(!this.view)this.init(engine)
    }catch(error){
      console.error(error)
      this.leave()
      toast('启动 3D 画面失败。请使用支持 WebGL 2 的浏览器并打开硬件加速。',7200)
      return
    }
    // Keep WebGL initialization and world construction in separate browser tasks.
    await new Promise(done=>setTimeout(done,0))
    const current=this.waiting
    if(!currentSeat())return
    this.waiting=null
    this.update(current)
  }
  init({Renderer,warm}){
    this.view=new Renderer($('scene'),$('overlay'),this.opts)
    this.audio.feedback=this.view.feedback
    this.warm=warm
  }
  send(m){if(this.ws?.readyState===1)this.ws.send(JSON.stringify(m))}
  flushInputs(){
    if(!this.unsent.length)return
    this.send({type:'commands',phase:this.state.phase,cmd:this.unsent,epoch:this.state.epoch,kit:this.me.kit})
    this.unsent=[]
  }
  drop(ws){
    // A lost connection can spend another half minute in CLOSING.
    // Detach it now so its late frames cannot overwrite a resumed seat.
    if(ws!==this.ws)return
    this.disconnected(ws)
    ws.close()
  }
  connect(){
    const addr=new URL('stream',location.href);addr.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=this.ws=new WebSocket(addr)
    const opening=setTimeout(()=>{if(ws.readyState===0)this.drop(ws)},12000)
    ws.onopen=()=>{
      clearTimeout(opening)
      if(ws!==this.ws)return
      this.online=true;this.retries=0;this.received=performance.now()
      $('status').classList.add('online');txt('net','服务器在线')
      this.send({type:'ping',t:performance.now()})
      if(this.token){
        this.busy=true
        this.send({type:'resume',version:PROTOCOL,token:this.token,code:this.code})
      }
      this.menu.connection()
    }
    ws.onmessage=ev=>{
      if(ws!==this.ws||this.graphicsLost)return
      this.received=performance.now()
      const m=JSON.parse(ev.data)
      if(m.type==='pong'){this.ping=Math.max(1,Math.round(performance.now()-m.t));txt('latency',this.ping+' ms')}
      if(m.type==='problem'){
        this.busy=false
        if(this.token)this.leave()
        else if(this.menu.mode==='loading')this.menu.hide()
        this.menu.connection();toast(m.message,4500)
      }
      if(m.type==='welcome'){
        this.delivery.clear();this.waiting=null;this.audio.reset()
        const fresh=!this.token
        this.token=m.token;this.code=m.code;this.id=m.id
        store(ticketKey,{token:this.token,code:this.code},false)
        this.busy=false;this.resuming=!fresh
        this.state=null;this.me=null;this.inventory=this.receivedInventory=null;this.privateStates=new WeakMap();this.sequence=0;this.pending=[];this.unsent=[]
        if(!m.solo)history.replaceState({},'',location.pathname+'?room='+m.code)
        show('toast',false)
        if(fresh&&m.solo)this.start()
      }
      if(m.type==='inventory'&&this.token)this.receivedInventory=m
      if(m.type==='state'&&this.token){
        // Catch-up and engine loading must not merge a later private timer into this frame.
        this.privateStates.set(m,this.receivedInventory)
        this.delivery.push(m,performance.now(),this.id)
      }
    }
    ws.onclose=ev=>{
      clearTimeout(opening)
      this.disconnected(ws,ev.code)
    }
  }
  disconnected(ws,code){
    if(ws!==this.ws)return
    this.ws=null
    this.delivery.clear();this.waiting=null
    this.online=this.busy=false;this.controls.reset()
    if(this.graphicsLost)return
    if(this.view){this.view.lootOffers=[];this.view.loot.clear()}
    $('status').classList.remove('online');txt('net','重新连接中');txt('latency','')
    this.menu.connection();this.menu.panels?.refreshQuartermaster(this.menu)
    if(code===4000){this.leave();toast('你已在另一个页面进入本局')}
    else if(this.token)toast('连接中断，正在重新加入本局…',60000)
    else if(this.menu.mode==='loading')this.menu.hide()
    setTimeout(()=>{if(!this.graphicsLost)this.connect()},Math.min(4200,550*1.45**this.retries++))
  }
  enter(type,solo=false,code,hiveTrial=false){
    if(this.busy||!this.online)return
    this.preload()
    this.busy=true;this.menu.connection()
    if(solo){this.controls.lock();this.menu.loading()}
    const {hero,name}=this.opts
    this.send({type,code,solo,hiveTrial:hiveTrial||undefined,hero,name,tier:this.opts.tier,loadout:this.opts.loadout,tuning:this.opts.tuning,tree:this.opts.tree,version:PROTOCOL})
  }
  clearURL(){
    this.invite=''
    this.menu.art('title')
    if(location.search)history.replaceState({},'',location.pathname)
  }
  leave(){
    this.delivery.clear();this.waiting=null;this.audio.reset()
    this.send({type:'leave'})
    this.id=this.me=this.state=this.token=this.inventory=this.receivedInventory=null
    this.privateStates=new WeakMap()
    if(this.view){this.view.lootOffers=[];this.view.loot.clear()}
    this.starting=this.resuming=false;this.busy=false;this.pending=[];this.unsent=[]
    this.controls.release();this.menu.hide();this.menu.connection()
    store(ticketKey,null,false);this.clearURL();this.audio.sync(false)
    show('play',false);show('home');show('toast',false);show('announce',false);show('dispatch',false)
    this.refreshVersion?.()
  }
  start(tier=this.opts.tier){
    if(!this.online)return toast('正在重连')
    this.starting=true
    if(!this.controls.locked&&!this.busy&&this.menu.mode!=='loading')this.controls.lock()
    this.menu.loading()
    this.send({type:'start',tier})
  }
  ready(favor){
    if(!this.state?.wait)return
    this.send({type:'ready',epoch:this.state.epoch,favor})
    this.starting=false
    $('ready')?.setAttribute('disabled','')
    if($('ready'))txt('ready','等待同伴')
  }
  pause(){
    if(this.state?.phase==='forge'){this.menu.station('spoils');return}
    if(this.state?.phase!=='play'||this.state.wait)return
    this.pending=[];this.unsent=[];this.stride.x=this.stride.y=this.stride.z=0
    if(this.state.solo)this.send({type:'pause',pause:true})
    this.menu.pause()
  }
  resume(){
    this.menu.hide();this.controls.lock()
    if(this.state?.solo)this.send({type:'pause',pause:false})
  }
  record(){
    const k=this.state.code+'-'+this.state.run
    if(this.recorded===k)return
    this.recorded=k
    if(read('auric-result',false)?.k===k)return
    const b=this.opts.records
    b.runs++;b.kills+=this.me.kills;b.saves+=this.me.saves
    if(this.state.phase==='won'){
      b.wins++
      if(!b.best||b.best>this.state.time)b.best=this.state.time
    }
    this.save();store('auric-result',{k},false)
  }
  update(s){
    const rider=s.players.find(q=>q.id===this.id)
    if(!rider)return
    const inv=this.privateStates.get(s)
    const matching=inv?.epoch===s.epoch&&inv.run===s.run&&inv.kit===rider.kit&&inv.t<=s.t
    const incoming=matching?
      {...rider,gear:inv.gear,resonance:inv.resonance,ammoRescue:inv.ammoRescue,
        backgroundReload:inv.backgroundReload,backgroundSpan:inv.backgroundSpan}:rider
    if((s.phase==='play'||s.phase==='forge')&&(!this.view||this.waiting)){this.prepare(s);return}
    this.waiting=null
    const old=this.state,previous=this.me,view=this.view
    this.state=s;this.me=incoming;this.inventory=matching?inv:null
    if(view)view.lootOffers=matching?inv.offers:[]
    this.menu.panels?.dispatch(this,s,old,incoming)
    if(s.phase!=='play'||s.wait||s.paused||document.hidden)this.arrivals.clear()
    else this.arrivals.push(performance.now())
    if(s.phase==='lobby'){
      // The initial solo start may have been lost just after welcome.
      // Only retry for a confirmed, unstarted solo lobby on this socket.
      if(s.solo){
        if(this.resuming){this.resuming=false;this.start(s.tier)}
        return
      }
      this.resuming=false
      this.menu.lobby();return
    }
    show('home',false);show('play')
    const camp=s.phase==='forge'
    if(!camp){show('campNav',false);$('campGuide')?.setAttribute('hidden','')}
    if(camp){
      if(old?.phase!=='forge'){
        // Crossing into a safe area is still a first-person movement frame.
        // Keep the live camera, pointer lock and movement instead of rewinding
        // aim to the last acknowledged shot or opening a cursor on the HUD.
        const walking=old?.phase==='play'&&s.epoch===old.epoch&&old.run===s.run&&previous?.hp
        this.menu.hide();show('toast',false)
        if(walking)this.controls.enterCamp()
        else{this.controls.reset();this.yaw=incoming.yaw;this.pitch=incoming.pitch}
        this.pending=[];this.unsent=[];this.predicted.clear()
        this.stride.x=this.stride.y=this.stride.z=0
        this.clock=DT/2;this.gun=incoming.gun
        if(!old||old.zone!==s.zone||view.zone!==s.zone)view.reset(s.zone)
        this.audio.sync(true)
        if(incoming.choice===null)announce(s.cleared?'首领击破':'据点肃清','可自由试枪 · 前往营地选卡或买枪',1700)
      }
      this.menu.camp(old?.phase==='forge'?previous:null)
    }else if(s.phase!=='play'){
      this.pending=[];this.unsent=[];this.audio.sync(false)
      if(old?.phase==='play')show('toast',false)
      if(!this.menu.panels){
        this.menu.loadPanels().then(()=>{if(this.state===s)this.update(s)}).catch(()=>this.menu.loadFailed())
        return
      }
      this.record();this.menu.result()
      return
    }
    const fresh=s.epoch!==old?.epoch
    const entering=!camp&&(fresh||old?.phase!=='play'||s.wait!==old?.wait)
    if(!entering&&(!camp||old?.phase==='forge')&&incoming.kit!==previous?.kit){
      if(previous?.loadout?.[1]===null&&incoming.loadout[1]!=null)
        toast('已装备 '+guns[incoming.loadout[1]].name+(touch?' · 点切枪使用':' · 按 2 使用'),1900)
      if(incoming.resonance?.mode!==previous?.resonance?.mode){
        const mode=incoming.resonance?.mode
        toast(mode==='element'?'共鸣 · 开火触发元素反应':mode==='reload'?'共鸣 · 收枪自动装弹':'共鸣解除 · 两把枪都需稀有或传说',2000)
      }
      this.pending=[];this.unsent=[];this.predicted.clear();this.controls.reset();this.gun=incoming.gun
      this.stride.x=this.stride.y=this.stride.z=0
    }
    if(entering){
      this.clock=DT/2;this.pending=[];this.unsent=[]
      this.stride.x=this.stride.y=this.stride.z=0
      this.last=performance.now()
      this.predicted.clear();this.controls.reset()
      this.yaw=incoming.yaw;this.pitch=incoming.pitch;this.gun=incoming.gun
      if(fresh){view.reset(s.zone);this.audio.reset()}
      this.audio.sync(true)
      if(!s.wait){
        this.menu.hide();this.starting=false
        if(s.paused&&s.solo)this.menu.pause()
        if(fresh||old?.wait){
          const omen=omens[s.omen]
          announce(this.map.name,omen?'异兆 · '+omen.name+'　'+omen.info:'沿光柱前进，射击发光弱点打断攻击',omen?2900:1800)
        }
        else announce('继续深入',summaryLast(incoming,previous),1300)
      }
    }
    this.me=clone(incoming)
    this.pending=this.pending.filter(c=>c.n>incoming.ack)
    if(incoming.hp)for(const c of this.pending)this.predict(c,true)
    if(!entering&&previous&&old?.phase===s.phase)view.reconcile(previous,this.me)
    view.push(s)
    if(s.wait){
      if(fresh){
        this.menu.loading()
        // Let the first render compile GPU programs and present a frame
        // before the room can advance, even on a cold browser.
        const epoch=s.epoch,socket=this.ws
        const code=s.code
        Promise.race([this.warm().catch(()=>{}),new Promise(done=>setTimeout(done,3100))]).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
          if(this.graphicsLost||!this.online||this.busy||socket!==this.ws||!this.state?.wait||this.state.epoch!==epoch||this.state.code!==code)return
          if(this.menu.ready())return
          if(this.starting||this.controls.locked||touch||this.state.act>0||this.resuming)this.ready()
        })))
      }else if(this.menu.mode==='ready')this.menu.ready()
    }
    for(const e of s.events){
      const own=e.by===this.id
      if(e.type==='pursuit'&&e.label)toast(e.label,2400)
      view.event(e,this.id)
      if(e.type==='formation')this.audio.formation(e,incoming,s.mobs)
      if(e.type==='shot'&&own){
        // Prediction and confirmation can be a few input ticks apart.
        // The shot counter follows the actual rounds fired through replay.
        const shot=this.predicted.get(e.serial),id=e.weapon??e.gun
        if(shot?.weapon!==id||shot.alt!==!!e.alt||Math.abs(shot.n-e.n)>12){
          this.audio.fire(id,0,false,1,!!e.alt,{hand:e.hand,ammo:incoming.ammo[e.gun],capacity:cap(incoming,e.gun)})
          view.confirmShot(guns[id],!!e.alt)
          if(this.active()&&incoming.gun===e.gun&&equippedGun(incoming).id===id)this.controls.kick.fire(incoming,guns[id],!!e.alt)
        }
        this.predicted.delete(e.serial)
        this.audio.event(e,incoming,true)
      }else this.audio.event(e,incoming,own)
      if(e.type==='encounter'){
        toast(e.label,1800)
        this.audio.action(e.beat==='reward'?'vault':'encounter')
      }
      if(e.type==='lootMark')toast((own?'已向队友分享':'队友标记')+' · '+(guns[e.gun]?.name??'秘卷'),1800)
      if(e.type==='salvage'&&own){
        this.audio.action('vault');toast('分解完成　+'+e.coins+' 铸币',1450)
        $('campClock').animate([{color:'#fff',transform:'scale(1.25)'},{color:'#ffda92',transform:'scale(1)'}],450)
      }
      if(e.type==='confluence'&&own)toast(e.label,1450)
      if(e.type==='wave'&&e.index>1){
        const title=guardians[s.zone]
        if(e.site===4)announce(title.name,e.opening==='ambush'?'先手破招 · 首领额外损失 4% 生命':
          e.opening?'追踪弹齐射 · 击落或侧闪':title.lesson,e.opening?1500:2300)
        else announce(this.map.points[e.site].name,e.answer?'狙击手出现，横移躲开红线':e.by?'哨兵示警，守卫正在赶来':e.index%2===0?'击败精英，夺取增伤核心':'清剿巡逻守卫',1250)
      }
      if(e.type==='reinforce')toast('另一侧哨兵加入战斗',1600)
      if(e.type==='travel'){
        if(e.goals[0]===4)announce(this.map.pass.name,'金旗远射　青旗补给　中路直达',1900)
        else announce(e.goals.length>1?'岔路开启':'据点肃清',e.goals.length>1?'任选一路，射击哨兵就能开战':'前往'+this.map.points[e.goals[0]].name,1800)
      }
      if(e.type==='guardianLoot'&&e.final)announce('首领击败',touch?'点拾取拿战利品，8 秒后结算':'瞄准掉落按 E 拾取，8 秒后结算',2400)
      if(e.type==='loot'&&e.kind==='ammo')toast('全队补给 · 每把枪补 1 匣备弹',1300)
      if(e.type==='loot'&&e.kind==='core')toast('太阳核心 · 全队伤害提高',1600)
      if(e.type==='loot'&&e.kind==='spring')toast('风泉 · 全队弹匣已满，技能与冲刺就绪',2100)
      if(e.type==='hunt'){
        const trail=this.map.trails.find(t=>t.site===e.site)
        announce(trail.name+' · 猎钟响起',trail.high?'避开狙线，射击逐光鳐的光瞳':'避开伏击，击败精英刃卫',1780)
      }
      if(e.type==='revive'&&e.id===this.id)toast('重新归队 · 暂时无敌',1600)
      if(e.type==='enrage'){
        if(e.phase===3&&s.zone===3&&s.hazards.some(h=>h.type==='prism'))
          announce('追日镜阵',s.solo?'瞄准镜心　转红后横移':'分散站位　可替队友击碎镜心',1190)
        else if(s.mobs.some(e=>e.link&&e.hp))toast('避开地面紫纹，射守卫弱点打断合击',1500)
        else if(s.mobs.some(e=>e.kind==='titan'&&e.hp))announce('狂暴阶段','攻击加速，小心连续招式',1450)
      }
      if(e.type==='relic'&&own&&boons[e.boon])toast(boons[e.boon].name+' · 触发',1600)
      if(e.type==='expeditionGift'&&own)toast(e.boon===undefined?'探索奖励 · 铸币 +'+e.coins:'探索遗物 · '+boons[e.boon].name,1600)
      if(e.type==='unbound'&&s.mobs.some(m=>m.kind==='titan'&&m.hp&&!m.ward))toast('灵链已断 · 留意首领破招时机',1450)
      if(e.type==='eclipsed')toast('胸核破招 · 蚀日裁决已打断',1900)
      if(e.type==='quenched')toast('面甲破招 · 焚轮已打断',1600)
      if(e.type==='shatter'){
        if(own)toast(e.to===this.id?'追日镜已击碎':'已替队友击碎追日镜',1250)
        else if(e.to===this.id)toast('队友替你击碎了追日镜',1450)
      }
      if(e.type==='brand')toast('同灼印 · 与队友保持 5.5 米以上距离',2000)
    }
    this.menu.panels.refreshQuartermaster(this.menu);this.menu.panels.hud(this,this.me)
  }
  predict(c,replay=false){
    const p=this.me,before=p.boost,ground=!p.air,map=this.map
    const wasCharged=p.weaponCharge>=1
    if(this.state.phase==='forge'){
      const ack=p.ack
      campMove(p,c,map);p.ack=ack
    }else{
      if(c.jump&&!replay)c.pad=padAt(p,map)?.site??0
      motor(p,c,map);advanceDisciplineTimers(p,DT)
    }
    if(c.skill&&!p.skill){
      p.skill=skillCD(p)
      const awakening=activeAwakening(p),rank=awakeningRank(p)
      const supply=ratio=>{const mag=cap(p);p.ammo[p.gun]=Math.min(mag,p.ammo[p.gun]+Math.ceil(mag*ratio))}
      if(awakening===build.relay){
        p.reload=0;p.ammo=p.ammo.map((_,i)=>cap(p,i))
        if(rank===3)p.tactic=Math.max(0,p.tactic-3)
      }else if(awakening===build.veil){
        p.dash=0;p.boost=.157;p.dashMode=0;p.dx=-Math.sin(p.yaw);p.dz=Math.cos(p.yaw);p.inv=Math.max(p.inv,.25)
        if(rank===3){supply(.3);p.tactic=Math.max(0,p.tactic-4)}
      }else if(awakening===build.bulwark&&rank===3){
        supply(.25);p.tactic=Math.max(0,p.tactic-4)
      }else if(awakening===undefined){
        if(p.hero===0){p.reload=0;p.ammo[p.gun]=cap(p)}
        if(p.hero===2)p.dash=0
      }
    }
    const healing=(c.use||c.interact)&&rescueTarget(p,this.state.players,map)
    if(healing)cancelTrigger(p)
    const flags=cycle(p,healing?IDLE:c,DT,(w,alt)=>!(alt?contextAlt.has(w.alt.mode):contextPrimary.has(w.primary)))
    if(replay)return
    if(p.wallKick===12&&c.jump)this.audio.action('jump')
    if(!wasCharged&&p.weaponCharge>=1&&[3,14].includes(equippedGun(p).id))this.audio.action('charged')
    const prior=this.predicted.get(p.shots),w=equippedGun(p),alt=!!(flags&ALT)
    if(flags&FIRE&&(prior?.weapon!==w.id||prior.alt!==alt||c.n-prior.n>12)){
      this.view.predict(p,w,alt);this.audio.fire(w.id,0,false,1,alt,{hand:p.shots%2?1:-1,ammo:p.ammo[p.gun],capacity:cap(p)})
      this.controls.kick.fire(p,w,alt)
      this.predicted.set(p.shots,{n:c.n,weapon:w.id,alt})
      if(this.predicted.size>35)this.predicted.delete(this.predicted.keys().next().value)
    }
    if(flags&RELOAD)this.audio.action('reload',{empty:p.ammo[p.gun]===0,weapon:w.id,span:p.reloadSpan})
    if(flags&SWAP)this.audio.action('swap')
    if(!before&&p.boost)this.audio.action('dash')
    if(p.air&&ground&&p.vy>0)this.audio.action(p.flight?'launch':'jump')
    if(!p.air&&!ground&&p.land)this.audio.action('land')
    if(!p.air&&Math.hypot(p.vx,p.vz)>3&&performance.now()>(this.foot||0)){
      this.audio.action('step');this.foot=performance.now()+303
    }
  }
  frame(now){
    requestAnimationFrame(t=>this.frame(t))
    if(this.graphicsLost)return
    this.delivery.flush()
    const delayed=this.delivery.interrupted(now)
    if(delayed!==this.delayed){this.delayed=delayed;show('delayed',delayed)}
    const dt=clamp((now-this.last)/1000,.001,.14);this.last=now
    if(!['play','forge'].includes(this.state?.phase)||!this.view||!this.me||document.hidden)return
    const p=this.me,step=this.stride,active=this.active()&&p.hp
    if(active){
      this.controls.update(dt)
      this.clock+=dt
      while(this.clock>=DT){
        this.clock-=DT
        const c=this.controls.command(++this.sequence),{x,y,z}=p
        this.predict(c);this.pending.push(c);this.unsent.push(c)
        step.x=p.x-x;step.y=p.y-y;step.z=p.z-z
        const edge=c.gun!==this.lastGun||c.use!==this.lastUse||c.ads!==this.lastAim
        this.lastGun=c.gun;this.lastUse=c.use;this.lastAim=c.ads
        if(this.unsent.length>=2||edge||c.interact||c.fire||c.jump||c.dash||c.skill||c.reload||c.alt||c.release||c.tactic||c.ultimate){
          this.flushInputs()
        }
        if(this.pending.length>42)this.pending.shift()
      }
      p.yaw=this.controls.yaw;p.pitch=this.controls.pitch
    }
    if(this.state.paused&&now-this.lastFrame<140)return
    this.lastFrame=now
    // Interpolate the last physical step on display frames, including at
    // high refresh rates. Aim and local weapon responses stay immediate.
    const u=active?1-this.clock/DT:0
    const eye=u?{...p,x:p.x-u*step.x,y:p.y-u*step.y,z:p.z-u*step.z}:p
    this.view.frame(this.state,eye,dt,now*.001,this.ping)
    this.view.loot.present(this,now)
    if(this.view.hammer&&p.stations?.some(q=>q.kind==='smithy'&&Math.hypot(q.x-p.x,q.z-p.z)<5))this.audio.action('hammer')
  }
}
function summaryLast(p,before){
  const i=p.mods.findIndex((m,i)=>m>(before?.mods?.[i]||0))
  return i<0?'清剿守卫':boons[i].name+' · 已激活'
}
new Game()
