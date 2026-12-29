import {canResonate,gearItem,isSlot,lootTuning,rarities,resonanceMate,smithActions,smithPrice} from '../shared/loot.js'
import {guns} from '../shared/weapons.js'
import {loadTime} from '../shared/rules.js'

// Use private equipment, not public player snapshots. Eligibility describes
// the slots only. Wallet, forge phase and pending requests belong to the UI.
const elements={shock:'电弧',ember:'灼焰',frost:'寒蚀'}
const reactions={
  'ember:shock':['过载破盾','带盾敌人'],
  'frost:shock':['碎裂破甲','带甲敌人'],
  'ember:frost':['闪燃溅射','扎堆的敌人']
}
const bonus=Math.round(100*lootTuning.elementDamage)
export const resonancePolicy=`仅一组。另付 ${smithPrice(null,'element')} 铸币可替换，换入不合条件的枪自动解除。`

// Keep an existing choice first. Otherwise prefer a distinct element for
// a first-hit reaction. A compatible third slot is never silently selected.
function suggest(p,slot){
  const kind=p?.resonance?.mode
  const linked=kind?resonanceMate(p,kind,slot):-1
  if(linked>=0)return {kind,other:linked}
  for(const kind of ['element','reload'])for(let other=0;other<3;other++){
    if(canResonate(p,kind,slot,other))return {kind,other}
  }
  return {kind:null,other:-1}
}

export function resonanceGuide(p,slot){
  const pick=suggest(p,slot)
  if(!isSlot(slot)||!gearItem(p,slot))return {...pick,tip:'等待装备同步。'}
  if(pick.other>=0){
    const mate=guns[gearItem(p,pick.other).gun]
    const active=resonanceMate(p,pick.kind,slot)===pick.other
    const who=`${pick.other+1} 号${mate.name}`
    const tip=active?`已与${who}连接${smithActions[pick.kind].name}。`:
      pick.kind==='element'?`推荐${who}，不同元素能触发反应。`:`推荐${who}，同元素可选供弹。`
    return {...pick,tip}
  }
  const rest=[0,1,2].filter(i=>i!==slot)
  const [a,b]=rest
  if(isSlot(slot)&&canResonate(p,'reload',a,b)){
    const names=rest.map(i=>`${i+1} 号${guns[gearItem(p,i).gun].name}`).join('和')
    const mode=canResonate(p,'element',a,b)?'异相':'供弹'
    return {...pick,tip:`改选 ${names}，可连${mode}。`}
  }
  const rare=[0,1,2].filter(i=>gearItem(p,i)?.rarity>=2)
  const tip=rare.length===1?`保留${guns[gearItem(p,rare[0]).gun].name}，再装备一把稀有或传说枪。`:
    '先装备两把稀有或传说枪，可拾取或去行商购买。'
  return {...pick,tip}
}

export function resonancePair(p,slot,other){
  const a=gearItem(p,slot),b=gearItem(p,other)
  const gun=guns[a?.gun],mate=guns[b?.gun]
  let reason=''
  if(!isSlot(slot)||!isSlot(other))reason='先选搭档武器'
  else if(slot===other)reason='请选择另一槽武器'
  else if(!a||!b)reason='等待装备同步'
  else if(a.gun===b.gun)reason='需要两把不同的武器'
  else{
    const low=[a,b].filter(item=>item.rarity<2)
    if(low.length)reason=low.map(item=>guns[item.gun].name+'为'+rarities[item.rarity].name).join('、')+'，需稀有或传说'
  }
  const pick=suggest(p,slot)
  const mode=kind=>{
    const eligible=canResonate(p,kind,slot,other)
    const active=eligible&&resonanceMate(p,kind,slot)===other
    return {kind,slot,other,eligible,active,price:smithPrice(p,kind,slot),
      recommended:eligible&&kind===pick.kind&&other===pick.other,
      reason:eligible?'':reason||`${gun.name}和${mate.name}同为${elements[gun.element]}，可选供弹`}
  }
  const element=mode('element'),reload=mode('reload')
  const [reaction,target]=reactions[[gun?.element,mate?.element].sort().join(':')]??['元素反应','敌人']
  element.tip=element.eligible?
    `直击借${mate.name}印记，无需切枪。每敌 1.2 秒一次，适合打${target}。`:
    '选两种不同元素。直接命中会借用搭档的元素印记。'
  element.benefit=`${reaction} · 命中搭档印记增伤 ${bonus}%`
  reload.tip=reload.eligible?`${gun.name}缺弹时直接切到${mate.name}。提前切回会继续装填。`:
    '两把枪可以同元素。缺弹时直接切到搭档，收起的枪会自动装填。'
  // This is a fresh empty-magazine swap, not the remaining time of an
  // existing manual reload (a shotgun can already be partway through).
  if(reload.eligible){
    const mods={...p.mods,2:p.mods?.[2]??0}
    const seconds=loadTime({...p,gun:slot,mods},true)
    reload.benefit=`${gun.name}后台装满 · 空仓约 ${Number(seconds.toFixed(2))} 秒`
  }else reload.benefit='收起的枪后台装满'
  return {element,reload}
}

// A small in-combat reminder, not a claim that a specific hit procced.
// Follow the weapon in hand, including time already spent reloading.
export function resonanceCue(p){
  const kind=p.resonance?.mode
  if(!kind)return ''
  const mate=resonanceMate(p,kind,p.gun)
  if(mate<0)return ''
  const name=guns[p.loadout[mate]].name
  if(kind==='element')return '直击可借'+name+'印记'
  const loading=p.backgroundReload?.[mate]
  if(loading>0)return name+'装填中 '+(Math.ceil(loading*10)/10).toFixed(1)+' 秒'
  return '切到'+name+'可后台装填'
}

export function activeResonance(p,slot){
  const kind=p?.resonance?.mode
  const other=kind?resonanceMate(p,kind,slot):-1
  return other>=0?resonancePair(p,slot,other)[kind]:null
}
