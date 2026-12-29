// The two trigger descriptions are independent of rarity. Read timings and
// limits from the same action parameters that the room uses for this gun.
import {guns} from '../shared/weapons.js'
import {gearAltAmmo} from '../shared/loot.js'
import {hiveTuning} from '../shared/hive.js'

// Keep the rollout limited to the three study guns outside a trial room.
export function showTechniques(item,state){
  return state.hiveTrial===true||['sting','sentry','longbow'].includes(guns[item.gun].primary)
}

const moves={
  hitscan:(p,a)=>['持续连射，跟住弱点',`电针打断普通敌人 ${a.stagger} 秒`],
  scatter:(p,a)=>['贴近散射，装填中也能开火',`远敌改用独头弹，射程 ${a.range} 米`],
  pierce:(p,a)=>[`瞄成一线，贯穿 ${p.penetration+1} 敌`,`并排时横扫 ${a.rays} 束光`],
  charge:(p,a)=>[`蓄满 ${p.chargeTime} 秒松手，贯穿整列`,`先标记，${a.markTime} 秒内打弱点`],
  chain:(p,a)=>[`朝人群放电，连跳 ${p.hops} 次`,`借 ${a.hopRadius} 米内邻敌集火首敌`],
  lob:(p,a)=>[`压低抛射，聚敌 ${p.pullTime} 秒再炸`,`瞄地铺火，灼烧 ${a.pulses} 次`],
  homing:p=>[`${p.lockRange} 米内锁敌，飞符叠霜印`,'发射近炸弹，引爆可见霜印'],
  ricochet:(p,a)=>[`斜射侧墙，反弹 ${p.bounces} 次`,`瞄墙面引爆，波及 ${a.radius} 米`],
  burst:(p,a)=>[`${p.rounds} 连发，跟枪扫一排`,`贴地开枪，后撤 ${a.backstep} 米`],
  return:()=>['投刃挡弹，命中积剑意','提早收刃，满剑意放剑雨'],
  mine:(p,a)=>[`最多布 ${p.maxActive} 雷，落地 ${p.armTime} 秒就绪`,`瞄准就绪雷，引爆 ${a.radius} 米`],
  tether:(p,a)=>['持续锁定，升温增伤',`被围时冲击周身 ${a.radius} 米`],
  sting:(p,a)=>[`命中寄针 ${p.duration} 秒，每敌至多 ${p.maxStacks} 针`,`召回至多 ${a.maxNeedles} 针，扑向准星旁可见敌人`],
  sentry:(p,a)=>[`放浮炮自动射击，至多 ${p.hostCap} 座`,`${p.duration} 秒内引爆可见浮炮（${a.blastRadius} 米）`],
  longbow:(p,a)=>[`蓄满 ${p.chargeTime} 秒松弦，贯穿 ${p.pierceCap} 敌留冰线`,`敌人并排时横射 ${a.arrows} 箭`],
  fan:(p,a,g)=>[`扇射 ${g.pellets} 弹，开镜收束`,`架盾 ${a.duration} 秒，挡 ${a.pulseCap} 枚飞弹`],
  brand:p=>[`射中烙印，${p.duration} 秒后爆炸`,'提前引爆可见烙印，传火邻敌'],
  twin:(p,a)=>[`连射同一敌人，叠至 ${p.maxStacks} 层霜潮`,`消耗霜潮，冰爆周身 ${a.radius} 米`]
}

export function fieldTechniques(item,hive){
  const g=guns[item.gun],p=g.primaryParams,a=g.alt
  const [primary,secondary]=moves[g.primary](p,a,g)
  // Alt cost belongs to the proposed replacement, never to the held gun.
  const cost=gearAltAmmo({loadout:[g.id],gear:[item]},0)
  if(g.primary==='sting'&&(hive==='wire'||hive==='drill')){
    const k=hiveTuning[hive]
    return {name:k.name,cost,primary:hive==='wire'?
      `给 ${k.minHosts} 名互相可见的敌人寄针 ${p.duration} 秒`:
      `同一敌人寄满 ${k.minPins} 针，持续 ${p.duration} 秒`,
    secondary:hive==='wire'?`连线 ${k.duration} 秒，切割穿过的敌人`:`暴露针簇，${k.duration} 秒内主射击破`}
  }
  return {primary,secondary,name:a.name,cost}
}
