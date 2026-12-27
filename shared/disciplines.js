import {build,buildTuning} from './buildcraft.js'

// Data and fixed-step primitives shared by prediction, the HUD and the authority.
// Scripted boosts (notably the F backstep) still use a unit dx/dz and .157 s.
export const LEGACY_DASH_SECONDS=.157, LEGACY_DASH_SPEED=31
const kit=(dash,tactic,ultimate)=>Object.freeze({
  dash:Object.freeze(dash),tactic:Object.freeze(tactic),ultimate:Object.freeze(ultimate)
})

export const disciplines=Object.freeze([
  kit({name:'疾风闪',info:'瞬间爆发，快速横移或切入射线。',seconds:LEGACY_DASH_SECONDS,speed:LEGACY_DASH_SPEED,cd:2.35,immune:.25},
    {name:'引雷标',info:'用准星标定一名可见敌人，施加电弧；短时间内可作为终极技的起点。',
      cd:7.5,range:24,rise:6,cone:Math.cos(Math.PI/12),hold:5.5,damage:38},
    {name:'回路天雷',info:'从可见标定目标或准星目标起跳，依次连接最多五名可见敌人。',
      range:28,rise:7,cone:Math.cos(Math.PI/12),max:5,jump:9,jumpRise:3.8,damage:240,relayDamage:165}),
  kit({name:'稳势冲锋',info:'以较慢的速度冲锋，移动及免伤更持久，恢复较慢。',seconds:.196,speed:26,cd:2.46,immune:.31},
    {name:'掩护令',info:'为自己和近处可见队友补盾、短暂免伤，并加快护盾开始回复。',
      cd:12,range:9,rise:2.8,max:4,shield:24,immune:.31,healWait:.9},
    {name:'熔阵号令',info:'短暂保护自己，焰击至多六名近处可见敌人，并吸引幸存的非首领敌人。',
      range:10.8,rise:3.25,max:6,damage:185,taunt:3.75,immune:.75}),
  kit({name:'掠影步',info:'出步最快，较快恢复，但移动及免伤窗口最短。',seconds:.128,speed:39,cd:2.22,immune:.22},
    {name:'影幕',info:'短暂隐匿，出手时获得一瞬免伤；不刷新冲刺或觉醒。',cd:9.5,hide:.72,immune:.16},
    {name:'绝影裁决',info:'锁定一名近处敌人，短蓄力后斩击；显著加重对无灵链残血目标的伤害。保持瞄准，冲刺或失去视线会使斩击落空。',
      range:9,rise:3.2,cone:Math.cos(Math.PI/10),wind:.36,damage:310,executeAt:.36,finisher:680})
])
const kitFor=p=>disciplines[Number.isInteger(p?.hero)?p.hero:0]??disciplines[0]
export const DASH_CUE_MAX=Math.max(LEGACY_DASH_SECONDS,...disciplines.map(d=>d.dash.seconds))
const fraction=n=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0
export const dashCue=p=>Number.isFinite(p?.boost)?fraction(p.boost/DASH_CUE_MAX):0
export const ultimateLevel=p=>fraction(p?.ult)

// One preset, never a collection of buffs. Counts are a local UI unlock only;
// the server accepts the same small, capped allowlist for every player.
export const TUNING_BUDGET=2
export const tuningPresets=Object.freeze([
  {id:0,name:'标准调校',info:'使用行者的原始参数。',cost:0,runs:0},
  {id:1,name:'轻步',info:'冲刺冷却缩短 5%。',cost:1,runs:1,dashCD:.95},
  {id:2,name:'固势',info:'冲刺免伤延长 0.04 秒。',cost:1,runs:2,dashImmune:.04},
  {id:3,name:'临机',info:'战术技冷却缩短 8%。',cost:2,runs:4,tacticCD:.92},
  {id:4,name:'调和',info:'冲刺冷却缩短 2.5%，免伤延长 0.025 秒。',cost:2,runs:6,dashCD:.975,dashImmune:.025}
].map(p=>Object.freeze(p)))

export function sanitizeTuning(value){
  return Number.isInteger(value)&&value>0&&value<tuningPresets.length&&tuningPresets[value].cost<=TUNING_BUDGET?value:0
}
const presetFor=p=>tuningPresets[sanitizeTuning(p?.tuning)]
const gameCount=runs=>Number.isFinite(runs)?Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.trunc(runs))):0
export function localTuning(value,runs){
  const id=sanitizeTuning(value)
  return gameCount(runs)>=tuningPresets[id].runs?id:0
}
export function metaProgress(runs){
  const count=gameCount(runs)
  return {runs:count,budget:TUNING_BUDGET,presets:tuningPresets.map(p=>({...p,
    unlocked:count>=p.runs,remaining:Math.max(0,p.runs-count)}))}
}

export function dashStyle(p){
  const {seconds,speed,cd,immune}=kitFor(p).dash,preset=presetFor(p)
  const feather=p?.mods?.[3],rank=Number.isFinite(feather)?Math.max(0,Math.min(2,Math.trunc(feather))):0
  // All three cover about 5.2 m at 60 Hz. The motor can retain its existing
  // collision and pad-flight paths by scaling the chosen dx/dz by speed/31.
  return {seconds,speed,cd:cd*.7**rank*(preset.dashCD??1)*(p?.mods?.[build.momentum]?buildTuning.momentumDash:1),immune:immune+(preset.dashImmune??0)}
}
export const tacticCD=p=>kitFor(p).tactic.cd*(presetFor(p).tacticCD??1)*
  (p?.mods?.[build.crystal]?buildTuning.crystalTactic:1)*
  (p?.mods?.[build.tempo]?buildTuning.tempoTactic:1)*
  (p?.mods?.[build.capacitor]?buildTuning.capacitorTactic:1)

export function resetDisciplines(p,keepCharge=false){
  p.tuning=sanitizeTuning(p.tuning)
  p.ult=keepCharge?ultimateLevel(p):0
  p.tactic=p.relayId=p.relayLeft=p.ultTarget=p.ultWind=0
}

// A local replay can count down already confirmed timers without predicting
// target selection, charge, healing or damage. Pass the same dt as the motor.
const left=(n,step)=>Number.isFinite(n)&&n>step+1e-7?n-step:0
export function advanceDisciplineTimers(p,dt){
  const step=Number.isFinite(dt)&&dt>0?dt:0
  p.tactic=left(p.tactic,step)
  p.ultWind=left(p.ultWind,step)
  p.relayLeft=left(p.relayLeft,step)
  if(!p.relayLeft)p.relayId=0
}
