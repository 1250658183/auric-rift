import {canResonate,gearItem,lootTuning,resonanceMate,smithPrice} from '../shared/loot.js'
import {guns} from '../shared/weapons.js'
import {loadTime} from '../shared/rules.js'

const reactions={'ember:shock':'过载破盾','frost:shock':'碎裂破甲','ember:frost':'闪燃溅射'}
const bonus=Math.round(100*lootTuning.elementDamage)
const name=(p,i)=>guns[gearItem(p,i).gun].name

// One tile per unordered pair. The anvil selection is a preference, never a
// requirement. Prioritise the paid link even when another gun is selected.
export function resonanceOptions(p,preferred){
  const rare=[0,1,2].filter(i=>gearItem(p,i)?.rarity>=2)
  const pairs=[]
  for(const a of rare)for(const b of rare){
    if(a>=b||!canResonate(p,'reload',a,b))continue
    const active=resonanceMate(p,p.resonance?.mode,a)===b
    const score=(active?4:0)+(a===preferred||b===preferred?2:0)+(canResonate(p,'element',a,b)?1:0)
    pairs.push({a,b,score})
  }
  pairs.sort((x,y)=>y.score-x.score)
  return {rare,pairs:pairs.map(({a,b})=>[a,b])}
}

function emptyTime(p,i){
  const seconds=loadTime({...p,gun:i,mods:{...p.mods,2:p.mods?.[2]??0}},true)
  return name(p,i)+' '+Number(seconds.toFixed(2))+' 秒'
}

export function resonancePair(p,slot,other){
  const mode=(kind,trigger,benefit)=>{
    const eligible=canResonate(p,kind,slot,other)
    return {kind,slot,other,eligible,active:eligible&&resonanceMate(p,kind,slot)===other,
      price:smithPrice(p,kind,slot),trigger,benefit}
  }
  const key=[slot,other].map(i=>guns[gearItem(p,i)?.gun]?.element).sort().join(':')
  const element=mode('element','开火',reactions[key]??'元素反应')
  const reload=mode('reload','切枪','自动装弹')
  element.detail=element.eligible?
    '直击可触发'+element.benefit+'，每个目标每 1.2 秒可借一次印记。命中搭档印记，伤害 +'+bonus+'%。':'同元素只能选切枪装弹。'
  reload.detail=reload.eligible?
    '收起后用备弹装填，切回保留进度。空仓耗时 '+[slot,other].map(i=>emptyTime(p,i)).join('、')+'。':''
  return {element,reload}
}

export function activeResonance(p,slot){
  const kind=p?.resonance?.mode
  const other=kind?resonanceMate(p,kind,slot):-1
  if(other<0)return null
  const info=resonancePair(p,slot,other)[kind]
  return {...info,summary:'共鸣 · '+name(p,other)+'　'+info.trigger+info.benefit}
}
