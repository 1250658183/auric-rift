import {attackBudget} from './tempo.js'
import {investigate,assignedMate,firstElite,openingReach,openingLunge} from './coordination.js'
import {orderRelay} from './relay.js'
import {formationAction,formationWind,advanceCharge} from './formations.js'
import {DT,dist,angle,diff,clamp,line,point,aim,beasts,moves,slide,mix} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {traceLance,exposed} from '../shared/lance.js'
import {sun,covered} from '../shared/eclipse.js'
import {wheelField} from '../shared/wheel.js'
import {guardian,torsoHeight,salvo,shock,moveRate} from '../shared/guardians.js'
import {deck,onBridge} from '../shared/terrain.js'
import {contacts} from '../src/beasts/targets.js'
import {waypoint} from './nav.js'
import {aimLeap} from './leap.js'
import {altitude,bank,feather} from './hawk.js'
import {advanceFlap} from '../shared/flightpose.js'
import {storm,fault,pulse,seeker} from './fields.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {regionalWind,regionalMotion,openTide,tideOrder} from './regional.js'
import {courierOrder,breachTime} from './director.js'
import {threatBias,squadOrder,roleBeam,roleAttack,roleWind,eliteStep,pursuitRate} from './squad.js'
export {stepThreats} from './fields.js'

export function change(e,phase,duration){
  e.progress=0;e.phase=phase;e.duration=duration
  if(phase!=='strike'){e.landing=undefined;e.leapRate=undefined}
}
function select(e,room){
  let pick=null,min=1e9
  // After the tutorial, prefer a clear shot to staring at a closer wall.
  // Keep the established pressure/taunt scores and spread free attackers
  // away from players who already have two wind-ups pointed at them.
  const hunt=(room.group>1||room.act)&&!e.bounty&&!e.post&&e.kind!=='titan'&&room.players.length>1
  const ready=hunt&&e.cool<=.3&&!e.pair&&!(e.tauntUntil>room.time)
  const eye=ready&&point(e,torsoHeight(e))
  const mate=hunt&&(e.market||e.district)&&e.cool<=.35&&assignedMate(room,e)
  const relay=mate&&!(e.tauntUntil>room.time)&&room.enemies.find(f=>f.hp&&f.role===mate&&
    f.pair===e.pair&&f.squad===e.squad&&f.phase==='move'&&dist(f,e)<20)
  const crossfire=relay&&line(point(e,torsoHeight(e)),point(relay,torsoHeight(relay)),room.map)
  for(const p of room.players){
    if(!p.hp||!p.online)continue
    const bias=threatBias(room,e,p)
    let cost=dist(e,p)+bias+(p.hide?32:0)+Math.sin(e.seed+p.slot*71)*3.9
    if((e.market||e.district)&&e.aggro===p.id&&e.until>room.time&&!p.hide&&!(e.tauntUntil>room.time)&&
      line(point(e,torsoHeight(e)),point(p,1.13),room.map))cost-=16
    if(crossfire&&!p.hide&&!p.flight&&p.inv<.6&&dist(p,e)<enemyRoles[e.role].range&&
      !room.danger.some(h=>h.to===p.id&&h.life>0)&&line(point(e,torsoHeight(e)),point(p,1.13),room.map)&&
      line(point(relay,torsoHeight(relay)),point(p,1),room.map))cost-=23
    if(ready){
      const opening=firstElite(room,e)
      if(!line(eye,point(p,1.13),room.map))cost+=opening?16:7
      else if(opening&&!p.hide&&!p.flight&&p.inv<.5&&dist(e,p)<=Math.max(openingReach(e),enemyRoles[e.kind].range))cost-=7
      let incoming=0
      for(const f of room.enemies)if(f.hp&&f.victim===p.id&&(f.phase==='wind'||f.phase==='strike'))incoming++
      if(incoming>=2)cost+=9
    }
    if(cost<min){pick=p;min=cost}
  }
  return pick
}
function chooseAttack(e,d,visible,room){
  const form=guardian(e)
  if(!form)return enemyRoles[e.role||e.kind].action
  if(e.aspect===2&&room.bossStage>=2&&!e.ward&&!e.wheelUsed)return 'wheel'
  if(e.aspect===3&&room.bossStage>=2&&!e.ward&&!e.eclipseUsed)return 'eclipse'
  // Queue the regional response behind the current attack. The telegraph
  // and lock timing are identical to an ordinary cast and survive a stun.
  if(e.reprisal){
    const answer=e.reprisal
    e.reprisal=undefined
    return answer==='leap'&&(!visible||d>22)?'seek':answer
  }
  const wanted=form.moves[e.pattern%form.moves.length]
  // The first volley fans out to every living player. Cover on the original
  // target still stops their orb, but cannot skip the volley for everyone.
  if(e.aspect===1&&e.pattern===0&&wanted==='seek')return wanted
  if(!visible&&wanted!=='nova'&&wanted!=='fissure')return 'storm'
  if((wanted==='sweep'&&d>11.2)||(wanted==='slam'&&d>8.8))return e.pattern%2?'fissure':'nova'
  if((wanted==='leap'||wanted==='rush')&&d>22)return 'seek'
  return wanted
}
export function prepare(e,p,action,room,committed=0){
  e.action=action;e.pattern++;e.side*=-1;e.victim=p.id;e.stress=0
  if(e.kind==='titan'){
    e.breakBy=e.breakUntil=0
    e.steadfast=e.pattern===1||!!e.guardNext
    e.guardNext=false
    if(action==='eclipse'){
      e.eclipseUsed=true;e.steadfast=false
      e.vx=e.vz=0;e.pattern--
    }
    if(action==='wheel'){
      e.wheelUsed=true;e.steadfast=true;e.pattern--
      e.vx=e.vz=0
      room.danger.push(wheelField(room,e,moveRate(room.bossStage===3,room.hard)))
    }
  }
  const {wind}=moves[action]
  e.committed=!!committed
  change(e,'wind',wind*(e.elite&&!committed?.91:1))
  if(committed){e.yaw=angle(e,p);e.vx=e.vz=0}
  e.dest=point(p)
  if(action==='strafe'){e.route=null;e.roll=0}
  if(action==='lance'){
    e.beam=null
    track(e,p,room)
  }
  const reach=({pounce:7.68,slash:5.15,leap:moves.leap.range,rush:19.12})[action]||0
  e.lunge=committed||clamp(dist(p,e)-(e.kind==='titan'?2.51:.86),0,reach)
  // A gravity well can shift a body during wind-up. Preserve the original
  // arc too, so displacing an elite can spoil a strike but never extend it.
  e.lockedEnd=committed?{x:e.x+Math.sin(e.yaw)*committed,z:e.z-Math.cos(e.yaw)*committed}:undefined
  formationWind(room,e,p)
  regionalWind(room,e,p)
  roleWind(room,e)
  room.event('wind',{mob:e.id,action,x:e.x,z:e.z,to:p.id})
}
function track(e,p,room){
  if(e.beam?.locked)return
  const target={x:p.x+p.vx*.096,z:p.z+p.vz*.096,y:p.y+1.06}
  e.beam=roleBeam(e,traceLance(room.map,weak(e),target))
  if(e.progress>=moves.lance.lock){
    e.beam.locked=true
    room.event('lock',{by:e.id,pos:e.beam.from,to:p.id})
  }
}
function attack(e,p,room){
  const a=e.action,m=moves[a]
  if(a==='tide'){openTide(room,e);return}
  if(roleAttack(room,e,p))return
  if(a==='strafe'){feather(room,e,p);return}
  if(a==='eclipse'){
    const pos=sun(e)
    const victims=room.alive.filter(q=>!covered(room.map,e,q))
    room.event('sunburst',{pos,beams:victims.map(q=>point(q,1.34))})
    for(const q of victims)room.hurt(q,m.dmg,pos)
    return
  }
  if(a==='lance'){
    if(!e.beam)return
    room.event('lance',{mob:e.id,...e.beam})
    for(const q of room.alive)if(!q.hide&&exposed(q,e.beam))room.hurt(q,m.dmg*(e.elite?1.22:1),e)
    return
  }
  if(a==='shot'){
    const o=weak(e)
    const speed=e.elite?27.5:22.7
    const lead=Math.min(.63,dist(o,p)/speed)*[.89,.62,1][e.contact]
    const y=p.y+1.06-o.y
    const dx=p.x+p.vx*lead-o.x,dz=p.z+p.vz*lead-o.z
    const offset=[0,-.076,.076][e.contact]*e.side
    const dir=aim(Math.atan2(dx,-dz)+offset,Math.atan2(y,Math.hypot(dx,dz)))
    room.projectiles.push({id:room.uid(),x:o.x,y:o.y,z:o.z,vx:dir.x*speed,vy:dir.y*speed,vz:dir.z*speed,ttl:3.4,dmg:m.dmg*(e.elite?1.3:1)})
    return
  }
  if(a==='nova'){pulse(room,e);return}
  if(a==='leap'&&room.bossStage>=2&&(room.hard||room.online.length>=3)){
    room.danger.push({id:room.uid(),type:'echo',x:e.x,y:e.base,z:e.z,r:4,span:.88,life:.88})
  }
  if(a==='storm'||a==='fissure'||a==='seek'){
    for(const q of room.alive){
      if(a==='storm')storm(room,e,q,e.contact)
      else if(a==='fissure')fault(room,e,q,e.contact)
      else seeker(room,e,q,e.contact)
    }
    return
  }
  room.event('swing',{mob:e.id,action:a,x:e.x,y:e.base,z:e.z,yaw:e.yaw})
  if(a==='rush'&&room.bossStage>=2)fault(room,e,p,1)
  for(const q of room.alive){
    if(q.hide||dist(e,q)>m.r||Math.abs(diff(e.yaw,angle(e,q)))>m.arc)continue
    if(q.y-e.base>(e.kind==='titan'?5.2:2.7))continue
    if(e.lockedEnd&&(dist(e.lockedEnd,q)>m.r||Math.abs(diff(e.yaw,angle(e.lockedEnd,q)))>m.arc))continue
    if(e.committed&&(Math.abs(q.y-e.base)>2.7||onBridge(room.map,q.x,q.z,q.y,.37)!==onBridge(room.map,e.x,e.z,e.base)))continue
    if((a==='slam'||a==='pounce')&&q.y-deck(room.map,q.x,q.z,q.y,.37)>1.05)continue
    if(!line(point(e,e.kind==='titan'?2.1:1.03),point(q,1.15),room.map))continue
    room.hurt(q,m.dmg*(e.elite?1.35:1),e)
  }
}
function pursue(e,p,room){
  const kind=e.kind,form=guardian(e),b=form||enemyRoles[e.role||kind],t=room.time,d=dist(e,p)
  const r=b.r
  const boss=!!form,ranged=(form?.kind||kind)==='wing'||kind==='ray'||kind==='hawk'
  const field=!boss&&!e.bounty&&!e.post&&!e.link&&room.site!==4&&(room.group>1||room.act>0)
  const los=!(field&&p.hide)&&line(point(e,torsoHeight(e)),point(p,1.13),room.map)
  const search=field&&investigate(room,e,p,los,r)
  let active=0,anotherHawk=false
  for(const f of room.enemies)if(f.hp&&f.victim===p.id&&(f.phase==='wind'||f.phase==='strike')){
    active++
    if(kind==='hawk'&&f.kind==='hawk')anotherHawk=true
  }
  const order=search?{position:search,canAttack:false}:e.bounty?courierOrder(room,e,p):e.role==='conch'&&los?tideOrder(room,e,p):squadOrder(room,e,p,los)
  const goal=order?.position||p,tactical=goal!==p
  const opening=field&&firstElite(room,e)
  const committed=opening&&los&&d>=b.range&&e.cool<=0&&openingLunge(room,e,p,d,r)
  const close=boss||d<b.range||committed
  const canHit=boss||los&&(!ranged||d>1.4||order?.shield)
  const aligned=Math.abs(diff(e.yaw,angle(e,p)))<(boss?.34:.4)
  if(e.cool<=0&&close&&canHit&&aligned&&active<(boss?10:4)&&!anotherHawk&&!p.hide&&order?.canAttack!==false&&
     (!field||e.squad<0||active<attackBudget(room,e,p))){
    const action=e.role==='conch'&&!order?.shield?'shot':chooseAttack(e,d,los,room)
    prepare(e,p,action,room,committed||0);return
  }
  if(e.pathAt<=t||e.path&&dist(e,e.path)<.52||!!e.order!==tactical||tactical&&dist(e.order,goal)>1){
    e.order=tactical?goal:null
    e.path=waypoint(e,goal,room.map,r)
    e.pathAt=t+.16+room.rand()*.117
  }
  const path=e.path||goal,open=path===goal||dist(path,goal)<.53
  const a=angle(e,path)
  const targetYaw=e.bounty?a:los&&(d<13||ranged||order?.face)||boss&&e.cool<.4?angle(e,p):a
  const turnSpeed=boss?(form.kind==='hound'?6.2:4.3):10
  e.yaw+=clamp(diff(e.yaw,targetYaw),-DT*turnSpeed,DT*turnSpeed)
  const turn=Math.sin(t*(ranged?1.45:1.8)+e.seed)
  let advance=open&&los&&ranged?clamp((d-(boss?16:kind==='ray'?24:kind==='hawk'?19:13))/4,-.96,1):d<2.1&&los?-.26:1
  if(boss&&!ranged&&los&&d<5.1)advance=-.31
  if(boss&&!ranged&&d>12)advance=1.34
  if(tactical)advance=open?clamp((dist(e,goal)-.36)/1.35,0,1):1
  const flank=opening&&d<16?turn*.09:kind==='hound'&&d>10&&d<19?.53*e.side:turn*.29
  const side=!tactical&&open&&los?(ranged?.71*e.side+.26*turn:boss?.27*turn:d<3.7?.54*e.side:flank):0
  const chill=e.status?.element==='frost'&&e.status.until>t
  const s=b.speed*pursuitRate(room,e)*(e.elite?1.16:1)*(1+.074*Math.sin(t*3+e.seed))*(room.hard?1.13:1)*(chill?(boss?.91:.72):1)
  let vx=(Math.sin(a)*advance+Math.cos(a)*side)*s
  let vz=(-Math.cos(a)*advance+Math.sin(a)*side)*s
  for(const f of room.enemies){
    if(!f.hp||e===f||Math.abs(f.y-e.y)>1.52)continue
    const length=dist(e,f),space=r+(guardian(f)||beasts[f.kind]).r+.58
    if(length>=space)continue
    const force=(space-length)*(boss?1.55:4.1)/Math.max(.04,length)
    vx+=(e.x-f.x)*force;vz+=(e.z-f.z)*force
  }
  e.vx=mix(e.vx,vx,.155);e.vz=mix(e.vz,vz,.155)
}
const timings={...contacts,burrow:[],tide:[.1],anvil:[],omen:[],leap:[moves.leap.contact],rush:[.52],nova:[shock.release],storm:[.05,.34,.63,.92],seek:salvo,fissure:[.08,.84]}
export function stepEnemy(e,room){
  const t=room.time,form=guardian(e),b=form||beasts[e.kind],boss=!!form
  const speed=e.phase==='spawn'&&e.duration===breachTime?1:e.leapRate||moveRate(boss&&room.bossStage===3,room.hard)
  e.cool-=DT
  e.progress=Math.min(1,e.progress+DT*speed/e.duration)
  // Final-stage wind-up and portal signals use exact tick deadlines.
  // Floating-point accumulation must not add an extra warning tick.
  if((e.action==='wheel'||e.phase==='spawn')&&e.progress>1-1e-9)e.progress=1
  if(!e.hp)return
  if(e.phase==='spawn'){
    if(e.progress>=1)change(e,'move',1)
    if(e.kind==='hawk')advanceFlap(e,DT)
    return
  }
  eliteStep(room,e)
  if(e.phase==='move'||!e.target)e.target=select(e,room)?.id
  const p=room.players.find(q=>q.id===e.target&&q.online&&q.hp)||select(e,room)
  if(!p)return
  const high=onBridge(room.map,e.x,e.z,e.base,b.r+.58)
  const level=high?room.map.bridge.y:-1
  if(e.phase==='move'){
    if(!orderRelay(room,e))pursue(e,p,room)
  }else{
    e.vx*=.815;e.vz*=.815
    const a=e.action,m=moves[a]
    if(e.phase==='wind'){
      if(a==='leap')aimLeap(e,p,room,speed)
      else if(!e.committed&&!formationAction(a)&&!regionalMotion(room,e,level)&&e.progress<(a==='lance'?m.lock:boss?.54:.65)){
        const lead=a==='pounce'||a==='slash'?.183:a==='rush'?.195:0
        e.dest={x:p.x+p.vx*lead,y:p.y,z:p.z+p.vz*lead}
        const speed=boss?.049:.068
        e.yaw+=clamp(diff(e.yaw,angle(e,e.dest)),-speed,speed)
      }
      if(a==='lance')track(e,p,room)
      if(e.progress>=1){
        change(e,'strike',m.strike);e.contact=0;e.distance=0
        if(a==='wheel'){
          e.steadfast=false
          room.event('wheel',{mob:e.id,pos:point(e,1.28)})
        }
      }
    }else if(e.phase==='strike'){
      if(a==='jackal'||a==='wheelhound')advanceCharge(room,e,level)
      if(a==='strafe')bank(e,p,room.map)
      if(e.lunge){
        const x=Math.min(1,e.progress/(a==='leap'?m.contact:a==='pounce'?.7:.418))
        const next=x*x*(3-2*x)*e.lunge
        const delta=next-e.distance;e.distance=next
        const steps=e.committed?Math.max(1,Math.ceil(delta/.28)):1
        for(let i=0;i<steps;i++)slide(e,room.map,Math.sin(e.yaw)*delta/steps,-Math.cos(e.yaw)*delta/steps,b.r,level)
        e.base=deck(room.map,e.x,e.z,e.base,b.r);e.y=e.base
      }
      const times=a==='wheel'||formationAction(a)?[]:timings[a]
      while(e.contact<times.length&&e.progress>=times[e.contact]){
        attack(e,p,room);e.contact++
      }
      if(e.progress>=1)change(e,'recover',m.recover)
    }else if(e.progress>=1){
      e.cool=(boss?(room.bossStage>=2?.30:.52):e.kind==='wing'?.84:e.kind==='ray'?1.07:e.kind==='hawk'?1.26:.31)+room.rand()*(boss?.24:.31)
      // Remove dead time between consecutive attacks, never shorten the
      // telegraph, recovery animation, or player-earned stagger window.
      if(e.phase==='recover'&&(room.act||room.group>1&&(room.online.length>1||room.hard))&&
         room.players.every(q=>!q.online||q.hp))e.cool*=boss?.50:.57
      if(e.affix==='fury'&&e.hp<=e.max*.5)e.cool*=.45
      change(e,'move',1)
    }
  }
  slide(e,room.map,e.vx*DT,e.vz*DT,b.r,level)
  if(high&&!e.landing&&onBridge(room.map,p.x,p.z,p.y,.37)&&e.phase!=='strike'){
    // Suppress flanking across a drop while chasing a player on the deck.
    const span=room.map.bridge,limit=span.w-.24
    if(Math.abs(e.x-span.x)>limit){
      e.vx=0;e.x=clamp(e.x,span.x-limit,span.x+limit)
    }
  }
  const surface=deck(room.map,e.x,e.z,e.base,b.r)
  if(e.base-surface>.32){
    e.drop=(e.drop||0)+DT*24
    e.base=Math.max(surface,e.base-e.drop*DT)
  }else{e.base=surface;e.drop=0}
  const air=(form?.kind||e.kind)==='wing'
  if(e.kind==='hawk'){
    e.y=altitude(e,room.map,t)
    advanceFlap(e,DT)
  }
  else if(e.kind==='ray'){
    const steady=e.phase==='wind'||e.phase==='strike'
    const up=2.46+.44*Math.sin(t*2.12+e.seed)+.19*Math.cos(t*3.64)
    e.y=e.base+mix(clamp(e.y-e.base,1.85,3.14),steady?2.47:up,steady?.16:.1)
  }else e.y=e.base+(air?(boss?3.25+.81*Math.sin(t*1.63+e.seed):1.64+.37*Math.sin(t*2.25+e.seed)):0)
}
