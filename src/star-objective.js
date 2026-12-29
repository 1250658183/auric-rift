import {angle,diff,dist} from '../shared/rules.js'
import {cacheEligible,expeditionMarkers,expeditionTuning as rules,nearbyExpedition} from '../shared/expedition.js'
import {maps} from '../shared/maps.js'

const arrows=['↑','↗','→','↘','↓','↙','←','↖']
function route(p,m,d){
  const turn=Math.round(diff(p.yaw,angle(p,m))*4/Math.PI)
  return arrows[(turn+8)%8]+' '+Math.ceil(d)+'米'
}

// Every step, lock and deadline is read from the current room snapshot.
// A rider joining mid-run sees the same state without replaying barks.
export function starObjective(s,p,{touch=false,ally,loot}={}){
  if(s.zone!==3||s.phase!=='play'||s.wait||!p?.hp)return
  const m=s.expedition?.markers?.find(q=>expeditionMarkers[q.id]?.kind==='cache')
  if(!m||m.until<=s.time+1e-8)return
  const distance=dist(p,m),locked=m.state==='locked',armed=m.state==='armed'
  const latch=m.id==='star-latch',cache=m.id==='star-cache'
  const step=cache?3:armed||!latch?2:1
  const label=expeditionMarkers[m.id].label
  const timer=m.until===undefined?'':(Math.ceil((m.until-s.time-1e-8)*10)/10).toFixed(1)+'秒'
  const teammate=m.by!==undefined&&m.by!==p.id
  const close=distance<rules.reach
  const how=touch?'点按':'E '
  const target=cache?'开匣':latch?'接通':'接回'
  const action=how+target
  const where=route(p,m,distance)
  const guide={label,step,timer,urgent:m.until-s.time<=4,teammate,armed,
    show:!!timer||distance<42||s.travel?.includes(rules.cacheSite)||s.site===rules.cacheSite&&!s.travel?.length}
  if(locked){
    const site=maps[s.zone].points[rules.cacheSite].name
    return {...guide,task:'抵达'+site+'开启',map:'到达据点后解锁',world:'未开战'}
  }
  if(teammate){
    const name=s.players.find(q=>q.id===m.by)?.name
    const who=name?Array.from(name).slice(0,5).join(''):'队友'
    return {...guide,task:who+' 进行中',map:'队友进行中',world:'队友专属'}
  }
  if(armed){
    const prompt=cacheEligible(p,m)?'在引信'+rules.cacheRange+'米内亲手杀敌':'回到引信附近 '+where
    return {...guide,task:prompt,map:'圈内亲手击杀',world:'击杀范围中心'}
  }
  const next=latch?(m.relay?'接回星火':'亲手击杀')+' → 开匣':cache?'领取奖励':'再去开匣'
  const map=latch?rules.cacheTime+'秒 · '+(m.relay?'接回星火':'亲手击杀'):target
  if(!close)return {...guide,task:where+' · '+(latch?map:target),map,world:latch?target:where}
  // Use the same ground, height and sight tests as the server. The rescue
  // and pickup handlers consume this key before exploration does.
  const blocked=ally?'先救援队友':loot?.ready?'移开拾取准星再'+action:p.air||p.flight?'落地后操作':
    Math.abs(p.y-m.y)>rules.rise?'移动到同一层':!nearbyExpedition(maps[s.zone],[m],p)?'绕过遮挡':''
  if(blocked)return {...guide,task:blocked,map:blocked,world:blocked}
  return {...guide,task:action+(latch?' · '+rules.cacheTime+'秒':'')+' · '+next,map,
    button:target,prompt:how+(cache?'开启':target)+label,world:target}
}
