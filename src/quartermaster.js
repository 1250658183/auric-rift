import {guns} from '../shared/weapons.js'
import {affixes,affixPool,rarities,lootTuning,validateLoadout,gearItem,gearMechanism,gearDamage,gearCap,gearReload,gearAltAmmo,
  isSlot,validResonance,canResonate,smithActions,smithPrice,upgradeLimit} from '../shared/loot.js'
import {canClaimGround} from '../shared/ground-loot.js'
import {maps} from '../shared/maps.js'
import {rescueTarget} from '../shared/rules.js'

const slots=[0,1,2],elements={shock:'电弧',ember:'灼焰',frost:'寒蚀'}
const profilePhases=['lobby','won','lost'],claimPhases=['play','forge']
const actions=['upgrade','recast','element','reload','risk']
const views=new WeakMap(),dialogs=new WeakSet()
const stateOf=menu=>{
  if(!views.has(menu))views.set(menu,{})
  return views.get(menu)
}
const uint=n=>Number.isSafeInteger(n)&&n>=0
const weaponId=n=>uint(n)&&n<guns.length
const selected=n=>n.value===''?-1:Number(n.value)
const slotName=i=>`槽位 ${i+1}`
const itemKey=item=>item?[item.gun,item.level,item.rarity,item.affix].join(':'):''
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
  stateOf(menu).modal={mode,...view}
  menu.open(mode,title,'','wide')
  const panel=document.getElementById('panel')
  panel.append(view.root)
  if(!dialogs.has(panel)){
    dialogs.add(panel)
    panel.addEventListener('keydown',event=>{
      if(event.key!=='Tab'||!panel.querySelector('.qm-modal'))return
      const nodes=[...panel.querySelectorAll('button:not(:disabled),select:not(:disabled)')]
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
    node.append(el('p',`qm-quality qm-quality-${item.rarity}`,`${meta.name} · Lv. ${item.level}`),
      el('p','qm-quiet',meta.info),el('p','qm-affix',`${mechanism?'传说机制':'词缀'} · ${affix.name} · ${affix.info}`))
  }
  node.append(el('p','qm-stats',`主射 · 原始单次命中 ${number(damage)}${w.pellets>1?` × ${w.pellets} 弹片`:''}`),
    el('p','qm-stats',`弹匣上限 ${capacity} 发 · 原始换弹 ${number(reload)} 秒`))
  if(!brief)node.append(el('p','qm-purpose',`主射 · ${w.info}`),
    el('p','qm-alt',`副射 · ${w.alt.name}（耗弹 ${ammo} 发）`),el('p','qm-quiet',w.alt.info))
}

export function armory(menu){
  if(reopen(menu,'armory'))return
  const g=menu.g,draft=validateLoadout(g.opts.loadout),root=el('div','qm qm-modal')
  const grid=el('div','qm-kit-grid'),bar=el('div','qm-bar'),note=status()
  const reset=button('恢复初始武器'),save=button('保存配装','action warm')
  const cards=slots.map(i=>{
    const card=el('div','qm-card'),select=el('select'),info=el('div','qm-weapon')
    const choices=guns.map(w=>option(select,w.id,`${w.name} · ${w.type}`))
    card.append(field(slotName(i),select,true),info);grid.append(card)
    select.addEventListener('change',()=>{
      const id=selected(select)
      if(weaponId(id)&&!draft.some((w,j)=>i!==j&&w===id))draft[i]=id
      text(note,'');render()
    })
    return {select,choices,info}
  })
  const lockReason=()=>g.state&&!profilePhases.includes(g.state.phase)?'仅可在大厅、队伍或结算界面更改。':
    g.state&&!g.online?'连接中断，重连后可保存到队伍。':''
  function render(){
    for(const [i,{select,choices,info}] of cards.entries()){
      for(const w of guns)choices[w.id].disabled=draft.some((id,j)=>j!==i&&id===w.id)
      if(selected(select)!==draft[i])select.value=String(draft[i])
      describeWeapon(info,draft[i])
    }
    const lock=lockReason();available(save,!lock)
    if(lock)text(note,lock)
    else if(note.textContent.startsWith('连接中断'))text(note,'')
  }
  reset.onclick=()=>{draft.splice(0,3,...slots);text(note,'已恢复风隼、熔脉和星轨；保存后生效。');render()}
  save.onclick=()=>{
    const lock=lockReason()
    if(lock||menu.mode!=='armory')return
    const loadout=validateLoadout(draft)
    g.opts.loadout=loadout;g.save()
    if(g.state)g.send({type:'loadout',loadout})
    text(note,g.state?'已保存起始配装，并发送给队伍。':'已保存起始配装。')
  }
  bar.append(reset,save)
  root.append(el('p','qm-quiet','为下次远征选择三把不同武器。槽位对应战斗中的切枪顺序。'),grid,bar,note)
  modal(menu,'armory','起始配装',{root,render})
}

function readKit(g){
  const inv=g.inventory,s=g.state,p=g.me
  const gear=Array.isArray(inv?.gear)?inv.gear:p?.gear
  const loadout=validateLoadout(inv?.loadout??p?.loadout??(Array.isArray(gear)?gear.map(item=>item?.gun):null))
  const player={loadout,gear,mods:p?.mods,resonance:inv?.resonance??null}
  if(!validResonance(player))player.resonance=null
  const equipped=slots.map(i=>gearItem(player,i)??{gun:loadout[i],level:0,rarity:0,affix:0})
  const offers=Array.isArray(inv?.offers)?[...new Map(inv.offers.slice(0,lootTuning.maxOffers)
    .filter(validOffer).map(o=>[o.id,o])).values()]:null
  const coins=uint(inv?.coins)?inv.coins:null
  const kit=p?.kit,epoch=s?.epoch
  const synced=uint(kit)&&uint(epoch)&&inv?.kit===kit&&inv.epoch===epoch&&inv.run===s.run
  const scope=JSON.stringify([g.id??p?.id,s?.code,s?.run,s?.act,s?.zone,s?.group,s?.phase,epoch])
  const riskUsed=inv?.riskUsed===true||inv?.risk===true||inv?.risk?.used===true
  return {player,equipped,offers,coins,kit,epoch,synced,scope,riskUsed,phase:s?.phase,act:s?.act??s?.zone,hp:p?.hp}
}
function access(menu,d,kind){
  if(!menu.g.online||menu.g.me?.online===false)return '连接中断，重连后可操作。'
  if(kind==='smith'&&d.phase!=='forge')return '只能在锻造阶段操作。'
  if(kind==='claim'&&!claimPhases.includes(d.phase))return '仅可在远征中领取。'
  if(menu.g.state?.paused)return '远征已暂停，继续后再操作。'
  if(menu.g.state?.wait)return '战场准备中，请稍候。'
  if(Number.isFinite(d.hp)&&d.hp<=0)return '已倒地，获救后再操作。'
  if(kind==='claim'&&rescuing(menu.g))return '附近同伴需要救援，请先救援再领取。'
  if(d.phase==='forge'&&(menu.choosing||menu.g.me?.choice!=null))return '请在确认祝福前操作。'
  if(!d.synced)return '正在同步装备，请稍候。'
  if(stateOf(menu).pending)return '等待服务器确认…'
  return ''
}
function physicalReason(menu,d,o){
  if(!o)return '此掉落已不可领取。'
  if(!grounded(o))return d.phase==='forge'?'':'血契候选只能在锻造阶段领取。'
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
  const pending={kind,scope:d.scope,kit:d.kit,risk:body.action==='risk'}
  ui.pending=pending;feedback(menu,kind,'')
  pending.timer=setTimeout(()=>{
    if(ui.pending!==pending)return
    clearPending(ui);feedback(menu,kind,'未收到装备更新，请核对后重试。');refreshQuartermaster(menu)
  },4500)
  try{menu.g.send({...body,kit:d.kit,epoch:d.epoch})}
  catch{clearPending(ui);feedback(menu,kind,'未能发送，请重连后重试。')}
  refreshQuartermaster(menu)
}

function lootView(menu,embedded=false){
  const root=el('div',embedded?'qm':'qm qm-modal'),wallet=el('b','qm-coins')
  const offers=el('div','qm-offers'),empty=el('p','qm-empty'),items=new Map()
  const inspection=el('div','qm-inspect'),heading=el('h3','qm-heading','替换装备')
  heading.tabIndex=-1
  const pick=selectSlot('替换槽位','选择一件当前装备')
  const compare=el('div','qm-compare'),before=el('div','qm-weapon'),after=el('div','qm-weapon')
  const current=el('div','qm-card'),roll=el('div','qm-card'),currentLabel=el('h4','qm-heading')
  const currentEmpty=el('p','qm-quiet','选择槽位以比较。'),rollEmpty=el('p','qm-quiet','此掉落已不可领取。')
  const claim=button('领取并替换','action warm'),note=status()
  let inspecting=null,reviewed='',scope=null
  pick.select.value='-1'
  current.append(currentLabel,before,currentEmpty);roll.append(el('h4','qm-heading','掉落装备'),after,rollEmpty)
  compare.append(current,roll);inspection.append(heading,pick.label,compare,claim,note)
  const hint=el('p','qm-quiet','战利品仅自己可见。靠近同层、无遮挡的地面武器再领取；检视不会自动替换。地面掉落会过期且不跨区，血契候选仅在锻造领取。')
  if(!embedded){const bar=el('div','qm-bar');bar.append(hint,wallet);root.append(bar)}
  else root.append(hint)
  root.append(empty,offers,inspection)
  const find=d=>d.offers?.find(o=>o.id===inspecting)
  function reason(d,o,slot){
    const physical=physicalReason(menu,d,o)
    if(physical)return physical
    if(!isSlot(slot))return '请选择要替换的槽位。'
    if(!gearItem(d.player,slot))return '等待当前装备同步…'
    if(d.player.loadout.some((id,i)=>i!==slot&&id===o.gun))return '同型号武器只能装在一个槽位。'
    return sameItem(o,d.equipped[slot])?'已装备相同的武器与词缀，无需替换。':''
  }
  const review=(d,o,slot)=>JSON.stringify([d.scope,d.kit,o?.id,itemKey(o),o?.ground,o?.expires,slot,itemKey(d.equipped[slot])])
  function inspect(id){
    if(inspecting!==id){inspecting=id;pick.select.value='-1';feedback(menu,'claim','')}
    refreshQuartermaster(menu);heading.focus({preventScroll:true})
  }
  function render(d){
    if(scope!==null&&scope!==d.scope){inspecting=null;pick.select.value='-1';reviewed=''}
    scope=d.scope
    text(wallet,coinLabel(d))
    const present=new Set(d.offers?.map(o=>o.id))
    for(const [id,row] of items)if(!present.has(id)){row.node.remove();items.delete(id)}
    for(const o of d.offers??[]){
      let row=items.get(o.id)
      if(!row){
        const node=button('','qm-offer'),name=el('strong'),quality=el('span'),availability=el('span','qm-offer-state')
        node.append(name,quality,availability,el('small','','检视'))
        node.onclick=()=>inspect(o.id)
        items.set(o.id,row={node,name,quality,availability});offers.append(node)
      }
      text(row.name,guns[o.gun].name)
      text(row.quality,`${rarities[o.rarity].name} · Lv. ${o.level}`)
      const unavailable=access(menu,d,'claim')||physicalReason(menu,d,o)
      text(row.availability,unavailable||(grounded(o)?'地面掉落 · 可领取':'血契候选 · 锻造领取'))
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
      text(pick.choices[i],`${slotName(i)} · ${guns[w.gun].name}${duplicate?'（同型号已在另一槽）':''}`)
      pick.choices[i].disabled=!!duplicate
    }
    text(currentLabel,item?`当前装备 · ${slotName(slot)}`:'当前装备')
    before.hidden=!item;currentEmpty.hidden=!!item;after.hidden=!o;rollEmpty.hidden=!!o
    if(item)describeWeapon(before,item.gun,item,false,d.player,slot)
    if(o)describeWeapon(after,o.gun,o,false,isSlot(slot)?d.player:null,isSlot(slot)?slot:0)
    reviewed=review(d,o,slot)
    const gate=access(menu,d,'claim'),why=reason(d,o,slot)
    available(claim,!gate&&!why)
    text(note,gate||(o&&physicalReason(menu,d,o))||noteFor(menu,'claim')||why||'领取后将替换所选槽位，原装备不保留。')
  }
  pick.select.onchange=()=>{feedback(menu,'claim','');refreshQuartermaster(menu)}
  claim.onclick=()=>{
    if(!root.isConnected||menu.mode!==(embedded?'forge':'spoils'))return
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

export function spoils(menu){
  if(!reopen(menu,'spoils'))modal(menu,'spoils','个人战利品',lootView(menu))
}

// Explicit interaction only. Opening this comparison never claims or picks a slot.
export function inspectLoot(menu,id){
  if(!uint(id)||!readKit(menu.g).offers?.some(o=>o.id===id))return false
  if(menu.mode==='forge'){
    const forge=stateOf(menu).smith
    if(!forge?.root.isConnected)return false
    forge.inspect(id);return true
  }
  spoils(menu)
  stateOf(menu).modal.inspect(id)
  return true
}

const coinLabel=d=>d.coins===null?'金币 —':`金币 ${d.coins}`
function fold(label){
  const node=el('details','qm-fold'),title=el('summary','',label);node.append(title);return {node,title}
}
function smithView(menu){
  const root=el('div','qm'),note=status(),resonance=el('p','qm-quiet')
  const slotsRow=el('div','qm-fields'),grid=el('div','qm-smith-grid'),preview=el('div','qm-weapon qm-card')
  const first=selectSlot('锻造槽位'),second=selectSlot('共鸣搭档','选择另一槽位')
  first.select.value=String(isSlot(menu.g.me?.gun)?menu.g.me.gun:0);second.select.value='-1'
  slotsRow.append(first.label,second.label)
  const quote=(d,action,slot)=>smithPrice(d.player,action,slot,d.act)
  let reviewed=''
  const review=(d,slot,other)=>JSON.stringify([d.scope,d.kit,slot,other,itemKey(d.equipped[slot]),itemKey(d.equipped[other])])
  function problem(d,action,slot,other,price){
    if(action==='risk'){
      if(d.riskUsed)return '本区域已使用'
      if(!Number.isFinite(d.hp))return '等待生命值同步'
      if(d.hp<lootTuning.riskHP+lootTuning.minRiskHP)return `需至少 ${lootTuning.riskHP+lootTuning.minRiskHP} 点生命`
      if(d.equipped.every(item=>item.level===lootTuning.maxLevel&&item.rarity===rarities.length-1))return '所有装备已达最高等级与品质'
    }else if(action==='element'||action==='reload'){
      if(!isSlot(other)||slot===other)return '请选择两个不同槽位'
      if(!canResonate(d.player,action,slot,other))return action==='element'?'需要两把不同元素的稀有或传说武器':'需要两把稀有或传说武器'
      const r=d.player.resonance
      if(r?.mode===action&&r.slots?.includes(slot)&&r.slots?.includes(other))return '此共鸣已生效'
    }else if(price===null){
      if(!gearItem(d.player,slot))return '等待装备同步'
      return action==='upgrade'?`已达本区等级上限 Lv. ${upgradeLimit(d.act)}`:'普通品质不可重铸'
    }
    return d.coins===null?'等待金币同步':d.coins<price?'金币不足':''
  }
  const controls=actions.map(action=>{
    const spec=smithActions[action],card=el('div',`qm-card${action==='risk'?' qm-risk':''}`)
    const trigger=button(spec.name),priceText=el('span','qm-price')
    trigger.append(priceText)
    card.append(trigger,el('p','qm-quiet',spec.info));grid.append(card)
    trigger.onclick=()=>{
      const d=readKit(menu.g),slot=selected(first.select),other=selected(second.select)
      if(menu.mode!=='forge'||!isSlot(slot)||access(menu,d,'smith')||problem(d,action,slot,other,quote(d,action,slot)))return refreshQuartermaster(menu)
      if(reviewed!==review(d,slot,other)){
        feedback(menu,'smith','装备有更新，请核对后再锻造。');return refreshQuartermaster(menu)
      }
      send(menu,d,{type:'smith',action,slot,other:isSlot(other)?other:null})
    }
    return {action,trigger,priceText}
  })
  for(const select of [first.select,second.select])select.onchange=()=>{feedback(menu,'smith','');refreshQuartermaster(menu)}
  root.append(el('p','qm-quiet','确认祝福前调整本局装备。新共鸣会覆盖旧共鸣。'),resonance,slotsRow,preview,grid,note)
  function render(d){
    const slot=selected(first.select),other=selected(second.select),item=d.equipped[slot]
    for(const i of slots){
      const w=d.equipped[i],label=`${slotName(i)} · ${guns[w.gun].name} · ${rarities[w.rarity].name}`
      text(first.choices[i],label);text(second.choices[i],label);second.choices[i].disabled=i===slot
    }
    if(item)describeWeapon(preview,item.gun,item,true,d.player,slot)
    const r=d.player.resonance
    text(resonance,r?`当前共鸣 · ${smithActions[r.mode].name}（${r.slots.map(slotName).join(' / ')}）`:'当前共鸣 · 无')
    reviewed=review(d,slot,other)
    const gate=access(menu,d,'smith')
    for(const {action,trigger,priceText} of controls){
      const price=quote(d,action,slot),why=problem(d,action,slot,other,price)
      available(trigger,!gate&&!why)
      text(priceText,[price===null?'':`${price} 金币`,why].filter(Boolean).join(' · '))
    }
    text(note,gate||noteFor(menu,'smith'))
  }
  return {root,render}
}

// Mount in a stable forge host. Both disclosures stay inside the existing
// panel so boon/route/engraving controls and their selection are untouched.
export function smithTools(menu,node){
  if(!node)return
  const ui=stateOf(menu)
  if(ui.smith?.root.parentNode!==node){
    const root=el('div','qm qm-forge'),smith=fold('锻造'),spoils=fold('战利品')
    const workshop=smithView(menu),loot=lootView(menu,true)
    smith.node.append(workshop.root);spoils.node.append(loot.root);root.append(smith.node,spoils.node)
    // Let native controls handle Enter/typeahead instead of the window's boon shortcuts.
    root.addEventListener('keydown',e=>{if(/^(Enter|Digit[123]|Key[ZXC])$/.test(e.code))e.stopPropagation()})
    node.append(root)
    ui.smith={root,inspect(id){spoils.node.open=true;loot.inspect(id)},render(d){
      text(smith.title,`锻造 · ${coinLabel(d)}`)
      text(spoils.title,d.offers?`战利品 · ${d.offers.length} 件`:'战利品 · 等待同步')
      workshop.render(d);loot.render(d)
    }}
  }
  refreshQuartermaster(menu)
}

// Call after applying private inventory, the matching public state/player, or
// a connection change. Never reopen the panel or focus a control here.
export function refreshQuartermaster(menu){
  const ui=views.get(menu)
  if(!ui)return
  if(!ui.modal?.root.isConnected)ui.modal=null
  if(!ui.smith?.root.isConnected)ui.smith=null
  const modal=ui.modal?.mode===menu.mode?ui.modal:null,smith=menu.mode==='forge'?ui.smith:null
  if(modal?.mode==='armory')modal.render()
  if(modal?.mode!=='spoils'&&!smith&&!ui.pending)return
  const d=readKit(menu.g),pending=ui.pending
  if(ui.scope!==d.scope){ui.scope=d.scope;ui.note=null}
  if(pending){
    if(!menu.g.online||d.scope!==pending.scope){clearPending(ui);feedback(menu,pending.kind,'')}
    else if(d.synced&&(d.kit!==pending.kit||(pending.risk&&d.riskUsed))){
      clearPending(ui);feedback(menu,pending.kind,'个人装备已更新。')
    }
  }
  if(modal?.mode==='spoils')modal.render(d)
  smith?.render(d)
}
