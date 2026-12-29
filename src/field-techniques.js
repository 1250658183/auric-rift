// The two trigger descriptions are independent of rarity. Read timings and
// limits from the same action parameters that the room uses for this gun.
import {guns} from '../shared/weapons.js'
import {gearAltAmmo} from '../shared/loot.js'
import {hiveTuning} from '../shared/hive.js'
import {branch} from '../shared/forks.js'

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

// The full branch tip explains the condition. Keep both trigger prompts valid
// when a conversion changes the effect, target, or firing pattern.
function converted(g,fork){
  const p=g.primaryParams,a=g.alt
  const [primary,secondary]=moves[g.primary](p,a,g)
  switch(fork?.id){
  case 'wire':{
    const k=hiveTuning.wire
    return [`给 ${k.minHosts} 名互相可见的敌人寄针 ${p.duration} 秒`,`连线 ${k.duration} 秒，切割穿过的敌人`]
  }
  case 'drill':{
    const k=hiveTuning.drill
    return [`同一敌人寄满 ${k.minPins} 针，持续 ${p.duration} 秒`,`暴露针簇，${k.duration} 秒内主射击破`]
  }
  case 'relay':return ['交替点射相邻目标，引电回击',secondary]
  case 'battery':return ['连射同一目标，末发瞄弱点',secondary]
  case 'broadside':return ['腰射横铺弹幕，开镜恢复散射',secondary]
  case 'vortex':return ['开镜贴近射击，集中弹丸聚敌',secondary]
  case 'prismshot':return ['点射单敌弱点，折光追击邻敌',secondary]
  case 'backstop':return ['瞄准背靠墙的单敌，反弹追击',secondary]
  case 'lance':return ['半蓄松手贯穿纵队，不再冰爆',secondary]
  case 'nova':return [`蓄满 ${p.chargeTime} 秒，射中首敌引爆`,secondary]
  case 'star':return ['射击人群中心，电击四周邻敌',secondary]
  case 'span':return ['点射首敌，跨远距电击邻敌',secondary]
  case 'sink':return ['压低抛射，落地快速聚敌再炸',secondary]
  case 'impact':return ['直射墙面或地面，触碰即爆',secondary]
  case 'cascade':return [primary,'引爆可见霜印，冰棱迸向邻敌']
  case 'quarry':return ['连续追射同一敌人，霜印叠满自爆','提前引爆可见霜印']
  case 'bank':return ['斜射夹角，借两面墙连弹',secondary]
  case 'shards':return ['借墙反弹，命中后碎片溅射',secondary]
  case 'rake':return [`腰射横扫 ${p.rounds} 发，开镜直射`,secondary]
  case 'triple':return [`${p.rounds} 发连中同一敌人，引爆周围`,secondary]
  case 'orbit':return ['近身投出宽刃，扫敌挡弹',secondary]
  case 'skewer':return ['对准纵队投刃，横移再穿刺',secondary]
  case 'ambush':return [`窄口布雷，${p.armTime} 秒后近距感应`,secondary]
  case 'daisy':return [primary,'瞄准就绪雷，连爆可见邻雷']
  case 'conduct':return [`持续锁定 ${p.pulses} 跳，放电击邻敌`,secondary]
  case 'grasp':return ['持续锁定，拉近轻敌',secondary]
  case 'beacon':return [`放置至多 ${p.hostCap} 座浮炮，开镜指敌`,secondary]
  case 'barrage':return [`分开放置 ${p.hostCap} 座浮炮，中间留空`,`${p.duration} 秒内引爆可见双炮间的火线`]
  case 'crossbow':return [`蓄满 ${p.chargeTime} 秒松弦，命中横铺冰线`,secondary]
  case 'shatter':return [primary,`横射 ${a.arrows} 箭，引爆沾霜的敌人`]
  case 'rebound':return [primary,`迎敌架盾 ${a.duration} 秒，挡弹反击`]
  case 'breach':return ['开镜穿过自己的盾，打断蓄势',secondary]
  case 'smelt':return [`追射同敌，${p.duration} 秒内叠印齐爆`,secondary]
  case 'wildfire':return [`分射群敌，烙印 ${p.duration} 秒后爆炸`,'趁多敌带印引爆，扩大爆圈']
  case 'undertow':return [primary,'叠霜潮后远程引爆可见标记']
  case 'drift':return ['追射叠霜，转火邻敌冻住原敌',secondary]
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
