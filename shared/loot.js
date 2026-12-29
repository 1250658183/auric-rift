import {guns,weaponId} from './weapons.js'
import {build,buildTuning} from './buildcraft.js'

export const lootTuning=Object.freeze({
  maxLevel:5,maxOffers:4,coinCap:999,levelDamage:.06,
  riskHP:35,minRiskHP:25,elementDamage:.16,reloadFraction:.30,continuationCooldown:3
})
const t=lootTuning,pct=n=>Math.round(n*100)
const rarityDamage=[0,.15,.30,.45]
export const rarities=Object.freeze(['普通','精良','稀有','传说'].map((name,i)=>Object.freeze({
  name,damage:rarityDamage[i],info:i?`增加 ${pct(rarityDamage[i])}% 武器基础伤害，与淬炼等级线性相加。`:'不增加基础伤害。'
})))
export const affixes=Object.freeze([
  {name:'无词缀',info:'无额外效果。'},
  {name:'锐锋',info:'武器伤害额外提高 8%。',damage:1.08},
  {name:'扩膛',info:'增加原始弹匣容量的 20%（向上取整）。',mag:.20},
  {name:'轻机',info:'换弹耗时降低 18%。',reload:.82},
  {name:'日耀弹仓',info:'增加原始弹匣容量的 30%（向上取整）；副射耗弹减少 1 发（至少 1 发）。',mag:.30,altSave:1},
  {name:'裂隙疾铸',info:'武器伤害额外提高 10%；换弹耗时降低 25%。',damage:1.10,reload:.75},
  {name:'逐雷连锁',info:'一次射击从首个命中点连至最多两名可见邻敌；追加伤害合计不超过本次基础伤害的 30%。'},
  {name:'裂核分爆',info:'一次射击从首个命中点波及三米内最多两名可见邻敌；追加伤害合计不超过本次基础伤害的 30%。'},
  {name:'霜刃归途',info:'回霜的返程伤害从 80% 提至 100%，每程对同一敌人最多命中一次。'},
  {name:'破幕穿透',info:'武器命中护盾时，将至多 20% 的护盾伤害转入生命；不复制伤害，不穿过实体掩体。'},
  {name:'空仓续航',info:'实际射击耗尽弹匣时补回 30% 弹药；三秒冷却。干扣扳机、切枪和主动换弹不会触发。'},
  {name:'钩弧续束',info:'维持同一条钩弧电束时，四跳伤害依次为 100% / 108% / 116% / 124%；断线即重置。'}
].map(Object.freeze))
export const affixPools=Object.freeze([[0],[1,2,3],[1,2,3,4,5],[6,7,8,9,10,11]].map(Object.freeze))
const legendaryPools=Object.freeze([
  [6,9,10],[7,10],[9,10],[9,10],[6,9,10],[7,10],
  [7,10],[9,10],[6,10],[8,10],[7,10],[11,10],
  [6,9,10],[7,10],[9,10],[6,10],[7,9,10],[6,7,10]
].map(Object.freeze))
export function affixPool(gun,rarity){
  return rarity===3?legendaryPools[gun]??affixPools[0]:affixPools[rarity]??affixPools[0]
}

export const smithActions=Object.freeze({
  upgrade:{name:'淬炼 · 熟练烙印',info:`等级提高 1；每级增加 ${pct(t.levelDamage)}% 武器基础伤害。本局再装备同款武器时保留淬炼达到的等级下限。`},
  recast:{name:'重铸词缀',info:'付费查看同品质新词缀，保留原词缀也会消耗铸币。'},
  risk:{name:'血契换铸',info:`每区域一次，消耗 ${t.riskHP} 点生命（不扣护盾），至少保留 ${t.minRiskHP} 点生命。获得一张当前淬炼上限的装备候选：首区稀有，之后传说。候选不会跨区。`},
  element:{name:'异相共鸣',info:`连接两槽不同元素的稀有或传说装备。命中时借用搭档元素印记触发反应，同一目标与武器对每 1.2 秒一次；命中搭档印记额外增伤 ${pct(t.elementDamage)}%。`},
  reload:{name:'供弹共鸣',info:'连接两槽稀有或传说装备。在两槽间切枪时，收起的未满弹匣开始后台换弹，按该武器实际换弹时间完成。再次切枪不加速、不重置；换回时继续剩余换弹。'}
})

const int=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi
const catalogId=n=>int(n,0,guns.length-1)
export const isSlot=n=>int(n,0,2)
export function validateLoadout(wanted){
  if(!Array.isArray(wanted)||wanted.length!==3)return [0,1,2]
  const ids=[wanted[0],wanted[1],wanted[2]]
  return ids.every(catalogId)&&new Set(ids).size===3?ids.map(id=>id||0):[0,1,2]
}
export const lootAct=n=>Number.isInteger(n)?Math.max(0,Math.min(3,n)):0
export const upgradeLimit=act=>Math.min(t.maxLevel,2+lootAct(act))

// p.gun indexes the three slots. A plain/old player uses the legacy 0–2 guns.
const modelAt=(p,slot)=>p?weaponId(p,slot):slot
function readItem(p,slot,gun){
  const item=p?.gear?.[slot]
  if(item?.gun===gun&&int(item.level,0,t.maxLevel)&&int(item.rarity,0,rarities.length-1)&&
    (item.affix===0||affixPool(gun,item.rarity).includes(item.affix)))return item
  return null
}
export function gearItem(p,slot=p?.gun){
  if(!isSlot(slot))return null
  return readItem(p,slot,modelAt(p,slot))
}
export function gearMechanism(p,slot=p?.gun){
  const item=gearItem(p,slot)
  return item?.rarity===3&&item.affix>=6?item.affix:0
}

// Raw weapon damage (before encounter modifiers), final magazine capacity,
// affix-only reload seconds (rules still apply reload boons), and alt ammo cost.
export function gearDamage(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return item?guns[gun].dmg*(1+item.level*t.levelDamage+rarities[item.rarity].damage)*
    (affixes[item.affix].damage??1):guns[gun].dmg
}
export function gearCap(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun),mag=guns[gun].mag
  const extra=Math.ceil(mag*(affixes[item?.affix??0].mag??0))
  const n=p?.mods?.[7],reserve=int(n,0,2)?n:0
  const capacity=Math.round((mag+extra)*(1+.4*reserve))
  return p?.mods?.[build.chamber]?Math.max(1,Math.round(capacity*buildTuning.chamberMag)):capacity
}
export function gearReload(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return guns[gun].reload*(affixes[item?.affix??0].reload??1)
}
export function gearAltAmmo(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return Math.max(1,guns[gun].alt.ammo-(affixes[item?.affix??0].altSave??0))
}

export function canResonate(p,mode,a,b){
  if(!isSlot(a)||!isSlot(b)||a===b||!['element','reload'].includes(mode))return false
  const x=gearItem(p,a),y=gearItem(p,b)
  return !!(x&&y&&x.gun!==y.gun&&x.rarity>=2&&y.rarity>=2&&
    (mode==='reload'||guns[x.gun].element!==guns[y.gun].element))
}
export function validResonance(p){
  const r=p?.resonance
  return !!(Array.isArray(r?.slots)&&r.slots.length===2&&canResonate(p,r.mode,...r.slots))
}
export function resonanceMate(p,mode,slot){
  const r=p?.resonance
  if(r?.mode!==mode||!validResonance(p))return -1
  const [a,b]=r.slots
  return a===slot?b:b===slot?a:-1
}
// Capture the mate element at launch for a delayed weapon effect.
export function resonanceElement(p,slot=p?.gun){
  const other=resonanceMate(p,'element',slot)
  return other>=0?guns[modelAt(p,other)].element:null
}
export function resonanceDamage(p,slot,markedElement){
  return markedElement&&resonanceElement(p,slot)===markedElement?1+t.elementDamage:1
}
// Coin quote; null for an unavailable gear action. Pair, HP and per-zone
// constraints are separate from the price and are enforced by the server.
export function smithPrice(p,action,slot,act=0){
  if(action==='risk')return 18+6*lootAct(act)
  if(action==='element'||action==='reload'||action==='resonance')return 18
  const item=gearItem(p,slot)
  if(!isSlot(slot)||!item)return null
  if(action==='upgrade'&&item.level<upgradeLimit(act))return 12+8*item.level
  if(action==='recast'&&item.rarity>0)return 8+4*item.rarity
  return null
}
