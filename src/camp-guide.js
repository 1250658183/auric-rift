import {focusStation,nearCamp,stationNames} from '../shared/camp.js'
import {angle,diff,dist} from '../shared/rules.js'

// Bearing is relative to the player's gaze. Projecting a world point onto
// the camera would lose the camp as soon as the player turns their back.
function bearing(p,target){
  if(!target)return
  const turn=Math.round(diff(p.yaw,angle(p,target))*180/Math.PI)
  const d=dist(p,target),rise=target.y-p.y
  const direction=d<=4?Math.abs(rise)>1.6?(rise>0?'上到高处':'下到地面'):'绕过遮挡':
    Math.abs(turn)>157?'向后转':Math.abs(turn)<15?'正前方':turn>0?'向右转':'向左转'
  return {turn,direction,blocked:d<=4,meters:Math.ceil(Math.hypot(d,rise))}
}

export function campGuide(s,p,map,touch=false){
  if(s.phase!=='forge')return
  const claimed=p.choice!=null
  const near=nearCamp(p,p.stations,map)
  const station=near?focusStation(p,p.stations,map):undefined
  const route=near?null:bearing(p,p.stations?.find(q=>q.kind==='blessing')??p.stations?.[0])
  const leave=s.solo?'出发':p.campReady?'取消准备':'准备出发'
  const objective=!claimed?(near?'开启圣匣，领取祝福':'清场完成 · 到营地选祝福'):
    p.campReady?'已准备，等待队友':s.solo?'整备完成后'+(touch?'点「出发」':'按 P 出发'):'全员准备后出发'
  const action=station&&(claimed&&station.kind==='blessing'?'回顾本次选择':stationNames[station.kind])
  const actionHint=station?(touch?'点按':'E · ')+action:
    near?(touch?'点上方入口，或面向摊位互动':'H 圣匣　J 行商　K 工匠　B 背包'):
    claimed||!route||route.blocked?'':Math.abs(route.turn)<15?(touch?'向前推摇杆，走到营地':'按住 W 走向营地'):
    touch?'拖动视角，让箭头朝上':'转动视角，让箭头朝上'
  const hint=claimed&&!touch?(actionHint?actionHint+'　':'')+'P '+leave:actionHint
  return {claimed,near,station,route,objective,hint,
    button:station&&(claimed&&station.kind==='blessing'?'回顾':stationNames[station.kind].slice(0,2))}
}
