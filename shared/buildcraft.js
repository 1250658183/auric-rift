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
  {name:'吉兆',category:'幸运',kind:'boon',info:`直击的基础幸运概率为 ${pct(t.luckyBase)}%，每层再提高 ${pct(t.luckyPerRank)} 个百分点。`,max:3},
  {name:'元素导体',category:'元素',kind:'boon',info:`每层提高 ${pct(t.elementPerRank)}% 元素伤害，并延长元素印记 ${t.markSecondsPerRank} 秒。`,max:3},
  {name:'同调',category:'合击',kind:'boon',info:`目标已有队友施加的元素印记时，每层增伤 ${pct(t.teamworkPerRank)}%。`,max:3},
  {name:'崩甲',category:'破防',kind:'boon',info:`每层使对护盾或护甲层的伤害提高 ${pct(t.sunderPerRank)}%。`,max:3},
  {name:'碎镜过载',category:'双刃遗物',kind:'relic',info:`护盾上限降至原来的 ${pct(t.overdriveShield)}%，伤害提高 ${pct(t.overdriveDamage-1)}%。失盾后直击引发近身反电，冷却 2 秒。`,max:1},
  {name:'震膛',category:'双刃遗物',kind:'relic',info:`换弹耗时增加 ${pct(t.shockReloadTime-1)}%；手动或空仓自动换弹未被打断并完成时释放冲击波。`,max:1},
  {name:'轻骨',category:'双刃遗物',kind:'relic',info:`生命上限降至原来的 ${pct(t.lightframeLife)}%，F 职业技能冷却缩短 ${pct(1-t.lightframeSkill)}%。冲刺时击碎最近的飞弹。`,max:1},
  {name:'贯天雷',category:'岚隼觉醒',kind:'awakening',info:'F 贯穿雷束：一阶最多命中 4 名敌人，不再直接填满弹匣；二阶最多 5 名，对 G 标定目标增伤 30%；三阶最多 6 名，命中后自身 G 冷却减少 3 秒并补充当前弹匣 30%。三阶保留二阶增伤。',max:3,hero:0},
  {name:'联弧供弹',category:'岚隼觉醒',kind:'awakening',info:'F 一阶填满自己与近处可见队友的所有弹匣，并从每位受益者位置放出电弧，每个敌人至多中一次；二阶每位受益者额外回复 12 护盾；三阶再使每位受益者 G 冷却减少 3 秒。',max:3,hero:0},
  {name:'守誓壁垒',category:'赤垒觉醒',kind:'awakening',info:'F 不再攻击，保护自己与近处可见队友：一阶每位受益者回复 26 生命、66 护盾并免伤 0.9 秒；二阶改为回复 36 生命、80 护盾并免伤 1.2 秒；三阶再使受益者 G 冷却减少 4 秒并补充当前弹匣 25%。',max:3,hero:1},
  {name:'炉心挑战',category:'赤垒觉醒',kind:'awakening',info:'F 焰击前方扇形，按命中数为自己回盾：一阶半径 13 米、最多 5 名、伤害 166，吸引幸存者仇恨 3 秒；二阶半径 15 米、最多 6 名、伤害 186、仇恨 4 秒，期间射击幸存者可向 7 米内另两名受挑战者传火，每 0.56 秒一次；三阶保留二阶效果，命中后自身 G 冷却减少 4 秒。',max:3,hero:1},
  {name:'断命',category:'夜翳觉醒',kind:'awakening',info:'F 斩击准星附近一名敌人，不再隐匿，击杀才刷新冲刺：一阶生命不高于 50% 时伤害 420，否则 250；二阶阈值提高至 60%，伤害改为 500 / 280；三阶保留二阶斩击，击杀后自身 G 立即就绪并补充当前弹匣 25%。',max:3,hero:2},
  {name:'暗渡',category:'夜翳觉醒',kind:'awakening',info:'F 向后闪步，不再发射追踪刃，使自己与近处可见队友隐匿并刷新冲刺：一阶隐匿 2.8 秒；二阶隐匿 3.4 秒；三阶保留二阶隐匿，再为每位受益者补充当前弹匣 30% 并使 G 冷却减少 4 秒。',max:3,hero:2},
  {name:'鹰眼契约',category:'双刃遗物',kind:'relic',info:`直接弱点伤害提高 ${pct(t.hawkeyeWeak-1)}%；生命上限降至原来的 ${pct(t.hawkeyeLife)}%。弱点直击击杀时刷新冲刺。`,max:1},
  {name:'紧膛契约',category:'双刃遗物',kind:'relic',info:`主射与副射的直接伤害提高 ${pct(t.chamberDamage-1)}%；最终弹匣容量降至原来的 ${pct(t.chamberMag)}%（至少 1 发）。从空仓完整换弹时留下射击残影。`,max:1},
  {name:'重铸契约',category:'双刃遗物',kind:'relic',info:`直接伤害提高 ${pct(t.heavyDamage-1)}%；主射与副射的射击周期增加 ${pct(t.heavyShot-1)}%。完成手中换弹时击碎近处至多 3 枚飞弹。`,max:1},
  {name:'焚心契约',category:'双刃遗物',kind:'relic',info:`燃烧持续伤害提高 ${pct(t.pyreBurn-1)}%；护盾上限降至原来的 ${pct(t.pyreShield)}%。灼烧击杀向邻敌传火。`,max:1},
  {name:'碎晶契约',category:'双刃遗物',kind:'relic',info:`碎晶反应的易伤持续 ${t.crystalSeconds} 秒；G 战术技冷却增加 ${pct(t.crystalTactic-1)}%。枪击碎晶时冰棱追猎另一敌人。`,max:1},
  {name:'血饮契约',category:'双刃遗物',kind:'relic',info:`真实击杀回复 ${t.bloodHeal} 生命；护盾上限降至原来的 ${pct(t.bloodShield)}%。`,max:1},
  {name:'破幕契约',category:'双刃遗物',kind:'relic',info:`对护盾或护甲层的破防倍率再乘 ${t.breakerLayer}；对完全裸露敌人的伤害降至原来的 ${pct(t.breakerBare)}%。枪击破层时汲取 10 护盾。`,max:1},
  {name:'复膛契约',category:'双刃遗物',kind:'relic',info:`手动或后台换弹真实完成时回复 ${t.recoveryShield} 护盾，每个模拟步至多一次；换弹耗时增加 ${pct(t.recoveryLoad-1)}%。外部补满、切枪取消与技能取消不触发。`,max:1},
  {name:'动量契约',category:'双刃遗物',kind:'relic',info:`合法 Shift 冲刺时补充当前弹匣 ${pct(t.momentumAmmo)}%，F 或脚本位移不触发；冲刺冷却增加 ${pct(t.momentumDash-1)}%。冲刺时从起点射出一枚追风箭。`,max:1},
  {name:'节拍契约',category:'双刃遗物',kind:'relic',info:`G 战术技冷却缩短 ${pct(1-t.tempoTactic)}%；F 职业技能冷却增加 ${pct(t.tempoSkill-1)}%。`,max:1},
  {name:'蓄能契约',category:'双刃遗物',kind:'relic',info:`真实直接伤害获得的终极充能提高 ${pct(t.capacitorCharge-1)}%；G 战术技冷却增加 ${pct(t.capacitorTactic-1)}%。`,max:1}
]

export const tiers=[{name:'普通',info:'标准远征'},{name:'炽日',info:'敌人更强，共享复起减少'},{name:'蚀刻',info:'战局随机异兆，开局获异兆对应祝福'}]
export const omens={
  gilded:{name:'金铁逆流',info:'敌人额外披甲，行者开局获得崩甲。',boon:build.sunder},
  drought:{name:'枯潮',info:'行者护盾再生较慢，开局获得元素导体。',boon:build.element},
  vanguard:{name:'先阵',info:'普通据点多一名精英，行者开局获得同调。',boon:build.teamwork}
}
export const tierOf=n=>n===2?2:n===1||n===true?1:0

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
  storm:{name:'雷织',pieces:[0,9,12,13,14,16,19,20,35],two:'元素反应连锁电击两敌',four:'回雷再击主目标，并连锁四敌'},
  prism:{name:'猎镜',pieces:[4,8,10,15,23,25,27,29,31],two:'弱点射出两枚霜棱',four:'霜棱反折回击主目标'},
  hearth:{name:'炉心',pieces:[1,5,11,17,21,22,28,30,32],two:'直击击杀为附近全队回盾',four:'直击击杀再引燃四名邻敌'},
  mirage:{name:'风影',pieces:[2,3,6,7,18,24,26,33,34],two:'冲刺留影，原地自动射击',four:'残影再连射两次'}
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
