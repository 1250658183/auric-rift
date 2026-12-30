// Model selects a legacy grip and recoil family. ID selects the full rig;
// element drives status and reactions, color tints the weapon effects.
// Times are seconds, distances metres, angles radians. Flight uses m/s, gravity
// m/s² and turnRate rad/s. Sweep each flight step against cover.
// Primary spends one magazine unit per activation. dmg is per pellet/round/
// pulse; alt.mult scales dmg per listed hit and does not inherit pellets.
// Both triggers share recovery; alt.period is recovery, not an ADS duration.
// RMB stays ADS. Alternate fire uses a separate input.
// Splash hits up to maxTargets nearest visible enemies in 3D, once per pulse
// or blast. maxActive is per owner and mode (including any flight phase).
// Weak-point crits: legacy primaries, charge, chain opener, direct ricochet,
// burst, slug and backstep-shot. Other hits deal body damage.
// The centre ray fires first. The bow volley and wind cannon share the fan.
export const fanOffsets=Object.freeze([0,-1,1,-2,2])
export const guns=[
  {
    id:0,name:'风隼',type:'自动步枪',mag:30,period:.1,reload:1.42,dmg:26,crit:1.85,cone:.013,zoom:.71,pellets:1,color:'#6efbea',
    element:'shock',model:0,recoil:1,
    info:'按住主射连发，瞄准同一敌人的弱点。',tags:['速射','打断'],
    primary:'hitscan',primaryParams:{range:157},
    // Stops on first impact. Flinch only interruptible ordinary mobs; don't extend a stun.
    alt:{name:'断流针',info:'射出电针，打断普通敌人 0.2 秒。',
      mode:'stagger-bolt',ammo:3,period:.5,mult:2.5,speed:44,range:28,stagger:.2}
  },
  {
    id:1,name:'熔脉',type:'裂焰霰弹',mag:7,period:.645,reload:1.84,dmg:22,crit:1.47,cone:.098,zoom:.85,pellets:11,color:'#ffb353',
    element:'ember',model:1,recoil:1,
    info:'在 8 米内开火可击退小怪。逐发装弹，开火可中断。',tags:['近距散射','独头弹'],
    // Unengraved baseline: min(1, falloffStart / distance) per pellet.
    primary:'scatter',primaryParams:{range:157,falloffStart:12},
    alt:{name:'凝壳',info:'瞄准远敌射出 1 枚独头弹，射程 52 米。',
      mode:'slug',ammo:1,period:.75,mult:6,range:52}
  },
  {
    id:2,name:'星轨',type:'电磁精确步枪',mag:10,period:.434,reload:1.6,dmg:109,crit:2.3,cone:.005,zoom:.48,pellets:1,color:'#bbadff',
    element:'frost',model:2,recoil:1,
    info:'瞄准前后排成一线的敌人，一枪穿透 2 人，不能穿墙。',tags:['一线贯穿','扇面横切'],
    // penetration counts extra targets after the first, never solid cover.
    primary:'pierce',primaryParams:{range:157,penetration:1,pierceMult:.8},
    // Three rays across the yaw fan, each stops at its first target. Dedupe hits.
    alt:{name:'横切棱',info:'横向射出 3 束光，扫射并排的敌人，每人只中 1 束。',
      mode:'sweep',ammo:2,period:.65,mult:.7,range:38,rays:3,halfAngle:.18}
  },
  {
    id:3,name:'凝曜',type:'蓄势轨道枪',mag:6,period:.3,reload:1.86,dmg:116,crit:2.04,cone:.006,zoom:.53,pellets:1,color:'#6cb7ff',
    element:'frost',model:2,recoil:1.08,
    info:'按住主射蓄力，蓄满松手可穿透整列，首个弱点触发冰爆。',tags:['蓄力','标记弱点'],
    // Charge only when ready, lerp damage multiplier with hold time, recover on release.
    primary:'charge',primaryParams:{range:120,chargeTime:.55,minMult:.48,maxMult:1.65},
    // One mark per enemy. The next direct weak-point hit (self or ally) consumes
    // it for a flat bonus after scaling; the marking shot itself can't consume it.
    alt:{name:'刻隙',info:'标记敌人 2.4 秒。你或队友下次击中其弱点，额外造成 58 点伤害。',
      mode:'weak-mark',ammo:1,period:.55,mult:.5,range:65,markTime:2.4,markBonus:58}
  },
  {
    id:4,name:'鸣栅',type:'电链发射器',mag:14,period:.4,reload:1.62,dmg:74,crit:1.75,cone:.014,zoom:.77,pellets:1,color:'#f5ed65',
    element:'shock',model:0,recoil:.76,
    info:'射击密集的敌群，电弧每次跳向 7.5 米内的敌人，最多跳 2 次。',tags:['电弧弹链','单体增伤'],
    // Each hop takes the nearest visible unhit enemy from the last impact.
    // hopMult compounds once per hop; only the opener can crit.
    primary:'chain',primaryParams:{range:54,hops:2,hopRadius:7.5,hopMult:.55},
    // Use one visible neighbor as a relay. Deal the total to the opener only.
    alt:{name:'闭环',info:'打击单个敌人。若其 6 米内还有可见敌人，伤害升至 2.2 倍。',
      mode:'feedback',ammo:2,period:.65,mult:2.2,range:48,hopRadius:6,fallbackMult:1}
  },
  {
    id:5,name:'沉烬',type:'引力榴弹器',mag:6,period:.9,reload:1.92,dmg:138,crit:1,cone:0,zoom:.88,pellets:1,color:'#ff6545',
    element:'ember',model:1,recoil:1.12,
    info:'瞄准地面发射榴弹，落地吸敌再爆炸。高抛可越过掩体空爆。',tags:['越障抛射','封路'],
    // Ignore mobs in flight; rest on first solid contact or airburst at fuse.
    primary:'lob',primaryParams:{speed:25,gravity:22,fuse:.85,radius:3.15,maxTargets:4,pullRadius:5.8,pullTime:.35},
    // Stamp a visible walkable surface. First pulse after one interval; reject while active.
    alt:{name:'余烬封口',info:'瞄地面铺下余烬，灼烧 2.5 米内的敌人 3 次。',
      mode:'ember-patch',ammo:2,period:.9,mult:.34,range:25,radius:2.5,pulses:3,interval:.35,maxTargets:3,maxActive:1}
  },
  {
    id:6,name:'寒翎',type:'追魂符印',mag:14,period:.4,reload:1.58,dmg:74,crit:1,cone:0,zoom:.77,pellets:1,color:'#d4f5ff',
    element:'frost',model:0,recoil:.72,
    info:'瞄准敌人发射追踪符。每次命中叠 1 层霜印，最多 3 层。',tags:['追踪叠印','连环引爆'],
    // Pick one visible target by aim angle on launch. Fly straight without a
    // lock or after losing it; never reacquire in flight. lockAngle is a half-angle.
    primary:'homing',primaryParams:{speed:32,range:46,lockRange:30,lockAngle:.17,turnRate:2.8},
    // Straight flight; first visible mob or hostile seeker orb within triggerRadius
    // sets off the blast. Remove only the triggering orb. Contact with cover fizzles.
    alt:{name:'截星',info:'发射拦截弹击落飞弹，同时引爆 46 米内无遮挡的霜印。',
      mode:'flak',ammo:2,period:.7,mult:1.65,speed:36,range:31,triggerRadius:1.15,radius:2.3,maxTargets:2}
  },
  {
    id:7,name:'折镜',type:'跳弹轨道枪',mag:12,period:.4,reload:1.62,dmg:78,crit:1.8,cone:.007,zoom:.64,pellets:1,color:'#df87ff',
    element:'shock',model:2,recoil:.93,
    info:'朝墙面射击，子弹反弹 1 次，伤害提高 18%。',tags:['借墙跳弹','墙面引爆'],
    // Reflect only off vertical block faces, not slopes/decks. One mob hit
    // total; all ray legs share the range budget.
    primary:'ricochet',primaryParams:{range:74,bounces:1,bounceMult:1.18},
    // Aim-cast to the first solid surface (not a mob); blast from its exposed side.
    alt:{name:'壁响',info:'瞄准墙面或地面引爆，伤及 2.8 米内无遮挡的敌人。',
      mode:'surface-burst',ammo:2,period:.65,mult:.9,range:29,radius:2.8,maxTargets:3}
  },
  {
    id:8,name:'炬阵',type:'连发脉冲步枪',mag:9,period:.4,reload:1.68,dmg:34,crit:1.82,cone:.016,zoom:.73,pellets:1,color:'#edcc98',
    element:'ember',model:0,recoil:.84,
    info:'按一次主射连发 3 枪。移动准星可扫射多个敌人。',tags:['三连发','后撤'],
    // Start on the trigger, then sample current aim at each scheduled round.
    // Releasing doesn't cancel the burst; swapping or reloading does.
    primary:'burst',primaryParams:{range:70,rounds:3,interval:.05},
    // Grounded only. Cast once, then step back with map collision and no invulnerability.
    alt:{name:'退焰',info:'站在地面开火并后撤，最多退 2.1 米。',
      mode:'backstep-shot',ammo:1,period:.7,mult:2,range:23,backstep:2.1,stepTime:.15}
  },
  {
    id:9,name:'回霜',type:'回旋月刃',mag:7,period:.8,reload:1.7,dmg:122,crit:1,cone:0,zoom:.8,pellets:1,color:'#8ef0b2',
    element:'frost',model:0,recoil:.91,
    info:'掷出回旋刃，来回扫敌。命中或挡住飞弹可积攒剑意。',tags:['双程格挡','剑雨'],
    // Turn at outbound range or solid contact. Home to the shooter's current
    // firing origin; stop on return obstruction, catch, or launch TTL. No ammo refund.
    primary:'return',primaryParams:{speed:34,range:18,returnSpeed:36,ttl:1.6,catchRadius:.65,returnMult:.8,maxHitsPerLeg:1,maxActive:1,arc:1.55},
    // Three edge charges prioritize blade rain. Otherwise recall an outbound
    // disc of at least minAge. Neither rewinds the disc timer or recovery.
    alt:{name:'折返令',info:'提前收刃。攒满 3 层剑意后，优先用剑雨攻击 22 米内最多 5 名敌人。',
      mode:'recall',ammo:1,period:.55,mult:1,minAge:.15}
  },
  {
    id:10,name:'伏火',type:'感应雷发射器',mag:5,period:.8,reload:1.94,dmg:120,crit:1,cone:0,zoom:.88,pellets:1,color:'#ff658e',
    element:'ember',model:1,recoil:.81,
    info:'向地面布雷，落地 0.35 秒后可感应敌人。最多放 2 枚。',tags:['预布地雷','遥控引爆'],
    // Land on a walkable surface before max flight time/range or fizzle.
    // armTime and ttl start on landing. Armed mines trip on clear close foes.
    primary:'mine',primaryParams:{speed:19,gravity:22,range:18,flightTTL:1.15,armTime:.35,ttl:6,triggerRadius:1.6,radius:3.3,maxTargets:3,maxActive:2},
    // Select one owned, armed mine in sight along the aim ray (aimRadius).
    // Invalid selection costs nothing; use the primary's target cap for this blast.
    alt:{name:'遥燃',info:'瞄准已就绪的地雷引爆，爆炸半径增至 4.25 米，伤害降低 5%。',
      mode:'detonate',ammo:1,period:.5,mult:.95,range:26,aimRadius:.55,radius:4.25}
  },
  {
    id:11,name:'钩弧',type:'聚焦电束',mag:10,period:.6,reload:1.6,dmg:38,crit:1,cone:0,zoom:.82,pellets:1,color:'#aaef5e',
    element:'shock',model:0,recoil:.68,
    info:'持续电击同一敌人可增伤，松手散热。剩 1–2 格时主动换弹可超载，主射增伤 35%，持续 2.4 秒。',tags:['聚焦升温','完美散热'],
    // First pulse on the initial cast; stay held and keep the same target
    // in range and line of sight. Break on release, obstruction, swap or reload.
    primary:'tether',primaryParams:{range:27,pulses:4,interval:.15},
    alt:{name:'破围环',info:'释放冲击波，攻击周围 6.2 米内最多 3 名敌人。',
      mode:'pulse-ring',ammo:2,period:.8,mult:2.6,radius:6.2,maxTargets:3}
  },
  {
    id:12,name:'蜂巢',type:'寄生针匣',mag:24,period:.14,reload:1.52,dmg:27,crit:1.65,cone:.01,zoom:.74,pellets:1,color:'#ffd85a',
    element:'shock',model:0,recoil:.76,
    info:'射中敌人留下寄生针，持续 4 秒。每名敌人最多 6 针。',tags:['寄生','蜂群'],
    primary:'sting',primaryParams:{range:55,duration:4,maxStacks:6,hostCap:3},
    alt:{name:'归巢',info:'瞄准 45 米内的敌人，召回最多 6 针追击准星附近的目标。',mode:'swarm',ammo:2,period:.54,mult:1.35,maxNeedles:6,seekRange:45,targetCap:3}
  },
  {
    id:13,name:'烽灯',type:'浮游烽炮',mag:5,period:1.02,reload:1.84,dmg:42,crit:1,cone:0,zoom:.84,pellets:1,color:'#ff844b',
    element:'ember',model:1,recoil:1.2,
    info:'在前方放置浮炮，自动射击 16 米内的敌人，最多 6 轮。可放 2 座。',tags:['浮炮','遥爆'],
    primary:'sentry',primaryParams:{range:9,duration:3.6,pulseCap:6,hostCap:2},
    alt:{name:'燎原',info:'引爆 48 米内能看见的浮炮，伤及炮旁 5 米内的敌人。',mode:'scuttle',ammo:1,period:.6,mult:2.75,blastRadius:5,reach:48}
  },
  {
    id:14,name:'弦月',type:'霜弦战弓',mag:8,period:.31,reload:1.64,dmg:119,crit:2.1,cone:0,zoom:.6,pellets:1,color:'#90eaff',
    element:'frost',model:2,recoil:1.18,
    info:'按住主射拉弓，蓄满松手最多穿透 3 名敌人，沿途留下冰线冻结敌人。',tags:['蓄力','冰线'],
    primary:'longbow',primaryParams:{range:86,chargeTime:.68,minMult:.46,maxMult:1.88,pierceCap:3},
    alt:{name:'弯月',info:'横向齐射 5 箭，每名敌人只中 1 箭。',mode:'volley',ammo:2,period:.73,mult:.88,range:42,arrows:fanOffsets.length}
  },
  {
    id:15,name:'风墙',type:'裂风扇炮',mag:12,period:.54,reload:1.7,dmg:39,crit:1,cone:.26,zoom:.8,pellets:fanOffsets.length,color:'#5dffd7',
    element:'shock',model:1,recoil:1.04,
    info:'一次射出 5 枚扇形散开的炮弹，开镜可集中火力。',tags:['扇射','拦截'],
    primary:'fan',primaryParams:{range:35},
    alt:{name:'屏风',info:'在前方架盾 3 秒，最多挡住 6 枚飞弹。',mode:'bulwark',ammo:2,period:.55,mult:1,duration:3,hostCap:1,pulseCap:6}
  },
  {
    id:16,name:'蚀刻',type:'烙火刻枪',mag:10,period:.52,reload:1.67,dmg:78,crit:1.9,cone:0,zoom:.57,pellets:1,color:'#ff5986',
    element:'ember',model:2,recoil:1.09,
    info:'射中敌人留下烙印，1.6 秒后爆炸。',tags:['延迟爆炸','连锁'],
    primary:'brand',primaryParams:{range:65,duration:1.6,hostCap:4},
    alt:{name:'燧网',info:'提前引爆可见的烙印，火焰跳向 7 米内的其他敌人。',mode:'kindle',ammo:1,period:.4,mult:.55}
  },
  {
    id:17,name:'双汐',type:'双持潮铳',mag:36,period:.09,reload:1.62,dmg:21,crit:1.6,cone:.018,zoom:.8,pellets:1,color:'#91a6ff',
    element:'frost',model:0,recoil:.64,
    info:'按住主射让双枪交替开火。连中同一敌人可叠加霜潮，最多 6 层。',tags:['双持','冻结'],
    primary:'twin',primaryParams:{range:45,duration:1.15,maxStacks:6,hostCap:1},
    alt:{name:'退潮',info:'冰爆攻击周围 9 米内的敌人。击中带霜潮的目标会消耗层数，对它增伤并延长冻结。',mode:'whiteout',ammo:3,period:.57,mult:2.7,radius:9}
  }
]

// The backup is never in the loot, shop or starting weapon pools.
export const SIDEARM=18
export const arsenal=[...guns,{
  id:SIDEARM,name:'余晖',type:'应急手枪',mag:12,period:.23,reload:1.1,dmg:42,crit:2,cone:.009,zoom:.78,
  pellets:1,color:'#ffce73',element:'ember',model:0,recoil:.68,tags:['精准','无限备弹'],
  info:'按 3 拔枪。备弹无限，打空后仍需换弹。',primary:'hitscan',primaryParams:{range:157},
  alt:{name:'重铅',info:'消耗 3 发打出一颗重弹。',mode:'slug',ammo:3,period:.56,mult:2.6,range:52}
}]
export const expedition=p=>p?.loadout?.[2]===SIDEARM
export const canEquip=(p,i)=>Number.isInteger(i)&&i>=0&&i<3&&p?.loadout?.[i]!==null
export const combatSlot=(p,i)=>canEquip(p,i)&&p?.loadout?.[i]!==SIDEARM
export function cycleSlot(p,i,step=1){
  if(!expedition(p))return (i+step+3)%3
  return i===0?(canEquip(p,1)?1:2):0
}
export function pickupSlot(p,id){
  if(!expedition(p))return p.gun
  const owned=p.loadout.indexOf(id)
  return owned>=0?owned:p.loadout[1]===null?1:p.gun===1?1:0
}
export const RESERVE_MAGS=4
export const stockMax=(p,i)=>!canEquip(p,i)?0:weaponId(p,i)===SIDEARM?-1:RESERVE_MAGS*equippedGun(p,i).mag
export function refillStock(p){
  p.stock=p.loadout.map((_,i)=>stockMax(p,i))
}

// p.gun and explicit slot arguments index the loadout, not the catalog.
export function weaponId(p,slot=p.gun){
  const id=p.loadout?.[slot]
  return Number.isInteger(id)&&id>=0&&id<arsenal.length?id:slot
}

export function equippedGun(p,slot=p.gun){
  return arsenal[weaponId(p,slot)]
}
