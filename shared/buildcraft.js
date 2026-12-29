import {equippedGun} from './weapons.js'

// Append to the twelve legacy boons: indices are part of the player state.
export const build=Object.freeze({
  lucky:12,element:13,teamwork:14,sunder:15,
  overdrive:16,shockReload:17,lightframe:18,
  rail:19,relay:20,bulwark:21,challenge:22,execute:23,veil:24,
  hawkeye:25,chamber:26,heavy:27,pyre:28,crystal:29,blood:30,
  breaker:31,recovery:32,momentum:33,tempo:34,capacitor:35
})

// Per-rank values are additive; relic factors apply once to the derived stat.
export const buildTuning=Object.freeze({
  luckyBase:.12,luckyPerRank:.12,elementPerRank:.12,markSecondsPerRank:.65,
  teamworkPerRank:.18,sunderPerRank:.24,
  overdriveShield:.33,overdriveDamage:1.44,shockReloadTime:1.19,
  lightframeLife:.74,lightframeSkill:.69,
  hawkeyeWeak:1.25,hawkeyeLife:.85,chamberDamage:1.18,chamberMag:.75,
  heavyDamage:1.2,heavyShot:1.18,pyreBurn:2,pyreShield:.8,
  crystalSeconds:3,crystalTactic:1.15,bloodHeal:8,bloodShield:.8,
  breakerLayer:1.35,breakerBare:.9,recoveryShield:8,recoveryLoad:1.2,
  momentumAmmo:.15,momentumDash:1.2,tempoTactic:.85,tempoSkill:1.15,
  capacitorCharge:1.2,capacitorTactic:1.2
})
const t=buildTuning,pct=n=>Math.round(n*100)
export const extraBoons=[
  {name:'吉兆',category:'幸运',kind:'boon',info:`开枪命中有 ${pct(t.luckyBase)}% 的基础概率打出幸运一击，造成 1.55 倍伤害。每级增加 ${pct(t.luckyPerRank)} 个百分点。`,max:3},
  {name:'元素导体',category:'元素',kind:'boon',info:`每级提高 ${pct(t.elementPerRank)}% 元素伤害。你留下的元素印记每级多持续 ${t.markSecondsPerRank} 秒。`,max:3},
  {name:'同调',category:'合击',kind:'boon',info:`攻击带有队友元素印记的敌人，每级多造成 ${pct(t.teamworkPerRank)}% 伤害。`,max:3},
  {name:'崩甲',category:'破防',kind:'boon',info:`每级提高 ${pct(t.sunderPerRank)}% 对敌方护盾和护甲的伤害。`,max:3},
  {name:'碎镜过载',category:'双刃遗物',kind:'relic',info:`造成的伤害提高 ${pct(t.overdriveDamage-1)}%。护盾耗尽后，开枪命中可电击身边 6 米内最多 3 名敌人，冷却 2 秒。代价是护盾上限降至原来的 ${pct(t.overdriveShield)}%。`,max:1},
  {name:'震膛',category:'双刃遗物',kind:'relic',info:`手持枪换弹完成时释放冲击波，最多击中 5 米内 4 名敌人。手动换弹、打空后自动换弹都生效。代价是换弹耗时增加 ${pct(t.shockReloadTime-1)}%。`,max:1},
  {name:'轻骨',category:'双刃遗物',kind:'relic',info:`F 职业技能冷却缩短 ${pct(1-t.lightframeSkill)}%。冲刺时击碎 5 米内最近的飞弹。代价是生命上限降至原来的 ${pct(t.lightframeLife)}%。`,max:1},
  {name:'贯天雷',category:'岚隼觉醒',kind:'awakening',info:'按 F 沿准星发射 36 米穿透雷束，不再补满弹匣。一阶最多击中 4 名敌人。二阶最多 5 名，对 G 标定目标增伤 30%。三阶最多 6 名，保留标定增伤。命中后自身 G 冷却减少 3 秒，当前枪补弹 30%。',max:3,hero:0},
  {name:'联弧供弹',category:'岚隼觉醒',kind:'awakening',info:'按 F 支援自己和 14 米内看得见的队友。一阶补满所有弹匣，每人放电击中最多 2 名敌人。同一个敌人只受击一次。二阶每位受益者额外回复 12 护盾。三阶再让每位受益者 G 冷却减少 3 秒。',max:3,hero:0},
  {name:'守誓壁垒',category:'赤垒觉醒',kind:'awakening',info:'按 F 保护自己和 11 米内看得见的队友，不再攻击。一阶每人回复 26 生命、66 护盾，免伤 0.9 秒。二阶改为回复 36 生命、80 护盾，免伤 1.2 秒。三阶保留二阶效果，每人 G 冷却减少 4 秒，当前枪补弹 25%。',max:3,hero:1},
  {name:'炉心挑战',category:'赤垒觉醒',kind:'awakening',info:'按 F 攻击前方扇形区域。每命中一人回 18 护盾，存活敌人会优先攻击你。一阶半径 13 米、最多 5 名、伤害 166、仇恨 3 秒。二阶半径 15 米、最多 6 名、伤害 186、仇恨 4 秒。期间开枪命中可烧到 7 米内另两名被挑衅的敌人，每 0.56 秒一次。三阶保留二阶效果，命中后自身 G 冷却减少 4 秒。',max:3,hero:1},
  {name:'断命',category:'夜翳觉醒',kind:'awakening',info:'按 F 斩击准星附近 17 米内的一名敌人。不再隐匿，击杀才可立即冲刺。一阶对生命不超过 50% 的敌人造成 420 伤害，否则为 250。二阶改为 60%，对应伤害为 500 / 280。三阶保留二阶伤害，击杀后自身 G 立即就绪，当前枪补弹 25%。',max:3,hero:2},
  {name:'暗渡',category:'夜翳觉醒',kind:'awakening',info:'按 F 后撤，不再发射追踪刃。自己和 12 米内看得见的队友进入隐匿，冲刺立即可用。一阶隐匿 2.8 秒。二阶隐匿 3.4 秒。三阶保留二阶时长，每位受益者的当前枪补弹 30%，G 冷却减少 4 秒。',max:3,hero:2},
  {name:'鹰眼契约',category:'双刃遗物',kind:'relic',info:`开枪打中弱点时伤害提高 ${pct(t.hawkeyeWeak-1)}%。射中弱点击杀后，冲刺立即可用。代价是生命上限降至原来的 ${pct(t.hawkeyeLife)}%。`,max:1},
  {name:'紧膛契约',category:'双刃遗物',kind:'relic',info:`主射和副射直接命中时，伤害提高 ${pct(t.chamberDamage-1)}%。打空弹匣再换完弹，留下自动射击的残影。代价是弹匣容量降至原来的 ${pct(t.chamberMag)}%，最少保留 1 发。`,max:1},
  {name:'重铸契约',category:'双刃遗物',kind:'relic',info:`主射和副射直接命中时，伤害提高 ${pct(t.heavyDamage-1)}%。手持枪换弹完成时，击碎 5 米内最多 3 枚飞弹。代价是主射和副射间隔增加 ${pct(t.heavyShot-1)}%。`,max:1},
  {name:'焚心契约',category:'双刃遗物',kind:'relic',info:`燃烧造成的持续伤害提高 ${pct(t.pyreBurn-1)}%。烧死敌人时，火焰会传给 7 米内另一名敌人。代价是护盾上限降至原来的 ${pct(t.pyreShield)}%。`,max:1},
  {name:'碎晶契约',category:'双刃遗物',kind:'relic',info:`雷和冰触发碎晶后，敌人受到的伤害提高 12%，持续 ${t.crystalSeconds} 秒。开枪触发碎晶还会射出冰棱，追击另一名敌人。代价是 G 战术技冷却增加 ${pct(t.crystalTactic-1)}%。`,max:1},
  {name:'血饮契约',category:'双刃遗物',kind:'relic',info:`每击杀一名敌人，回复 ${t.bloodHeal} 点生命。代价是护盾上限降至原来的 ${pct(t.bloodShield)}%。`,max:1},
  {name:'破幕契约',category:'双刃遗物',kind:'relic',info:`攻击敌方护盾或护甲时，伤害再乘 ${t.breakerLayer}。开枪打破护盾或护甲，自己回 10 点护盾。代价是攻击无护盾且无护甲的敌人时，伤害降至原来的 ${pct(t.breakerBare)}%。`,max:1},
  {name:'复膛契约',category:'双刃遗物',kind:'relic',info:`手持枪或收起的枪完成换弹时，回复 ${t.recoveryShield} 点护盾。多把枪同时换完只回一次。直接补弹或中断换弹不生效。代价是换弹耗时增加 ${pct(t.recoveryLoad-1)}%。`,max:1},
  {name:'动量契约',category:'双刃遗物',kind:'relic',info:`按 Shift 冲刺，给当前枪补弹 ${pct(t.momentumAmmo)}%，从起点射出一枚追风箭。技能位移不触发。代价是冲刺冷却增加 ${pct(t.momentumDash-1)}%。`,max:1},
  {name:'节拍契约',category:'双刃遗物',kind:'relic',info:`G 战术技冷却缩短 ${pct(1-t.tempoTactic)}%。代价是 F 职业技能冷却增加 ${pct(t.tempoSkill-1)}%。`,max:1},
  {name:'蓄能契约',category:'双刃遗物',kind:'relic',info:`开枪直接命中时，伤害带来的终极技能充能提高 ${pct(t.capacitorCharge-1)}%。代价是 G 战术技冷却增加 ${pct(t.capacitorTactic-1)}%。`,max:1}
]

export const tiers=[{name:'普通',info:'标准远征'},{name:'炽日',info:'敌人更强，共享复起减少'},{name:'蚀刻',info:'战局随机异兆，开局获对应祝福，免费选星约'},
  {name:'追猎 I',info:'蚀刻规则 · 据点可能遭遇精英拦截，击败全队得铸币'},
  {name:'追猎 II',info:'精英拦截 · 脚下出现雷圈时移出范围'},
  {name:'追猎 III',info:'拦截与落雷 · 首领战空隙可能出现错峰落雷'}]
export const omens={
  gilded:{name:'金铁逆流',info:'敌人额外披甲，行者开局获得崩甲。',boon:build.sunder},
  drought:{name:'枯潮',info:'行者护盾再生较慢，开局获得元素导体。',boon:build.element},
  vanguard:{name:'先阵',info:'普通据点多一名精英，行者开局获得同调。',boon:build.teamwork}
}
export const tierOf=n=>n===true?1:Number.isInteger(n)&&n>=1&&n<tiers.length?n:0

export const pursuitCoins=tier=>tierOf(tier)>=3?4+2*(tier-3):0

export const buildThemes=Object.freeze({
  shock:Object.freeze([0,13,14,19,20,35]),
  ember:Object.freeze([1,17,27,28,31]),
  frost:Object.freeze([4,13,23,25,29]),
  supply:Object.freeze([3,7,20,26,32,33,34])
})
const paths=[[build.rail,build.relay],[build.bulwark,build.challenge],[build.execute,build.veil]]
export function activeAwakening(p){
  return paths[p.hero]?.find(i=>p.mods?.[i]>0)
}
export function awakeningRank(p){
  const route=activeAwakening(p),rank=route===undefined?0:p.mods?.[route]
  return Number.isFinite(rank)?Math.max(0,Math.min(3,Math.trunc(rank))):0
}

const legacycaps=[2,2,3,2,2,3,2,2,1,2,2,2]
export function draftable(p,i){
  if(!Number.isInteger(i)||i<0)return false
  if(i<build.lucky)return (p.mods?.[i]??0)<legacycaps[i]
  const b=extraBoons[i-build.lucky]
  if(!b||(p.mods?.[i]??0)>=b.max)return false
  const route=activeAwakening(p)
  return b.hero===undefined||p.hero===b.hero&&(route===undefined||route===i)
}

// A second rank improves the card but never counts as a second set piece.
export const draftCost=5,skipCoins=6
export const constellations=Object.freeze({
  storm:{name:'雷织',pieces:[0,9,12,13,14,16,19,20,35],two:'触发元素反应，电击最多 2 名邻敌',four:'电击最多 4 名邻敌，再击中原目标'},
  prism:{name:'猎镜',pieces:[4,8,10,15,23,25,27,29,31],two:'射中弱点，霜棱追击最多 2 人',four:'霜棱折返，再击中原目标'},
  hearth:{name:'炉心',pieces:[1,5,11,17,21,22,28,30,32],two:'开枪击杀，附近每人回 12 护盾',four:'开枪击杀，额外引燃最多 4 名邻敌'},
  mirage:{name:'风影',pieces:[2,3,6,7,18,24,26,33,34],two:'冲刺时残影从起点开火 1 次',four:'冲刺残影改为连射 3 次'}
})
const byPiece=new Map(Object.values(constellations).flatMap(set=>set.pieces.map(i=>[i,set])))
export const buildTag=i=>byPiece.get(i)?.name??''
export const pieceCount=(p,set)=>set.pieces.reduce((n,i)=>n+Number(p.mods?.[i]>0),0)
export function buildLink(p,i){
  const set=byPiece.get(i)
  if(!set||!p)return ''
  const have=pieceCount(p,set),next=have+Number(!(p.mods?.[i]>0))
  const threshold=next>2?4:2
  const lead=next>=threshold?(have>=threshold?'已激活':'激活')+threshold+'件':next+'/'+threshold+' 件'
  const gun=equippedGun(p),matches=buildThemes[gun?.element]?.includes(i)
  return (matches?gun.name+'契合 · ':'')+lead+' · '+(threshold===2?set.two:set.four)
}
