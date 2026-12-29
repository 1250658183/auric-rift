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
    info:'持续跟枪点弱点，稳压单个目标。',tags:['速射','止冲'],
    primary:'hitscan',primaryParams:{range:157},
    // Stops on first impact. Flinch only interruptible ordinary mobs; don't extend a stun.
    alt:{name:'断流针',info:'耗三发弹射出电针，短暂打断普通敌人的行动。',
      mode:'stagger-bolt',ammo:3,period:.5,mult:2.5,speed:44,range:28,stagger:.2}
  },
  {
    id:1,name:'熔脉',type:'裂焰霰弹',mag:7,period:.645,reload:1.84,dmg:22,crit:1.47,cone:.098,zoom:.85,pellets:11,color:'#ffb353',
    element:'ember',model:1,recoil:1,
    info:'八米内击退轻敌。逐发装填，随时开火打断。',tags:['近距散射','独头弹'],
    // Unengraved baseline: min(1, falloffStart / distance) per pellet.
    primary:'scatter',primaryParams:{range:157,falloffStart:12},
    alt:{name:'凝壳',info:'不散射，改用一枚准直弹打远处单敌。',
      mode:'slug',ammo:1,period:.75,mult:6,range:52}
  },
  {
    id:2,name:'星轨',type:'电磁精确步枪',mag:10,period:.434,reload:1.6,dmg:109,crit:2.3,cone:.005,zoom:.48,pellets:1,color:'#bbadff',
    element:'frost',model:2,recoil:1,
    info:'将前后两敌排成一线，一束贯穿；掩体会截断光束。',tags:['一线贯穿','扇面横切'],
    // penetration counts extra targets after the first, never solid cover.
    primary:'pierce',primaryParams:{range:157,penetration:1,pierceMult:.8},
    // Three rays across the yaw fan, each stops at its first target. Dedupe hits.
    alt:{name:'横切棱',info:'三束短光横向扇开，打并列而非成排的敌人。',
      mode:'sweep',ammo:2,period:.65,mult:.7,range:38,rays:3,halfAngle:.18}
  },
  {
    id:3,name:'凝曜',type:'蓄势轨道枪',mag:6,period:.3,reload:1.86,dmg:116,crit:2.04,cone:.006,zoom:.53,pellets:1,color:'#6cb7ff',
    element:'frost',model:2,recoil:1.08,
    info:'蓄满松手贯穿整列，首个弱点引发冰爆。',tags:['蓄力','标记弱点'],
    // Charge only when ready, lerp damage multiplier with hold time, recover on release.
    primary:'charge',primaryParams:{range:120,chargeTime:.55,minMult:.48,maxMult:1.65},
    // One mark per enemy. The next direct weak-point hit (self or ally) consumes
    // it for a flat bonus after scaling; the marking shot itself can't consume it.
    alt:{name:'刻隙',info:'命中后留下短时印记，自己或队友下次命中弱点时兑现。',
      mode:'weak-mark',ammo:1,period:.55,mult:.5,range:65,markTime:2.4,markBonus:58}
  },
  {
    id:4,name:'鸣栅',type:'电链发射器',mag:14,period:.4,reload:1.62,dmg:74,crit:1.75,cone:.014,zoom:.77,pellets:1,color:'#f5ed65',
    element:'shock',model:0,recoil:.76,
    info:'先点敌群里的领头目标；电弧会逐跳追向邻敌。',tags:['电弧弹链','回路集火'],
    // Each hop takes the nearest visible unhit enemy from the last impact.
    // hopMult compounds once per hop; only the opener can crit.
    primary:'chain',primaryParams:{range:54,hops:2,hopRadius:7.5,hopMult:.55},
    // Use one visible neighbor as a relay. Deal the total to the opener only.
    alt:{name:'闭环',info:'借邻敌闭合回路，把伤害集中在首目标；无邻敌仅普通直击。',
      mode:'feedback',ammo:2,period:.65,mult:2.2,range:48,hopRadius:6,fallbackMult:1}
  },
  {
    id:5,name:'沉烬',type:'引力榴弹器',mag:6,period:.9,reload:1.92,dmg:138,crit:1,cone:0,zoom:.88,pellets:1,color:'#ff6545',
    element:'ember',model:1,recoil:1.12,
    info:'压低炮口落地吸聚再爆炸，或高抛越障空爆。',tags:['越障抛射','封路'],
    // Ignore mobs in flight; rest on first solid contact or airburst at fuse.
    primary:'lob',primaryParams:{speed:25,gravity:22,fuse:.85,radius:3.15,maxTargets:4,pullRadius:5.8,pullTime:.35},
    // Stamp a visible walkable surface. First pulse after one interval; reject while active.
    alt:{name:'余烬封口',info:'瞄地面铺一片余烬，以三次脉冲封住去路。',
      mode:'ember-patch',ammo:2,period:.9,mult:.34,range:25,radius:2.5,pulses:3,interval:.35,maxTargets:3,maxActive:1}
  },
  {
    id:6,name:'寒翎',type:'追魂符印',mag:14,period:.4,reload:1.58,dmg:74,crit:1,cone:0,zoom:.77,pellets:1,color:'#d4f5ff',
    element:'frost',model:0,recoil:.72,
    info:'飞符追敌，命中叠三层霜印。副射引爆视野内的印记。',tags:['追踪叠印','连环引爆'],
    // Pick one visible target by aim angle on launch. Fly straight without a
    // lock or after losing it; never reacquire in flight. lockAngle is a half-angle.
    primary:'homing',primaryParams:{speed:32,range:46,lockRange:30,lockAngle:.17,turnRate:2.8},
    // Straight flight; first visible mob or hostile seeker orb within triggerRadius
    // sets off the blast. Remove only the triggering orb. Contact with cover fizzles.
    alt:{name:'截星',info:'发射近炸拦截弹，同时引爆 46 米内无遮蔽的霜印。',
      mode:'flak',ammo:2,period:.7,mult:1.65,speed:36,range:31,triggerRadius:1.15,radius:2.3,maxTargets:2}
  },
  {
    id:7,name:'折镜',type:'跳弹轨道枪',mag:12,period:.4,reload:1.62,dmg:78,crit:1.8,cone:.007,zoom:.64,pellets:1,color:'#df87ff',
    element:'shock',model:2,recoil:.93,
    info:'借方墙侧面反弹打侧翼；没有折角就直射。',tags:['借墙跳弹','贴壁爆点'],
    // Reflect only off vertical block faces, not slopes/decks. One mob hit
    // total; all ray legs share the range budget.
    primary:'ricochet',primaryParams:{range:74,bounces:1,bounceMult:1.18},
    // Aim-cast to the first solid surface (not a mob); blast from its exposed side.
    alt:{name:'壁响',info:'在准星指向的实体表面引爆，只波及未被遮挡的敌人。',
      mode:'surface-burst',ammo:2,period:.65,mult:.9,range:29,radius:2.8,maxTargets:3}
  },
  {
    id:8,name:'炬阵',type:'连发脉冲步枪',mag:9,period:.4,reload:1.68,dmg:34,crit:1.82,cone:.016,zoom:.73,pellets:1,color:'#edcc98',
    element:'ember',model:0,recoil:.84,
    info:'一组弹分三次出膛，跟住单敌或在连发中横扫。',tags:['时序三连','后撤'],
    // Start on the trigger, then sample current aim at each scheduled round.
    // Releasing doesn't cancel the burst; swapping or reloading does.
    primary:'burst',primaryParams:{range:70,rounds:3,interval:.05},
    // Grounded only. Cast once, then step back with map collision and no invulnerability.
    alt:{name:'退焰',info:'贴地开一枪并短后撤，拉开和近战敌人的距离。',
      mode:'backstep-shot',ammo:1,period:.7,mult:2,range:23,backstep:2.1,stepTime:.15}
  },
  {
    id:9,name:'回霜',type:'回旋月刃',mag:7,period:.8,reload:1.7,dmg:122,crit:1,cone:0,zoom:.8,pellets:1,color:'#8ef0b2',
    element:'frost',model:0,recoil:.91,
    info:'弧刃扫过两翼、斩碎飞弹。命中或格挡积剑意，三层后副射降下剑雨。',tags:['双程格挡','剑雨'],
    // Turn at outbound range or solid contact. Home to the shooter's current
    // firing origin; stop on return obstruction, catch, or launch TTL. No ammo refund.
    primary:'return',primaryParams:{speed:34,range:18,returnSpeed:36,ttl:1.6,catchRadius:.65,returnMult:.8,maxHitsPerLeg:1,maxActive:1,arc:1.55},
    // Three edge charges prioritize blade rain. Otherwise recall an outbound
    // disc of at least minAge. Neither rewinds the disc timer or recovery.
    alt:{name:'折返令',info:'提前收刃，或消耗三层剑意向附近五名敌人齐射。',
      mode:'recall',ammo:1,period:.55,mult:1,minAge:.15}
  },
  {
    id:10,name:'伏火',type:'感应雷发射器',mag:5,period:.8,reload:1.94,dmg:120,crit:1,cone:0,zoom:.88,pellets:1,color:'#ff658e',
    element:'ember',model:1,recoil:.81,
    info:'把雷布在敌人必经处，雷就绪后感应引爆。',tags:['预布地雷','遥控引爆'],
    // Land on a walkable surface before max flight time/range or fizzle.
    // armTime and ttl start on landing. Armed mines trip on clear close foes.
    primary:'mine',primaryParams:{speed:19,gravity:22,range:18,flightTTL:1.15,armTime:.35,ttl:6,triggerRadius:1.6,radius:3.3,maxTargets:3,maxActive:2},
    // Select one owned, armed mine in sight along the aim ray (aimRadius).
    // Invalid selection costs nothing; use the primary's target cap for this blast.
    alt:{name:'遥燃',info:'对准就绪的雷提早引爆，换取更大的爆圈。',
      mode:'detonate',ammo:1,period:.5,mult:.95,range:26,aimRadius:.55,radius:4.25}
  },
  {
    id:11,name:'钩弧',type:'聚焦电束',mag:10,period:.6,reload:1.6,dmg:38,crit:1,cone:0,zoom:.82,pellets:1,color:'#aaef5e',
    element:'shock',model:0,recoil:.68,
    info:'连续锁定升温增伤。松手冷却，剩 1–2 格时主动散热可超载。',tags:['聚焦升温','完美散热'],
    // First pulse on the initial cast; stay held and keep the same target
    // in range and line of sight. Break on release, obstruction, swap or reload.
    primary:'tether',primaryParams:{range:27,pulses:4,interval:.15},
    alt:{name:'破围环',info:'朝四周释放近身冲击；被包围时不用维持锁线。',
      mode:'pulse-ring',ammo:2,period:.8,mult:2.6,radius:6.2,maxTargets:3}
  },
  {
    id:12,name:'蜂巢',type:'寄生针匣',mag:24,period:.14,reload:1.52,dmg:27,crit:1.65,cone:.01,zoom:.74,pellets:1,color:'#ffd85a',
    element:'shock',model:0,recoil:.76,
    info:'命中寄针四秒，每名敌人可寄六针。',tags:['寄生','蜂群'],
    primary:'sting',primaryParams:{range:55,duration:4,maxStacks:6,hostCap:3},
    alt:{name:'归巢',info:'召回至多六针，扑向准星附近的可见敌人。',mode:'swarm',ammo:2,period:.54,mult:1.35,maxNeedles:6,seekRange:45,targetCap:3}
  },
  {
    id:13,name:'烽灯',type:'浮游烽炮',mag:5,period:1.02,reload:1.84,dmg:42,crit:1,cone:0,zoom:.84,pellets:1,color:'#ff844b',
    element:'ember',model:1,recoil:1.2,
    info:'前方放置浮炮，索敌射击六轮。至多两座。',tags:['浮炮','遥爆'],
    primary:'sentry',primaryParams:{range:9,duration:3.6,pulseCap:6,hostCap:2},
    alt:{name:'燎原',info:'引爆视线可及的浮炮，波及周围五米。',mode:'scuttle',ammo:1,period:.6,mult:2.75,blastRadius:5,reach:48}
  },
  {
    id:14,name:'弦月',type:'霜弦战弓',mag:8,period:.31,reload:1.64,dmg:119,crit:2.1,cone:0,zoom:.6,pellets:1,color:'#90eaff',
    element:'frost',model:2,recoil:1.18,
    info:'蓄满松弦贯穿三敌，沿途留下冻结敌人的冰线。',tags:['蓄力','冰线'],
    primary:'longbow',primaryParams:{range:86,chargeTime:.68,minMult:.46,maxMult:1.88,pierceCap:3},
    alt:{name:'弯月',info:'横向齐发五箭，每名敌人只受一击。',mode:'volley',ammo:2,period:.73,mult:.88,range:42,arrows:fanOffsets.length}
  },
  {
    id:15,name:'风墙',type:'裂风扇炮',mag:12,period:.54,reload:1.7,dmg:39,crit:1,cone:.26,zoom:.8,pellets:fanOffsets.length,color:'#5dffd7',
    element:'shock',model:1,recoil:1.04,
    info:'扇形五连弹，开镜收束。',tags:['扇射','拦截'],
    primary:'fan',primaryParams:{range:35},
    alt:{name:'屏风',info:'前方架盾三秒，拦截至多六枚飞弹。',mode:'bulwark',ammo:2,period:.55,mult:1,duration:3,hostCap:1,pulseCap:6}
  },
  {
    id:16,name:'蚀刻',type:'烙火刻枪',mag:10,period:.52,reload:1.67,dmg:78,crit:1.9,cone:0,zoom:.57,pellets:1,color:'#ff5986',
    element:'ember',model:2,recoil:1.09,
    info:'在敌人身上烙印，1.6 秒后引发二次爆炸。',tags:['迟爆','连锁'],
    primary:'brand',primaryParams:{range:65,duration:1.6,hostCap:4},
    alt:{name:'燧网',info:'提前引爆可见烙印，向邻敌传火。',mode:'kindle',ammo:1,period:.4,mult:.55}
  },
  {
    id:17,name:'双汐',type:'双持潮铳',mag:36,period:.09,reload:1.62,dmg:21,crit:1.6,cone:.018,zoom:.8,pellets:1,color:'#91a6ff',
    element:'frost',model:0,recoil:.64,
    info:'左右交替追击同一敌人，积攒至多六层霜潮。',tags:['双持','冻结'],
    primary:'twin',primaryParams:{range:45,duration:1.15,maxStacks:6,hostCap:1},
    alt:{name:'退潮',info:'近身冰爆，消耗霜潮增伤并延长冻结。',mode:'whiteout',ammo:3,period:.57,mult:2.7,radius:9}
  }
]

// p.gun and explicit slot arguments index the loadout, not the catalog.
export function weaponId(p,slot=p.gun){
  const id=p.loadout?.[slot]
  return Number.isInteger(id)&&id>=0&&id<guns.length?id:slot
}

export function equippedGun(p,slot=p.gun){
  return guns[weaponId(p,slot)]
}
