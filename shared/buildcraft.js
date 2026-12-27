// Append to the twelve legacy boons: indices are part of the player state.
export const build=Object.freeze({
  lucky:12,element:13,teamwork:14,sunder:15,
  overdrive:16,shockReload:17,lightframe:18,
  rail:19,relay:20,bulwark:21,challenge:22,execute:23,veil:24
})

// Per-rank values are additive; relic factors apply once to the derived stat.
export const buildTuning=Object.freeze({
  luckyBase:.12,luckyPerRank:.12,elementPerRank:.12,markSecondsPerRank:.65,
  teamworkPerRank:.18,sunderPerRank:.24,
  overdriveShield:.33,overdriveDamage:1.44,shockReloadTime:1.19,
  lightframeLife:.74,lightframeSkill:.69
})
const t=buildTuning,pct=n=>Math.round(n*100)
export const extraBoons=[
  {name:'吉兆',category:'幸运',info:`直击的基础幸运概率为 ${pct(t.luckyBase)}%，每层再提高 ${pct(t.luckyPerRank)} 个百分点。`,max:3},
  {name:'元素导体',category:'元素',info:`每层提高 ${pct(t.elementPerRank)}% 元素伤害，并延长元素印记 ${t.markSecondsPerRank} 秒。`,max:3},
  {name:'同调',category:'合击',info:`目标已有队友施加的元素印记时，每层增伤 ${pct(t.teamworkPerRank)}%。`,max:3},
  {name:'崩甲',category:'破防',info:`每层使对护盾或护甲层的伤害提高 ${pct(t.sunderPerRank)}%。`,max:3},
  {name:'碎镜过载',category:'双刃遗物',info:`护盾上限降至原来的 ${pct(t.overdriveShield)}%，伤害提高 ${pct(t.overdriveDamage-1)}%。`,max:1},
  {name:'震膛',category:'双刃遗物',info:`换弹耗时增加 ${pct(t.shockReloadTime-1)}%；手动或空仓自动换弹未被打断并完成时释放冲击波。`,max:1},
  {name:'轻骨',category:'双刃遗物',info:`生命上限降至原来的 ${pct(t.lightframeLife)}%，战术技能冷却缩短 ${pct(1-t.lightframeSkill)}%。`,max:1},
  {name:'贯天雷',category:'岚隼觉醒',info:'F 沿准星释放贯穿雷束，最多命中 4 名敌人，不再补弹。',max:1,hero:0},
  {name:'联弧供弹',category:'岚隼觉醒',info:'F 填满自己与近处可见队友的所有弹匣，并从每位受益者的位置放出电弧；每个敌人至多中一次。',max:1,hero:0},
  {name:'守誓壁垒',category:'赤垒觉醒',info:'F 为自己与近处可见队友回复生命和护盾，并短暂免伤，不再攻击。',max:1,hero:1},
  {name:'炉心挑战',category:'赤垒觉醒',info:'F 焰击前方扇形内的敌人，吸引幸存者仇恨 3 秒，并按命中数为自己回盾。',max:1,hero:1},
  {name:'断命',category:'夜翳觉醒',info:'F 斩击准星附近的一名敌人，目标半血及以下时加重斩击；击杀才刷新冲刺，不再隐匿。',max:1,hero:2},
  {name:'暗渡',category:'夜翳觉醒',info:'F 向后闪步，使自己与近处可见队友隐匿并刷新冲刺，不再发射追踪刃。',max:1,hero:2}
]

export const tiers=[{name:'普通',info:'标准远征'},{name:'炽日',info:'敌人更强，共享复起减少'},{name:'蚀刻',info:'战局随机异兆，开局获异兆对应祝福'}]
export const omens={
  gilded:{name:'金铁逆流',info:'敌人额外披甲，行者开局获得崩甲。',boon:build.sunder},
  drought:{name:'枯潮',info:'行者护盾再生较慢，开局获得元素导体。',boon:build.element},
  vanguard:{name:'先阵',info:'普通据点多一名精英，行者开局获得同调。',boon:build.teamwork}
}
export const tierOf=n=>n===2?2:n===1||n===true?1:0

const paths=[[build.rail,build.relay],[build.bulwark,build.challenge],[build.execute,build.veil]]
export function activeAwakening(p){
  return paths[p.hero]?.find(i=>p.mods?.[i]>0)
}

// Legacy rank caps still come from boons[i].max in rules.js.
export function draftable(p,i){
  if(!Number.isInteger(i)||i<0)return false
  if(i<build.lucky)return true
  const b=extraBoons[i-build.lucky]
  if(!b||(p.mods?.[i]??0)>=b.max)return false
  return b.hero===undefined||p.hero===b.hero&&activeAwakening(p)===undefined
}
