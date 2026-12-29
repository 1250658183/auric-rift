// Role keys identify both the kit and its visual accent. Family identifies
// the existing rig and weak point; keep the capsule dimensions in sync.
export const enemyRoles=Object.freeze({
  hound:{name:'猎砂兽',hp:138,speed:7.35,r:.46,h:1.28,family:'hound',color:0xe4ab67,action:'pounce',range:8.1,summary:'看到它准备扑击，就向侧面闪避。'},
  guard:{name:'刃卫',hp:292,speed:5.1,r:.53,h:2.19,family:'guard',color:0xfa9263,action:'slash',range:7.23,summary:'趁它还没拔刀，拉开距离或射击面甲打断攻击。'},
  wing:{name:'浮金甲虫',hp:173,speed:4.9,r:.63,h:1.27,family:'wing',color:0xe8c868,action:'shot',range:31,summary:'左右移动或躲到掩体后，避开散射的子弹。'},
  ray:{name:'逐光鳐',hp:214,speed:5.9,r:.69,h:1.22,family:'ray',color:0xff36bd,action:'lance',range:47,summary:'等瞄准线停住再横移，也可以射击光瞳。'},
  hawk:{name:'绯翎隼',hp:322,speed:8.7,r:.69,h:1.42,family:'hawk',color:0xf75b45,action:'strafe',range:34,summary:'避开火羽落点，瞄准它额头的晶石。'},
  bulwark:{name:'铜垒卫',hp:244,speed:4.35,r:.53,h:2.19,family:'guard',color:0xffc958,action:'slash',range:7.23,summary:'正面的护板会减伤。瞄准面甲、绕到侧面，或趁它挥刀时还击。'},
  mender:{name:'织光医虫',hp:151,speed:4.55,r:.63,h:1.27,family:'wing',color:0x26ff94,action:'shot',range:23,summary:'给附近看得见的普通敌人回血、回盾。优先打断它，或用掩体隔开它和伤员。'},
  runner:{name:'燃芯猎兽',hp:133,speed:8.25,r:.46,h:1.28,family:'hound',color:0xff3214,action:'pounce',range:8.2,summary:'扑击落地时会点燃火圈。跑出火圈、跳起或躲到掩体后。'},
  weaver:{name:'灼网甲虫',hp:166,speed:4.65,r:.63,h:1.27,family:'wing',color:0xc46aff,action:'storm',range:22,summary:'它会在你脚下和身旁布下火圈。转向跑出火圈，别顺着一排火圈逃跑。'},
  spotter:{name:'引猎斥候',hp:155,speed:5.6,r:.63,h:1.27,family:'wing',color:0x60ffb5,action:'shot',range:26,summary:'它会标记你，招来附近同伴集中攻击。躲到掩体后或先击倒斥候。'},
  jammer:{name:'缚步鳐',hp:182,speed:5.45,r:.69,h:1.22,family:'ray',color:0xd639ff,action:'lance',range:19,summary:'被射线击中后，暂时无法使用行者技能和冲刺。瞄准线停住后侧闪或躲到掩体后。'},
  banner:{name:'赤帆旗将',hp:226,speed:5.8,r:0.53,h:2.19,family:'guard',color:0xffc155,action:'banner',range:24,summary:'挥旗劈出风刃，召集同伴夹击。趁它挥旗时打断，就能阻止合击。'},
  kestrel:{name:'逐风弩鹞',hp:147,speed:6.1,r:0.63,h:1.27,family:'wing',color:0xffcc66,action:'kestrel',range:31,summary:'三支弩箭呈扇形散开。拉开距离，从箭的间隙穿过，或躲到石柱后。'},
  jackal:{name:'掠沙豺',hp:129,speed:8.4,r:0.46,h:1.28,family:'hound',color:0xff853e,action:'jackal',range:14,summary:'它会沿直线冲过来。往侧面闪，再转身射击它的背部。'},
  angler:{name:'牵潮鮟',hp:186,speed:5.35,r:0.69,h:1.22,family:'ray',color:0x42daba,action:'angler',range:27,summary:'水索会把你拉向它。向侧面闪开水索，优先击倒牵潮鮟，阻止围攻。'},
  crab:{name:'剪浪巨蟹',hp:274,speed:5.23,r:0.53,h:2.19,family:'guard',color:0x28cab1,action:'crab',range:10.5,summary:'两钳先后横剪。看清第二道水纹，向前或向后脱离。'},
  jelly:{name:'涟灯水母',hp:149,speed:5.18,r:0.63,h:1.27,family:'wing',color:0x83ffed,action:'jelly',range:26,summary:'只有发亮的圆环会造成伤害。躲进圆心或退到环外。'},
  bellows:{name:'风箱蛾',hp:158,speed:5.52,r:0.63,h:1.27,family:'wing',color:0xffb256,action:'bellows',range:27,summary:'热浪沿风道点燃炉火，引发连续爆炸。往侧面跑出风道，或先击落它。'},
  kiln:{name:'熔胆炮甲',hp:268,speed:4.86,r:0.53,h:2.19,family:'guard',color:0xef5a22,action:'kiln',range:32,summary:'熔弹炸开后溅出余火。远离圆心，留意第二圈落点。'},
  wheelhound:{name:'滚锋锯轮',hp:143,speed:7.8,r:0.46,h:1.28,family:'hound',color:0xff7239,action:'wheelhound',range:15,summary:'它会直线冲过来，身后留下滚烫的轨迹。向侧面躲开，等地面冷却再折返。'},
  prismid:{name:'分光棱使',hp:198,speed:5.12,r:0.69,h:1.22,family:'ray',color:0xb28cff,action:'prismid',range:37,summary:'与它连线的同伴会射出第二道光束。打断其中任意一只就能阻止折射。'},
  dial:{name:'逆时晷',hp:163,speed:5.18,r:0.63,h:1.27,family:'wing',color:0x82bfff,action:'dial',range:29,summary:'在你的旧位置连续引爆两次。第一次爆炸后别急着回头。'},
  warden:{name:'守星剑侍',hp:258,speed:6.12,r:0.53,h:2.19,family:'guard',color:0xd58bff,action:'warden',range:17,summary:'它会朝你移动的方向挥剑。等剑痕停住，再向反方向闪避。'},
  sapper:{name:'砂潜蝎',hp:180,speed:6.9,r:.46,h:1.28,family:'hound',color:0xffbc35,action:'burrow',range:13,summary:'它沿沙痕钻向你。跑出沙圈，或射击露出沙面的前额打断攻击。'},
  conch:{name:'潮音螺',hp:176,speed:5.8,r:.63,h:1.27,family:'wing',color:0x29e6f5,action:'tide',range:32,summary:'站在罩外攻击它的同伴，伤害会降低。进入罩内再开火，或先击破不受保护的潮音螺。'},
  smith:{name:'炉砧巨械',hp:342,speed:4.85,r:.53,h:2.19,family:'guard',color:0xff6637,action:'anvil',range:12,summary:'落锤后，地火会沿直线接连喷出。往侧面闪，别直直往后退。'},
  oracle:{name:'蚀相星仪',hp:209,speed:5.5,r:.69,h:1.22,family:'ray',color:0xae80ff,action:'omen',range:38,summary:'一次只锁定一人，攻击目标前方的落点。突然折返，或躲到掩体后解除锁定。'},
  stalker:{name:'伏影兽',hp:120,speed:7.95,r:.46,h:1.28,family:'hound',color:0xf4693d,action:'pounce',range:6.5,summary:'它会从侧后方偷袭，扑击前才显形。转身面对它可以减少受到的伤害。'}
})

export const enemyAffixes=Object.freeze({
  plated:{name:'铸甲',description:'部分护盾变为护甲。用寒蚀武器打黄甲，击破得更快。',color:0xcbb195},
  barrier:{name:'回潮',description:'连续 3 秒没受伤就会恢复半条护盾，每只仅一次。持续命中能阻止它回盾。',color:0x48eaff},
  conductor:{name:'引生',description:'定期为附近看得见的同伴回血、回盾。用掩体隔开它们，或先击倒治疗者。',color:0x61ff98},
  cinder:{name:'烬足',description:'它走过的地方会留下脚印，过一会儿就会爆炸。绕开脚印再追。',color:0xff9329},
  skirmisher:{name:'游战',description:'连续中弹后会躲到附近的掩体后。用嘲讽阻止它撤退。',color:0x84ded1},
  mirror:{name:'镜返',description:'连续打中它后，小心它朝你反射的三枚慢速弹。向侧面移动就能躲开。',color:0xcb93ff},
  fury:{name:'血怒',description:'生命降至一半后会加速冲锋，并缩短再次出手的间隔。',color:0xff2857},
  volatile:{name:'燃殉',description:'近距离击杀它时，如果中间没有掩体，它会在原地留下即将爆炸的火圈。立刻跑出去。',color:0xff6652}
})
