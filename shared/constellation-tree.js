import {boons,lifeMax,shieldMax,cap} from './rules.js'
import {build,constellations} from './buildcraft.js'
import {lootTuning} from './loot.js'

// Local progression, bounded independently by the simulation. Each base-5
// digit encodes a contiguous prefix of one path, so a prerequisite cannot be
// omitted. The server accepts no rank, effect, run count or budget field.
export const treeSteps=Object.freeze([1,3,6,10,15])
export const treeLimit=7
export function treeBudget(runs){
  return Number.isSafeInteger(runs)?2+treeSteps.filter(n=>runs>=n).length:2
}
const digits=code=>[1,5,25,125].map(place=>Math.floor(code/place)%5)
export function sanitizeTree(code,budget=treeLimit){
  if(!Number.isSafeInteger(code)||code<=0||code>=625||!Number.isSafeInteger(budget))return 0
  const used=digits(code).reduce((a,b)=>a+b,0)
  return used<=Math.min(treeLimit,budget)?code:0
}
export const treeLevels=code=>digits(sanitizeTree(code))
export function encodeTree(levels){
  if(!Array.isArray(levels)||levels.length!==4)return 0
  let code=0
  for(let i=0;i<4;i++){
    const rank=levels[i]
    if(!Number.isInteger(rank)||rank<0||rank>4)return 0
    code+=rank*5**i
  }
  return sanitizeTree(code)
}

const star=(name,icon,info,effect)=>Object.freeze({name,icon,info,effect})
const boon=(id,icon)=>star(boons[id].name,icon,'开局获得 1 层「'+boons[id].name+'」。'+boons[id].info,
  p=>{p.mods[id]=Math.min(boons[id].max,(p.mods[id]??0)+1)})
const path=(key,...nodes)=>Object.freeze({key,name:constellations[key].name,link:constellations[key].two,nodes:Object.freeze(nodes)})
export const treePaths=Object.freeze([
  path('storm',
    star('引电','chain','开局时，终极技已充能 25%。',p=>{p.ult=.25}),
    boon(build.lucky,'gem'),boon(build.element,'aim'),boon(0,'chain')),
  path('prism',
    star('赏金','record','开局多拿 6 枚铸币，可用来刷新祝福或向行商买补给。',p=>{p.coins=Math.min(lootTuning.coinCap,p.coins+6)}),
    boon(build.sunder,'blade'),boon(4,'focus'),boon(8,'swap')),
  path('hearth',
    star('占星','reload','在圣匣选祝福时，可以多免费刷新 1 次。',p=>{p.rerolls++}),
    boon(5,'shield'),
    star('淬锋','jump','开局时，手里的武器升 1 级。可与风影的「轻机」或「疾铸」同时生效。',p=>{p.gear[p.gun].level=1}),
    boon(1,'flame')),
  path('mirage',
    star('轻机','gear','开局时，手里的武器升为精良，获得「轻机」属性，换弹时间缩短 18%。',p=>{Object.assign(p.gear[p.gun],{rarity:1,affix:3})}),
    boon(3,'dash'),boon(7,'reload'),
    star('疾铸','gear','开局时，手里的武器升为稀有。「裂隙疾铸」替换「轻机」，换弹时间缩短 25%，武器伤害额外提高 10%。',
      p=>{Object.assign(p.gear[p.gun],{rarity:2,affix:5})}))
])

// Call once per expedition, after initKit and any omen, before beginLootZone.
// These ranks do not mint transferable books. Starting gear stays reserved,
// so neither a donated nor a subsequently replaced weapon can be sold.
export function applyTree(p,code){
  const valid=sanitizeTree(code)
  if(!valid)return 0
  const levels=treeLevels(valid)
  treePaths.forEach(({nodes},i)=>{
    for(let j=0;j<levels[i];j++)nodes[j].effect(p)
  })
  p.hp=lifeMax(p);p.sh=shieldMax(p)
  p.ammo=p.loadout.map((_,slot)=>cap(p,slot))
  return valid
}
