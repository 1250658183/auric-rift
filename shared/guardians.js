// Each regional guardian has its own rig, scale, movement, field attacks,
// and stagger windows. Shape data is used for both rendering and hits.
export const guardians=[
  {name:'逐日之牙 · 赤獠',kind:'hound',size:3.18,r:1.5,h:4.07,hp:5100,speed:7.5,color:0xffab35,spot:'前额',
    moves:['nova','leap','seek','leap','storm'],lesson:'跳过震波，扑击锁定后变向，打前额'},
  {name:'沧澜之眼 · 蜃后',kind:'wing',size:3.32,r:1.95,h:4.22,hp:6750,speed:5.1,color:0x52f7ef,spot:'炮口',
    moves:['seek','storm','fissure','seek','nova'],lesson:'优先击落金弹，横移避开水柱'},
  {name:'百炼之王 · 熔锋',kind:'guard',size:2.73,r:1.49,h:5.98,hp:7800,speed:5.3,color:0xff5e36,spot:'面甲',
    moves:['fissure','rush','nova','seek','rush'],lesson:'避开光带，跳过旋转火刃，打面甲破招'},
  {name:'赫曜 · 蚀日神像',kind:'titan',size:1,r:1.52,h:5.36,hp:13900,speed:4.4,color:0xd1a1ff,spot:'胸核',
    moves:['storm','nova','seek','sweep','fissure','slam'],lesson:'跳过震波，击落追踪弹，命中胸核破招'}
]
export const guardian=e=>e.kind==='titan'?guardians[e.aspect??3]:null
export function shape(e){return guardian(e)?.kind||e.kind}
export function scale(e){return guardian(e)?.size||1}
export function torsoHeight(e){return (guardian(e)?.h||({hound:1.28,wing:1.27,ray:1.22,hawk:1.42,guard:2.19})[e.kind])*.61}
export function rigPose(e){
  const k=guardian(e)
  if(!k)return e
  const body=k.kind
  const action=body==='titan'?['slam','sweep','eclipse'].includes(e.action)?e.action:'rain':
    body==='hound'?e.action==='leap'?'pounce':'howl':body==='wing'?'shot':e.action==='rush'?'slash':e.action==='wheel'?'wheel':'invoke'
  return {...e,action}
}
export const salvo=[.1,.48,.86]
// The attack cue and the authoritative expanding front share these dimensions.
export const shock={release:.49,radius:.2,edge:.68,clear:.86}
export const shockSpeed=stage=>stage>1?19:15.2
export const moveRate=(enraged,hard)=>(enraged?1.14:1)*(hard?1.08:1)
export function socket(e,core,n){
  const side=(n===0?-1:n===1?1:0)*(e.aspect===1?2.85:2.16)
  const height=n===2?1.83:.37
  return {x:core.x+Math.cos(e.yaw)*side+.56*Math.sin(e.yaw),y:core.y+height,z:core.z+Math.sin(e.yaw)*side-.56*Math.cos(e.yaw)}
}
export const callouts={
  wheel:'跳过火刃，旋转时打面甲',
  eclipse:'射击胸核打断或躲到石柱后',
  nova:'跳过震波或迎面冲刺',seek:'击落追踪弹或借掩体躲避',fissure:'移出光带',
  leap:'等落点锁定后变向',rush:'侧闪冲斩',storm:'横移避开落点',rain:'离开火圈',sweep:'冲刺离开扇面',slam:'跳过震荡波'
}
