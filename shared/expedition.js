import {guardians} from './guardians.js'
import {maps} from './maps.js'
import {boons,dist,EYE,heroes,line,point} from './rules.js'
import {build,draftable} from './buildcraft.js'

export const expeditionTuning={reach:2.6,rise:1.45,cooldown:.42,
  clear:8,fog:4,relayLead:3,fuse:2.4,blast:5.8,blastHeight:2.4,damage:24,
  cacheSite:3,cacheTime:16,cacheRange:28,cacheRise:8,cacheRetry:2}

// The runner and the defeated enemy both have to be inside this cylinder.
// Use the ground under hovering foes, matching the server's kill check.
export function cacheEligible(subject,latch){
  return !!(subject&&latch&&dist(subject,latch)<expeditionTuning.cacheRange&&
    Math.abs((subject.base??subject.y)-latch.y)<=expeditionTuning.cacheRise)
}

export const expeditionMarkers={
  'wind-vane':{kind:'wind',label:'逆羽风标',hint:'先读这面旗，再沿逐风栈桥去山脊找回声风标。',flowZ:1},
  'wind-echo':{kind:'wind',label:'回声风标',hint:'读第二面旗，领取奖励。',flowZ:-1},
  'mist-gauge':{kind:'mist',label:'折潮读数台',hint:'雾散后，同一人依次读取两台。雾挡不住子弹。',radius:8},
  'mist-echo':{kind:'mist',label:'回光读数台',hint:'沿落英溪去下游，起雾前读第二台领奖。',radius:8},
  'forge-vent':{kind:'pulse',label:'炉心回压阀',hint:'开阀者须在 2.4 秒内退到 5.8 米外或躲到柱后。',radius:expeditionTuning.blast},
  'star-latch':{kind:'cache',label:'星砂引信',hint:'接通后留在圈内，亲手击杀圈内敌人。清场后改追星火残影。'},
  'star-echo':{kind:'cache',label:'星火残影',hint:'接通引信的人收回残影后，去开星砂封匣。'},
  'star-cache':{kind:'cache',label:'星砂封匣',hint:'接通引信的人须在倒计时结束前开匣。'}
}

export const expeditionColors={wind:0xf5d07f,mist:0x8bf5d6,pulse:0xff9459,cache:0xb7a5ff}
const relic=boon=>({kind:'relic',amount:1,boon,label:boons[boon].name})
export const expeditionRegions=[
  {key:'rift',title:'逆羽风',speaker:'砂羽 · 测风员',markers:['wind-vane','wind-echo'],reward:relic(3),
    lore:['栈桥双旗风记','谷风下沉，桥风却往山上走。旧路队靠两面方向相反的旗辨清高低。'],
    routes:[['西风账角','集市商人曾把失踪者的名字写在赊账背面，货单比石碑留得更久。'],
      ['断渠水印','水退后露出一排向上的箭头。修渠人早就把断水后的路刻在了石上。']],
    finale:['赤獠的缺齿','风测旧图上那道缺口不是峡谷，而是一颗牙脱落的位置。'],
    start:'过逐风栈桥时看旗，别把桥下的谷风当成归路。',
    reveal:'赤獠在断层尽头。金帆岗露出前额，流沙沟有补给。',
    phases:['赤獠叫来了护卫。横移躲直线，或打护卫弱点断招。','震波接得更紧，留一次跳跃给落地后的那道。'],
    barks:{linked:'第一面旗入册。沿桥去另一面，不必下到河床。',recorded:'两面旗都记下了。栈桥风记归档。'}},
  {key:'lagoon',title:'折潮雾',speaker:'汀白 · 潮位员',markers:['mist-gauge','mist-echo'],reward:relic(5),
    lore:['落英溪双潮谱','水尺没有升降，雾却一进一退。记下两岸回光，才知道不是海在涨潮。'],
    routes:[['白鹭回巢牌','涨水时引路牌浸没，白鹭便从同一条干石线飞回。'],
      ['水院阀签','翡翠水院的旧阀签都写着人名。开哪道闸，便把水送到哪一家。']],
    finale:['镜湖盲点','镜面照出了花庭每一扇门，唯独漏掉守湖者自己的炮口。'],
    start:'落英溪会折潮。等雾开再读数，光线不会改你的弹道。',
    reveal:'蜃后在镜湖另一端。云瀑崖能看炮口，镜湖滩可补给。',
    phases:['留在环心躲过水环，优先击落最近的跟踪弹。','第二颗追魂星会截你的去路。等它定向再折返。'],
    barks:{linked:'回光已同步。趁雾未合，去下游读数台。',failed:'回光丢了。等下一次雾开，可以重新同步。',recorded:'两台读数吻合。落英溪潮谱归档。'}},
  {key:'furnace',title:'炉心回压',speaker:'灰尺 · 炉工',markers:['forge-vent'],reward:{kind:'coin',amount:2,label:'铸币 ×2'},
    lore:['沉炉泄压条','炉工把泄压口朝向铁砧脊的空地。高柱挡回压，人和队列都能原路撤走。'],
    routes:[['旧工坊领料签','上一班没取走铁片，只领了三根离炉用的引路索。'],
      ['熔脉空轨','这道轨原来运的是人。矿车更重，从旁边的老坡下去。']],
    finale:['百炼冷面','面甲从内侧烧蚀。锻炉熄灭之前，王座从未真正冷却。'],
    start:'去铁砧脊留意回压阀。真要接线，先找好挡热的石柱。',
    reveal:'熔锋守着百炼王座。铁砧脊远射，冷灰道补给。',
    phases:['火印落地时起跳。光带亮起就横移，别顺着地裂跑。','火刃从脚下过，跳起来打发亮的面甲。'],
    barks:{armed:'回压将至！退到标圈外，或绕到石柱背后。',failed:'回压阀已碎，铸币没能回收。',recorded:'安全卸压。铸币与旧泄压条都回收了。'}},
  {key:'altar',title:'星砂计时',speaker:'夜筹 · 守时人',markers:['star-latch','star-echo','star-cache'],reward:relic(build.teamwork),
    lore:['长明星砂漏','旧守台人在夜袭时打落一颗星，才能赶在封匣合拢前留下姓名。'],
    routes:[['陨石落点图','星陨祭坛的坑正对长明之巅。旧图把连线画成了撤离方向。'],
      ['无影誓片','月影圣所的长誓被磨去，只剩下四个字：不要独守。']],
    finale:['蚀日后的第一刻','胸核熄灭以后，日晷才第一次投下自己的影子。'],
    start:'长明之巅有星砂引信。交战时取敌人的星火，清场后还能追残影。',
    reveal:'赫曜立在天堑尽头。月冠岭可找胸核，星屑溪有补给。',
    phases:['护卫在瞄你前路。刻线亮起就折返，或打护卫弱点。','镜阵把人分开了。镜心可替同伴打碎，红线锁定后就横移。'],
    barks:{armed:'引信已接通。留在引信周围 '+expeditionTuning.cacheRange+' 米内，亲手打倒圈内一名敌人。',
      relay:'长明之巅已清。去收回星火残影，再开封匣。计时还在走。',
      primed:'星火到手。趁星砂没落完，去封匣旁开锁。',
      failed:'星火散了。主路不受影响。',recorded:'封匣及时打开。星砂漏归档。'}}
]

// Only the final, explicitly activated marker delivers the named gift.
const shortGift={
  'wind-echo':'冲刺冷却缩短，冲刺时补弹',
  'mist-echo':'护盾上限提高，击杀回盾',
  'star-cache':'攻击队友用元素标记的敌人时增伤'
}
export function expeditionPrompt(id,p,compact=false){
  const region=expeditionRegions.find(r=>r.markers.at(-1)===id)
  if(!region){
    const label=expeditionMarkers[id]?.label
    if(id==='wind-vane')return '读取'+label+' · 再找回声风标'
    if(id==='mist-gauge')return '读取'+label+' · 起雾前亲自读完两台'
    if(id==='star-latch')return '接通'+label
    if(id==='star-echo')return '收回'+label
    return label
  }
  const {boon,label}=region.reward
  if(boon===undefined)return '打开'+expeditionMarkers[id].label+'，躲开冲击得'+label
  if(!draftable(p,boon))return label+'已满级 · 改领 5 铸币'
  return '领取'+label+' · '+(compact&&shortGift[id]||boons[boon].info)
}
function entry(region,suffix,[title,text]){
  const id=`${region.key}:${suffix}`
  return [id,{id,title,text}]
}
export const expeditionCollectibles=Object.fromEntries(expeditionRegions.flatMap(r=>[
  entry(r,'lore',r.lore),entry(r,'route:1',r.routes[0]),entry(r,'route:2',r.routes[1]),entry(r,'finale',r.finale)
]))

export const expeditionForks={
  1:{name:'随潮归渡',line:'汀白来信：先找回潮标。让渡船再等一趟，给走散的人留个座。'},
  2:{name:'循火重锻',line:'灰尺来信：先去锻炉。把火分给路标，让后来的人看得见归路。'}
}
export const expeditionEndings={
  tide:{name:'渡灯重燃',text:'第一盏灯浮出水面。汀白没有点名，只把船头转向仍在等候的人。'},
  forge:{name:'山火作路',text:'炉火沿引路索一盏盏传过山脊。灰尺收起最后一块火种，留给下一支队伍。'},
  atlas:{name:'裂境归图',text:'星砂漏补齐了归路的最后一刻。三位行者把风、潮与炉火写进同一张图，放在裂境入口。'}
}
export function expeditionEnding(fork,journal){
  const records=journal.filter(id=>id.endsWith(':lore'))
  return records.includes('altar:lore')&&records.length>=3?'atlas':fork===2?'forge':'tide'
}

// Both the predicted prompt and the authoritative E action use the same ray
// and floor band. A reader on the deck cannot be used from the underpass.
export function nearbyExpedition(map,markers=[],p){
  if(!p?.hp||p.air||p.flight)return
  let nearest=expeditionTuning.reach,which
  for(const m of markers){
    if(m.state!=='ready'||m.by!==undefined&&m.by!==p.id||Math.abs(p.y-m.y)>expeditionTuning.rise)continue
    const d=dist(p,m)
    if(d<nearest&&line(point(p,EYE),point(m,1),map)){which=m;nearest=d}
  }
  return which
}

const allyCacheLines={
  armed:'队友接通了引信。留一个圈内敌人让这名队友击杀。',
  relay:'只有接通引信的队友能收回星火残影。',
  primed:'队友拿到了星火，只有这名队友能开匣。'
}

function voice(s,id,fallback){
  const hero=id&&s?.players?.find(p=>p.id===id)?.hero
  return Number.isInteger(hero)?heroes[hero]?.name||fallback:fallback
}

// No player-supplied names or event text reach the bark/archive. Expedition
// events carry their own zone because a clear can share a transition frame.
export function storyLine(e,s,p){
  const zone=e?.zone??s?.zone,r=Number.isInteger(zone)&&expeditionRegions[zone]
  if(!e||!r)return
  const bark=(key,text,speaker=r.speaker)=>({id:`${s?.run??0}:${zone}:${e.type}:${key}`,speaker,text})
  if(e.type==='expedition'){
    let suffix,text
    if(e.intent==='recorded')suffix='lore'
    else if(e.intent==='route'&&(e.site===1||e.site===2)){
      suffix=`route:${e.site}`;text=`${maps[zone].points[e.site].name}已肃清，沿路找到了一份旧记。`
    }else if(e.intent==='finale'){
      suffix='finale';text=`${guardians[zone].name}已倒下。这里的终章也能写完了。`
    }else if(!Object.hasOwn(r.barks,e.intent))return
    const id=suffix&&`${r.key}:${suffix}`
    if(id&&e.collect!==id)return
    const result={id:e.id,speaker:r.speaker,text:text||r.barks[e.intent]}
    if(zone===3){
      const ally=e.by!==undefined&&e.by!==p?.id
      if(ally&&Object.hasOwn(allyCacheLines,e.intent))result.text=allyCacheLines[e.intent]
      if(e.intent==='failed'&&Number.isFinite(e.retryAt)){
        const why=e.reason==='timeout'?'星砂落尽':e.reason==='offline'?'接线人离队':'接线人倒下'
        result.text=why+'。'+expeditionTuning.cacheRetry+' 秒后，任一队员都能重新接通引信。'
      }
    }
    if(id)result.collectible=expeditionCollectibles[id]
    return result
  }
  if(e.type==='zone'||e.type==='start')return bark('start',r.start)
  if(e.type==='travel'&&e.goals?.[0]===4||e.type==='guardianReveal')return bark('reveal',r.reveal)
  if(e.type==='wave'&&e.site===4)return bark('guardian',guardians[zone].lesson)
  if(e.type==='enrage'&&(e.phase===2||e.phase===3))return bark(e.phase,r.phases[e.phase-2],r.speaker)
  if(e.type==='hunt'){
    const trail=maps[zone].trails.find(t=>t.site===e.site)
    if(trail)return bark(e.site,`${trail.name}猎钟已响。${trail.high?'避开狙线，打鳐的光瞳。':'别深入夹道，先打精英刃卫。'}`)
  }
  if(e.type==='revive'&&(!p||e.id===p.id||e.by===p.id))
    return bark(`${e.id}:${e.by??0}`,e.by?'站稳，我来照看这侧。':'归队了。趁护盾起来，先找掩体。',voice(s,e.by||e.id,r.speaker))
  if(e.type==='hit'&&e.teamBreak)return bark(`${e.mob}:${e.by}`,'合力击晕了首领，快打弱点。',voice(s,e.by,r.speaker))
  if((e.type==='shatter'||e.type==='assist')&&e.by&&e.to!==e.by&&(!p||e.by===p.id||e.to===p.id))
    return bark(`${e.id??e.to}:${e.by}`,e.type==='shatter'?'你的镜心碎了。往没有红线的一侧退。':'这边有我，向掩体靠。',voice(s,e.by,r.speaker))
}
