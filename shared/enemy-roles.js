// Role keys identify both the kit and its visual accent. Family identifies
// the existing rig and weak point; keep the capsule dimensions in sync.
export const enemyRoles=Object.freeze({
  hound:{name:'猎砂兽',hp:138,speed:7.35,r:.46,h:1.28,family:'hound',color:0xe4ab67,action:'pounce',range:8.1,summary:'扑击起手后横闪。'},
  guard:{name:'刃卫',hp:292,speed:5.1,r:.53,h:2.19,family:'guard',color:0xfa9263,action:'slash',range:7.23,summary:'在拔刀前拉开，或射击面甲打断。'},
  wing:{name:'浮金甲虫',hp:173,speed:4.9,r:.63,h:1.27,family:'wing',color:0xe8c868,action:'shot',range:31,summary:'横移或借掩体躲开散射。'},
  ray:{name:'逐光鳐',hp:214,speed:5.9,r:.69,h:1.22,family:'ray',color:0xef638b,action:'lance',range:47,summary:'等狙线锁定后横移，或射击光瞳。'},
  hawk:{name:'绯翎隼',hp:322,speed:8.7,r:.69,h:1.42,family:'hawk',color:0xf75b45,action:'strafe',range:34,summary:'离开火羽落点，或攻击额晶。'},
  bulwark:{name:'铜垒卫',hp:244,speed:4.35,r:.53,h:2.19,family:'guard',color:0x8fbbe8,action:'slash',range:7.23,summary:'正面挡弹；绕侧、打面甲，或等挥刀后还击。'},
  mender:{name:'织光医虫',hp:151,speed:4.55,r:.63,h:1.27,family:'wing',color:0x4cddb5,action:'shot',range:23,summary:'为附近可见的普通敌人修复生命和护盾；优先打断或隔开。'},
  runner:{name:'燃芯猎兽',hp:133,speed:8.25,r:.46,h:1.28,family:'hound',color:0xffad52,action:'pounce',range:8.2,summary:'跃扑落地后点燃火圈；离开火圈、跳起或躲到掩体后。'},
  weaver:{name:'灼网甲虫',hp:166,speed:4.65,r:.63,h:1.27,family:'wing',color:0x6dacff,action:'storm',range:22,summary:'在锁定位置及其侧面布下火圈；变向，不要沿火圈连线逃跑。'},
  spotter:{name:'引猎斥候',hp:155,speed:5.6,r:.63,h:1.27,family:'wing',color:0xf7e36a,action:'shot',range:26,summary:'标记猎物，引导附近同队敌人集火；断开视线或击倒斥候。'},
  jammer:{name:'缚步鳐',hp:182,speed:5.45,r:.69,h:1.22,family:'ray',color:0xc486ff,action:'lance',range:19,summary:'短狙线命中会暂时封锁技能和冲刺；锁定后侧闪或借掩体。'},
  stalker:{name:'伏影兽',hp:120,speed:7.95,r:.46,h:1.28,family:'hound',color:0x86a58d,action:'pounce',range:6.5,summary:'从侧后接近，起手时显形；转身面对可减轻伤害。'}
})

export const enemyAffixes=Object.freeze({
  plated:{name:'铸甲',description:'部分护盾转为护甲；冰霜与破甲可更快拆除。',color:0xcbb195},
  skirmisher:{name:'游战',description:'遭到持续火力后撤入近处掩体；嘲讽会阻止撤退。',color:0x84ded1},
  volatile:{name:'燃殉',description:'在有视线的近处阵亡时留下短暂引信；先离开火圈。',color:0xff6652}
})
