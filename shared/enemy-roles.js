// Role keys identify both the kit and its visual accent. Family identifies
// the existing rig and weak point; keep the capsule dimensions in sync.
export const enemyRoles=Object.freeze({
  hound:{name:'猎砂兽',hp:138,speed:7.35,r:.46,h:1.28,family:'hound',color:0xe4ab67,action:'pounce',range:8.1,summary:'扑击起手后横闪。'},
  guard:{name:'刃卫',hp:292,speed:5.1,r:.53,h:2.19,family:'guard',color:0xfa9263,action:'slash',range:7.23,summary:'在拔刀前拉开，或射击面甲打断。'},
  wing:{name:'浮金甲虫',hp:173,speed:4.9,r:.63,h:1.27,family:'wing',color:0xe8c868,action:'shot',range:31,summary:'横移或借掩体躲开散射。'},
  ray:{name:'逐光鳐',hp:214,speed:5.9,r:.69,h:1.22,family:'ray',color:0xff36bd,action:'lance',range:47,summary:'等狙线锁定后横移，或射击光瞳。'},
  hawk:{name:'绯翎隼',hp:322,speed:8.7,r:.69,h:1.42,family:'hawk',color:0xf75b45,action:'strafe',range:34,summary:'离开火羽落点，或攻击额晶。'},
  bulwark:{name:'铜垒卫',hp:244,speed:4.35,r:.53,h:2.19,family:'guard',color:0xffc958,action:'slash',range:7.23,summary:'正面挡弹；绕侧、打面甲，或等挥刀后还击。'},
  mender:{name:'织光医虫',hp:151,speed:4.55,r:.63,h:1.27,family:'wing',color:0x26ff94,action:'shot',range:23,summary:'为附近可见的普通敌人修复生命和护盾；优先打断或隔开。'},
  runner:{name:'燃芯猎兽',hp:133,speed:8.25,r:.46,h:1.28,family:'hound',color:0xff3214,action:'pounce',range:8.2,summary:'跃扑落地后点燃火圈；离开火圈、跳起或躲到掩体后。'},
  weaver:{name:'灼网甲虫',hp:166,speed:4.65,r:.63,h:1.27,family:'wing',color:0xc46aff,action:'storm',range:22,summary:'在锁定位置及其侧面布下火圈；变向，不要沿火圈连线逃跑。'},
  spotter:{name:'引猎斥候',hp:155,speed:5.6,r:.63,h:1.27,family:'wing',color:0x60ffb5,action:'shot',range:26,summary:'标记猎物，引导附近同队敌人集火；断开视线或击倒斥候。'},
  jammer:{name:'缚步鳐',hp:182,speed:5.45,r:.69,h:1.22,family:'ray',color:0xd639ff,action:'lance',range:19,summary:'短狙线命中会暂时封锁技能和冲刺；锁定后侧闪或借掩体。'},
  banner:{name:'赤帆旗将',hp:226,speed:5.8,r:0.53,h:2.19,family:'guard',color:0xffc155,action:'banner',range:24,summary:'挥旗打出风刃，鼓舞同伴夹击。打断旗将能解除合击。'},
  kestrel:{name:'逐风弩鹞',hp:147,speed:6.1,r:0.63,h:1.27,family:'wing',color:0xffcc66,action:'kestrel',range:31,summary:'三道弩矢呈扇形散开。拉远找缝，借石柱挡箭。'},
  jackal:{name:'掠沙豺',hp:129,speed:8.4,r:0.46,h:1.28,family:'hound',color:0xff853e,action:'jackal',range:14,summary:'冲过锁定的直线。侧闪后转身追击它的背面。'},
  angler:{name:'牵潮鮟',hp:186,speed:5.35,r:0.69,h:1.22,family:'ray',color:0x42daba,action:'angler',range:27,summary:'水索把你拉向它。垂直横移，先切断它与潮群的配合。'},
  crab:{name:'剪浪巨蟹',hp:274,speed:5.23,r:0.53,h:2.19,family:'guard',color:0x28cab1,action:'crab',range:10.5,summary:'两钳先后横剪。看清第二道水纹，向前或向后脱离。'},
  jelly:{name:'涟灯水母',hp:149,speed:5.18,r:0.63,h:1.27,family:'wing',color:0x83ffed,action:'jelly',range:26,summary:'环带会刺伤你，站进内圈或完全退到外圈。'},
  bellows:{name:'风箱蛾',hp:158,speed:5.52,r:0.63,h:1.27,family:'wing',color:0xffb256,action:'bellows',range:27,summary:'沿风道喷出热浪，借炉火引发连爆。横穿风道或击落它。'},
  kiln:{name:'熔胆炮甲',hp:268,speed:4.86,r:0.53,h:2.19,family:'guard',color:0xef5a22,action:'kiln',range:32,summary:'熔弹炸开后溅出余火。远离圆心，留意第二圈落点。'},
  wheelhound:{name:'滚锋锯轮',hp:143,speed:7.8,r:0.46,h:1.28,family:'hound',color:0xff7239,action:'wheelhound',range:15,summary:'沿地面直线切过并留下热轨。横移后不要立刻折返。'},
  prismid:{name:'分光棱使',hp:198,speed:5.12,r:0.69,h:1.22,family:'ray',color:0xb28cff,action:'prismid',range:37,summary:'从联结同伴处折射光束。打断任意一端可取消折射。'},
  dial:{name:'逆时晷',hp:163,speed:5.18,r:0.63,h:1.27,family:'wing',color:0x82bfff,action:'dial',range:29,summary:'在你的旧位置连续引爆两次。第一次爆炸后别急着回头。'},
  warden:{name:'守星剑侍',hp:258,speed:6.12,r:0.53,h:2.19,family:'guard',color:0xd58bff,action:'warden',range:17,summary:'预判横移斩出剑气。等剑痕固定后向相反方向闪避。'},
  sapper:{name:'砂潜蝎',hp:180,speed:6.9,r:.46,h:1.28,family:'hound',color:0xffbc35,action:'burrow',range:13,summary:'锁定后沿沙痕破土。离开沙圈，或瞄准露出沙面的前额打断。'},
  conch:{name:'潮音螺',hp:176,speed:5.8,r:.63,h:1.27,family:'wing',color:0x29e6f5,action:'tide',range:32,summary:'潮罩削弱圈外对同伴的攻击。突入圈内，或直接击破不受保护的螺。'},
  smith:{name:'炉砧巨械',hp:342,speed:4.85,r:.53,h:2.19,family:'guard',color:0xff6637,action:'anvil',range:12,summary:'落锤后地火沿一线依次迸发。横移出线，别沿直线后退。'},
  oracle:{name:'蚀相星仪',hp:209,speed:5.5,r:.69,h:1.22,family:'ray',color:0xae80ff,action:'omen',range:38,summary:'预判跑动落点，只点名一人。逆向折返或藏进掩体打断锁定。'},
  stalker:{name:'伏影兽',hp:120,speed:7.95,r:.46,h:1.28,family:'hound',color:0xf4693d,action:'pounce',range:6.5,summary:'从侧后接近，起手时显形；转身面对可减轻伤害。'}
})

export const enemyAffixes=Object.freeze({
  plated:{name:'铸甲',description:'部分护盾转为护甲；冰霜与破甲可更快拆除。',color:0xcbb195},
  barrier:{name:'回潮',description:'脱离火力 3 秒后重铸半面护盾，每只仅一次。',color:0x48eaff},
  conductor:{name:'引生',description:'每隔一段时间修复可见友军；拉开距离切断治疗。',color:0x61ff98},
  cinder:{name:'烬足',description:'移动时留下延时爆裂的脚印；别紧追它走过的路线。',color:0xff9329},
  skirmisher:{name:'游战',description:'遭到持续火力后撤入近处掩体；嘲讽会阻止撤退。',color:0x84ded1},
  mirror:{name:'镜返',description:'受到连续射击后会朝攻击者弹出三枚慢速弹；横移躲避。',color:0xcb93ff},
  fury:{name:'血怒',description:'生命降至一半后会加速冲锋，并缩短再次出手的间隔。',color:0xff2857},
  volatile:{name:'燃殉',description:'在有视线的近处阵亡时留下短暂引信；先离开火圈。',color:0xff6652}
})
