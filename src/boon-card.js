// Draft-only view. The player, the offered rank and every shop item stay
// untouched. Use the game formulas for post-pick values, including rounding.
import {boons,heroes,cap,skillCD,lifeMax,shieldMax} from '../shared/rules.js'
import {build,buildTuning as t,buildThemes,constellations,pieceCount} from '../shared/buildcraft.js'
import {dashStyle,tacticCD} from '../shared/disciplines.js'
import {equippedGun} from '../shared/weapons.js'

const pct=v=>Math.round(100*v)+'%'
const seconds=n=>Number(n.toFixed(2))
const frame=p=>dashStyle(p).cd

// Only the *new* step goes on the face. The selection panel contains the
// full progression and the conditions for the other two ranks.
const awakenings={
  [build.rail]:[
    ['F 发射雷束，最多贯穿 4 人','射程 36 米，不再补满弹匣'],
    ['贯穿人数 4 → 5','对 G 标记的敌人增伤 30%'],
    ['贯穿人数 5 → 6','命中时 G 冷却减 3 秒，补弹 30%']],
  [build.relay]:[
    ['F 补满自己和队友的弹匣','自身和 14 米内可见队友放电'],
    ['每人额外回复 12 护盾','仍会补满弹匣并放电'],
    ['每人 G 冷却减少 3 秒','仍会补满弹匣、放电和回盾']],
  [build.bulwark]:[
    ['每人回复 26 生命、66 护盾','F 不再攻击，改为免伤 0.9 秒'],
    ['每人回复 36 生命、80 护盾','免伤 0.9 → 1.2 秒'],
    ['每人 G 冷却减少 4 秒','当前枪额外补弹 25%']],
  [build.challenge]:[
    ['F 吸引前方最多 5 人攻击你','持续 3 秒，每命中一人回 18 盾'],
    ['焰击伤害 166 → 186','引敌 4 秒，开枪可同时烧伤邻敌'],
    ['命中时 G 冷却减少 4 秒','仍能引敌和传火']],
  [build.execute]:[
    ['敌人生命 ≤50% 时斩击伤害 420','F 不再隐匿，击杀后可再冲刺'],
    ['敌人生命 ≤60% 时伤害 500','对其余敌人伤害 250 → 280'],
    ['斩杀后 G 立即可用','当前枪额外补弹 25%']],
  [build.veil]:[
    ['F 后撤，和近处队友隐匿 2.8 秒','可再次冲刺，不再发射追踪刃'],
    ['隐匿 2.8 → 3.4 秒','仍会后撤，冲刺立即可用'],
    ['每人 G 冷却减少 4 秒','当前枪额外补弹 30%']]
}

function effects(n,p,q){
  const v=boons[n],rank=p.mods[n],next=q.mods[n]
  if(awakenings[n])return awakenings[n][next-1]
  if(rank===next)return ['已达上限','已持有全部效果']
  const change=(name,read,unit='')=>name+' '+seconds(read(p))+' → '+seconds(read(q))+unit
  const gain=(name,per)=>name+' '+(rank?pct(rank*per)+' → ':'+')+pct(next*per)
  const boost=(name,mul)=>name+' +'+pct(mul-1)
  const life=()=>change('生命上限',lifeMax),shield=()=>change('护盾上限',shieldMax)
  const dash=()=>change('冲刺冷却',frame,' 秒')
  const skill=()=>change('F 冷却',skillCD,' 秒')
  const tactic=()=>change('G 冷却',tacticCD,' 秒')
  switch(n){
    case 0:return [change('雷击基础伤害',x=>65*x.mods[0]),'每命中 5 次，电击最多 3 人']
    case 1:return [change('爆炸基础伤害',x=>66*x.mods[1]),'击杀敌人后引爆，半径 5 米']
    case 2:return [gain('射速',.2),gain('换弹速度',.25)]
    case 3:return [dash(),'冲刺时当前枪补弹 30%']
    case 4:return [gain('弱点伤害',.5),'命中弱点回盾 '+next*3]
    case 5:return [shield(),'领取回满，击杀回盾 '+next*6]
    case 6:return [skill(),'按 F 后无敌 2 秒']
    case 7:return [change('弹匣容量',cap,' 发'),'2.5 秒内再击杀就补满弹匣']
    case 8:return ['切枪后首发伤害 ×2','命中时击伤 4 米内的邻敌']
    case 9:return [gain('合击伤害',.5),'队友或另一把枪命中后 1.8 秒内追击']
    case 10:return [gain('对精英及首领',.45),'打中身体也能增伤']
    case 11:return [life(),'领取回满，击杀回血 '+next*5]
    case build.lucky:return ['幸运概率 '+pct(t.luckyBase+rank*t.luckyPerRank)+' → '+pct(t.luckyBase+next*t.luckyPerRank),'幸运一击 · 伤害 ×1.55']
    case build.element:return [gain('元素伤害',t.elementPerRank),'印记额外持续 '+seconds(next*t.markSecondsPerRank)+' 秒']
    case build.teamwork:return [gain('对带印记的敌人增伤',t.teamworkPerRank),'只对队友的元素印记生效']
    case build.sunder:return [gain('对护盾和护甲伤害',t.sunderPerRank),'打到生命时不再加成']
    case build.overdrive:return [boost('伤害',t.overdriveDamage),shield(),'护盾耗尽后，射击命中可电击近敌']
    case build.shockReload:return ['换完弹后震击 5 米内最多 4 人',boost('换弹耗时',t.shockReloadTime)]
    case build.lightframe:return [skill(),life(),'冲刺击碎最近的飞弹']
    case build.hawkeye:return [boost('射击弱点伤害',t.hawkeyeWeak),life(),'弱点击杀后可再次冲刺']
    case build.chamber:return [boost('枪械直接伤害',t.chamberDamage),change('弹匣容量',cap,' 发'),'打空再换弹，残影自动开火']
    case build.heavy:return [boost('枪械直接伤害',t.heavyDamage),boost('射击间隔',t.heavyShot),'换弹击碎至多 3 枚飞弹']
    case build.pyre:return [boost('燃烧伤害',t.pyreBurn),shield(),'烧死敌人后向邻敌传火']
    case build.crystal:return ['碎晶增伤 12%，持续 '+t.crystalSeconds+' 秒',tactic(),'开枪触发碎晶，冰棱追击邻敌']
    case build.blood:return ['击杀回血 '+t.bloodHeal,shield()]
    case build.breaker:return ['对护盾和护甲伤害 ×'+t.breakerLayer,'对无盾无甲的敌人伤害 −'+pct(1-t.breakerBare),'打破护盾或护甲时回 10 盾']
    case build.recovery:return ['换完弹回复护盾 '+t.recoveryShield,boost('换弹耗时',t.recoveryLoad)]
    case build.momentum:return ['冲刺时当前枪补弹 '+pct(t.momentumAmmo),dash(),'从冲刺起点射出追风箭']
    case build.tempo:return [tactic(),skill()]
    case build.capacitor:return [boost('开枪命中时终极充能',t.capacitorCharge),tactic()]
    default:return [v.name,v.info]
  }
}

function setPreview(p,n){
  const pair=Object.entries(constellations).find(([,set])=>set.pieces.includes(n))
  if(!pair)return ''
  const [family,set]=pair
  const owned=p.mods[n]>0,have=pieceCount(p,set),after=have+Number(!owned)
  const threshold=after>2?4:2,trigger=!owned&&after===threshold
  const progress=trigger?'激活 '+threshold+' 件':after>=threshold?threshold+' 件生效':after+' / '+threshold+' 件'
  const match=buildThemes[equippedGun(p)?.element]?.includes(n)
  const tag=match?'武器契合':owned?'件数不变':''
  return '<small class="synergy" data-family="'+family+'" data-trigger="'+trigger+'"><strong>'+
    set.name+'套装</strong><em>'+progress+'</em>'+(tag?'<i>'+tag+'</i>':'')+'</small>'
}

const roman=['未觉醒','Ⅰ','Ⅱ','Ⅲ']
export function boonCard({n,i,p={},selected=false}){
  const v=boons[n]
  if(!v||!Number.isInteger(n)||!Number.isInteger(i)||i<0)return ''
  const mods=boons.map((b,j)=>Math.min(b.max,Math.max(0,Math.trunc(p.mods?.[j])||0)))
  const player={...p,hero:heroes[p.hero]?p.hero:0,gun:p.gun??0,mods}
  const rank=mods[n],next=Math.min(rank+1,v.max)
  const after={...player,mods:mods.slice()}
  after.mods[n]=next
  const awake=v.kind==='awakening',dual=v.kind==='relic'
  const kind=awake?'awakening':dual?'dual-edge':'common'
  const label=awake?v.category:dual?'双刃遗物':(rank?'进阶':'祝福')+' · '+v.category
  const level=next===rank?'已满级':awake?roman[rank]+' → '+roman[next]+' 阶':
    v.max===1?'唯一':rank+' → '+next+' / '+v.max
  const [gain,note,extra]=effects(n,player,after)
  return '<button type="button" class="gift boonCard'+(selected?' chosen':'')+
    '" data-choice="'+i+'" data-boon-kind="'+kind+'" aria-pressed="'+!!selected+'">'+
    '<span class="bcHead"><kbd>'+(i+1)+'</kbd><small class="boonKind">'+label+
    '</small><small class="boonRank">'+level+'</small></span>'+
    '<span class="bcArt">'+crest(n,i,kind)+'</span><b class="bcName">'+v.name+'</b>'+
    '<span class="bcEffects"><strong>'+gain+'</strong>'+
    '<span class="'+(dual?'bcCost':'bcNote')+'">'+(dual?'代价 · ':'')+note+'</span>'+
    (extra?'<span class="bcNote">'+extra+'</span>':'')+'</span>'+
    setPreview(player,n)+'</button>'
}

// The stamped outer edge, luminous inlay and cut facets use a local 64-unit
// drawing board. Distinct silhouettes remain legible when colour is absent.
function crest(n,i,kind){
  const id='bc-'+i+'-'+n
  const [edge,inlay,cut]=stamps[n]||stamps[0]
  const ring=kind==='awakening'
    ?'<path d="M-34 0-80-27-69-11-46-2-68-7-57 6-35 8M34 0 80-27 69-11 46-2 68-7 57 6 35 8"/><path d="M0-47 48 0 0 47-48 0Z" fill="none"/>'
    :kind==='dual-edge'
      ?'<path d="M-43-26-71-32-45 5-52-14-35-8M43-26 71-32 45 5 52-14 35-8"/><path d="M-44-24H44L0 48Z" fill="none"/>'
      :'<path d="M-39 0-59-6-78 0-59 6ZM39 0 59-6 78 0 59 6Z"/><path d="M-51 0 0-45 51 0 0 45Z" fill="none"/>'
  return '<svg viewBox="-84 -50 168 100" aria-hidden="true" focusable="false">'+
    '<defs><linearGradient id="'+id+'" x1="0" y1="0" x2=".26" y2="1">'+
    '<stop stop-color="#fffce5"/><stop offset=".45" stop-color="var(--bc-lit)"/>'+
    '<stop offset=".87" stop-color="var(--bc-tint)"/><stop offset="1" stop-color="#ffdca2"/></linearGradient></defs>'+
    '<g stroke="currentColor" stroke-width=".7" fill="currentColor" opacity=".48">'+ring+
    '<circle r="40.5" fill="none" stroke-dasharray="1.3 4"/><circle r="37" fill="none"/>'+
    '<path d="M-58-23-54-19-58-15-62-19ZM58 15 62 19 58 23 54 19ZM48-36 50-31 55-29 50-27 48-22 46-27 41-29 46-31ZM-46 28-43 34-46 40-49 34Z"/></g>'+
    '<circle r="34.5" fill="#091625" fill-opacity=".8" stroke="currentColor" stroke-width=".65"/>'+
    '<g transform="translate(-32 -32)" stroke-linejoin="round">'+
    '<path d="'+edge+'" fill="url(#'+id+')" fill-rule="evenodd" stroke="#ffebbf" stroke-width=".56"/>'+
    '<path d="'+cut+'" fill="var(--bc-shadow)"/><path d="'+inlay+'" fill="#fff7d8"/></g></svg>'
}
const stamps=[
  ['M38 1 7 36H25L18 63 56 23H37Z','M38 1 30 29 15 33Z','M49 27 29 49 37 29Z'],
  // Embers, gale, feather, star sight, mirror, corona, magazine.
  ['M32 1C53 15 41 31 52 24Q68 52 33 62Q1 57 13 23Q19 37 25 28Q35 19 32 1Z','M37 27Q36 41 25 44Q18 55 34 59Q49 50 37 27Z','M16 35Q18 49 29 35Q12 59 16 35ZM43 20L51 29 44 32Z'],
  ['M5 17 54 13 63 21 39 51 25 52 48 26ZM6 27H42L35 36H14ZM3 40H31L23 50H13Z','M8 17 54 13 57 18 42 23ZM7 28H38L31 31Z','M54 24 59 22 38 49 35 47ZM14 33H31L29 35H15Z'],
  ['M6 59 18 39 16 22Q31 6 59 4L53 24 36 31 49 30 39 41 29 42 36 45 21 48Z','M16 42 21 22 53 8 28 28Z','M11 54 29 28 51 12 32 33Z'],
  ['M2 32Q32-4 62 32Q32 68 2 32ZM11 32Q32 13 53 32Q32 51 11 32ZM32 2 37 27 49 32 37 37 32 62 27 37 15 32 27 27Z','M32 2V32H16L27 27ZM32 32H49L37 37Z','M27 37 32 32V57Z'],
  ['M32 2 56 12 53 39 44 51 32 61 20 51 11 39 8 12Z','M11 14 32 5V18L18 23ZM19 26 32 20 44 26 32 33Z','M14 20 23 33 32 36 48 27 45 40 32 53 19 40Z'],
  ['M32 1 39 15 54 10 49 25 63 32 49 39 54 54 39 49 32 63 25 49 10 54 15 39 1 32 15 25 10 10 25 15ZM32 15A17 17 0 1 0 32.1 15ZM32 20A12 12 0 1 0 32.1 20Z','M25 34 30 23 40 29Z','M32 22 42 33 33 42 37 33Z'],
  ['M11 34A22 22 0 0 1 49 17L55 11V30L37 25 44 21A16 16 0 0 0 17 34ZM53 31A22 22 0 0 1 15 47L9 53V34L27 39 20 43A16 16 0 0 0 47 31ZM26 41V27L32 20 38 27V41Z','M28 28 32 22V38H28Z','M33 25 37 28V39H33Z'],
  // Unsheathing, harmonic link, shattered visor, grain, fortune.
  ['M3 56 19 39 12 33 14 26 24 33 43 10 60 4 55 22 32 41 39 51 32 52 25 46 9 62Z','M24 33 43 10 60 4 28 37Z','M31 38 56 11 53 21ZM8 56 20 42 22 45Z'],
  ['M2 29 21 9 35 20 28 27 21 21 13 30 25 41 41 25 48 31 25 55ZM62 35 43 55 29 44 36 37 43 43 51 34 39 23 23 39 16 33 39 9Z','M2 29 21 9 23 14 9 31ZM39 9 62 35 54 32Z','M9 34 24 47 21 49ZM41 15 54 29 49 30Z'],
  ['M3 10 22 19 32 9 42 19 61 10 54 30 50 49 38 57 40 36 52 26 36 31 32 61 28 31 12 26 24 36 26 57 14 49 10 30Z','M32 10 41 20 32 29 23 20ZM5 13 18 23 10 22Z','M32 12V26L39 20ZM14 35 21 40 23 50 18 47Z'],
  ['M26 4H38V18H52V29H38V43H26V29H12V18H26ZM31 60Q6 53 5 32Q24 34 31 60ZM33 60Q58 53 59 32Q40 34 33 60Z','M27 6H32V25H13V20H27ZM10 37 27 55 14 47Z','M33 28H37V41H33ZM38 55 54 39 50 49Z'],
  ['M32 3 43 11 32 29 21 11ZM3 32 11 21 29 32 11 43ZM61 32 53 43 35 32 53 21ZM32 61 21 53 32 35 43 53ZM32 25 39 32 32 39 25 32Z','M32 3V27L21 11ZM3 32H26L11 21Z','M32 38 41 52 32 59ZM39 32 53 41 59 32Z'],
  // Induction, crossed marks, breach, broken mirror, shock barrel, wing bones.
  ['M32 2 60 47 46 50 31 27 20 45 25 45 32 34 46 57 7 55ZM32 10 13 44 19 37 32 18 48 41Z','M32 2 60 47 49 42ZM7 55 29 50 45 57Z','M31 23 47 44 42 43ZM32 39 38 50 31 49Z'],
  ['M30 9 9 15 5 39 22 28 17 48 31 58 28 37 23 33 31 22ZM34 9 55 15 59 39 42 28 47 48 33 58 36 37 41 33 33 22Z','M9 15 30 9 25 19 7 31ZM55 15 34 9 39 19 57 31Z','M13 20 19 19 12 28ZM51 20 45 19 52 28Z'],
  ['M32 3 55 10 49 27 35 28 47 33 41 52 32 61 26 43 35 35 22 34 29 20 22 8ZM15 12 22 20 15 37 23 40 24 53 11 47 5 18ZM53 32 61 28 56 44 46 52Z','M32 3 54 10 40 13 30 20Z','M30 28 36 15 47 14 45 22ZM10 23 16 18 10 32Z'],
  ['M10 20 29 2 27 22 17 33 26 37 15 51 4 32ZM35 4 57 18 60 34 43 26 32 31ZM29 42 35 32 49 35 59 41 40 58 24 60Z','M10 20 29 2 17 22 4 32ZM35 4 57 18 42 18Z','M37 14 50 21 34 25ZM28 55 40 39 48 41Z'],
  ['M22 42V20L32 4 42 20V42ZM20 46H44V52H20ZM5 28 16 33 11 39 19 44 15 50 3 42ZM59 28 48 33 53 39 45 44 49 50 61 42ZM19 56H45L32 61Z','M24 21 32 6V39H25Z','M34 18 39 23V39H34Z'],
  ['M4 9 25 16 30 28 30 59 21 46 17 28 8 23ZM60 9 39 16 34 28 34 59 43 46 47 28 56 23ZM4 28 14 33 17 44 8 39ZM60 28 50 33 47 44 56 39Z','M6 11 24 17 26 23ZM58 11 40 17 38 23Z','M28 30 23 26 24 39ZM36 30 41 26 40 39Z'],
  // Six hero forks: bolt, relay wings, keep, forge, crescent, veil.
  ['M32 1 43 19 35 20 44 32 36 31 32 63 28 31 20 32 29 20 21 19ZM9 14 23 21 16 32 23 44 5 34 11 26ZM55 14 41 21 48 32 41 44 59 34 53 26Z','M32 1V48L28 30H22L31 19H21Z','M32 10 38 17H34L39 28H32Z'],
  ['M32 8 39 26 32 54 25 26ZM2 8 22 19 26 37 11 29ZM62 8 42 19 38 37 53 29ZM11 35 26 42 30 59 18 50ZM53 35 38 42 34 59 46 50Z','M3 9 21 20 23 27ZM61 9 43 20 41 27Z','M32 13V42L37 25ZM14 39 25 45 24 50Z'],
  ['M8 9 18 14V25L26 27V11L32 4 38 11V27L46 25V14L56 9V39L47 51 32 60 17 51 8 39Z','M32 4V33L27 30V11ZM9 12 16 16V31L9 27Z','M13 30 32 37 51 30 47 43 32 54 17 43ZM32 10 36 14V30H32Z'],
  ['M4 17 20 26 17 7 30 17 35 2 45 29 60 17 54 42 32 61 10 42Z','M17 7 30 17 35 2 35 32 26 34ZM7 21 22 30 12 34Z','M14 34 24 39 32 25 40 39 50 34 45 46 32 55 19 46Z'],
  ['M48 4Q17 10 18 36L47 16 37 36 59 26 48 41 21 44Q26 53 48 58Q7 62 6 32Q9 6 48 4Z','M8 33Q9 8 45 4Q16 10 15 31ZM23 35 44 19 32 34Z','M14 39 28 38 17 43ZM30 39 51 32 45 39Z'],
  ['M4 9 24 19 32 10 40 19 60 9 52 29 56 41 40 36 32 57 24 36 8 41 12 29ZM15 46 24 43 29 61ZM49 46 40 43 35 61Z','M5 10 25 20 32 12V32L19 24Z','M14 23 28 28 29 33 17 29ZM50 23 36 28 35 33 47 29ZM32 18V47L36 35Z'],
  // Eye, clip, mallet, pyre, crystal, cup, veil break, return, momentum, tempo, charge.
  ['M1 13 31 23 56 12 62 19 55 22Q58 42 38 40L28 57 26 42 8 31 17 28Z','M2 13 31 23 54 14 33 28Z','M21 27 36 31 51 22Q42 41 30 36Z'],
  ['M9 20 18 6 27 20V37H9ZM37 20 46 6 55 20V37H37ZM9 42H55L47 56H17Z','M10 21 18 7V33H10ZM38 21 46 7V33H38Z','M21 18 25 22V34H21ZM49 18 53 22V34H49ZM15 46H47L44 49H19Z'],
  ['M6 21 23 4 58 33 43 49 31 38 14 59 5 51 23 31Z','M8 21 23 5 27 10 15 27ZM28 11 55 32 43 29Z','M34 35 47 31 51 35 44 43ZM10 51 25 34 27 37Z'],
  ['M29 60Q1 47 8 22L19 29 18 11 29 22 36 1Q52 17 46 32L56 21Q66 48 36 60L41 41 32 31 23 41Z','M36 2Q49 16 42 29L31 24ZM11 27 19 37 18 46Z','M21 18 29 26 25 31ZM52 33 49 45 42 50Z'],
  ['M32 1 44 22 32 61 20 22ZM4 13 17 23 24 52 10 39ZM60 13 47 23 40 52 54 39Z','M32 1V24L21 22ZM6 16 15 23 19 40Z','M32 24 42 22 32 53ZM55 23 51 38 45 45Z'],
  ['M8 24H56Q56 44 36 46V53L47 59H17L28 53V46Q8 44 8 24ZM32 1Q15 21 32 21Q49 21 32 1Z','M9 25H54L45 31H15ZM32 3V18L26 15Z','M21 33H48L37 41H30Z'],
  ['M10 10 32 3 50 10 34 23 39 25 13 42ZM54 19 55 34 47 50 32 61 19 51 40 38 32 35ZM4 56 60 6 46 27 4 59Z','M11 11 33 4 44 10 22 16ZM5 56 56 10 36 33Z','M46 34 43 45 30 54ZM14 18 21 19 16 33Z'],
  ['M23 24 32 9 41 24V40H23ZM9 25 18 30V42L26 48H38L46 42V30L55 25V47L39 58H25L9 47ZM4 20 19 9 15 25ZM60 20 45 9 49 25Z','M24 24 32 10V36H24ZM10 27 15 31V42L10 44Z','M34 19 39 26V37H34ZM14 46 29 51H40L25 54Z'],
  ['M5 32 61 7 43 55 29 39 14 51 18 37ZM5 20 38 10 23 19ZM26 48 34 53 11 59Z','M6 32 59 9 23 34Z','M31 36 54 14 41 47Z'],
  ['M26 5H38L56 54H8ZM30 16 20 45H44L34 16ZM25 42 49 11 55 16 33 44Z','M27 6 33 7 16 51H10ZM49 12 52 14 31 38Z','M26 48H49L51 52H24Z'],
  ['M23 4H41V12H50L55 46 42 59H22L9 46 14 12H23Z','M15 14H27L18 45 11 43ZM35 6H40V12H35Z','M36 14 18 35H31L26 53 46 28H33Z']
]
