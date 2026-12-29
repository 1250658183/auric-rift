// Camp descriptions and short combat prompts share stable branch keys.
export const coreForks={
  0:[
    {id:'relay',name:'折电',color:'#43ffcf',short:'交替射击两名近敌',
      tip:'主射在 0.7 秒内连中两人。相距不超过 8 米且无遮挡，电弧回击前者。'},
    {id:'battery',name:'定心',color:'#90caff',short:'第 3 发打弱点回盾',
      tip:'连中同一敌人，主射第 3 发打弱点就放电回 4 点盾。打空或停 1 秒重计。'}
  ],
  1:[
    {id:'broadside',name:'火帘',color:'#ffb353',short:'不开镜横扫一排',
      tip:'不开镜主射，11 粒弹丸横排散开，适合打并排的敌人。开镜恢复圆形散射。'},
    {id:'vortex',name:'聚炉',color:'#ff7469',short:'开镜集火吸引小怪',
      tip:'开镜主射，6 粒以上弹丸打中同一敌人。取消击退，改为吸拢 5 米内的小怪。'}
  ],
  2:[
    {id:'prismshot',name:'折光',color:'#c6a1ff',short:'打弱点折射到邻敌',
      tip:'主射只打中 1 名敌人且击中弱点时，光束折向 6 米内另一名可见敌人。'},
    {id:'backstop',name:'钉壁',color:'#7be9ff',short:'打靠墙敌人多一击',
      tip:'主射只击中 1 名敌人，且穿透后在 4 米内撞墙，冰刺会反弹再打一次。'}
  ]
}
