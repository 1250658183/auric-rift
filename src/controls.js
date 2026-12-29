import {clamp} from '../shared/rules.js'
import {Kick} from './motion.js'
import {equippedGun,guns} from '../shared/weapons.js'
import {monitorDistanceScale,touchGain} from './aiming.js'
export const touch=matchMedia('(pointer:coarse)').matches
export class Controls{
  constructor(game){
    this.game=game;this.touches=new Map();this.kick=new Kick()
    this.reset()
    const play=document.getElementById('play')
    document.body.classList.toggle('touch',touch)
    addEventListener('keydown',e=>this.key(e))
    addEventListener('keyup',e=>{
      this.held[e.code]=false
      if(e.code==='Tab')game.opts.map=false
    })
    addEventListener('contextmenu',e=>e.preventDefault())
    const interrupt=()=>{
      this.reset()
      if(game.active()&&game.state.solo&&game.state.phase!=='forge')game.pause()
    }
    addEventListener('blur',interrupt)
    addEventListener('pagehide',interrupt)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
    addEventListener('wheel',e=>{
      if(!game.active()||performance.now()<(this.scroll||0))return
      this.scroll=performance.now()+135
      game.gun=(game.gun+(e.deltaY<0?2:1))%3
    },{passive:true})
    document.addEventListener('pointerlockchange',()=>{
      if(this.locked){
        this.failed=false;this.capture=true
        const m=game.menu
        if(m.mode&&!['loading','ready'].includes(m.mode))this.release()
      }else if(this.capture){
        this.capture=false
        if(game.active()&&game.state.phase!=='forge')game.pause()
      }
    })
    document.addEventListener('pointerlockerror',()=>this.failed=true)
    document.addEventListener('mousemove',e=>{
      // A drag can return from outside the viewport without delivering mouseup.
      // Cancel the missing button without releasing a charged shot.
      if(this.drag&&!this.locked&&Number.isInteger(e.buttons)){
        if(this.held.fire&&!(e.buttons&1)){this.held.fire=false;delete this.tap.fire}
        if(this.adsDown&&!(e.buttons&2)){
          this.adsDown=false
          if(game.opts.adsMode!=='toggle')this.held.ads=false
        }
        this.drag=!!(this.held.fire||this.adsDown)
      }
      if((this.locked||this.drag)&&game.active())this.look(e.movementX,e.movementY)
    })
    document.addEventListener('mousedown',e=>{
      if(touch||!game.active()||e.target.closest('button,#panel'))return
      if(e.button===1){e.preventDefault();this.mark();return}
      if(!this.failed&&!this.locked&&game.state.phase!=='forge')this.lock()
      if(e.button===0)this.tap.fire=this.held.fire=true
      if(e.button===2){
        if(!this.adsDown)this.held.ads=game.opts.adsMode==='toggle'?!this.held.ads:true
        this.adsDown=true
      }
      this.drag=true
    })
    document.addEventListener('mouseup',e=>{
      if(touch)return
      if(e.button===0&&this.held.fire){this.held.fire=false;this.tap.release=true}
      if(e.button===2){
        this.adsDown=false
        if(game.opts.adsMode!=='toggle')this.held.ads=false
      }
      this.drag=!!(this.held.fire||this.adsDown)
    })
    play.addEventListener('pointerdown',e=>{
      if(e.pointerType!=='touch'||!game.active()||e.target.closest('#menu,#campNav,#pack,.field-card'))return
      const key=e.target.closest('[data-key]')?.dataset.key||
        (e.target.closest('#stick')?'move':e.clientX>innerWidth-120&&e.clientY<130?'Tab':'look')
      if(key==='use'&&game.interactLoot()){e.preventDefault();return}
      try{play.setPointerCapture(e.pointerId)}catch{return}
      const firing=key==='fire'&&[...this.touches.values()].some(p=>p.key==='fire')
      this.touches.set(e.pointerId,{key,x:e.clientX,y:e.clientY,time:e.timeStamp,adsHold:key==='ads'&&game.opts.touchAdsMode==='hold'})
      if(key==='Tab')game.opts.map=true
      if(key==='mark')this.mark()
      else if(key==='swap')game.gun=(game.gun+1)%3
      else if(key==='ads')this.held.ads=game.opts.touchAdsMode==='hold'?true:!this.held.ads
      else if(key==='fire'){this.held.fire=true;if(!firing)this.tap.fire=true}
      else{this.held[key]=true;this.tap[key]??='touch'}
    })
    play.addEventListener('pointermove',e=>{
      const p=this.touches.get(e.pointerId)
      if(!p)return
      const x=e.clientX-p.x,y=e.clientY-p.y
      if(p.key==='move'){
        const length=Math.max(33,Math.hypot(x,y))
        this.x=x/length;this.y=y/length
        document.querySelector('#stick i').style.transform='translate('+this.x*30+'px,'+this.y*30+'px)'
      }else if(['look','fire'].includes(p.key)){
        this.look(x,y,(e.timeStamp-p.time)/1000);p.x=e.clientX;p.y=e.clientY;p.time=e.timeStamp
      }
    })
    const release=e=>{
      const p=this.touches.get(e.pointerId);if(!p)return
      this.touches.delete(e.pointerId)
      if(p.key==='fire'){
        this.held.fire=[...this.touches.values()].some(t=>t.key==='fire')
        if(!this.held.fire){
          if(e.type==='pointerup')this.tap.release=true
          else delete this.tap.fire
        }
      }else if(p.key!=='ads'){
        const held=this.held[p.key]=[...this.touches.values()].some(t=>t.key===p.key)
        // A keyboard press or an already completed tap survives another finger's cancellation.
        if(this.tap[p.key]==='touch'){
          if(e.type==='pointerup')this.tap[p.key]=true
          else if(!held)delete this.tap[p.key]
        }
        if(p.key==='Tab')game.opts.map=held
      }
      if(p.key==='move'){this.x=this.y=0;document.querySelector('#stick i').style.transform=''}
      if(p.adsHold)this.held.ads=[...this.touches.values()].some(t=>t.adsHold)
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])play.addEventListener(name,release)
  }
  get locked(){return !!document.pointerLockElement}
  reset(){
    this.kick.reset()
    this.held={};this.tap={};this.x=this.y=0;this.drag=this.adsDown=false;this.touches.clear()
    document.querySelector('#stick i').style.transform=''
    this.game.opts.map=false
  }
  lock(){
    if(touch||this.locked)return
    try{document.documentElement.requestPointerLock()?.catch(()=>this.failed=true)}
    catch{this.failed=true}
  }
  release(){
    this.capture=false
    if(this.locked)document.exitPointerLock()
    this.reset()
  }
  // Main validates/persists adsSensitivity [.25,2] (default 1), adsMode
  // hold|toggle (default hold), touchAdsMode toggle|hold (default toggle), and
  // touchCurve (default false). Touch remains tap-toggle independently of RMB.
  // dt is touch-event elapsed seconds, never a rendering frame duration.
  look(x,y,dt=0){
    if(!Number.isFinite(x)||!Number.isFinite(y))return
    const g=this.game,view=g.view,ads=clamp(view?.here?.ads??0,0,1)
    const gun=guns[view?.here?.catalog]||(g.me&&equippedGun(g.me))||guns[0]
    const sensitivity=Number.isFinite(g.opts.adsSensitivity)?clamp(g.opts.adsSensitivity,.25,2):1
    const scale=monitorDistanceScale(g.opts.fov,gun.zoom,ads,view?.cam?.aspect)
    const gain=touch&&dt>0?touchGain(Math.hypot(x,y)/dt,g.opts.touchCurve===true):1
    const k=g.opts.sensitivity*.01*(touch?.0054:.00205)*scale*(1+(sensitivity-1)*ads)*gain
    const delta=this.kick.compensate(x*k,clamp(this.pitch-y*k,-1.48,1.48)-this.pitch)
    g.yaw+=delta.x;g.pitch+=delta.y
  }
  update(dt){
    const h=this.held
    if(!touch&&!this.locked){
      const hor=(h.ArrowRight?1:0)-(h.ArrowLeft?1:0)
      const ver=(h.ArrowDown?1:0)-(h.ArrowUp?1:0)
      if(hor||ver)this.look(hor*1210*dt,ver*715*dt)
    }
    // Process keyboard compensation before recovery, just like mouse/touch.
    this.kick.update(dt)
  }
  get yaw(){return this.game.yaw+this.kick.x}
  get pitch(){return clamp(this.game.pitch+this.kick.y,-1.48,1.48)}
  mark(){
    const g=this.game
    if(g.active()&&!g.state.solo)g.send({type:'mark',epoch:g.state.epoch,yaw:this.yaw,pitch:this.pitch,at:g.view.aimTick})
  }
  key(e){
    const g=this.game
    if(e.code==='Tab'&&g.active())e.preventDefault()
    if(e.repeat||e.isComposing)return
    if(e.code==='Escape'){
      if(g.active())g.pause();else g.menu.back()
      return
    }
    if(e.target.tagName==='INPUT')return
    if(e.code==='KeyM')g.menu.mute()
    if(e.code==='F3'){e.preventDefault();g.opts.stats=!g.opts.stats;g.save()}
    if(e.code==='KeyB'&&g.menu.mode==='spoils'){g.menu.back();return}
    if(g.menu.mode==='forge'){
      if(/^Key[ZXC]$/.test(e.code))g.menu.engrave('ZXC'.indexOf(e.code.at(-1)))
      if(/^Digit[123]$/.test(e.code))g.menu.highlight(+e.code.at(-1)-1)
      if(e.code==='Enter'&&!e.target.closest?.('button')){e.preventDefault();g.menu.pick()}
      return
    }
    if(!g.active())return
    if(e.code==='KeyP'&&g.state.phase==='forge'){e.preventDefault();g.menu.readyCamp();return}
    if(e.code==='KeyE'&&g.interactLoot()){e.preventDefault();return}
    if(e.code==='KeyG'&&g.interactLoot('salvage')||e.code==='KeyQ'&&g.interactLoot('share')){e.preventDefault();return}
    const station=e.code==='KeyB'?'spoils':g.state?.phase==='forge'&&({KeyH:'blessing',KeyJ:'peddler',KeyK:'smithy'})[e.code]
    if(station){g.menu.station(station);return}
    if(e.code==='KeyQ')this.mark()
    if(e.code==='KeyL'&&!this.locked)this.lock()
    this.held[e.code]=true
    if(e.code==='Tab')g.opts.map=true
    if(/^Digit[123]$/.test(e.code))g.gun=+e.code.at(-1)-1
    const tap={Space:'jump',KeyR:'reload',ShiftLeft:'dash',ShiftRight:'dash',KeyF:'skill',KeyV:'alt',KeyG:'tactic',KeyX:'ultimate',KeyE:'use'}[e.code]
    if(tap){e.preventDefault();this.tap[tap]=true}
  }
  command(n){
    const {held:h,tap:t,game:g}=this
    const c={n,yaw:this.yaw,pitch:this.pitch,gun:g.gun,
      f:clamp((h.KeyW?1:0)-(h.KeyS?1:0)-this.y,-1,1),r:clamp((h.KeyD?1:0)-(h.KeyA?1:0)+this.x,-1,1)}
    // A drag in camp turns the camera. Never queue combat buttons on
    // that command, even if the next packet arrives just after departure.
    if(g.state?.phase==='forge'){
      if(t.jump)c.jump=true
      this.tap={}
      return c
    }
    if(h.fire||t.fire){c.fire=true;c.held=!!h.fire&&!t.fire}
    if(h.ads)c.ads=true
    if(h.KeyE||h.use)c.use=true
    if(t.use)c.interact=true
    for(const key of ['dash','jump','reload','skill','alt','release','tactic','ultimate'])if(t[key])c[key]=true
    if(c.fire||c.alt||c.release)c.at=g.view.aimTick
    this.tap={}
    return c
  }
}
