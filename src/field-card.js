import {Vector3} from 'three'
import {maps} from '../shared/maps.js'
import {EYE,boons,dist,line,point,rescueTarget,clamp} from '../shared/rules.js'
import {gearDamage,gearCap,gearReload,affixes,rarities,weaponTrait} from '../shared/loot.js'
import {guns,pickupSlot,expedition} from '../shared/weapons.js'
import {canClaimGround} from '../shared/ground-loot.js'
import {buildTag,buildLink,draftable} from '../shared/buildcraft.js'
import {salvagePrice} from '../shared/market.js'
import {icon,boonIcons} from './icons.js'
import {gunGlyph,traitPreview} from './loadout-sheet.js'
import {fieldTechniques} from './field-techniques.js'

const hues=['#d2e1ed','#75f5bf','#8fcbff','#ffc262']
const elements={ember:['flame','燃焰'],shock:['chain','雷电'],frost:['gem','寒霜']}
const fmt=n=>String(Math.round(n*100)/100)
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const projected=new Vector3()

// Capacity and raw reload time include the candidate's own level/affix, not the
// current weapon's. Compare per hit, not fictional DPS for sustained fire.
export function comparison(p,o){
  const slot=pickupSlot(p,o.gun)
  const preview={...p,loadout:p.loadout.slice(),gear:p.gear.slice()}
  preview.loadout[slot]=o.gun;preview.gear[slot]=o
  return [['单段伤害',gearDamage,1],['容量',gearCap,1],['换弹秒数',gearReload,-1]].map(([name,read,dir])=>{
    const value=read(preview,slot),diff=p.loadout[slot]===null?0:+fmt(value-read(p,slot))
    return {name,value:fmt(value),diff,trend:Math.sign(diff)*dir}
  })
}
function weaponInfo(p,o,touch){
  const slot=pickupSlot(p,o.gun),gun=guns[o.gun],held=guns[p.loadout[slot]],affix=affixes[o.affix]
  const trait=traitPreview(o,p.gear[slot])
  const fixed=trait?'<span class="field-trait'+(trait.lost?' field-warning':'')+'"><strong>'+esc(trait.label)+
    '</strong>　'+esc(trait.effect)+'</span>':''
  const paired=expedition(p)&&p.gear[1-slot]?.rarity>=2
  const link=paired&&o.rarity>=2?' · 自动共鸣':paired&&p.resonance?' · 解除共鸣':''
  const [glyph,element]=elements[gun.element]||['gem','']
  const stats=comparison(p,o).map(({name,value,diff,trend})=>
    '<div><span>'+name+'</span><b>'+value+'</b><i class="'+(trend>0?'up':trend<0?'down':'')+'">'+(trend?(diff>0?'+':'')+diff:'—')+'</i></div>').join('')
  const {primary,secondary,name,cost,fork}=fieldTechniques(o,p.hive,p.forks?.[o.gun])
  const mod=fork?'<div class="field-fork" style="--fork:'+fork.color+'"><b>'+fork.name+'</b>'+
    '<span class="field-tip">'+fork.tip+'</span><span class="field-short">'+fork.short+'</span></div>':''
  return '<div class="field-heading"><span>'+rarities[o.rarity].name+'　+'+o.level+link+'<span class="field-type">'+gun.type+'</span></span>'+
    '<span style="color:'+gun.color+'">'+icon(glyph)+element+'</span></div>'+
    '<div class="field-name"><strong>'+gun.name+'</strong>'+gunGlyph(o.gun)+'</div>'+
    '<div class="field-stat"><small>'+(held?'对比<br>'+held.name:'2 号位<br>空')+'</small>'+stats+'</div>'+
    '<div class="field-techniques"><b>主射</b><span class="field-primary">'+primary+'</span>'+
    '<b><kbd>'+(touch?'副射':'V')+'</kbd>'+name+'</b><span class="field-secondary">'+secondary+'</span>'+
    '<small>耗 '+cost+' 发</small></div>'+mod+
    '<div class="field-detail">'+fixed+(trait&&!trait.lost&&o.affix?'可刷新 · ':'')+
    '<b>'+affix.name+'</b>'+(o.affix?'　'+affix.info:'')+'</div>'
}
function scrollInfo(p,item,warning){
  const b=boons[item.boon],link=buildLink(p,item.boon)
  return '<div class="field-heading">'+(b.kind==='relic'?'双刃秘卷　·　伴随代价':'秘卷　·　'+b.category)+'<span>'+esc(buildTag(item.boon))+'</span></div>'+
    '<div class="field-name"><strong>'+b.name+'</strong>'+icon(boonIcons[item.boon]||'book')+'</div>'+
    '<div class="field-detail">'+esc(b.info)+'</div>'+
    (link?'<div class="field-link">'+esc(link)+'</div>':'')+(warning?'<div class="field-warning">接受代价后本局持续生效</div>':'')
}
function synced(game){
  const s=game.state,p=game.me,inv=game.inventory
  return s&&inv&&p?.hp>0&&p.online&&game.online&&!game.menu?.mode&&!game.opts?.map&&
    (s.phase==='play'||s.phase==='forge')&&!s.wait&&!s.paused&&
    inv?.run===s.run&&inv.epoch===s.epoch&&inv.kit===p.kit&&maps[s.zone]&&
    !rescueTarget(p,s.players,maps[s.zone])
}
const binding=(s,p)=>[s.code,s.run,s.epoch,p.id,p.kit,p.gun].join('/')
const isScroll=item=>item.kind==='relic'
function status(game,item,d){
  const {me:p,state:s}=game,scroll=isScroll(item),map=maps[s.zone]
  const ready=d<=2.6&&canClaimGround({...s,map},p,scroll?{ground:item,expires:s.time+item.life}:item)
  if(scroll){
    const donor=item.donor===p.id
    return {ready,blocked:donor?'已分享给队友':!draftable(p,item.boon)?'已满阶或职业不符':'',cursed:boons[item.boon].kind==='relic'}
  }
  const slot=pickupSlot(p,item.gun),other=p.loadout.indexOf(item.gun),held=p.gear[slot]
  const blocked=other>=0&&other!==slot?'先切到 '+(other+1)+' 号位':held.gun===item.gun&&
    held.level===item.level&&held.rarity===item.rarity&&held.affix===item.affix&&weaponTrait(held)===weaponTrait(item)?'装备相同':''
  return {ready,blocked,cursed:false,take:expedition(p)?(held.gun===null?'装备到 2 号位':'替换 '+(slot+1)+' 号枪'):'替换'}
}

// Project the *visible* centre of each model. The distance and line check
// still use the actual server anchor, including when two drops fan apart.
export function focusLoot(game,candidates,previous){
  if(!candidates.length||!synced(game))return null
  const {state:s,me:p}=game,cam=game.view.cam,map=maps[s.zone]
  let best=null,bestScore=Infinity
  for(const {item,pin} of candidates){
    const scroll=isScroll(item),anchor=scroll?item:item.ground
    const d=dist(p,anchor)
    if(d>6||Math.abs(p.y-anchor.y)>3)continue
    const v=projected.copy(pin).project(cam)
    if(v.z< -1||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1)continue
    const delta=Math.hypot(v.x*cam.aspect,v.y)
    const key=binding(s,p)+(scroll?'/scroll/':'/gun/')+item.id
    const radius=.105+Math.min(.24,.48/(d+.6))
    const score=delta-(previous===key ? .035 : 0)
    if(score>radius||score>=bestScore||!line(point(p,EYE),point(anchor,.25),map))continue
    bestScore=score
    best={key,item,scroll,d,x:(1+v.x)/2,y:(1-v.y)/2,...status(game,item,d)}
  }
  return best
}

const prompt=(action,key,label)=>'<button data-loot="'+action+'" type="button"><kbd>'+key+'</kbd>'+label+'</button>'
function actions(t,solo,warning){
  const {scroll,item,ready,blocked,cursed}=t
  if(!ready)return '靠近至 2.6 米内'
  const take=blocked||prompt('take','E',!scroll?t.take:warning?'确认代价':cursed?'查看风险':'拾取')
  const dismantle=scroll||!salvagePrice(item)?'':prompt('salvage','G','分解 +'+salvagePrice(item))
  const ping=!solo&&!scroll&&!item.sharedBy?prompt('share','Q','分享'):''
  return take+dismantle+ping
}

export class FieldCard{
  target=null
  #card
  #node
  #range
  #stamp=''
  #width=0
  #height=0
  #confirmUntil=0
  #lockUntil=0
  #marks=[]
  #pins=[]
  #game
  #gold
  #lastEvents
  #reward(game){
    // A tap is not a credit. Only the authoritative receipt creates the burst.
    const events=game.state?.events
    if(!events||this.#lastEvents===events)return
    this.#lastEvents=events
    const reward=events.find(e=>e.type==='salvage'&&e.by===game.me.id&&e.coins>0&&e.pos)
    if(!reward||game.menu?.mode)return
    const v=projected.copy(reward.pos)
    v.y+=.62;v.project(game.view.cam)
    if(v.z< -1||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1)return
    const el=this.#gold??=document.createElement('div')
    el.className='field-gold'
    el.textContent='+'+reward.coins+' 铸币'
    el.style.left=(1+v.x)*50+'%';el.style.top=(1-v.y)*50+'%'
    if(!el.isConnected)document.getElementById('play').append(el)
    for(const a of el.getAnimations())a.cancel()
    el.animate([{opacity:0,transform:'translateY(10px) scale(.6)'},{opacity:1,transform:'translateY(-8px) scale(1.25)',offset:.15},
      {opacity:1,transform:'translateY(-34px)',offset:.62},{opacity:0,transform:'translateY(-60px)'}],850)
  }
  #create(){
    this.#card=document.createElement('aside')
    this.#card.className='field-card'
    this.#card.setAttribute('aria-label','战利品比较')
    this.#card.innerHTML='<div class="field-guide"></div><div class="field-range"></div><div class="field-body"></div>'
    this.#range=this.#card.children[1]
    this.#node=this.#card.children[2]
    this.#card.addEventListener('pointerdown',e=>{
      const action=e.target.closest('[data-loot]')?.dataset.loot
      if(!action||e.pointerType!=='touch')return
      e.preventDefault();e.stopPropagation()
      this.interact(this.#game,action)
    })
    document.getElementById('play').append(this.#card)
  }
  #markers(game,pins,focus){
    let used=0
    for(const {item,pin} of pins){
      if(!(item.sharedBy||item.donor)||focus?.item===item||used>=6)continue
      const d=dist(item.ground??item,game.me)
      if(d>40)continue
      const v=projected.copy(pin);v.y+=.86;v.project(game.view.cam)
      if(v.z< -1||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1)continue
      let mark=this.#marks[used++]
      if(!mark){
        mark=document.createElement('div');mark.className='field-mark'
        document.getElementById('play').append(mark);this.#marks.push(mark)
      }
      mark.hidden=false
      const text='◆ '+(isScroll(item)?boons[item.boon]:guns[item.gun]).name+' · '+Math.round(d)+' m'
      if(mark.textContent!==text)mark.textContent=text
      mark.style.left=(1+v.x)*50+'%';mark.style.top=(1-v.y)*50+'%'
    }
    for(let i=used;i<this.#marks.length;i++)this.#marks[i].hidden=true
  }
  present(game,now,pins){
    this.#game=game
    this.#pins=pins
    const t=focusLoot(game,pins,this.target?.key)
    if(this.target?.key!==t?.key||!t?.ready)this.#confirmUntil=0
    this.target=t
    if(typeof document==='undefined')return
    this.#reward(game)
    if(this.#marks.length||pins.length)this.#markers(game,synced(game)?pins:[],t)
    if(!t){
      if(this.#card)this.#card.hidden=true
      return
    }
    if(!this.#card)this.#create()
    const {item,d,scroll}=t,warning=this.#confirmUntil>now
    const el=this.#card
    if(el.hidden)el.hidden=false
    const touch=document.body.classList.contains('touch')
    const stamp=[t.key,t.ready,t.blocked,warning,item.level,item.sharedBy,game.state.solo,game.state.phase,
      item.gun,item.rarity,item.affix,item.trait,game.me.gear?.[game.me.gun]?.trait,game.me.hive,game.me.forks?.[item.gun],touch,
      game.me.mods.join('.'),innerWidth,innerHeight].join(':')
    if(stamp!==this.#stamp){
      this.#stamp=stamp
      el.style.setProperty('--tint',scroll?t.cursed?'#ff947d':'#6df4db':hues[item.rarity])
      el.classList.toggle('field-weapon',!scroll)
      el.classList.toggle('field-camp',game.state.phase==='forge')
      const content=scroll?scrollInfo(game.me,item,warning):weaponInfo(game.me,item,touch)
      this.#node.innerHTML=content+'<div class="field-actions">'+actions(t,game.state.solo,warning)+'</div>'
      // Translation changes on every frame. Measure only when the text
      // or viewport changes to avoid forced layout on a moving camera.
      this.#width=el.offsetWidth;this.#height=el.offsetHeight
    }
    const distance=(item.sharedBy?'队伍共享 · ':'')+d.toFixed(1)+' m'
    if(this.#range.textContent!==distance)this.#range.textContent=distance
    // Keep the centre clear. The compass notch tracks the projection while
    // the card stays inside the viewport at steep pitches or low resolutions.
    const x=t.x*innerWidth,y=t.y*innerHeight,w=this.#width,h=this.#height
    // During a touch drag the buttons stay still. Keep the portrait card
    // above the reticle and the landscape card above the joystick.
    const cx=innerWidth/2,cy=innerHeight/2
    const above=innerWidth<2*w+64&&innerHeight>=2*h+76
    // In the forge the fire pad is hidden. Use that space below the camp
    // navigation so its buttons cannot turn into pickup actions.
    const forge=touch&&!above&&game.state.phase==='forge'
    const flip=touch&&!above&&!forge
    const left=Math.round(clamp(above?cx-w/2:flip?cx-w-24:forge?innerWidth-w-8:Math.max(cx,x)+32,8,innerWidth-w-8))
    const top=Math.round(clamp(above?cy-h-34:forge?64:touch?8:y-h*.82,8,innerHeight-h-26))
    el.classList.toggle('field-above',above)
    el.classList.toggle('field-left',flip)
    el.style.transform='translate3d('+left+'px,'+top+'px,0)'
    const wire=above?Math.min(cy-24,y)-top-h:flip?Math.min(cx-24,x)-left-w:left-Math.max(cx+24,x)
    el.style.setProperty('--wire',Math.max(0,wire)+'px')
    el.style.setProperty('--pin',(above?clamp(x-left,10,w-10):clamp(y-top,10,h-10))+'px')
  }
  interact(game,action='take',now=performance.now()){
    if(!this.target||!synced(game))return false
    const t=focusLoot(game,this.#pins,this.target.key)
    if(!t||t.key!==this.target.key||!t.ready)return false
    const {item,scroll,blocked,cursed}=t,{state:s,me:p}=game
    const data={id:item.id,kit:p.kit,epoch:s.epoch,run:s.run}
    if(scroll?!s.drops.some(o=>o.id===item.id&&o.boon===item.boon&&o.life>0):
        !game.inventory.offers.some(o=>o.id===item.id&&o.gun===item.gun&&o.expires>s.time))return false
    if(action==='take'){
      if(blocked||this.#lockUntil>now)return true
      if(cursed&&now>=this.#confirmUntil){
        this.#confirmUntil=now+3500
        game.audio?.action('click')
        return true
      }
      if(scroll)game.send({type:'relic',...data,boon:item.boon,confirm:true})
      else game.send({type:'claim',...data,slot:pickupSlot(p,item.gun)})
    }else{
      if(scroll||!['salvage','share'].includes(action)||action==='share'&&(s.solo||item.sharedBy)||
        action==='salvage'&&!salvagePrice(item))return false
      if(this.#lockUntil>now)return true
      game.send({type:'market',action,...data})
    }
    this.#confirmUntil=0;this.#lockUntil=now+280
    return true
  }
  clear(){
    if(this.#card)this.#card.hidden=true
    for(const mark of this.#marks)mark.hidden=true
    this.#gold?.remove();this.#lastEvents=null
    this.#game=null;this.#pins=[];this.target=null;this.#confirmUntil=0;this.#lockUntil=0;this.#stamp=''
  }
  dispose(){
    this.clear();this.#card?.remove()
    for(const mark of this.#marks)mark.remove()
    this.#marks=[]
  }
}
