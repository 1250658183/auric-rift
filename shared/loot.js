import {arsenal as guns,weaponId,SIDEARM,expedition,combatSlot} from './weapons.js'
import {build,buildTuning} from './buildcraft.js'

export const lootTuning=Object.freeze({
  maxLevel:5,maxOffers:4,coinCap:999,levelDamage:.06,
  riskHP:35,minRiskHP:25,elementDamage:.16,reloadFraction:.30,continuationCooldown:3
})
const t=lootTuning,pct=n=>Math.round(n*100)
const rarityDamage=[0,.15,.30,.45]
export const rarities=Object.freeze(['普通','精良','稀有','传说'].map((name,i)=>Object.freeze({
  name,damage:rarityDamage[i],info:i?`武器基础伤害 +${pct(rarityDamage[i])}%，可叠加升级加成。`:'基础伤害无加成。'
})))
export const affixes=Object.freeze([
  {name:'无额外属性',info:'这把枪暂时没有额外加成。'},
  {name:'锐锋',info:'武器伤害 +8%。',damage:1.08},
  {name:'扩膛',info:'基础弹匣容量 +20%，不足 1 发按 1 发算。',mag:.20},
  {name:'轻机',info:'换弹时间 −18%。',reload:.82},
  {name:'日耀弹仓',info:'基础弹匣容量 +30%，向上取整。副射少用 1 发，至少用 1 发。',mag:.30,altSave:1},
  {name:'裂隙疾铸',info:'武器伤害 +10%，换弹时间 −25%。',damage:1.10,reload:.75},
  {name:'逐雷连锁',info:'每枪首次命中后，电弧最多连击附近 2 个敌人，总计追加至多 30% 基础伤害。'},
  {name:'裂核分爆',info:'每枪首次命中后，爆炸波及 3 米内最多 2 个敌人，总计追加至多 30% 基础伤害。'},
  {name:'霜刃归途',info:'回霜飞回时伤害从 80% 提至 100%。飞出和飞回各能命中同一敌人 1 次。'},
  {name:'破幕穿透',info:'击中护盾时，最多将 20% 的护盾伤害改为直接扣生命。'},
  {name:'空仓续航',info:'打完最后一发，自动补回 30% 弹药。每 3 秒最多触发 1 次。'},
  {name:'钩弧续束',info:'持续命中时，电束的 4 次伤害依次为 100%、108%、116%、124%。中断后重算。'}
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

// IDs belong to the physical weapon, independent of its rerollable affix.
// Capacity modifiers use the base magazine, so their value survives a reroll.
const trait=(name,short,info,stats)=>({...stats,text:Object.freeze({name,short,info})})
const traits=[undefined,
  trait('重锤','伤+8% 换弹慢10%','武器伤害 +8%，换弹时间 +10%。',{damage:1.08,reload:1.10}),
  trait('加仓','弹匣大15%','基础弹匣容量 +15%，向上取整。',{mag:.15}),
  trait('飞簧','换弹时间−14%','换弹时间 −14%。',{reload:.86}),
  trait('节流','副射省1发','副射少用 1 发，至少用 1 发。',{altSave:1}),
  trait('短匣','伤+11% 弹匣−15%','武器伤害 +11%，扣除基础弹匣的 15%，扣除量向上取整。',{damage:1.11,mag:-.15})
]
const standard=Object.freeze([1,2,3,5]),economy=Object.freeze([1,2,3,4,5]),none=Object.freeze([])
export function weaponTraitPool(gun,rarity){
  if(!catalogId(gun)||rarity!==2&&rarity!==3)return none
  // Rare weapons can roll another ammo saving through the regular affix.
  // Reserve enough headroom that a fixed bonus can never become redundant.
  return guns[gun].alt.ammo>(rarity===2?2:1)?economy:standard
}
function traitStats(item){
  if(item?.trait&&weaponTraitPool(item.gun,item.rarity).includes(item.trait))return traits[item.trait]
}
export function weaponTrait(item){return traitStats(item)?.text}

export const smithActions=Object.freeze({
  upgrade:{name:'升级武器',info:`每升 1 级，增加 ${pct(t.levelDamage)}% 基础伤害。本局再拿到同款枪时，至少保留升级后的等级。`},
  recast:{name:'刷新属性',info:'随机抽 1 条新属性，保留原属性也不退款。'},
  risk:{name:'换随机枪',info:`每区限 1 次。花铸币和 ${t.riskHP} 点生命换一把枪，至少保留 ${t.minRiskHP} 点生命。在本区营地打开背包领取。`},
  element:{name:'开火增伤',info:`两把不同元素的稀有或传说枪配对。直接命中可触发元素反应，每个敌人每 1.2 秒可借一次印记。命中搭档印记，伤害 +${pct(t.elementDamage)}%。`},
  reload:{name:'切枪补弹',info:'两把稀有或传说枪配对。收起缺弹的配对枪就会自动装弹，提前切回保留进度。'}
})

const int=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi
const catalogId=n=>int(n,0,SIDEARM-1)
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
// reload seconds before boons, and alt ammo cost.
export function gearDamage(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return item?guns[gun].dmg*(1+item.level*t.levelDamage+rarities[item.rarity].damage)*
    (affixes[item.affix].damage??1)*(traitStats(item)?.damage??1):guns[gun].dmg
}
export function gearCap(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  if(p?.loadout?.[slot]===null)return 0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun),mag=guns[gun].mag
  const fixed=traitStats(item)?.mag??0
  const extra=Math.ceil(mag*(affixes[item?.affix??0].mag??0))+Math.sign(fixed)*Math.ceil(mag*Math.abs(fixed))
  const n=p?.mods?.[7],reserve=int(n,0,2)?n:0
  const capacity=Math.round((mag+extra)*(1+.4*reserve))
  return p?.mods?.[build.chamber]?Math.max(1,Math.round(capacity*buildTuning.chamberMag)):capacity
}
export function gearReload(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return guns[gun].reload*(affixes[item?.affix??0].reload??1)*(traitStats(item)?.reload??1)
}
export function gearAltAmmo(p,slot=p?.gun){
  slot=isSlot(slot)?slot:0
  const gun=modelAt(p,slot),item=readItem(p,slot,gun)
  return Math.max(1,guns[gun].alt.ammo-(affixes[item?.affix??0].altSave??0)-(traitStats(item)?.altSave??0))
}

export function canResonate(p,mode,a,b){
  if(!combatSlot(p,a)||!combatSlot(p,b)||a===b||!['element','reload'].includes(mode))return false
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
  if(action==='element'||action==='reload'||action==='resonance')return expedition(p)?0:18
  if(!combatSlot(p,slot))return null
  const item=gearItem(p,slot)
  if(!isSlot(slot)||!item)return null
  if(action==='upgrade'&&item.level<upgradeLimit(act))return 12+8*item.level
  if(action==='recast'&&item.rarity>0)return 8+4*item.rarity
  return null
}
