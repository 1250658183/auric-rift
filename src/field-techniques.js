// The two trigger descriptions are independent of rarity. Read timings and
// limits from the same action parameters that the room uses for this gun.
import {guns} from '../shared/weapons.js'
import {gearAltAmmo} from '../shared/loot.js'
import {hiveTuning} from '../shared/hive.js'
import {branch} from '../shared/forks.js'

const moves={
  hitscan:(p,a)=>['按住主射，持续瞄准弱点',`电针打断普通敌人 ${a.stagger} 秒`],
  scatter:(p,a)=>['近距离散射，换弹中也能开火',`远敌改用独头弹，射程 ${a.range} 米`],
  pierce:(p,a)=>[`瞄准一列敌人，贯穿 ${p.penetration+1} 敌`,`敌人并排时横射 ${a.rays} 束光`],
  charge:(p,a)=>[`蓄满 ${p.chargeTime} 秒松手，贯穿整列`,`先标记，${a.markTime} 秒内打弱点`],
  chain:(p,a)=>[`朝敌群开火，电弧最多弹射 ${p.hops} 次`,`目标 ${a.hopRadius} 米内有其他敌人时增伤`],
  lob:(p,a)=>[`瞄准地面，吸引敌人 ${p.pullTime} 秒后爆炸`,`瞄准地面放火，灼烧 ${a.pulses} 次`],
  homing:p=>[`${p.lockRange} 米内锁定敌人，命中叠加霜印`,'拦截飞弹并引爆可见霜印'],
  ricochet:(p,a)=>[`斜着打墙，子弹反弹 ${p.bounces} 次`,`打墙或地面引爆，半径 ${a.radius} 米`],
  burst:(p,a)=>[`${p.rounds} 连发，移动准星扫射`,`站在地面开火，最多后撤 ${a.backstep} 米`],
  return:()=>['投刃命中或挡弹都能积攒剑意','提前收刃，剑意满时改放剑雨'],
  mine:(p,a)=>[`最多放 ${p.maxActive} 枚雷，落地 ${p.armTime} 秒后生效`,`瞄准已就绪的雷引爆，半径 ${a.radius} 米`],
  tether:(p,a)=>['按住主射，锁定越久伤害越高',`冲击身边 ${a.radius} 米内的敌人`],
  sting:(p,a)=>[`寄针持续 ${p.duration} 秒，每个敌人最多 ${p.maxStacks} 针`,`召回至多 ${a.maxNeedles} 针，追击准星旁的可见敌人`],
  sentry:(p,a)=>[`放出自动射击的浮炮，最多 ${p.hostCap} 座`,`${p.duration} 秒内引爆可见浮炮（${a.blastRadius} 米）`],
  longbow:(p,a)=>[`蓄满 ${p.chargeTime} 秒松弦，贯穿 ${p.pierceCap} 敌留冰线`,`敌人并排时横射 ${a.arrows} 箭`],
  fan:(p,a,g)=>[`扇形发射 ${g.pellets} 枚炮弹，开镜更集中`,`架盾 ${a.duration} 秒，最多挡 ${a.pulseCap} 枚飞弹`],
  brand:p=>[`命中留下烙印，${p.duration} 秒后爆炸`,'引爆可见烙印，点燃附近敌人'],
  twin:(p,a)=>[`连续命中同一敌人，最多叠 ${p.maxStacks} 层霜潮`,`身边冰爆，消耗霜潮，半径 ${a.radius} 米`]
}

// The full branch tip explains the condition. Keep both trigger prompts valid
// when a conversion changes the effect, target, or firing pattern.
function converted(g,fork){
  const p=g.primaryParams,a=g.alt
  const [primary,secondary]=moves[g.primary](p,a,g)
  switch(fork?.id){
  case 'wire':{
    const k=hiveTuning.wire
    return [`给 ${k.minHosts} 名互相可见的敌人寄针 ${p.duration} 秒`,`连线 ${k.duration} 秒，敌人穿过时受伤`]
  }
  case 'drill':{
    const k=hiveTuning.drill
    return [`同一敌人寄满 ${k.minPins} 针，持续 ${p.duration} 秒`,`露出针簇，${k.duration} 秒内用主射击破`]
  }
  case 'relay':return ['交替射击相邻敌人，电击上个目标',secondary]
  case 'battery':return ['连打同一敌人，第 3 发瞄准弱点',secondary]
  case 'broadside':return ['不开镜横扫，开镜恢复散射',secondary]
  case 'vortex':return ['近距离开镜，多颗弹丸命中可吸引敌人',secondary]
  case 'prismshot':return ['只打中一处弱点，光束折向附近敌人',secondary]
  case 'backstop':return ['只打中一名靠墙敌人，反弹再击',secondary]
  case 'lance':return ['蓄力一半松手，穿透两敌，不再冰爆',secondary]
  case 'nova':return [`蓄满 ${p.chargeTime} 秒，打中首个敌人就爆炸`,secondary]
  case 'star':return ['射击敌群中心，同时电击附近敌人',secondary]
  case 'span':return ['命中后远距离弹射一次',secondary]
  case 'sink':return ['瞄准地面，落地后迅速吸引敌人再爆炸',secondary]
  case 'impact':return ['打中墙面或地面立即爆炸',secondary]
  case 'cascade':return [primary,'引爆可见霜印，冰棱飞向附近敌人']
  case 'quarry':return ['连打同一敌人，霜印叠满自动爆炸','提前引爆可见霜印']
  case 'bank':return ['瞄准墙角，让子弹连续反弹两次',secondary]
  case 'shards':return ['打墙反弹，命中后溅出碎片',secondary]
  case 'rake':return [`不开镜横扫 ${p.rounds} 发，开镜直射`,secondary]
  case 'triple':return [`${p.rounds} 发连中同一敌人，引发爆炸`,secondary]
  case 'orbit':return ['贴近后投出宽刃，扫敌并挡弹',secondary]
  case 'skewer':return ['朝一列敌人投刃，横移让回旋刃再打一次',secondary]
  case 'ambush':return [`在路口布雷，${p.armTime} 秒后敌人靠近就炸`,secondary]
  case 'daisy':return [primary,'瞄准就绪的雷，连爆附近可见的雷']
  case 'conduct':return [`持续锁定，命中 ${p.pulses} 次后电击附近敌人`,secondary]
  case 'grasp':return ['持续锁定，把轻型敌人拉近',secondary]
  case 'beacon':return [`放置至多 ${p.hostCap} 座浮炮，开镜指定目标`,secondary]
  case 'barrage':return [`分开放置 ${p.hostCap} 座浮炮，间隔 7 至 18 米`,`${p.duration} 秒内点燃两座可见浮炮间的火线`]
  case 'crossbow':return [`蓄满 ${p.chargeTime} 秒松弦，命中后横向展开冰线`,secondary]
  case 'shatter':return [primary,`横射 ${a.arrows} 箭，命中带冰线印记的敌人引爆寒霜`]
  case 'rebound':return [primary,`迎敌架盾 ${a.duration} 秒，挡弹反击`]
  case 'breach':return ['开镜隔着自己的盾开火，击晕普通敌人',secondary]
  case 'smelt':return [`连打同一敌人，${p.duration} 秒内叠满三印就炸`,secondary]
  case 'wildfire':return [`分开射击多个敌人，烙印 ${p.duration} 秒后爆炸`,'至少两名敌人有烙印时引爆，范围扩大']
  case 'undertow':return [primary,'叠到三层霜潮后，远程引爆可见标记']
  case 'drift':return ['叠三层后转火邻近敌人，冻住原目标',secondary]
  default:return [primary,secondary]
  }
}

export function fieldTechniques(item,hive,forkId){
  const g=guns[item.gun]
  // Trial rooms use the legacy Hive route. Never transfer it to another gun.
  const trial=g.primary==='sting'&&(hive==='wire'||hive==='drill')
  const fork=branch(g.id,trial?hive:forkId)
  const [primary,secondary]=converted(g,fork)
  const name=g.primary==='sting'&&fork?fork.name:g.alt.name
  // Alt cost belongs to the proposed replacement, never to the held gun.
  const cost=gearAltAmmo({loadout:[g.id],gear:[item]},0)
  return {primary,secondary,name,cost,fork}
}
