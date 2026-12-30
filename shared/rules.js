import {ground,earthRay,deck} from './terrain.js'
import {build,buildTuning,extraBoons} from './buildcraft.js'
import {equippedGun,weaponId,canEquip,SIDEARM} from './weapons.js'
import {gearCap,gearReload,gearAltAmmo,gearMechanism,resonanceMate,lootTuning} from './loot.js'
import {dashStyle,LEGACY_DASH_SPEED} from './disciplines.js'
export {guns} from './weapons.js'
// Fixed step. A client and the authority use the same ordered commands.
export const HZ=60, DT=1/HZ, EYE=1.59, RADIUS=.37, PROTOCOL=36
// Keep the original six saved bits. Every element has two inscriptions.
// The starter weapons retain their original effects.
export const runes=[
  {name:'迸流',info:'步枪每命中四发，电弧弹射至两名敌人。'},
  {name:'锁喉',info:'连续命中同一敌人，每发增伤 12%，最高 48%。'},
  {name:'裂心',info:'十米内命中引发爆炸，波及周围四米的敌人。'},
  {name:'狭锋',info:'开镜后弹片收束，射程翻倍，增伤 15%。'},
  {name:'追光',info:'命中弱点时向附近另一名敌人折射电磁束。'},
  {name:'蓄星',info:'开镜蓄力，0.8 秒充满，最高增伤 90%。'}
]
export const schools=['电弧','灼焰','寒蚀']
export const school=w=>w.element==='shock'?0:w.element==='ember'?1:2
export const imprints=[
  '每四次有效射击，弹射至多两敌，各 45 伤害。',
  '命中仍有护盾的敌人，直接伤害 +20%。',
  '十米内首击爆炸，波及四米内至多四敌，各 55 伤害。',
  '开镜发射的直接伤害 +15%。',
  '副射首击向附近一敌弹射 65 伤害。',
  '十五米外直接伤害 +22%。'
]
export const engraved=(p,n)=>!!(p.runes&1<<n)
export const heroes=[
  {name:'岚隼',role:'游击',skill:'弧光链',info:'闪电穿过 6 名敌人，瞬间填满当前弹匣。',trait:'命中弱点缩短技能冷却',life:105,shield:55,speed:7.35,cd:10,color:'#61f3e9'},
  {name:'赤垒',role:'先锋',skill:'熔核震荡',info:'击退 11 米内的敌人，为全队恢复 48 点护盾。',trait:'近距离命中伤害提高 25%',life:140,shield:65,speed:6.9,cd:11,color:'#ff9559'},
  {name:'夜翳',role:'刺客',skill:'虚空猎杀',info:'对 4 名敌人各发 2 道追踪刃，刷新冲刺并短暂隐身。',trait:'冲刺后 2 秒内伤害提高 40%',life:90,shield:65,speed:7.75,cd:9,color:'#ccaaff'}
]
export const beasts={
  hound:{name:'猎砂兽',hp:138,speed:7.35,r:.46,h:1.28},
  guard:{name:'刃卫',hp:292,speed:5.1,r:.53,h:2.19},
  wing:{name:'浮金甲虫',hp:173,speed:4.9,r:.63,h:1.27},
  ray:{name:'逐光鳐',hp:214,speed:5.9,r:.69,h:1.22},
  hawk:{name:'绯翎隼',hp:322,speed:8.7,r:.69,h:1.42},
  titan:{name:'赫曜 · 蚀日神像',hp:10500,speed:3.05,r:1.37,h:5.36}
}
export const boons=[
  {name:'雷池',category:'电弧',info:'每命中 5 次，闪电最多再击中 3 名敌人。每级对每个目标造成 65 点基础伤害。',max:2},
  {name:'炽心',category:'燃爆',info:'击杀敌人后引爆，伤及周围 5 米内的敌人。每级造成 66 点基础伤害，爆炸击杀不会再次引爆。',max:2},
  {name:'烈风',category:'速射',info:'每级提高 20% 射速和 25% 换弹速度。',max:3},
  {name:'飞羽',category:'迅捷',info:'每升一级，冲刺冷却比上一级缩短 30%。每次冲刺给当前枪补充 30% 弹匣容量的子弹。',max:2},
  {name:'星火',category:'弱点',info:'每级提高 50% 弱点伤害。每次打中弱点，每级回复 3 点护盾。',max:2},
  {name:'护心镜',category:'屏障',info:'每级增加 42 点基础护盾上限，每次击杀多回 6 点护盾。领取时立即回满护盾，队友转赠时除外。',max:3},
  {name:'日冕',category:'武技',info:'每升一级，F 职业技能的冷却比上一级缩短 28%。施放 F 时无敌 2 秒。',max:2},
  {name:'逆流',category:'供弹',info:'每级增加 40% 弹匣容量。击杀后 2.5 秒内再击杀，立刻补满当前弹匣。',max:2},
  {name:'拔刃',category:'强袭',info:'切枪后第一发伤害翻倍。命中时释放冲击波，对目标周围 4 米内的其他敌人造成 71 点基础伤害。',max:1},
  {name:'共振',category:'合击',info:'队友或你的另一种枪命中敌人后，1.8 秒内再开枪命中同一敌人，每级多造成 50% 伤害。',max:2},
  {name:'破甲',category:'重击',info:'攻击精英或首领时，每级多造成 45% 伤害。打中身体也生效。',max:2},
  {name:'丰饶',category:'再生',info:'每级增加 45 点基础生命上限，每次击杀多回 5 点生命。领取时立即回满生命，队友转赠时除外。',max:2},
  ...extraBoons
].map(b=>({kind:'boon',...b}))
export const moves={
  banner:{name:'猎旗发令',wind:1.12,strike:0.53,recover:1.17,dmg:17},
  kestrel:{name:'弩翼齐射',wind:0.84,strike:0.49,recover:1.03,dmg:15},
  jackal:{name:'掠沙突进',wind:0.72,strike:0.48,recover:0.78,dmg:23},
  angler:{name:'逆流牵引',wind:1.16,strike:0.52,recover:1.14,dmg:12},
  crab:{name:'巨钳剪浪',wind:0.92,strike:0.79,recover:0.91,dmg:22},
  jelly:{name:'空心潮环',wind:0.99,strike:0.56,recover:0.99,dmg:18},
  bellows:{name:'扬焰风道',wind:1.03,strike:0.86,recover:1.1,dmg:16},
  kiln:{name:'熔胆抛射',wind:1.24,strike:0.93,recover:1.08,dmg:27},
  wheelhound:{name:'滚锋碾压',wind:0.93,strike:0.85,recover:1.03,dmg:21},
  prismid:{name:'棱光折返',wind:1.18,strike:0.67,recover:1.25,dmg:24},
  dial:{name:'昨日回响',wind:1.06,strike:1.18,recover:1.08,dmg:18},
  warden:{name:'月痕剑气',wind:0.88,strike:0.64,recover:0.87,dmg:24},
  burrow:{name:'潜沙破土',wind:1.32,strike:.40,recover:.86,dmg:25},
  tide:{name:'潮汐护罩',wind:.89,strike:.64,recover:1,dmg:0},
  anvil:{name:'震砧三连',wind:1.06,strike:.96,recover:.90,dmg:25},
  omen:{name:'蚀相预判',wind:1.12,strike:.38,recover:.74,dmg:33},
  pounce:{name:'跃扑',wind:.46,strike:.39,recover:.46,r:2.45,arc:1.87,dmg:26},
  slash:{name:'拔刀',wind:.59,strike:.49,recover:.63,r:3.73,arc:1.59,dmg:35},
  shot:{name:'散射',wind:.59,strike:.62,recover:.39,dmg:16},
  strafe:{name:'掠火',wind:.92,strike:1.16,recover:.73,dmg:32},
  leap:{name:'裂空扑杀',wind:.85,strike:.82,recover:.84,r:4.6,arc:2.28,dmg:55,lock:.46,contact:.7,range:19.95},
  rush:{name:'熔锋冲斩',wind:.94,strike:.68,recover:.78,r:5.7,arc:1.72,dmg:58},
  nova:{name:'崩日震波',wind:1.09,strike:.91,recover:.68,dmg:48},
  eclipse:{name:'蚀日裁决',wind:4.65,strike:.86,recover:1.18,dmg:88},
  seek:{name:'追魂星',wind:1.04,strike:1.25,recover:.51,dmg:33},
  storm:{name:'天坠',wind:.94,strike:1.64,recover:.69,dmg:44},
  fissure:{name:'裂地光阵',wind:1.06,strike:.96,recover:.63,dmg:53},
  wheel:{name:'焚轮',wind:1.52,strike:4.28,recover:1.04,dmg:55},
  lance:{name:'贯日狙击',wind:1.26,strike:.33,recover:.81,dmg:49,lock:.61},
  slam:{name:'裂地',wind:1.08,strike:.84,recover:1.07,r:8.3,arc:Math.PI,dmg:49},
  sweep:{name:'日轮横扫',wind:.86,strike:.96,recover:.82,r:10.9,arc:1.97,dmg:44},
  rain:{name:'陨星雨',wind:1.05,strike:1.38,recover:.73,dmg:36}
}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const mix=(a,b,t)=>a+(b-a)*t
export const dist=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
export const angle=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
export const diff=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export const cap=gearCap
export const loadTime=(p,empty=!p.ammo?.[p.gun])=>gearReload(p)*(empty?1:.82)*(p.mods[build.shockReload]?buildTuning.shockReloadTime:1)/(1+.25*p.mods[2])*(p.mods[build.recovery]?buildTuning.recoveryLoad:1)
export const shotTime=(p,alt=false)=>(alt?equippedGun(p).alt.period:equippedGun(p).period)/(1+.2*p.mods[2])*(p.mods[build.heavy]?buildTuning.heavyShot:1)
export function cancelTrigger(p){p.charging=false;p.weaponCharge=0;p.weaponHeld=false;p.triggerGap=0;p.beamLink=null}
export const skillCD=p=>heroes[p.hero].cd*.72**p.mods[6]*(p.mods[build.lightframe]?buildTuning.lightframeSkill:1)*(p.mods[build.tempo]?buildTuning.tempoSkill:1)
export const lifeMax=p=>Math.round((heroes[p.hero].life+45*p.mods[11])*(p.mods[build.lightframe]?buildTuning.lightframeLife:1)*(p.mods[build.hawkeye]?buildTuning.hawkeyeLife:1))
export const shieldMax=p=>Math.round((heroes[p.hero].shield+42*p.mods[5])*(p.mods[build.overdrive]?buildTuning.overdriveShield:1)*(p.mods[build.pyre]?buildTuning.pyreShield:1)*(p.mods[build.blood]?buildTuning.bloodShield:1))
export const xyz=(x,y,z)=>({x,y,z})
export const aim=(yaw,pitch=0)=>xyz(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
export const tip=(o,d,r)=>xyz(o.x+d.x*r,o.y+d.y*r,o.z+d.z*r)
export const point=(o,y=0)=>xyz(o.x,o.y+y,o.z)
export const IDLE={f:0,r:0}
// Slab intersection uses metres along a normalized ray, including vertical shots.
export function rayBox(o,d,x1,y1,z1,x2,y2,z2){
  const ix=1/(d.x||1e-10),iy=1/(d.y||1e-10),iz=1/(d.z||1e-10)
  const x=(x1-o.x)*ix,X=(x2-o.x)*ix,y=(y1-o.y)*iy,Y=(y2-o.y)*iy,z=(z1-o.z)*iz,Z=(z2-o.z)*iz
  const a=Math.max(0,Math.min(x,X),Math.min(y,Y),Math.min(z,Z))
  return a<=Math.min(Math.max(x,X),Math.max(y,Y),Math.max(z,Z))?a:Infinity
}
export function wall(o,d,map,r=0,limit=Infinity){
  let t=limit
  const stopX=o.x+d.x*Math.min(t,240),stopZ=o.z+d.z*Math.min(t,240)
  const x1=Math.min(o.x,stopX)-r,x2=Math.max(o.x,stopX)+r
  const z1=Math.min(o.z,stopZ)-r,z2=Math.max(o.z,stopZ)+r
  for(const b of map.blocks){
    if(b.x+b.w<x1||b.x-b.w>x2||b.z+b.d<z1||b.z-b.d>z2)continue
    t=Math.min(t,rayBox(o,d,b.x-b.w-r,-2,b.z-b.d-r,b.x+b.w+r,(b.top??b.h)+r,b.z+b.d+r))
  }
  const b=map.bridge
  if(b&&b.x+b.w>=x1&&b.x-b.w<=x2&&b.hi>=z1&&b.lo<=z2){
    const gap=rayBox(o,d,b.x-b.w-r,b.y-.46-r,b.lo-r,b.x+b.w+r,b.y+r,b.hi+r)
    t=Math.min(t,gap)
  }
  return Math.min(t,earthRay(o,d,map,t))
}
export function line(a,b,map,r=0){
  const l=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
  return l<.001||wall(a,xyz((b.x-a.x)/l,(b.y-a.y)/l,(b.z-a.z)/l),map,r,l)>=l-.01
}
// A spent auto-revive timer never removes a player's right to be rescued.
export function rescueTarget(p,players,map){
  if(!p.hp)return
  let ally,range=3.45
  for(const q of players){
    if(!q.online||q.hp||q.id===p.id||Math.abs(p.y-q.y)>2.8)continue
    const d=dist(p,q)
    if(d<range&&line(point(p,1.4),point(q,.84),map)){ally=q;range=d}
  }
  return ally
}
export function free(x,z,r,map,y=0){
  return Math.abs(x)<map.w-r&&Math.abs(z)<map.d-r&&!map.blocks.some(b=>(b.top??b.h)>y+.001&&Math.abs(b.x-x)<b.w+r&&Math.abs(b.z-z)<b.d+r)
}
// Only the grounded player motor opts into small, supported steps. Other
// callers retain the same ordered axis slide, including enemies and recoil.
function stepTop(p,map,b,x,z,r,foot){
  const top=b.top??b.h,base=b.base??top-b.h
  if(!(b.h>0&&b.h<=.28&&top>foot+.001&&top-foot<=.28+1e-7&&base<=foot+.025))return
  let support=deck(map,p.x,p.z,foot,r-.0001)
  for(const q of map.blocks)if(foot>=(q.top??q.h)-.001&&Math.abs(p.x-q.x)<q.w+r-.0001&&Math.abs(p.z-q.z)<q.d+r-.0001)
    support=Math.max(support,q.top??q.h)
  if(Math.abs(foot-support)>.025)return
  if(map.blocks.some(q=>(q.top??q.h)>top+.001&&Math.abs(x-q.x)<q.w+r&&Math.abs(z-q.z)<q.d+r))return
  const bridge=map.bridge
  if(bridge&&Math.abs(x-bridge.x)<bridge.w+r&&z>bridge.lo-r&&z<bridge.hi+r&&foot<bridge.y-.045
    &&top+EYE+.21>bridge.y-.46)return
  return top
}
export function slide(p,map,dx,dz,r,foot=p.y,step=false){
  let raised
  let x=clamp(p.x+dx,-map.w+r,map.w-r)
  for(const b of map.blocks)if(foot<(b.top??b.h)-.001&&Math.abs(b.x-x)<b.w+r&&Math.abs(b.z-p.z)<b.d+r-.00001){
    const top=step?stepTop(p,map,b,x,p.z,r,foot):undefined
    if(top!==undefined){p.y=foot=raised=top;p.vy=0}
    else x=b.x+(p.x<b.x?-1:1)*(b.w+r)
  }
  p.x=x
  let z=clamp(p.z+dz,-map.d+r,map.d-r)
  for(const b of map.blocks)if(foot<(b.top??b.h)-.001&&Math.abs(b.z-z)<b.d+r&&Math.abs(b.x-x)<b.w+r-.00001){
    const top=step?stepTop(p,map,b,x,z,r,foot):undefined
    if(top!==undefined){p.y=foot=raised=top;p.vy=0}
    else z=b.z+(p.z<b.z?-1:1)*(b.d+r)
  }
  p.z=z
  return raised
}
export function place(p,map,slot=0){
  Object.assign(p,{x:[0,-2.2,2.2,4.4][slot],z:map.d-5,y:0,yaw:0,pitch:0,vx:0,vy:0,vz:0,dash:0,boost:0,dashMode:0,dx:0,dz:0,coyote:.09,buffer:0,air:false,land:0,wallKick:0,
    flight:0,padCD:0,glide:0,
    reload:0,reloadFromEmpty:false,vent:0,venting:false,heatRest:0,edge:0,swap:0,refire:0,skill:0,ads:false,flash:0,inv:1.6,hide:0,over:0,down:0,revive:0,healWait:0,focus:0,charge:0})
  p.y=ground(map,p.x,p.z)
  p.hp=lifeMax(p);p.sh=shieldMax(p)
  p.ammo=[0,1,2].map(j=>cap(p,j));p.ammoRescue=[0,0,0];p.backgroundReload=[0,0,0];p.backgroundSpan=[0,0,0];cancelTrigger(p)
}
export const PAD_RADIUS=1.72
export const PAD_GRACE=.24
export function padAt(p,map,range=PAD_RADIUS){
  if(p.air||p.padCD||!map.pads)return
  for(const pad of map.pads)if(dist(p,pad)<=range&&Math.abs(p.y-ground(map,p.x,p.z))<.25)return pad
}
export function arcPoint(pad,goal,u){
  return xyz(mix(pad.x,goal.x,u),mix(pad.y,goal.y,u)+12*(pad.ticks*DT)**2*u*(1-u),mix(pad.z,goal.z,u))
}
// v_y0 for semi-implicit Euler: y_N - y_0 = N dt v_y0 - g dt² N(N+1)/2.
// During the arc vx/vz hold the launch velocity. Bounded air control and a
// short dodge allow a landing adjustment without clipping the tower roofs.
function launch(p,pad,map){
  const q=map.pads[pad.to-1],t=pad.ticks*DT
  p.flight=pad.to;p.glide=pad.ticks
  p.vy=(q.y-p.y)/t+12*(t+DT)
  p.vx=(q.x-p.x)/t;p.vz=(q.z-p.z)/t
}
// A cosine burst integrates to the old distance over the same whole 60 Hz
// ticks. Steering is relative to the immutable launch heading, never cumulative.
// dashMode is a public 0/1 tag: F/scripted boosts must clear it when replacing dx/dz.
function dashVelocity(p,x,z,dt){
  if(!p.dashMode)return [p.dx*LEGACY_DASH_SPEED,p.dz*LEGACY_DASH_SPEED]
  const style=dashStyle(p),span=Math.ceil(style.seconds/DT)*DT
  const age=clamp(style.seconds-p.boost,0,span),end=Math.min(span,age+dt)
  const curve=1+.45*span/(Math.PI*dt)*(Math.sin(Math.PI*end/span)-Math.sin(Math.PI*age/span))
  const turn=Math.hypot(x,z)>.1?clamp(Math.atan2(p.dx*z-p.dz*x,p.dx*x+p.dz*z)*.22,-.12,.12):0
  const co=Math.cos(turn),si=Math.sin(turn)
  return [(p.dx*co-p.dz*si)*LEGACY_DASH_SPEED*curve,(p.dx*si+p.dz*co)*LEGACY_DASH_SPEED*curve]
}
// Return the closest supporting face, never an invisible map edge, a
// low step, or a diagonal outside the physical masonry. Public, so the
// client hint uses exactly the same eligibility test as the simulation.
export function wallContact(p,map){
  if(!p.hp||!p.air||p.flight||p.wallKick||p.boost||p.coyote||p.vy>5.6||p.vy< -11)return
  if(p.y-deck(map,p.x,p.z,p.y,RADIUS)<.38)return
  const bridge=map.bridge
  // Stay clear of the underpass on the whole ascending part of the arc.
  if(bridge&&p.y<bridge.y&&Math.abs(p.x-bridge.x)<bridge.w+4&&
    p.z>bridge.lo-4&&p.z<bridge.hi+4&&p.y+EYE+1.25>=bridge.y-.46)return
  let closest=.225,face
  for(const b of map.blocks){
    if((b.top??b.h)<p.y+.65||(b.base??0)>p.y+.3||b.type==='palm')continue
    const x=p.x-b.x,z=p.z-b.z
    const dx=Math.abs(x)-b.w,dz=Math.abs(z)-b.d
    if(dx>=RADIUS-.001&&dx-RADIUS<closest&&dz<=0){
      closest=dx-RADIUS;face={x:Math.sign(x),z:0}
    }else if(dz>=RADIUS-.001&&dz-RADIUS<closest&&dx<=0){
      closest=dz-RADIUS;face={x:0,z:Math.sign(z)}
    }
  }
  return face
}

function rebound(p,n,x,z,speed){
  // Steer along the wall with the stick. Releasing it keeps the tangential
  // component of the approach. Project onto a single bounded launch speed.
  const tangent=Math.hypot(x,z)>.12?n.x*z-n.z*x:(n.x*p.vz-n.z*p.vx)/speed
  const arc=clamp(tangent,-1,1)*.97,normal=Math.cos(arc),along=Math.sin(arc)
  const launch=Math.min(12.5,speed*1.68)
  p.vx=(n.x*normal-n.z*along)*launch
  p.vz=(n.z*normal+n.x*along)*launch
  p.vy=6.6;p.buffer=0;p.wallKick=12
}

// Redirect carry rather than deleting it on the first strafe input.
// Blend the turn in at the edges. A binary dot-product test at 90°
// produces very different paths after rounding a snapshot to four decimals.
function airControl(p,x,z,s,dt){
  const resistance=p.wallKick>1?2.5+(12-p.wallKick)*.62:10.6
  const response=1-Math.exp(-dt*resistance)
  const vx=p.vx,vz=p.vz
  p.vx=mix(vx,x*s,response);p.vz=mix(vz,z*s,response)
  if(p.boost||p.ads||p.wallKick>1)return
  const speed=Math.hypot(vx,vz),thrust=Math.hypot(x,z)
  if(speed<=s||thrust<=.55)return
  const dot=vx*x+vz*z
  const steer=clamp((speed-s)*2,0,1)*clamp((thrust-.55)*4,0,1)*clamp(1+dot/(speed*thrust)*4,0,1)
  if(!steer)return
  const turn=clamp(Math.atan2(vx*z-vz*x,dot),-dt*8,dt*8)
  const co=Math.cos(turn),si=Math.sin(turn)
  const ratio=mix(1,s*thrust/speed,response)
  p.vx=mix(p.vx,(vx*co-vz*si)*ratio,steer)
  p.vz=mix(p.vz,(vx*si+vz*co)*ratio,steer)
}

// Integrate local velocity rather than interpolating the player's actual view.
// Action booleans are edges, so replaying unacknowledged inputs is deterministic.
export function motor(p,c,map,dt=DT){
  p.yaw=c.yaw??p.yaw;p.pitch=c.pitch??p.pitch
  p.ads=!!c.ads&&!p.reload&&!p.swap
  p.focus=p.ads&&weaponId(p)===2&&engraved(p,5)?Math.min(1,p.focus+dt/.8):0
  for(const k of ['boost','dash','land','inv','hide','over','flash','skill','healWait','padCD'])
    if(p[k]>0)p[k]=Math.max(0,p[k]-dt)
  p.dashMode=p.boost&&p.dashMode===1?1:0
  const h=heroes[p.hero],len=Math.hypot(c.f,c.r),inv=1/Math.max(1,len)
  const co=Math.cos(p.yaw),si=Math.sin(p.yaw)
  let x=(c.f*si+c.r*co)*inv,z=(-c.f*co+c.r*si)*inv
  if(c.dash&&!p.dash){
    const style=dashStyle(p),speed=style.speed/LEGACY_DASH_SPEED
    p.boost=style.seconds;p.dash=style.cd;p.dashMode=p.flight?0:1
    p.dx=(len>.1?x/Math.min(len,1):si)*speed;p.dz=(len>.1?z/Math.min(len,1):-co)*speed
    p.inv=Math.max(p.inv,style.immune);p.over=2
    if(p.mods[3])p.ammo[p.gun]=Math.min(cap(p),p.ammo[p.gun]+Math.ceil(cap(p)*.3))
    if(p.mods[build.momentum])p.ammo[p.gun]=Math.min(cap(p),p.ammo[p.gun]+Math.ceil(cap(p)*buildTuning.momentumAmmo))
  }
  let carried=false
  // Integer remaining ticks survive snapshot rounding. 1 means spent
  // until the next landing. Only a fresh jump edge can spend the kick.
  p.wallKick=p.air&&p.wallKick?Math.max(1,p.wallKick-1):0
  p.buffer=p.flight?0:c.jump?.115:Math.max(0,p.buffer-dt)
  p.coyote=p.air?Math.max(0,p.coyote-dt):.095
  if(p.buffer&&p.coyote){
    // A replay must honour the kind of jump actually pressed. Allow one to
    // two walking ticks of positional disagreement only on a matching pad.
    // Every check of layer, distance, air state and cooldown stays local.
    const pad=c.jump&&padAt(p,map,PAD_RADIUS+(c.pad?PAD_GRACE:0))
    if(pad&&(c.pad===undefined||c.pad===pad.site))launch(p,pad,map)
    else{
      p.vy=8.95
      if(p.boost&&p.dashMode){
        // One takeoff converts the remaining dash into capped, decaying air
        // momentum. Consume the boost, not immunity or cooldown; no air refresh.
        const [vx,vz]=dashVelocity(p,x,z,dt),speed=Math.hypot(vx,vz)
        const keep=Math.min(.65,Math.min(12.5,h.speed*1.65)/Math.max(.001,speed))
        p.vx=vx*keep;p.vz=vz*keep;p.boost=p.dashMode=0;carried=true
      }
    }
    p.air=true;p.coyote=p.buffer=0
  }else if(c.jump){
    const normal=wallContact(p,map)
    if(normal){rebound(p,normal,x,z,h.speed);carried=true}
  }
  const s=h.speed*(p.ads?.72:1)
  let vx,vz
  if(p.flight){
    p.dashMode=0
    const q=map.pads[p.flight-1],t=p.glide*DT
    // The lateral restoring force grows as the rider descends. A sloped
    // landing can take one extra simulation step to touch the ground.
    const k=1.55+1.6*(1-p.glide/q.ticks)**3
    vx=(p.glide?p.vx:0)+(q.x-p.x-p.vx*t)*k+(p.boost?p.dx*5.3:x*1.67)
    vz=(p.glide?p.vz:0)+(q.z-p.z-p.vz*t)*k+(p.boost?p.dz*5.3:z*1.67)
    p.glide=Math.max(0,p.glide-1)
  }else{
    if(!carried){
      if(p.air)airControl(p,x,z,s,dt)
      else{
        // Packet loss also feeds IDLE to the authority. Only a real
        // release or opposite command should engage hard braking.
        const brake=len?clamp(-(p.vx*x+p.vz*z)/s*2,0,1):1
        const rate=c===IDLE?38:mix(32,58,brake)
        const response=1-Math.exp(-dt*rate)
        p.vx=mix(p.vx,x*s,response);p.vz=mix(p.vz,z*s,response)
        if(c!==IDLE&&!len&&Math.abs(p.vx)+Math.abs(p.vz)<.07)p.vx=p.vz=0
      }
    }
    if(p.boost)[vx,vz]=dashVelocity(p,x,z,dt)
    else{vx=p.vx;vz=p.vz}
  }
  const prevY=p.y,step=!p.air&&!p.flight&&p.vy<=0
  p.vy-=(p.flight||p.vy>=0?24:32.4)*dt;p.y+=p.vy*dt
  const raised=slide(p,map,vx*dt,vz*dt,RADIUS,Math.max(prevY,p.y),step),level=raised??prevY
  let floor=deck(map,p.x,p.z,level,RADIUS-.0001)
  for(const b of map.blocks)if(Math.abs(p.x-b.x)<b.w+RADIUS-.0001&&Math.abs(p.z-b.z)<b.d+RADIUS-.0001&&level>=(b.top??b.h)-.001)floor=Math.max(floor,b.top??b.h)
  p.air=p.y>floor+(p.flight?.001:p.air?0:.34)
  if(!p.air){
    if(p.flight){
      p.flight=0;p.glide=0;p.padCD=.6;p.boost=p.dashMode=0;p.vx=x*s;p.vz=z*s
    }
    if(p.vy< -4)p.land=.22
    p.vy=0;p.y=floor;p.wallKick=0
  }
}
export const FIRE=1,RELOAD=2,SWAP=4,ALT=8,RELOADED=16
// Each shell seats independently. Only the final one completes the magazine
// for reload relics. A supply-linked swap transfers the full outstanding time.
const available=(p,i)=>!p.stock||weaponId(p,i)===SIDEARM?Infinity:Math.max(0,p.stock[i])
function loadRounds(p,i,count=Infinity){
  const rounds=Math.min(count,Math.max(0,cap(p,i)-p.ammo[i]),available(p,i))
  p.ammo[i]+=rounds
  if(p.stock&&weaponId(p,i)!==SIDEARM)p.stock[i]-=rounds
}
const shellSpan=p=>loadTime(p,false)*1.2/equippedGun(p).mag
export function cycle(p,c,dt=DT,accept=()=>true){
  let flags=0
  p.ammoRescue??=[0,0,0];p.backgroundReload??=[0,0,0];p.backgroundSpan??=[0,0,0]
  if(p.reload&&p.ammo[p.gun]>=cap(p))p.reload=p.reloadSpan=0
  for(let slot=0;slot<3;slot++){
    p.ammoRescue[slot]=Math.max(0,p.ammoRescue[slot]-dt)
    if(p.backgroundReload[slot]&&p.ammo[slot]>=cap(p,slot)){
      p.backgroundReload[slot]=p.backgroundSpan[slot]=0
      if(slot===p.gun)p.reload=p.reloadSpan=0
    }
    if(resonanceMate(p,'reload',slot)<0){p.backgroundReload[slot]=p.backgroundSpan[slot]=0;continue}
    if(!p.backgroundReload[slot])continue
    p.backgroundReload[slot]=Math.max(0,p.backgroundReload[slot]-dt)
    if(!p.backgroundReload[slot]){
      loadRounds(p,slot);p.backgroundSpan[slot]=0;flags|=RELOADED
      if(slot===p.gun)p.reload=p.reloadSpan=0
    }
  }
  p.refire=Math.max(-dt+.000001,p.refire-dt)
  p.swap=Math.max(0,p.swap-dt)
  if(canEquip(p,c.gun)&&c.gun!==p.gun&&!p.swap){
    const from=p.gun
    // Holstering either linked gun starts its own timer, even on a cyclic
    // touch swap through the third slot. The destination earns no reload.
    if(resonanceMate(p,'reload',from)>=0&&available(p,from)>0&&p.ammo[from]<cap(p,from)&&!p.backgroundReload[from]){
      const remaining=equippedGun(p).primary==='scatter'?shellSpan(p)*(cap(p,from)-p.ammo[from]-1):0
      const span=p.reload?p.reload+remaining:loadTime(p)
      p.backgroundReload[from]=span;p.backgroundSpan[from]=p.reload?p.reloadSpan+remaining:span
    }
    p.swap=.225;p.reload=p.reloadSpan=0;p.gun=c.gun;p.refire=Math.max(.176,p.refire)
    p.focus=0;p.ads=false;cancelTrigger(p)
    flags|=SWAP
  }
  const g=equippedGun(p),scatter=g.primary==='scatter',beam=g.primary==='tether'
  if(!p.reload||p.swap)p.reloadFromEmpty=false
  if(!p.reload||p.swap||!beam)p.venting=false
  if(!beam||p.swap)p.vent=p.heatRest=0
  else if(p.vent)p.vent=Math.max(0,p.vent-dt)
  if(g.primary!=='return'||p.swap)p.edge=0
  if(p.backgroundReload[p.gun]){
    p.reload=p.backgroundReload[p.gun];p.reloadSpan=p.backgroundSpan[p.gun]
  }else if(p.reload){
    p.reload=Math.max(0,p.reload-dt)
    if(!p.reload){
      loadRounds(p,p.gun,scatter?1:Infinity)
      if(scatter&&available(p,p.gun)>0&&p.ammo[p.gun]<cap(p)){
        p.reloadSpan=p.reload=shellSpan(p);flags|=RELOAD
      }else{
        if(beam&&p.venting)p.vent=2.4
        p.venting=p.reloadFromEmpty=false
        p.reloadSpan=0;flags|=RELOADED
      }
    }
    if(scatter&&p.ammo[p.gun]&&p.refire<=.00006&&(c.fire||c.alt&&gearAltAmmo(p)<=p.ammo[p.gun])){
      p.reload=p.reloadSpan=0;p.reloadFromEmpty=false;flags&=~RELOAD
    }
  }
  if(flags&RELOADED&&p.mods[build.recovery])p.sh=Math.min(shieldMax(p),p.sh+buildTuning.recoveryShield)
  if(p.reload||p.swap)return flags
  if(beam){
    // Store charge left in ammo so supply and exhaustion effects keep working.
    if(c.fire||c.alt||c.reload||p.refire>0||!p.ammo[p.gun]||p.ammo[p.gun]>=cap(p))p.heatRest=0
    else if((p.heatRest=(p.heatRest||0)+dt)>=.42){
      loadRounds(p,p.gun,1);p.heatRest-=.42
    }
  }
  const ammo=p.ammo[p.gun],charged=g.primary==='charge'||g.primary==='longbow'
  if((c.reload||ammo===0&&p.refire<=.06)&&ammo<cap(p)&&available(p,p.gun)>0){
    p.reloadFromEmpty=ammo===0
    p.venting=beam&&!!c.reload&&ammo>0&&ammo<=2
    p.reloadSpan=p.reload=scatter?shellSpan(p):loadTime(p)*(p.venting?.6:1)
    p.ads=false;cancelTrigger(p)
    return flags|RELOAD
  }
  // Silence may be a dropped frame, never a release-to-fire edge.
  if(c===IDLE){
    p.triggerGap=(p.triggerGap||0)+dt
    if(p.triggerGap>.17)cancelTrigger(p)
  }else{
    p.triggerGap=0;p.weaponHeld=!!c.fire&&!c.release
    if(!c.fire&&!c.release)cancelTrigger(p)
  }
  const ready=p.refire<=.00006
  if(charged&&c.fire&&ready&&ammo){
    p.charging=true
    p.weaponCharge=Math.min(1,(p.weaponCharge||0)+dt/g.primaryParams.chargeTime)
  }
  const cost=gearAltAmmo(p)
  const alt=!!c.alt&&(ready||g.alt.mode==='recall')&&ammo>=cost
  const fire=ready&&ammo&&(charged?c.release&&p.charging:c.fire)
  if(!alt&&!fire)return flags
  // Authority commits before applying impacts, which may refill the magazine.
  const commit=()=>{
    if(flags&FIRE)return
    p.charge=charged&&!alt?p.weaponCharge:p.focus||0;p.focus=0
    p.charging=false;p.weaponCharge=0
    p.ammo[p.gun]-=alt?cost:1;p.flash=.09;p.shots++;p.lastAlt=alt
    if(p.ammo[p.gun]===0&&gearMechanism(p)===10&&!p.ammoRescue[p.gun]){
      p.ammo[p.gun]=Math.ceil(cap(p)*lootTuning.reloadFraction)
      p.ammoRescue[p.gun]=lootTuning.continuationCooldown
    }
    p.refire=alt?Math.max(p.refire,shotTime(p,true)):shotTime(p)+(c.held?Math.max(-dt*.93,p.refire):0)
    flags|=FIRE|(alt?ALT:0)
  }
  if(accept(g,alt,commit))commit()
  else if(c.release)cancelTrigger(p)
  return flags
}
