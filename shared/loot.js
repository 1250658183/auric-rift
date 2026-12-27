import {guns,weaponId} from './weapons.js'

export const lootTuning=Object.freeze({
  maxLevel:5,maxOffers:4,coinCap:999,levelDamage:.05,rarityDamage:.03,
  riskHP:35,minRiskHP:25,elementDamage:.16,reloadFraction:.30
})
const t=lootTuning,pct=n=>Math.round(n*100)
export const rarities=Object.freeze(['普通','精良','稀有','传说'].map((name,i)=>Object.freeze({
  name,info:i?`增加 ${pct(i*t.rarityDamage)}% 武器基础伤害。`:'不增加基础伤害。'
})))
export const affixes=Object.freeze([
  {name:'无词缀',info:'无额外效果。'},
  {name:'锐锋',info:'武器伤害额外提高 8%。',damage:1.08},
  {name:'扩膛',info:'增加原始弹匣容量的 20%（向上取整）。',mag:.20},
  {name:'轻机',info:'换弹耗时降低 18%。',reload:.82},
  {name:'日耀弹仓',info:'增加原始弹匣容量的 30%（向上取整）；副射耗弹减少 1 发（至少 1 发）。',mag:.30,altSave:1},
  {name:'裂隙疾铸',info:'武器伤害额外提高 10%；换弹耗时降低 25%。',damage:1.10,reload:.75}
].map(Object.freeze))
// Entries are the actual roll pools. Affix zero also reads as neutral for legacy gear.
export const affixPools=Object.freeze([[0],[1,2,3],[1,2,3],[4,5]].map(Object.freeze))

export const smithActions=Object.freeze({
  upgrade:{name:'淬炼 · 熟练烙印',info:`等级提高 1；每级增加 ${pct(t.levelDamage)}% 武器基础伤害。本局再装备同款武器时保留淬炼达到的等级下限。`},
  recast:{name:'重铸词缀',info:'换成同品质的另一种词缀；不改变武器型号、等级或品质。'},
  risk:{name:'血契换铸',info:`每区域一次，消耗 ${t.riskHP} 点生命（不扣护盾），至少保留 ${t.minRiskHP} 点生命。获得一张当前淬炼上限的装备候选：首区稀有，之后传说。候选不会跨区。`},
  element:{name:'异相共鸣',info:`连接两槽不同元素的稀有或传说装备。两槽的武器命中带有另一槽元素印记的敌人时，额外增伤 ${pct(t.elementDamage)}%。`},
  reload:{name:'供弹共鸣',info:`连接两槽稀有或传说装备。在这两槽间切枪，若换入的弹匣为空，补充其上限的 ${pct(t.reloadFraction)}%（向上取整）。`}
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
    (item.affix===0||affixPools[item.rarity].includes(item.affix)))return item
  return null
}
export function gearItem(p,slot=p?.gun){
  if(!isSlot(slot))return null
  return readItem(p,slot,modelAt(p,slot))
}

// Raw weapon damage (before encounter modifiers), final magazine capacity,
// affix-only reload seconds (rules still apply reload boons), and alt ammo cost.
export function gearDamage(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return item?guns[gun].dmg*(1+item.level*t.levelDamage+item.rarity*t.rarityDamage)*
    (affixes[item.affix].damage??1):guns[gun].dmg
}
export function gearCap(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun),mag=guns[gun].mag
  const extra=Math.ceil(mag*(affixes[item?.affix??0].mag??0))
  const n=p?.mods?.[7],reserve=int(n,0,2)?n:0
  return Math.round((mag+extra)*(1+.4*reserve))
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
function mate(p,mode,slot){
  const r=p?.resonance
  if(r?.mode!==mode||!validResonance(p))return -1
  const [a,b]=r.slots
  return a===slot?b:b===slot?a:-1
}
// Capture the mate element at launch for a delayed weapon effect.
export function resonanceElement(p,slot=p?.gun){
  const other=mate(p,'element',slot)
  return other>=0?guns[modelAt(p,other)].element:null
}
export function resonanceDamage(p,slot,markedElement){
  return markedElement&&resonanceElement(p,slot)===markedElement?1+t.elementDamage:1
}
// Apply only when a slot switch actually succeeds. This helper never changes ammo.
export function resonanceReload(p,from,to){
  return p?.ammo?.[to]===0&&mate(p,'reload',from)===to&&isSlot(to)?Math.ceil(gearCap(p,to)*t.reloadFraction):0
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
