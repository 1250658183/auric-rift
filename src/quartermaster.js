import {guns,arsenal as allGuns,SIDEARM,pickupSlot,expedition,combatSlot} from '../shared/weapons.js'
import {affixes,affixPool,weaponTrait,rarities,lootTuning,validateLoadout,gearItem,gearMechanism,gearDamage,gearCap,gearReload,gearAltAmmo,
  isSlot,validResonance,canResonate,smithActions,smithPrice,upgradeLimit} from '../shared/loot.js'
import {canClaimGround} from '../shared/ground-loot.js'
import {maps} from '../shared/maps.js'
import {rescueTarget,boons,heroes,runes,imprints,schools,engraved} from '../shared/rules.js'
import {runBenefits} from './run-info.js'
import {starTree} from './star-tree.js'
import {draftable,buildTag,buildLink} from '../shared/buildcraft.js'
import {icon,boonIcons} from './icons.js'
import {hiveTrial} from './hive-trial.js'
import {equippedEngravings} from './engraving.js'
import {activeResonance,resonanceOptions,resonancePair} from './resonance.js'
import {loadoutSheet,gunGlyph,traitPreview} from './loadout-sheet.js'

const slots=[0,1,2],elements={shock:'电弧',ember:'灼焰',frost:'寒蚀'}
const profilePhases=['lobby','won','lost'],claimPhases=['play','forge']
const actions=['upgrade','recast','risk']
const views=new WeakMap(),dialogs=new WeakSet()
const stateOf=menu=>{
  if(!views.has(menu))views.set(menu,{})
  return views.get(menu)
}
const uint=n=>Number.isSafeInteger(n)&&n>=0
const weaponId=n=>uint(n)&&n<guns.length
const selected=n=>n.value===''?-1:Number(n.value)
const slotName=i=>`${i+1} 号位`
const itemKey=item=>item?[item.gun,item.level,item.rarity,item.affix,weaponTrait(item)?item.trait:0].join(':'):''
const sameItem=(a,b)=>itemKey(a)===itemKey(b)
const validOffer=o=>uint(o?.id)&&o.id>0&&weaponId(o.gun)&&uint(o.level)&&o.level<=lootTuning.maxLevel&&
  uint(o.rarity)&&o.rarity<rarities.length&&(o.affix===0||affixPool(o.gun,o.rarity).includes(o.affix))
const finitePosition=p=>!!p&&['x','y','z'].every(k=>Number.isFinite(p[k]))
const grounded=o=>Object.hasOwn(o,'ground')
const claimRoom=g=>g.state&&({...g.state,map:maps[g.state.zone],players:g.state.players})
const rescuing=g=>{
  const room=claimRoom(g),p=g.me
  return !!(room?.map&&Array.isArray(room.players)&&finitePosition(p)&&rescueTarget(p,room.players,room.map))
}
const number=n=>String(Math.round(n*100)/100)

// Only DOM nodes and text receive data. Keep Menu.open's HTML arguments static.
function el(tag,cls='',text){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!==undefined)n.textContent=text
  return n
}
function text(n,value){if(n.textContent!==value)n.textContent=value}
function showTrait(node,item,label='固定属性'){
  const fixed=weaponTrait(item)
  node.hidden=!fixed
  text(node,fixed?label+' · '+fixed.name+'　'+fixed.info:'')
}
function button(label,cls='qm-button'){
  const n=el('button',cls,label);n.type='button';return n
}
function option(select,id,label){
  const n=el('option','',label);n.value=String(id);select.append(n);return n
}
function field(name,select,kbd=false){
  const n=el('label','qm-field');n.append(el(kbd?'kbd':'span','',name),select);return n
}
function status(){
  const n=el('p','qm-status');n.setAttribute('role','status');return n
}
// Keep a live button's focus even as a request becomes unavailable. Every click
// rechecks the current snapshot instead of relying on this presentation state.
function available(n,yes){
  const value=String(!yes)
  if(n.getAttribute('aria-disabled')!==value)n.setAttribute('aria-disabled',value)
}
function selectSlot(name,placeholder){
  const select=el('select'),empty=placeholder?option(select,-1,placeholder):null
  if(empty)empty.disabled=true
  const choices=slots.map(i=>option(select,i,slotName(i)))
  return {select,choices,label:field(name,select)}
}
function modal(menu,mode,title,view){
  stateOf(menu).note=null
  stateOf(menu).modal={mode,...view}
  menu.open(mode,title,'','wide')
  const panel=document.getElementById('panel')
  panel.append(view.root)
  if(!dialogs.has(panel)){
    dialogs.add(panel)
    panel.addEventListener('keydown',event=>{
      if(event.key!=='Tab'||!panel.querySelector('.qm-modal'))return
      const nodes=[...panel.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled)')]
        .filter(n=>!n.closest('[hidden]'))
      const first=nodes[0],last=nodes.at(-1)
      if((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last)){
        event.preventDefault();(event.shiftKey?last:first)?.focus()
      }
    })
  }
  refreshQuartermaster(menu)
  panel.querySelector('#close')?.focus({preventScroll:true})
}
function reopen(menu,mode){
  const view=stateOf(menu).modal
  if(menu.mode!==mode||view?.mode!==mode||!view.root.isConnected)return false
  refreshQuartermaster(menu);return true
}
function describeWeapon(node,id,item=null,brief=false,player=null,slot=0){
  // Preview the candidate in the same slot/mod context without altering either snapshot.
  const loadout=[...(player?.loadout??[id])],gear=[...(player?.gear??[])]
  loadout[slot]=id;gear[slot]=item
  const preview={...player,loadout,gear},damage=gearDamage(preview,slot),capacity=gearCap(preview,slot)
  const reload=gearReload(preview,slot),ammo=gearAltAmmo(preview,slot),mechanism=gearMechanism(preview,slot)
  const key=JSON.stringify([id,itemKey(item),brief,damage,capacity,reload,ammo])
  if(node.dataset.weapon===key)return
  node.dataset.weapon=key
  const w=guns[id],meta=item&&rarities[item.rarity],affix=item&&affixes[item.affix]
  const name=el('strong','qm-name',w.name),kind=el('p','qm-quiet',`${w.type} · ${elements[w.element]}`)
  node.replaceChildren(name,kind)
  if(meta&&affix){
    const fixed=el('p','qm-trait')
    showTrait(fixed,item)
    const category=fixed.hidden?(mechanism?'传说属性':'武器属性'):'可刷新'
    node.append(el('p',`qm-quality qm-quality-${item.rarity}`,`${meta.name} · +${item.level}`),
      el('p','qm-quiet',meta.info),fixed,el('p','qm-affix',item.affix?`${category} · ${affix.name} · ${affix.info}`:fixed.hidden?affix.name:'无可刷新属性'))
  }
  node.append(el('p','qm-stats',`主射 · 单次基础伤害 ${number(damage)}${w.pellets>1?` × ${w.pellets} 弹片`:''}`),
    el('p','qm-stats',`弹匣上限 ${capacity} 发 · 基础换弹 ${number(reload)} 秒`))
  if(!brief)node.append(el('p','qm-purpose',`主射 · ${w.info}`),
    el('p','qm-alt',`副射 · ${w.alt.name}（耗弹 ${ammo} 发）`),el('p','qm-quiet',w.alt.info))
}

// Challenge v1 has a fixed ordered roster. New weapons may join a future
// version without changing codes that players have already exchanged.
const styles=[
  [0,8,11],  // follow a moving target
  [2,3,14],  // align a penetrating shot
  [1,9,15],  // close control
  [5,10,13], // place an effect before the enemy arrives
  [4,6,7],   // reroute shots
  [12,16,17] // set a mark, then cash it in
]
const handling=styles.flatMap((row,index)=>row.map(id=>[id,index]))
const style=new Map(handling)
let combinations
function arsenal(){
  if(combinations)return combinations
  const pool=[]
  const roster=guns.slice(0,18)
  for(const a of roster)for(const b of roster){
    if(a.element===b.element||style.get(a.id)===style.get(b.id))continue
    for(const c of roster){
      if(c.element===a.element||c.element===b.element||Math.max(a.id,b.id,c.id)<12)continue
      if(style.get(c.id)===style.get(a.id)||style.get(c.id)===style.get(b.id))continue
      pool.push([a.id,b.id,c.id])
    }
  }
  combinations=pool
  return pool
}
export function replayArmory(code){
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return null
  const pool=arsenal()
  return pool[Number(code)%pool.length].slice()
}
export function rollArmory(previous,entropy=globalThis.crypto){
  const pool=arsenal()
  // A fresh challenge replaces all three weapons. Select a disjoint hand
  // directly, then encode its public pool index so recipients never need to
  // know the original player's loadout. Leading zeroes are significant.
  const eligible=[]
  for(let i=0;i<pool.length;i++)if(pool[i].every(id=>!previous.includes(id)))eligible.push(i)
  const [draw,variant]=entropy.getRandomValues(new Uint32Array(2))
  const index=eligible[draw%eligible.length]
  const variants=1+Math.floor((999999-index)/pool.length)
  const code=String((variant%variants)*pool.length+index).padStart(6,'0')
  return {code,ids:pool[index].slice()}
}
const challengeKey='auric-armory-challenge-1'
const examples=[
  ['霜线',[15,14,17],'架风墙挡弹，弦月蓄满贯穿，切双汐贴近引爆。'],
  ['蜂火',[13,12,16],'先布浮炮，寄针盯住主敌，切蚀刻把火引向邻敌。'],
  ['截流',[11,9,6],'连续电束升温，月刃截弹，飞符叠印再引爆。'],
  ['破阵',[1,3,5],'霰弹逼退前排，重炮聚敌，蓄满凝曜击穿整列。']
]
const filters=[
  ['全部',()=>true],['新武器',w=>w.id>=12],['蓄力',w=>!!w.primaryParams.chargeTime],
  ['电弧',w=>w.element==='shock'],['灼焰',w=>w.element==='ember'],['寒蚀',w=>w.element==='frost']
]
const sameDraft=(a,b)=>b?.length===3&&a.every((id,i)=>b[i]===id)
const instructions=[
  '追踪弱点','靠近击退','对齐后排','蓄满松手','电弧弹链','抛射聚敌',
  '追踪叠印','借墙反弹','三连点射','挥刃格挡','埋雷封路','锁定升温',
  '寄针收束','布炮遥爆','长按松弦','架盾扇射','引燃连锁','双持蓄霜'
]

function catalogPreview(node,id){
  if(node.dataset.preview===String(id))return
  node.dataset.preview=id
  const w=guns[id],draw=w.primaryParams.chargeTime
  node.dataset.quality={shock:1,ember:3,frost:2}[w.element]
  const primary=draw?`长按 ${draw} 秒，松手发射`:instructions[id]
  const damage=draw?number(w.dmg*w.primaryParams.maxMult):w.dmg
  const rounds=w.primaryParams.rounds??w.primaryParams.pulses??w.pellets
  const stat=(label,value)=>group('',el('small','',label),el('b','',value))
  node.replaceChildren(group('qm-bar',el('strong','qm-name',w.name),el('small','',elements[w.element]+' · '+w.type)),
    group('qm-illustration',emblem(id,true)),
    group('qm-specs',stat(draw?'满蓄伤害':w.primary==='sentry'?'每轮伤害':'单次伤害',damage+(rounds>1?' ×'+rounds:'')),
      stat('容量',w.mag),stat('换弹',w.reload+' s')),
    group('qm-tech',el('b','',primary),el('p','',w.info)),
    group('qm-tech qm-trigger',el('b','',`V 副射 · ${w.alt.name}　${w.alt.ammo} 发`),el('p','',w.alt.info)))
}

export function armory(menu){
  if(menu.g.state?.hiveTrial||reopen(menu,'armory'))return
  const g=menu.g,draft=validateLoadout(g.opts.loadout),root=el('div','qm qm-modal qm-workbench qm-armory')
  const grid=el('div','qm-library'),note=status()
  const reset=button('恢复初始武器'),save=button('保存配装','action warm')
  let active=g.me?.hero??g.opts.hero??0,preview=draft[active],filter=0
  const selector=el('div','qm-tabbar qm-slots'),info=el('div','qm-card qm-weapon')
  const destinations=slots.map(i=>{
    const b=button('')
    b.onclick=()=>{
      active=i;preview=draft[i]
      if(!filters[filter][1](guns[preview]))filter=0
      render()
    }
    selector.append(b);return b
  })
  const cards=guns.map(w=>{
    const b=button('','qm-slot'),badge=el('small')
    b.dataset.quality={shock:1,ember:3,frost:2}[w.element]
    b.dataset.gun=w.id
    b.append(group('qm-bar',el('strong','',w.name),badge),emblem(w.id,true),el('small','',instructions[w.id]))
    const inspect=()=>{preview=w.id;catalogPreview(info,w.id)}
    b.onfocus=inspect
    // Opening a panel under a stationary cursor must not replace the
    // selected slot's preview. A touch scroll must not inspect every tile.
    b.onpointermove=e=>{if(e.pointerType==='mouse'&&preview!==w.id)inspect()}
    b.onclick=()=>{
      const prior=draft.indexOf(w.id)
      if(prior!==-1)draft[prior]=draft[active]
      draft[active]=preview=w.id
      text(note,`${heroes[active].name} 起手 · ${w.name}　按 V 或点副射使用「${w.alt.name}」。`)
      render()
    }
    grid.append(b);return {b,badge}
  })
  const lockReason=()=>g.state?.hiveTrial?'试炼固定使用蜂巢起手。':g.state&&!profilePhases.includes(g.state.phase)?'仅可在大厅、队伍或结算界面更改。':
    g.state&&!g.online?'连接中断，重连后可保存到队伍。':''
  function render(){
    // At spawn the server selects the hero's slot, independent of which
    // preview the player is currently editing.
    const hero=g.me?.hero??g.opts.hero??0
    destinations.forEach((b,i)=>{
      text(b,heroes[i].name+' · '+guns[draft[i]].name)
      setPressed(b,i===active)
      b.toggleAttribute('data-start',i===hero)
      b.title=i===hero?heroes[i].name+'的起手武器':'点击更换本栏武器'
    })
    cards.forEach(({b,badge},id)=>{
      const slot=draft.indexOf(id),w=guns[id]
      b.hidden=!filters[filter][1](w)
      text(badge,slot<0?elements[w.element]:heroes[slot].name)
      setPressed(b,id===draft[active])
      b.dataset.assigned=String(slot>=0)
    })
    presets.forEach((b,i)=>setPressed(b,sameDraft(draft,examples[i][1])))
    filterControls.forEach((b,i)=>setPressed(b,i===filter))
    catalogPreview(info,preview)
    showCodeStatus()
    const lock=lockReason();available(save,!lock)
    if(lock)text(note,lock)
    else if(note.textContent.startsWith('连接中断'))text(note,'')
  }
  function choose(ids,message){
    draft.splice(0,3,...ids);preview=draft[active];filter=0
    text(note,message);render()
  }
  reset.onclick=()=>choose(slots,'已恢复风隼、熔脉和星轨，保存后生效。')
  save.onclick=()=>{
    if(lockReason()||menu.mode!=='armory')return
    const loadout=validateLoadout(draft)
    g.opts.loadout=loadout;g.save()
    if(g.state)g.send({type:'loadout',loadout})
    text(note,'已保存 · '+loadout.map(id=>guns[id].name).join(' / ')+'　下次出征生效。')
  }
  const sets=group('qm-tabbar qm-presets')
  const presets=examples.map(([name,ids,tip])=>{
    const b=button(name)
    b.title=tip;b.onclick=()=>choose(ids,tip)
    sets.append(b);return b
  })
  const tabs=el('div','qm-tabbar qm-filters')
  const filterControls=filters.map(([label,match],i)=>{
    const b=button(label)
    b.onclick=()=>{
      filter=i
      if(!match(guns[preview]))preview=guns.find(match).id
      render()
    }
    tabs.append(b);return b
  })
  const roll=button('随机武装挑战','qm-button qm-roll'),seed=el('input','qm-seed'),replay=button('复现')
  seed.type='text';seed.inputMode='numeric';seed.maxLength=6;seed.placeholder='挑战码';seed.autocomplete='off'
  seed.setAttribute('aria-label','六位武装挑战码')
  let last=stateOf(menu).lastChallenge
  if(!last)try{last=localStorage.getItem(challengeKey)}catch{}
  if(replayArmory(last))seed.value=last
  function apply(code){
    const ids=replayArmory(code)
    if(!ids){text(note,'请输入六位数字，只复现配装，不改变地图。');return}
    stateOf(menu).lastChallenge=code
    try{localStorage.setItem(challengeKey,code)}catch{}
    seed.value=code
    choose(ids,`挑战码 ${code} · 三种元素，三种打法。分享此码即可复现武器顺序。`)
  }
  function showCodeStatus(){
    const matched=sameDraft(draft,replayArmory(seed.value))
    seed.toggleAttribute('data-matched',matched)
    seed.title=matched?'挑战码与当前配装一致。分享此码可复现武器顺序。':'输入六位数字，复现起始武器和顺序。挑战码不影响地图。'
  }
  seed.oninput=showCodeStatus
  seed.onfocus=()=>seed.select()
  seed.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply(seed.value)}}
  replay.onclick=()=>apply(seed.value)
  roll.onclick=()=>apply(rollArmory(draft).code)
  const actions=group('qm-bar qm-save',reset,note,save)
  text(note,'每名行者带一把起手枪。捡枪填入 2 号位，按 3 使用无限备弹的余晖。')
  root.append(group('qm-bar qm-draw',selector,group('qm-tabbar qm-seedbar',roll,seed,replay)),
    group('qm-bar qm-choicebar',tabs,sets),group('qm-catalog',grid,info),actions)
  const show=()=>modal(menu,'armory','起始配装',{root,render})
  if(!g.state){
    const trial=button('蜂巢试炼')
    trial.id='hiveOpen'
    trial.onclick=()=>hiveTrial(menu,()=>{show();trial.focus({preventScroll:true})})
    root.append(trial)
  }
  show()
}

function readKit(g){
  const inv=g.inventory,s=g.state,p=g.me
  const gear=Array.isArray(inv?.gear)?inv.gear:p?.gear
  const kitIds=inv?.loadout??p?.loadout??gear?.map(item=>item?.gun)
  const loadout=kitIds?.[2]===SIDEARM?kitIds.slice():validateLoadout(kitIds)
  const player={...p,loadout,gear,mods:p?.mods??[],resonance:inv?.resonance??null}
  if(!validResonance(player))player.resonance=null
  const equipped=slots.map(i=>gearItem(player,i)??{gun:loadout[i],level:0,rarity:0,affix:0})
  const offers=Array.isArray(inv?.offers)?[...new Map(inv.offers.slice(0,lootTuning.maxOffers+2)
    .filter(validOffer).map(o=>[o.id,o])).values()]:null
  const coins=uint(inv?.coins)?inv.coins:null
  const kit=p?.kit,epoch=s?.epoch
  const synced=uint(kit)&&uint(epoch)&&inv?.kit===kit&&inv.epoch===epoch&&inv.run===s.run
  const scope=JSON.stringify([g.id??p?.id,s?.code,s?.run,s?.act,s?.zone,s?.group,s?.phase,epoch])
  const riskUsed=inv?.riskUsed===true||inv?.risk===true||inv?.risk?.used===true
  return {player,equipped,offers,coins,kit,epoch,synced,scope,riskUsed,market:inv?.market,phase:s?.phase,act:s?.act??s?.zone,hp:p?.hp}
}
function access(menu,d,kind){
  if(!menu.g.online||menu.g.me?.online===false)return '连接中断，重连后可操作。'
  if((kind==='smith'||kind==='peddler')&&d.phase!=='forge')return '到营地后才能操作。'
  if(kind==='claim'&&!claimPhases.includes(d.phase))return '仅可在远征中领取。'
  if(menu.g.state?.paused)return '远征已暂停，继续后再操作。'
  if(menu.g.state?.wait)return '战场准备中，请稍候。'
  if(Number.isFinite(d.hp)&&d.hp<=0)return '已倒地，获救后再操作。'
  if(kind==='claim'&&rescuing(menu.g))return '附近同伴需要救援，请先救援再领取。'
  if(d.phase==='forge'&&(menu.forgePending||menu.choosing&&menu.g.me?.choice==null))return '正在确认祝福，请稍候。'
  if(!d.synced)return '正在同步装备，请稍候。'
  if(stateOf(menu).pending)return '等待服务器确认…'
  return ''
}
function physicalReason(menu,d,o){
  if(!o)return '此掉落已不可领取。'
  if(!grounded(o))return d.phase==='forge'?'':'用生命换的枪只能在营地领取。'
  const room=claimRoom(menu.g),p=menu.g.me
  if(!Number.isFinite(room?.time)||!Number.isFinite(o.expires))return '等待掉落时间同步…'
  if(o.expires<=room.time)return '掉落已过期，无法领取。'
  if(!finitePosition(o.ground)||!finitePosition(p)||!room.map||!Number.isFinite(p.hp))return '等待掉落位置或角色同步…'
  if(canClaimGround(room,p,o))return ''
  // These distances explain a denial; the shared helper alone authorizes a claim.
  if(Math.hypot(p.x-o.ground.x,p.z-o.ground.z)>2.6||Math.abs(p.y-o.ground.y)>1.1)
    return '距离太远，请靠近同层地面掉落再领取。'
  return '通路被阻挡或地面不可站立，无法领取此掉落。'
}

// Read only the owned, matching private kit. No selection, focus, claim or modal effects.
export function nearbyLoot(menu){
  const d=readKit(menu.g)
  if(access(menu,d,'claim'))return null
  const room=claimRoom(menu.g),p=menu.g.me
  let nearest=null,distance=Infinity
  for(const o of d.offers??[]){
    if(!grounded(o)||!canClaimGround(room,p,o))continue
    const next=Math.hypot(p.x-o.ground.x,p.y-o.ground.y,p.z-o.ground.z)
    if(next<distance){nearest=o;distance=next}
  }
  return nearest
}
function feedback(menu,kind,value){stateOf(menu).note={kind,value}}
function noteFor(menu,kind){const note=stateOf(menu).note;return note?.kind===kind?note.value:''}
function clearPending(view){clearTimeout(view.pending?.timer);view.pending=null}
function send(menu,d,body){
  const ui=stateOf(menu),kind=body.type
  const pending={kind,scope:d.scope,kit:d.kit,risk:body.action==='risk',market:d.market?.rev,
    boon:body.boon,rank:body.rank,action:body.action}
  ui.pending=pending;feedback(menu,kind,'')
  pending.timer=setTimeout(()=>{
    if(ui.pending!==pending)return
    clearPending(ui);feedback(menu,kind,'未收到装备更新，请核对后重试。');refreshQuartermaster(menu)
  },4500)
  try{menu.g.send({...body,kit:d.kit,epoch:d.epoch})}
  catch{clearPending(ui);feedback(menu,kind,'未能发送，请重连后重试。')}
  refreshQuartermaster(menu)
}

function lootView(menu){
  const root=el('div','qm')
  const offers=el('div','qm-offers'),empty=el('p','qm-empty'),items=new Map()
  const inspection=el('div','qm-inspect'),heading=el('h3','qm-heading','替换装备')
  heading.tabIndex=-1
  const pick=selectSlot('替换哪把枪','选择要换下的枪')
  const compare=el('div','qm-compare'),before=el('div','qm-weapon'),after=el('div','qm-weapon')
  const current=el('div','qm-card'),roll=el('div','qm-card'),currentLabel=el('h4','qm-heading')
  const currentEmpty=el('p','qm-quiet','选一把枪，比较属性。'),rollEmpty=el('p','qm-quiet','此掉落已不可领取。')
  const claim=button('领取并替换','action warm'),note=status()
  let inspecting=null,reviewed='',scope=null
  pick.select.value='-1'
  current.append(currentLabel,before,currentEmpty);roll.append(el('h4','qm-heading','掉落装备'),after,rollEmpty)
  compare.append(current,roll);inspection.append(heading,pick.label,compare,claim,note)
  const hint=el('p','qm-quiet','靠近地上的枪才能领取。用生命换的枪，请在本区营地领走。')
  root.append(hint)
  root.append(empty,offers,inspection)
  const find=d=>d.offers?.find(o=>o.id===inspecting)
  function reason(d,o,slot){
    const physical=physicalReason(menu,d,o)
    if(physical)return physical
    if(!isSlot(slot))return '请先选要换下的枪。'
    if(d.player.loadout[slot]===SIDEARM)return '手枪固定在 3 号位。'
    if(d.player.loadout[slot]!==null&&!gearItem(d.player,slot))return '等待当前装备同步…'
    if(d.player.loadout.some((id,i)=>i!==slot&&id===o.gun))return '已有这把枪，请选它所在的枪位。'
    return sameItem(o,d.equipped[slot])?'武器和属性都一样，无需替换。':''
  }
  const review=(d,o,slot)=>JSON.stringify([d.scope,d.kit,o?.id,itemKey(o),o?.ground,o?.expires,slot,itemKey(d.equipped[slot])])
  function inspect(id){
    if(inspecting!==id){inspecting=id
      const d=readKit(menu.g)
      pick.select.value=expedition(d.player)?String(pickupSlot(d.player,find(d)?.gun)):'-1';feedback(menu,'claim','')}
    refreshQuartermaster(menu);heading.focus({preventScroll:true})
  }
  function render(d){
    if(scope!==null&&scope!==d.scope){inspecting=null;pick.select.value='-1';reviewed=''}
    scope=d.scope

    const present=new Set(d.offers?.map(o=>o.id))
    for(const [id,row] of items)if(!present.has(id)){row.node.remove();items.delete(id)}
    for(const o of d.offers??[]){
      let row=items.get(o.id)
      if(!row){
        const node=button('','qm-offer'),name=el('strong'),quality=el('span'),availability=el('span','qm-offer-state')
        node.append(name,quality,availability,el('small','','查看'))
        node.onclick=()=>inspect(o.id)
        items.set(o.id,row={node,name,quality,availability});offers.append(node)
      }
      text(row.name,guns[o.gun].name)
      const fixed=weaponTrait(o)
      text(row.quality,`${rarities[o.rarity].name} · +${o.level}`+(fixed?' · 固定 '+fixed.name:''))
      const unavailable=access(menu,d,'claim')||physicalReason(menu,d,o)
      text(row.availability,unavailable||(grounded(o)?'地面掉落 · 可领取':'用生命换的枪 · 营地领取'))
      const state=unavailable?'unavailable':'nearby'
      if(row.node.dataset.availability!==state)row.node.dataset.availability=state
      const pressed=String(inspecting===o.id)
      if(row.node.getAttribute('aria-pressed')!==pressed)row.node.setAttribute('aria-pressed',pressed)
    }
    empty.hidden=!!present.size
    if(!present.size)text(empty,d.offers?'暂无个人战利品。继续清剿据点或击败首领获取装备。':'等待个人战利品同步…')
    inspection.hidden=inspecting===null
    if(inspection.hidden)return
    const o=find(d),slot=selected(pick.select),item=d.equipped[slot]
    for(const i of slots){
      const w=d.equipped[i],duplicate=o&&d.player.loadout.some((id,j)=>j!==i&&id===o.gun)
      text(pick.choices[i],`${slotName(i)} · ${gunName(w)}${duplicate?'（已装备同款枪）':''}`)
      pick.choices[i].hidden=w.gun===SIDEARM
      pick.choices[i].disabled=!!duplicate||w.gun===SIDEARM
    }
    text(currentLabel,item?`当前装备 · ${slotName(slot)}`:'当前装备')
    before.hidden=item?.gun==null;currentEmpty.hidden=!before.hidden
    text(currentEmpty,item?'空枪位 · 直接装备':'选一把枪，比较属性。')
    text(claim,item?.gun===null?'装备到 2 号位':'领取并替换')
    after.hidden=!o;rollEmpty.hidden=!!o
    if(item?.gun!=null)describeWeapon(before,item.gun,item,false,d.player,slot)
    if(o)describeWeapon(after,o.gun,o,false,isSlot(slot)?d.player:null,isSlot(slot)?slot:0)
    reviewed=review(d,o,slot)
    const gate=access(menu,d,'claim'),why=reason(d,o,slot)
    available(claim,!gate&&!why)
    text(note,gate||(o&&physicalReason(menu,d,o))||noteFor(menu,'claim')||why||(item?.gun===null?'保留手中武器，按 2 切换。':'领取后旧武器将落在脚边。'))
  }
  pick.select.onchange=()=>{feedback(menu,'claim','');refreshQuartermaster(menu)}
  claim.onclick=()=>{
    if(!root.isConnected||menu.mode!=='spoils')return
    const d=readKit(menu.g),o=find(d),slot=selected(pick.select)
    const denial=access(menu,d,'claim')||reason(d,o,slot)
    if(denial)return refreshQuartermaster(menu)
    if(reviewed!==review(d,o,slot)){
      feedback(menu,'claim','装备有更新，请核对后再领取。');return refreshQuartermaster(menu)
    }
    send(menu,d,{type:'claim',id:o.id,slot})
  }
  return {root,render,inspect}
}

// SVG markup only ever comes from the two local, static path catalogues.
function emblem(key,weapon=false){
  const node=el('i','qm-emblem')
  node.innerHTML=weapon?gunGlyph(key):icon(key)
  return node
}
const coinLabel=d=>d.coins===null?'铸币 —':`铸币 ${d.coins}`
const hotSlot=menu=>combatSlot(menu.g.me,menu.g.me?.gun)?menu.g.me.gun:0
const gunName=w=>allGuns[w.gun]?.name??'空枪位'
const setPressed=(node,on)=>node.setAttribute('aria-pressed',String(on))
function group(cls,...children){
  const node=el('div',cls);node.append(...children);return node
}
function pane(menu,kind,kicker){
  const wallet=el('b','qm-coins'),note=status(),timer=el('span','qm-timer')
  const header=group('qm-bar qm-top',el('b','qm-eyebrow',kicker),timer,wallet)
  const root=group('qm qm-modal qm-workbench',header)
  root.dataset.kind=kind
  function render(d){
    text(wallet,coinLabel(d))
    text(timer,d.phase==='forge'&&!menu.g.state.solo?'全员准备后出发':d.phase==='play'&&!menu.g.state.paused?'战斗仍在继续':'')
    text(note,access(menu,d,kind==='peddler'?kind:kind==='smithy'?'smith':'claim')||stateOf(menu).note?.value||'')
  }
  return {root,header,render,note}
}

// Snapshot identity is re-checked on every purchase, even if the DOM has not
// caught up yet. A previous offer or a stale slot must never buy a replacement.
function identify(d){
  return JSON.stringify([d.scope,d.kit,d.market?.rev,d.coins,d.equipped.map(itemKey)])
}
function order(menu,mode,review,body){
  const d=readKit(menu.g)
  if(menu.mode!==mode||access(menu,d,mode==='spoils'?'claim':'smith'))return refreshQuartermaster(menu)
  if(identify(d)!==review){
    feedback(menu,body.type,'装备或货架有更新，请核对后再操作。')
    return refreshQuartermaster(menu)
  }
  send(menu,d,body)
}
function loadoutPicker(menu,onChange,compact=false){
  const root=el('div','qm-picker')
  let slot=hotSlot(menu),key=''
  const cards=slots.map(i=>{
    const b=button('','qm-slot')
    b.onclick=()=>{slot=i;onChange(i);refreshQuartermaster(menu)}
    root.append(b);return b
  })
  function render(d){
    if(!combatSlot(d.player,slot))slot=0
    const stamp=JSON.stringify([d.equipped.map(itemKey),d.player.gun,slot,d.player.mods])
    if(key===stamp)return
    key=stamp
    cards.forEach((card,i)=>{
      const w=d.equipped[i],gun=guns[w.gun],fixed=weaponTrait(w)
      card.dataset.quality=w.rarity
      setPressed(card,slot===i)
      card.disabled=!combatSlot(d.player,i)
      if(card.disabled){
        const empty=w.gun===null
        card.replaceChildren(el('small','',empty?'02 · 空枪位':'03 · 固定手枪'),emblem(empty?'plus':SIDEARM,!empty),
          el('strong','',empty?'捡枪装备':'余晖 +'+w.level),el('small','',empty?'按 2 切换':'无限备弹'))
        return
      }
      if(compact){
        card.replaceChildren(group('qm-bar',el('small','',d.player.gun===i?'手持':'0'+(i+1)),
          el('small','','+'+w.level)),emblem(w.gun,true),group('qm-bar',el('strong','',gun.name),
          el('span','',rarities[w.rarity].name+' · '+elements[gun.element])))
        return
      }
      const stats=loadoutSheet(d.player,i)
      card.replaceChildren(group('qm-bar',el('small','',`0${i+1}  ${d.player.gun===i?'手持':''}`),
        el('small','',`${rarities[w.rarity].name} · +${w.level}`)),emblem(w.gun,true),
        group('qm-bar',el('strong','',gun.name),el('span','',elements[gun.element])),
        el('small','',`${affixes[w.affix].name} · ${number(stats.raw)}${gun.pellets>1?' × '+gun.pellets:''} / ${stats.cap} 发`))
      if(fixed)card.append(el('small','qm-fixed-label','固定 · '+fixed.name))
    })
  }
  return {root,render,get slot(){return slot}}
}

function buildGrid(menu){
  const grid=el('div','qm-runes'),detail=el('p','qm-quiet')
  const share=button('放下秘卷给队友'),root=group('qm-badges',el('b','qm-heading','秘卷与觉醒'),grid,detail,share)
  let key='',current=null,review='',buttons=[]
  function show(entry){
    current=entry
    for(const [b,value] of buttons)setPressed(b,value===entry)
    const p=menu.g.me
    const synergy=entry.boon==null?'':buildLink(p,entry.boon)
    text(detail,[entry.label,entry.info,synergy].filter(Boolean).join(' · '))
    share.hidden=menu.g.state.solo||!p.shareable?.includes(entry.boon)||
      !menu.g.state.players.some(other=>other.id!==p.id&&other.online&&draftable(other,entry.boon))
  }
  share.onclick=()=>{
    const p=menu.g.me,i=current?.boon
    if(i==null||!p.shareable?.includes(i)||p.mods[i]!==current.rank||menu.g.state.solo)return
    order(menu,'spoils',review,{type:'relic',action:'share',boon:i,rank:p.mods[i],run:menu.g.state.run})
  }
  function render(d){
    const p=d.player
    available(share,!access(menu,d,'claim'));review=identify(d)
    const stamp=JSON.stringify([d.scope,p.mods,p.runes,p.shareable,p.gun,p.loadout,menu.g.state.players.map(other=>[other.id,other.online,other.mods])])
    if(stamp===key)return
    key=stamp;buttons=[];grid.replaceChildren()
    const entries=[]
    for(const kind of ['awakening','relic','boon'])boons.forEach((b,i)=>{
      if(b.kind===kind&&p.mods[i]>0)entries.push({kind,id:'b'+i,boon:i,rank:p.mods[i],name:b.name,
        glyph:boonIcons[i]??'gem',info:b.info,label:buildTag(i)||b.category})
    })
    runes.forEach((r,i)=>{
      if(engraved(p,i))entries.push({kind:'rune',id:'r'+i,name:r.name,glyph:'pen',info:guns[i>>1].name+' · '+r.info+' 同系其余武器 · '+imprints[i],label:schools[i>>1]+'铭刻'})
    })
    for(const entry of entries){
      const b=button('','qm-sigil')
      b.dataset.kind=entry.kind
      b.append(emblem(entry.glyph),el('span','',entry.name+(entry.rank>1?' ×'+entry.rank:'')))
      b.onmouseenter=b.onfocus=b.onclick=()=>show(entry)
      buttons.push([b,entry]);grid.append(b)
    }
    if(!entries.length){text(detail,'清剿据点，收集秘卷与觉醒。');share.hidden=true;current=null}
    else show(entries.find(e=>e.id===current?.id)??entries[0])
  }
  return {root,render}
}

function packView(menu){
  const shell=pane(menu,'spoils','我的装备'),loot=lootView(menu)
  const sheet=button('装备与属性'),near=button('地面装备'),nav=group('qm-tabbar',sheet,near)
  const hero=el('div','qm-hero'),stats=el('div','qm-stats-list')
  const details=el('details','qm-benefits'),summary=el('summary')
  let detailsKey
  const statsPanel=group('qm-stat-panel',hero,details,stats,
    el('p','qm-foot','秒伤按持续主射无甲敌人估算。弓和轨道枪按满蓄，浮炮按单座。不计换弹、弱点和额外触发的效果。'))
  const ammo=el('p','qm-link'),badge=buildGrid(menu),weapon=el('p','qm-quiet')
  const fixed=el('p','qm-trait'),affix=el('p','qm-affix')
  let showingLoot=false,review='',confirm='',scope='',heroId=null
  const picker=loadoutPicker(menu,()=>{confirm=''})
  const swap=slots.map(other=>{
    const b=button('交换')
    b.onclick=()=>{if(other!==picker.slot)order(menu,'spoils',review,{type:'market',action:'swap',slot:picker.slot,other})}
    return b
  })
  const donate=button('放下武器给队友','qm-button qm-alert')
  donate.onclick=()=>{
    const d=readKit(menu.g),w=d.equipped[picker.slot]
    if(menu.g.state.solo||d.market?.recast?.slot===picker.slot||!donatable(w)||access(menu,d,'claim'))return
    if(confirm!==review){confirm=review;refreshQuartermaster(menu);return}
    confirm=''
    order(menu,'spoils',review,{type:'market',action:'donate',slot:picker.slot})
  }
  const donatable=w=>w.gun>=3||w.level>0||w.rarity>0
  const strip=group('qm-tabbar',...swap,donate)
  const etched=el('p'),linked=el('p'),effects=group('qm-effects',etched,linked)
  const body=group('qm-sheet',statsPanel,group('qm-details',picker.root,ammo,weapon,group('qm-properties',fixed,affix),effects,strip,badge.root))
  shell.header.replaceChildren(nav,...Array.from(shell.header.children).slice(1))
  shell.root.append(body,loot.root,shell.note)
  const statRows=Array.from({length:11},()=>{
    const key=el('span'),value=el('b');stats.append(group('qm-bar',key,value));return {key,value}
  })
  function updateStats(d){
    const p=d.player,i=picker.slot,w=d.equipped[i],gun=guns[w.gun],a=loadoutSheet(p,i)
    if(heroId!==p.hero||!hero.children.length){
      heroId=p.hero
      const h=heroes[p.hero]??heroes[0]
      hero.replaceChildren(el('i',`portrait h${p.hero??0}`),group('',el('b','qm-name',h.name),el('p','qm-quiet',h.role)))
    }
    const key=[menu.g.state.tier,menu.g.state.omen,p.favor].join('/')
    if(detailsKey!==key){
      detailsKey=key
      const rows=runBenefits(menu.g.state,menu.g.me)
      details.hidden=!rows.length
      text(summary,rows.map(row=>row.name).join('　'))
      details.replaceChildren(summary,...rows.map(row=>el('p','',row.name+'　'+row.info)))
    }
    const rows=[['生命',`${Math.ceil(p.hp??0)} / ${a.life}`],['护盾',`${Math.ceil(p.sh??0)} / ${a.shield}`],
      [gun.name+(gun.primary==='sentry'?' · 单座秒伤':' · 秒伤'),String(Math.round(a.dps))],['直接伤害倍率','×'+number(a.scale)],
      ['弱点暴击',a.weak?'伤害 ×'+number(a.weak):'不触发'],['本局暴击',a.crits+' 次'],
      ['幸运一击',number(a.lucky*100)+'%'],[elements[gun.element]+'印记',`命中 ${number(a.mark)} 秒`],
      ['基础移速',number(a.speed)+' m/s'],['冲刺冷却',number(a.dash)+' 秒'],
      ['F / G 冷却',number(a.skill)+' / '+number(a.tactic)+' 秒']]
    rows.forEach(([name,value],i)=>{text(statRows[i].key,name);text(statRows[i].value,value)})
    const marks=equippedEngravings(p,i),pair=activeResonance(p,i)
    effects.hidden=!marks.length&&!pair
    etched.hidden=!marks.length;linked.hidden=!pair
    text(etched,marks.length?'生效铭刻　'+marks.join('　')+'。伤害未扣除敌人减免。':'')
    text(linked,pair?.summary??'')
    text(ammo,`弹量 ${p.ammo?.[i]??'—'} / ${a.cap}　空仓换弹 ${number(a.load)} 秒`)
    text(weapon,`${gun.type} · ${gun.info}　${gun.alt.name} · ${gun.alt.info}`)
    showTrait(fixed,w)
    affix.hidden=!w.affix
    text(affix,w.affix?'可刷新 · '+affixes[w.affix].name+'　'+affixes[w.affix].info:'')
  }
  function toggle(on){
    showingLoot=on;confirm=''
    body.hidden=on;loot.root.hidden=!on
    setPressed(sheet,!on);setPressed(near,on)
  }
  sheet.onclick=()=>{toggle(false);refreshQuartermaster(menu)}
  near.onclick=()=>{toggle(true);refreshQuartermaster(menu)}
  toggle(false)
  function render(d){
    if(scope&&scope!==d.scope){confirm='';toggle(false)}
    scope=d.scope;review=identify(d)
    shell.render(d)
    text(near,`地面与待领 · ${d.offers?.length??0}`)
    loot.render(d)
    if(showingLoot)return
    picker.render(d);updateStats(d);badge.render(d)
    const gate=access(menu,d,'claim')
    swap.forEach((b,i)=>{
      b.hidden=i===picker.slot||!combatSlot(d.player,i)
      text(b,'换至 '+(i+1)+' 号位');available(b,!gate)
    })
    donate.hidden=!combatSlot(d.player,1)||d.market?.recast?.slot===picker.slot||menu.g.state.solo||!menu.g.state.players.some(other=>other.id!==d.player.id&&other.online)||!donatable(d.equipped[picker.slot])
    text(donate,confirm===review?'确认放下，只保留另一把主武器':'放下武器给队友')
    available(donate,!gate)
  }
  return {root:shell.root,render,inspect(id){toggle(true);loot.inspect(id)}}
}

export function spoils(menu){
  if(!reopen(menu,'spoils'))modal(menu,'spoils','行者背包',packView(menu))
}
export function inspectLoot(menu,id){
  if(!uint(id)||!readKit(menu.g).offers?.some(o=>o.id===id))return false
  spoils(menu)
  stateOf(menu).modal.inspect(id)
  return true
}
function purchasePreview(d,item,slot){
  const w=d.equipped[slot],p=d.player,kind=item.kind
  const info={title:'',eyebrow:'',desc:'',glyph:'gem',quality:0,reason:'',label:'购买',curse:false}
  if(kind==='heal'){
    const s=loadoutSheet(p,slot)
    Object.assign(info,{title:'琥珀露',eyebrow:'补给',glyph:'heal',quality:1,desc:`立刻恢复 ${item.hp} 生命和 ${item.sh} 护盾。`})
    if(p.hp>=s.life&&p.sh>=s.shield)info.reason='生命与护盾已满'
  }else if(kind==='relic'&&boons[item.boon]){
    const b=boons[item.boon],curse=b.kind==='relic'
    Object.assign(info,{title:b.name,eyebrow:`${buildTag(item.boon)} · ${curse?'双刃契约':'秘卷'}`,
      glyph:boonIcons[item.boon]??'book',quality:curse?4:2,curse,desc:b.info,synergy:buildLink(p,item.boon)})
    if(!draftable(p,item.boon))info.reason='已达上限'
  }else if(kind==='gun'&&guns[item.gun]){
    const gun=guns[item.gun],owned=p.loadout.indexOf(item.gun)
    Object.assign(info,{title:gun.name,eyebrow:`${rarities[item.rarity].name} · ${elements[gun.element]} · +${item.level}`,
      trait:traitPreview(item,w),
      desc:(weaponTrait(item)?'可刷新 · ':'')+affixes[item.affix].name+' · '+affixes[item.affix].info,quality:item.rarity,glyph:item.gun,
      label:w.gun===null?'装备到 2 号位':`替换 ${gunName(w)}`})
    const proposal={...p,loadout:[...p.loadout],gear:[...d.equipped]}
    proposal.loadout[slot]=item.gun;proposal.gear[slot]=item
    const old=w.gun===null?0:Math.round(loadoutSheet(p,slot).dps),next=Math.round(loadoutSheet(proposal,slot).dps)
    info.synergy=`预计单体秒伤 ${old} → ${next}`
    info.down=next<old
    if(d.market?.recast?.slot===slot)info.reason='先去工匠选属性'
    if(owned>=0&&owned!==slot)info.reason=`请改选 ${owned+1} 号位`
    if(sameItem(w,item))info.reason='已装备相同武器'
  }else if(kind==='upgrade'){
    Object.assign(info,{title:'升级武器',eyebrow:'等级 +1',quality:3,glyph:'jump',
      desc:`${gunName(w)} +${w.level} → +${w.level+1}。本局再拿到同款枪时，至少 +${w.level+1}。`,label:`升级 ${gunName(w)}`})
    if(w.gun===null)info.reason='先选择武器'
    if(w.level>=upgradeLimit(d.act))info.reason='已达本区等级上限'
  }else info.reason='商品暂不可用'
  if(item.sold)info.reason='售罄'
  else if(!info.reason&&(d.coins===null||item.price>d.coins))info.reason='铸币不足'
  return info
}

function shelf(menu,goal){
  const shell=pane(menu,'peddler','购买装备')
  const shuffle=button('刷新货架'),grid=el('div','qm-shelf')
  const slotbar=group('qm-tabbar',el('b','qm-heading','替换或升级'))
  let slot=goal?.slot??hotSlot(menu),review='',confirm=null,revision=null,scope=''
  const fromSmith=!!goal
  if(fromSmith){
    const back=button('回工匠','qm-button qm-back-to-smith')
    back.onclick=()=>{
      if(menu.mode!=='peddler')return
      smithy(menu)
      stateOf(menu).modal?.root.querySelector('.qm-twins')?.scrollIntoView?.({block:'nearest'})
    }
    slotbar.append(back)
  }
  const choices=slots.map(i=>{
    const b=button('')
    b.onclick=()=>{slot=i;confirm=null;refreshQuartermaster(menu)}
    slotbar.append(b);return b
  })
  const cards=Array.from({length:6},(_,index)=>{
    const visual=el('div','qm-stock-art'),kind=el('small'),name=el('strong','qm-name')
    const desc=el('p'),fixed=el('p','qm-trait'),combo=el('p','qm-link'),purchase=button('','qm-buy')
    const tile=group('qm-stock',visual,group('qm-copy',kind,name,fixed,desc,combo),purchase)
    grid.append(tile)
    let identity=''
    purchase.onclick=()=>{
      const d=readKit(menu.g),item=d.market?.items[index]
      if(!item||access(menu,d,'peddler')||identify(d)!==review||item.id!==identity)return refreshQuartermaster(menu)
      const data=purchasePreview(d,item,slot)
      if(data.reason)return refreshQuartermaster(menu)
      if((data.curse||item.kind==='gun')&&confirm!==item.id){
        confirm=item.id;refreshQuartermaster(menu);return
      }
      confirm=null
      order(menu,'peddler',review,{type:'market',action:'buy',id:item.id,slot,confirm:true})
    }
    return (d,gate)=>{
      const item=d.market?.items?.[index]
      tile.hidden=!item
      if(!item)return
      const data=purchasePreview(d,item,slot)
      if(identity!==item.id){
        identity=item.id
        visual.replaceChildren(emblem(data.glyph,item.kind==='gun'))
      }
      tile.dataset.quality=data.quality
      if(fromSmith)tile.dataset.suggested=String(!item.sold&&slot===goal?.slot&&item.id===goal.id)
      tile.dataset.sold=String(!!item.sold)
      tile.dataset.confirm=String(confirm===item.id)
      text(kind,data.eyebrow);text(name,data.title);text(desc,data.desc)
      fixed.hidden=!data.trait
      fixed.dataset.lost=String(!!data.trait?.lost)
      text(fixed,data.trait?data.trait.label+'　'+data.trait.effect:'')
      text(combo,data.synergy??'');combo.hidden=!data.synergy;combo.dataset.down=String(!!data.down)
      const label=confirm===item.id?(data.curse?'确认承担代价':d.equipped[slot].gun===null?'确认装备':'确认替换'):data.label
      text(purchase,item.sold?'售罄':`${data.reason||label}　◆ ${item.price}`)
      available(purchase,!gate&&!data.reason)
    }
  })
  shuffle.onclick=()=>{
    const d=readKit(menu.g)
    if(!d.market||revision!==d.market.rev||d.coins<d.market.price)return
    order(menu,'peddler',review,{type:'market',action:'refresh',rev:revision})
  }
  shell.root.append(group('qm-bar',slotbar,shuffle),grid,shell.note)
  function render(d){
    shell.render(d)
    if(d.scope!==scope||revision!==d.market?.rev||review!==identify(d))confirm=null
    if(fromSmith&&d.synced&&revision!==d.market?.rev){
      goal=pairStock(d)
      if(goal)slot=goal.slot
    }
    review=identify(d);revision=d.market?.rev;scope=d.scope
    const gate=access(menu,d,'peddler')
    choices.forEach((b,i)=>{b.hidden=d.equipped[i].gun===SIDEARM;text(b,(i+1)+' · '+gunName(d.equipped[i]));setPressed(b,i===slot)})
    text(shuffle,d.market?`刷新货架　◆ ${d.market.price}`:'正在进货…')
    available(shuffle,!gate&&d.market&&d.coins>=d.market.price)
    cards.forEach(update=>update(d,gate))
    if(confirm!=null&&!gate)text(shell.note,'再次点击确认购买，换个枪位可取消。')
  }
  return {root:shell.root,render}
}

export function peddler(menu,goal){
  if(!reopen(menu,'peddler'))modal(menu,'peddler','行商 · 购买装备',shelf(menu,goal))
}

// Hand off to a real offer. Never default to overwriting the only rare gun.
// Nothing is purchased until the player confirms the merchant's normal quote.
function pairStock(d){
  const spare=slots.filter(i=>d.equipped[i].gun!==SIDEARM&&d.equipped[i].rarity<2)
  if(!spare.length)return null
  spare.sort((a,b)=>Number(d.equipped[b].gun===null)-Number(d.equipped[a].gun===null)||d.equipped[a].rarity-d.equipped[b].rarity||d.equipped[a].level-d.equipped[b].level)
  let best=null
  for(const item of d.market?.items??[]){
    if(item.sold||item.kind!=='gun'||item.rarity<2||!guns[item.gun]||(best&&best.price<=item.price))continue
    const owned=d.player.loadout.indexOf(item.gun)
    if(owned>=0&&!spare.includes(owned))continue
    best={slot:owned>=0?owned:spare[0],id:item.id,price:item.price}
  }
  return best
}

// Both choices apply to the displayed pair. Only changing an existing
// purchase needs confirmation, and only for the same kit, price and pair.
function pairWorkbench(menu,onChange){
  const ui=stateOf(menu)
  const next=button('换一组','qm-pair-next'),art=group('qm-pair-art')
  const hint=status(),shop=button('去行商','qm-button'),missing=el('b')
  const empty=group('qm-pair-empty',missing,shop)
  const more=el('details','qm-pair-info'),element=el('p'),reload=el('p')
  more.append(el('summary','','详细效果'),element,reload,el('p','','两把主武器都达到稀有，自动生效。换成普通或精良枪后解除。'))
  const offers=group('qm-pair-options'),pickOne=el('small','qm-pick-one','二选一')
  const root=group('qm-twins',group('qm-bar',group('qm-pair-title',el('b','qm-heading','双枪共鸣'),pickOne),next),art,empty,offers,hint,more)
  let index=0,stamp='',review='',preview='',armed='',until=0,plan,options
  function reset(){
    index=0;armed='';more.open=false
  }
  function identity(d){return JSON.stringify([identify(d),d.player.resonance])}
  next.onclick=()=>{
    const d=readKit(menu.g)
    if(identity(d)===preview&&options.pairs.length>1&&!access(menu,d,'smith')&&!d.market?.recast){
      index=(index+1)%options.pairs.length;armed='';onChange()
    }
    refreshQuartermaster(menu)
  }
  shop.onclick=()=>{
    const d=readKit(menu.g)
    const goal=pairStock(d)
    if(goal&&menu.mode==='smithy'&&identity(d)===preview&&!shop.hidden&&!access(menu,d,'peddler')&&!d.market?.recast)
      peddler(menu,goal)
  }
  const buttons=['element','reload'].map(kind=>{
    const b=button('','qm-pair-buy'),trigger=el('span'),benefit=el('strong'),price=el('b')
    b.dataset.action=kind
    b.append(group('qm-trigger',emblem(kind==='element'?'chain':'reload'),trigger),benefit,price)
    offers.append(b)
    b.onclick=()=>{
      const d=readKit(menu.g),info=plan?.[kind]
      if(!info?.eligible||info.active||identity(d)!==preview||access(menu,d,'smith')||d.market?.recast||
        d.coins===null||d.coins<info.price||!canResonate(d.player,kind,info.slot,info.other)){
        armed='';return refreshQuartermaster(menu)
      }
      onChange()
      if(info.price&&d.player.resonance&&(armed!==kind||performance.now()>=until)){
        armed=kind;until=performance.now()+5000
        return refreshQuartermaster(menu)
      }
      armed=''
      order(menu,'smithy',review,{type:'smith',action:kind,slot:info.slot,other:info.other})
    }
    return {kind,b,trigger,benefit,price}
  })
  function render(d,preferred,gate){
    const p=d.player,locked=gate||d.market?.recast
    const id=identity(d)
    if(id!==preview){
      reset();preview=id;review=identify(d)
    }
    if(locked||performance.now()>=until)armed=''
    options=resonanceOptions(p,preferred)
    const slots=options.pairs[index],ready=!!slots
    next.hidden=options.pairs.length<2;available(next,!locked)
    const models=(slots??options.rare).map(i=>d.equipped[i].gun)
    const key=JSON.stringify(models)
    if(stamp!==key){
      stamp=key
      const gun=id=>id===undefined?group('qm-pair-ghost',emblem('plus')):
        group('qm-pair-gun',emblem(id,true),el('b','',guns[id].name))
      art.replaceChildren(gun(models[0]),emblem('gem'),gun(models[1]))
    }
    art.dataset.ready=String(ready)
    empty.hidden=ready;more.hidden=offers.hidden=!ready
    hint.hidden=pickOne.hidden=true
    if(!ready){
      plan=null
      text(hint,'普通 → 精良 → 稀有 → 传说　升级只加伤害')
      hint.hidden=!expedition(p)
      const need=Math.max(1,2-models.length)
      const gaps=d.equipped.slice(0,2).flatMap((w,i)=>w.rarity>=2?[]:[(i+1)+'号'+(w.gun===null?'空位':rarities[w.rarity].name)])
      text(missing,!d.synced?'正在同步装备…':expedition(p)?gaps.join('、')+' · 两把都到稀有自动共鸣':
        (need===2?'装备 ':'再装备 ')+need+' 把稀有或传说枪')
      shop.hidden=!d.synced||!pairStock(d)
      available(shop,!locked)
      return
    }
    plan=resonancePair(p,...slots)
    pickOne.hidden=!plan.element.eligible||!!p.resonance
    text(element,plan.element.detail);text(reload,plan.reload.detail)
    for(const {kind,b,trigger,benefit,price} of buttons){
      const info=plan[kind],busy=ui.pending?.action===kind
      b.hidden=!info.eligible
      available(b,!locked&&!info.active&&info.eligible&&d.coins!==null&&d.coins>=info.price)
      b.setAttribute('aria-busy',String(busy))
      b.dataset.state=info.active?'active':armed===kind?'confirm':''
      text(trigger,info.trigger);text(benefit,info.benefit)
      text(price,info.active?'✓ 已生效':busy?'确认中…':!info.price?'免费切换':(armed===kind?'确认替换 ':'')+'◆ '+info.price)
    }
    const current=p.resonance,short=plan.reload.price-d.coins
    const replacing=current&&!plan.element.active&&!plan.reload.active
    const reason=d.market?.recast?'先选属性':d.coins===null?'同步铸币中…':
      short>0&&(!current||plan.element.eligible||replacing)?'还差 '+short+' 铸币':
      replacing?'将替换 '+current.slots.map(i=>gunName(d.equipped[i])).join(' + '):''
    text(hint,reason);hint.hidden=!reason
  }
  return {root,render,reset}
}

function smithView(menu){
  const shell=pane(menu,'smithy','选择一把武器'),ui=stateOf(menu)
  let review='',pendingId=null,confirmRisk=false,receipt=null
  const twins=pairWorkbench(menu,()=>{confirmRisk=false;ui.note=null})
  const picker=loadoutPicker(menu,()=>{confirmRisk=false;twins.reset();ui.note=null},true)
  const controls=new Map(),recast=el('div','qm-recast')
  const title=el('strong'),paid=el('span')
  paid.setAttribute('role','status')
  const retained=el('p','qm-trait')
  recast.append(group('qm-roll-heading',title,paid),retained)
  const resolution=['keep','accept'].map(action=>{
    const b=button('','qm-choice'),name=el('b'),desc=el('p')
    b.dataset.action=action
    b.append(el('small','',action==='keep'?'保留原属性':'使用新属性'),name,desc)
    b.onclick=()=>{
      const pending=readKit(menu.g).market?.recast
      if(pending&&pending.id===pendingId)order(menu,'smithy',review,{type:'market',action,id:pending.id})
    }
    recast.append(b);return {b,name,desc}
  })
  const changes=group('qm-roll-diff')
  recast.append(changes)
  let rollKey=''
  function compare(d,pending,gate){
    const i=pending.slot,w=d.equipped[i],p=d.player,price=smithPrice(p,'recast',i,d.act)
    text(title,gunName(w)+' · 选择属性')
    showTrait(retained,w,'固定属性保留')
    text(paid,gate||ui.note?.value||('已付 '+price+' 铸币 · 选择不再扣费'))
    for(const {b} of resolution)available(b,!gate)
    const key=JSON.stringify([review,pending,p.mods])
    if(rollKey===key)return
    rollKey=key
    resolution.forEach(({name,desc},j)=>{
      const a=affixes[j?pending.affix:w.affix]
      text(name,a.name);text(desc,a.info)
    })
    // Price has already been paid. Compare the same physical gun on both
    // cards, including the player's capacity, ammo cost and reload bonuses.
    const alt={...p,gear:d.equipped.map((item,j)=>i===j?{...item,affix:pending.affix}:item)}
    const before=loadoutSheet(p,i),after=loadoutSheet(alt,i)
    const rows=[
      ['基础伤害',before.raw,after.raw,'',1],
      ['弹匣容量',before.cap,after.cap,' 发',1],
      ['空仓换弹',before.load,after.load,' 秒',-1],
      ['副射耗弹',gearAltAmmo(p,i),gearAltAmmo(alt,i),' 发',-1]
    ]
    const deltas=rows.filter(([,a,b])=>number(a)!==number(b)).map(([label,a,b,unit,sign])=>{
      const stat=el('span','',label+' '+number(a)+' → '+number(b)+unit)
      stat.dataset.up=String((b-a)*sign>0)
      return stat
    })
    changes.hidden=!deltas.length
    changes.replaceChildren(el('b','','换新后'),...deltas)
  }
  function reason(d,action,price){
    const slot=picker.slot
    if(d.market?.recast)return '先选属性'
    if(action==='risk'){
      if(d.riskUsed)return '本区已使用'
      if(!slots.every(i=>gearItem(d.player,i)))return '等待装备同步'
      const tier=d.act?3:2
      if(d.equipped.every(w=>w.rarity>tier||w.rarity===tier&&w.level>=upgradeLimit(d.act)))return '暂无更优装备'
      if(!Number.isFinite(d.hp)||d.hp<lootTuning.riskHP+lootTuning.minRiskHP)return `需 ${lootTuning.riskHP+lootTuning.minRiskHP} 生命`
    }else if(d.player.loadout[slot]===SIDEARM)return '手枪固定在 3 号位。'
    if(d.player.loadout[slot]!==null&&!gearItem(d.player,slot))return '等待装备同步'
    else if(price===null)return action==='upgrade'?'本区已满级':'需精良或以上'
    return d.coins===null?'等待铸币同步':d.coins<price?`还差 ${price-d.coins} 铸币`:''
  }
  for(const action of actions){
    const b=button('','qm-buy')
    b.dataset.action=action
    b.title=smithActions[action].info
    b.onclick=()=>{
      const d=readKit(menu.g),slot=picker.slot,price=smithPrice(d.player,action,slot,d.act)
      if(review!==identify(d)||access(menu,d,'smith')||reason(d,action,price))return refreshQuartermaster(menu)
      twins.reset()
      if(action==='risk'&&confirmRisk!==d.hp){confirmRisk=d.hp;refreshQuartermaster(menu);return}
      confirmRisk=false
      if(action==='upgrade'){
        const w=d.equipped[slot]
        receipt={slot,price,scope:d.scope,kit:d.kit,target:{...w,level:w.level+1}}
      }
      order(menu,'smithy',review,{type:action==='recast'?'market':'smith',action,slot,other:null})
    }
    controls.set(action,b)
  }

  const name=el('b','qm-name'),category=el('small'),level=el('strong'),limit=el('small')
  const art=group('qm-forge-art'),damage=el('b'),unit=el('small'),gain=el('small'),dps=el('b')
  const quote=el('b','qm-balance'),upgrade=controls.get('upgrade'),memory=el('p','qm-memory')
  const forge=group('qm-anvil',
    group('qm-anvil-title',group('',name,category),group('qm-level',level,limit)),art,
    group('qm-gains',group('',unit,damage),group('',el('small','','单体秒伤预估'),dps),gain),
    group('qm-bill',upgrade,quote),memory,shell.note)

  const affix=el('b','qm-heading'),current=el('p'),help=el('p','qm-quiet'),fixed=el('p','qm-trait')
  const riskTitle=el('b','qm-heading'),riskText=el('p'),riskFee=el('p','qm-quiet')
  const collect=button('去背包领取','qm-buy qm-collect')
  collect.onclick=()=>{
    const d=readKit(menu.g),offer=d.offers?.find(o=>!grounded(o))
    if(menu.mode==='smithy'&&offer&&!access(menu,d,'claim'))inspectLoot(menu,offer.id)
  }
  const bench=group('qm-bench',forge,twins.root)
  const lower=group('qm-trades',
    group('qm-job qm-attribute',group('',affix,current,fixed,help),controls.get('recast')),
    group('qm-job qm-risk',group('',riskTitle,riskText,riskFee),controls.get('risk'),collect))
  shell.root.append(picker.root,recast,bench,lower)

  function render(d){
    picker.render(d)
    const slot=picker.slot,w=d.equipped[slot],gun=guns[w.gun],p=d.player
    const gate=access(menu,d,'smith'),pending=d.market?.recast
    if(identify(d)!==review||gate||confirmRisk!==d.hp)confirmRisk=false
    review=identify(d)
    // Only a matching, authoritative kit change can acknowledge a strike.
    if(receipt&&!ui.pending){
      const {target,slot:i,price,scope,kit}=receipt
      if(d.synced&&scope===d.scope&&d.kit!==kit&&sameItem(d.equipped[i],target))
        feedback(menu,'smith',`${guns[target.gun].name} 已升级至 +${target.level} · 消耗 ${price} 铸币`)
      receipt=null
    }
    shell.render(d)
    const newRoll=pending&&pendingId!==pending.id
    recast.hidden=!pending;pendingId=pending?.id
    picker.root.hidden=bench.hidden=lower.hidden=!!pending
    text(shell.header.children[0],pending?'本次刷新':'选择一把武器')
    if(pending){
      compare(d,pending,gate)
      if(newRoll){
        recast.scrollIntoView?.({block:'nearest'})
        resolution[0].b.focus?.({preventScroll:true})
      }
    }

    const max=upgradeLimit(d.act),price=smithPrice(p,'upgrade',slot,d.act)
    const gear=d.equipped.map((x,i)=>slot===i?{...x,level:x.level+1}:x)
    const before=loadoutSheet(p,slot),after=price===null?null:loadoutSheet({...p,gear},slot)
    const stamp=itemKey(w)
    if(art.dataset.item!==stamp){
      art.dataset.item=stamp;forge.dataset.quality=w.rarity
      // Static catalog paths only. A new level restarts the brief heat glint.
      const metal=el('i','qm-emblem')
      metal.innerHTML=gunGlyph(w.gun).replace('</svg>',`<defs><linearGradient id="qm-steel" x2="0" y2="1">
        <stop stop-color="#fffbe9"/><stop offset=".42" stop-color="currentColor"/>
        <stop offset=".45" stop-color="#c58852"/><stop offset=".49" stop-color="#fff4d8"/>
        <stop offset=".6" stop-color="currentColor"/><stop offset="1" stop-color="#826148"/>
      </linearGradient></defs></svg>`)
      art.replaceChildren(metal)
    }
    showTrait(fixed,w,'固定属性')
    text(name,gun.name);text(category,`${rarities[w.rarity].name} · ${elements[gun.element]} · ${gun.type}`+(fixed.hidden?'':' · 固定 '+weaponTrait(w).name))
    text(level,'+'+w.level+(after?' → +'+(w.level+1):''));text(limit,'本区上限 +'+max)
    text(unit,gun.pellets>1?'每片伤害 × '+gun.pellets:'单次基础伤害')
    text(damage,number(before.raw)+(after?' → '+number(after.raw):''))
    text(dps,String(Math.round(before.dps))+(after?' → '+Math.round(after.dps):''))
    const synced=!!gearItem(p,slot)
    text(gain,after?'+'+number((after.raw/before.raw-1)*100)+'%':synced?'已满级':'同步中')
    text(memory,!synced?'等待装备同步。':after?`升级后，本局再拿到${gun.name}至少 +${w.level+1}。`:
      max<lootTuning.maxLevel?`下一区可升级至 +${upgradeLimit(d.act+1)}。`:'已达本局等级上限。')
    const low=price!==null&&d.coins!==null&&d.coins<price
    quote.dataset.low=String(low)
    text(quote,price===null||d.coins===null?coinLabel(d):low?`还差 ${price-d.coins} 铸币`:`铸币 ${d.coins} → ${d.coins-price}`)
    text(affix,gun.name+(fixed.hidden?' · ':' · 可刷新 · ')+affixes[w.affix].name)
    current.hidden=!w.affix
    text(current,w.affix?affixes[w.affix].info:'')
    text(help,!w.rarity?'普通枪不能刷新属性。换一把精良或更好的枪。':
      fixed.hidden?smithActions.recast.info:'刷新后可选原属性或新属性，固定属性不变。保留原属性不退款。')
    const hp=Number.isFinite(d.hp)?Math.ceil(d.hp):null
    const reward=d.riskUsed&&d.offers?.find(o=>!grounded(o))
    const fee=smithPrice(p,'risk',slot,d.act)
    const loss=lootTuning.riskHP
    text(riskTitle,d.riskUsed?(reward?guns[reward.gun].name+' +'+reward.level+' · 待领取':'本区已换过枪'):
      '随机'+(d.act?'传说':'稀有')+'枪 +'+max+' · 每区一次')
    text(riskText,d.riskUsed?(reward?'离开本区前，去背包选一把枪替换。':'下一区可再次换枪。'):
      '消耗 '+loss+' 生命'+(hp!==null&&hp>=loss?'（'+hp+' → '+(hp-loss)+'）':'')+'和 '+fee+' 铸币。')
    riskFee.hidden=d.riskUsed
    text(riskFee,d.riskUsed?'':'换到的枪须在本区营地打开背包领取。')
    controls.get('risk').hidden=!!reward
    collect.hidden=!reward
    available(collect,!!reward&&!gate)

    twins.render(d,slot,gate)
    for(const [action,b] of controls){
      const cost=smithPrice(p,action,slot,d.act),why=reason(d,action,cost)
      const busy=ui.pending?.action===action
      available(b,!gate&&!why)
      b.setAttribute('aria-busy',String(busy))
      if(action==='upgrade'){
        text(b,busy?'升级中…':cost===null||pending?why:`升级至 +${w.level+1}　◆ ${cost}`)
      }else{
        const label=action==='risk'&&confirmRisk?'确认换枪':smithActions[action].name
        text(b,label+'\n'+(busy?'确认中…':why||'◆ '+cost))
      }
    }
  }
  return {root:shell.root,render}
}
export function smithy(menu){
  if(!reopen(menu,'smithy'))modal(menu,'smithy','工匠 · 武器升级',smithView(menu))
}
export function talents(menu){
  if(!reopen(menu,'tuning'))modal(menu,'tuning','出征星图',starTree(menu))
}

// Never force open a view on a snapshot. A paid reroll can change the stock
// revision without changing kit, and a shared scroll changes only its rank.
export function refreshQuartermaster(menu){
  const ui=views.get(menu)
  if(!ui)return
  if(!ui.modal?.root.isConnected)ui.modal=null
  const active=ui.modal?.mode===menu.mode?ui.modal:null
  if(active?.mode==='armory'||active?.mode==='tuning'){active.render();return}
  if(!active&&!ui.pending)return
  const d=readKit(menu.g),pending=ui.pending
  if(ui.scope!==d.scope){ui.scope=d.scope;ui.note=null}
  if(pending){
    if(!menu.g.online||d.scope!==pending.scope){clearPending(ui);feedback(menu,pending.kind,'')}
    else if(d.synced&&(d.kit!==pending.kit||(pending.risk&&d.riskUsed)||
      pending.kind==='market'&&d.market&&d.market.rev!==pending.market||
      pending.kind==='relic'&&d.player.mods[pending.boon]<pending.rank)){
      const done={element:'',reload:'',recast:'',keep:'已保留原属性。',accept:'已使用新属性。',
        refresh:'货架已更新。',swap:'已交换枪位。',buy:'交易完成。',risk:'新枪已送到背包，记得领取。',
        donate:'旧武器已落地，队友可来领取。',share:'秘卷已放下。'}
      clearPending(ui);feedback(menu,pending.kind,done[pending.action]??'个人装备已更新。')
    }
  }
  active?.render(d)
}
