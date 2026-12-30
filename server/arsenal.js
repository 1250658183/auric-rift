import {SIDEARM} from '../shared/weapons.js'
import {interruptRelay} from './relay.js'
import {maintainingAttack} from './formations.js'
import {aim,point,tip,EYE,guns,cap,engraved,school,shieldMax,lifeMax,line,skillCD,angle} from '../shared/rules.js'
import {weak,cast} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {channeling,eclipseLimit} from '../shared/eclipse.js'
import {forging,wheelLimit} from '../shared/wheel.js'
import {change} from './ai.js'
import {bellHit,nearbyBell} from '../shared/bells.js'
import {ring} from './hunt.js'
import {engage} from './outpost.js'
import {firstLens} from '../shared/prism.js'
import {firstShotRange} from '../shared/pass.js'
import {chip} from './prism.js'
import {reply} from './fields.js'
import {awakening} from './awakening.js'
import {onDirect,spreadFire} from './confluence.js'
import {favors} from '../shared/favors.js'
import {build,buildTuning as tuning} from '../shared/buildcraft.js'
import {equippedGun} from '../shared/weapons.js'
import {gearDamage,gearMechanism,resonanceElement,lootTuning} from '../shared/loot.js'
import {weaponAction,impulse} from './weapon-actions.js'
import {near} from './weapon-geometry.js'
import {coreBranch,curtainAim,planCore,resolveCore} from './core-forks.js'
import {chargeUltimate} from './disciplines.js'
import {roleDefense,noteThreat,eliteDeath} from './squad.js'
const center=e=>point(e,torsoHeight(e))
// Ranged perks and explosions have a finite vertical reach, including when
// the shooter is riding twenty metres above the target.
const range=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const reach=(a,b)=>range(center(a),center(b))
export const restore=(p,h,s)=>{if(p.hp){p.hp=Math.min(lifeMax(p),p.hp+h);p.sh=Math.min(shieldMax(p),p.sh+s)}}
const affinity={shock:[1.55,.9,.97],ember:[.82,.9,1.16],frost:[.96,1.52,.96]}
const reactions={'ember:shock':'overload','ember:frost':'flashover','frost:shock':'shatter'}
const response={overload:[1.22,2.1,1],flashover:[1.24,1,1],shatter:[1.19,1,2]}
const neutral=[1,1,1]

function splitDamage(e,raw,element,reaction,breaker,piercing=false){
  const [s,a,h]=affinity[element]||neutral
  const [,toShield,toArmor]=response[reaction]||neutral
  let remaining=raw,shield=0,armor=0,diverted=0
  const layer=e.sh?'shield':e.ar?'armor':'flesh'
  if(e.sh&&remaining>0){
    const force=Math.max(1,Math.round(remaining*s*toShield*breaker)),bound=Math.min(e.sh,force)
    // Spend the original shield-bound budget once. The diverted points bypass
    // armor, but neither affinity nor shield overflow can duplicate them.
    diverted=piercing?Math.floor(bound*.2):0
    shield=bound-diverted;e.sh-=shield
    remaining*=1-bound/force
  }
  if(e.ar&&remaining>0){
    const force=Math.max(1,Math.round(remaining*a*toArmor*breaker))
    armor=Math.min(e.ar,force);e.ar-=armor
    remaining*=1-armor/force
  }
  const flesh=Math.min(e.hp,diverted+Math.round(remaining*h))
  return {layer,shield,armor,flesh,broken:!!(shield&&!e.sh||armor&&!e.ar)}
}

export function ailment(room,e){
  const status=e.status
  if(!status||!e.hp||e.post)return
  if(status.until<=room.time){e.status=null;return}
  if(status.element!=='ember'||status.next>room.time)return
  status.next+=.6
  const p=room.players.find(q=>q.id===status.by)
  if(p)harm(room,p,e,8,false,'burn')
}

// At most twelve live pair cooldowns (three pairs per four-player party).
// Saturation declines a new borrow rather than evicting a live cooldown.
function borrowMark(room,p,e,element,hit,active){
  if(!element||!hit.resonance||!hit.resonancePair)return active
  const cds=(e.resonanceCD||[]).filter(c=>c.until>room.time)
  e.resonanceCD=cds
  if(e.reactionAt>room.time||cds.some(c=>c.pair===hit.resonancePair)||cds.length>=12)return active
  cds.push({pair:hit.resonancePair,until:room.time+1.2})
  // A real foreign mark takes precedence. Only replace our own element or an
  // empty mark; the borrowed mate is consumed by the ordinary reaction seam.
  return active&&active.element!==element?active:{element:hit.resonance,by:p.id,until:room.time+1.2}
}

// Only direct, credited weapon hits enter this ledger. Cooldowns follow the
// seat through reconnects; one activation can pay at most one discrete reward,
// even if a mine, returning blade or sentry outlives the cooldown.
const favorLedger=new WeakMap()
function favorState(room,p,hit){
  if(!Number.isInteger(p.favor)||!favors[p.favor]||!p.online||!(p.hp>0)||hit.activation?.favorPaid)return
  let v=favorLedger.get(p)
  if(!v||v.run!==room.run||v.id!==p.favor){
    v={run:room.run,id:p.favor,next:0,notice:0}
    favorLedger.set(p,v)
  }
  return v
}
function originalGun(p,hit){
  const slot=hit.slot??p.gun
  return (hit.kit===undefined||hit.kit===p.kit)&&(hit.weapon===undefined||hit.weapon===p.loadout[slot])
}
function favorPower(room,p,e,hit,v){
  if(v.id===3)return range(hit.origin||p,e)>=15?1.12:1
  if(v.id!==4||v.next>room.time||!originalGun(p,hit)||(hit.slot??p.gun)!==p.gun)return 1
  // Only the first contact of a newly fired weapon counts. A delayed pellet
  // cannot manufacture a swap by landing after a more recent shot.
  if(hit.activation&&hit.activation.serial<=v.serial)return 1
  return v.kit===p.kit&&v.slot!==p.gun&&v.until>=room.time?1.3:1
}
function applyFavor(room,p,e,hit,v,power,critical,broken,reaction,kill,pos){
  const now=room.time,slot=hit.slot??p.gun,a=hit.activation
  if(v.id===4&&slot===p.gun&&originalGun(p,hit)&&!(a&&a.serial<=v.serial)){
    v.slot=slot;v.kit=p.kit;v.until=now+3;v.serial=a?.serial
  }
  if(v.next>now)return
  let label
  switch(v.id){
    case 0:
      if(!(critical||broken)||!(p.skill>0))return
      p.skill=Math.max(0,p.skill-.8)
      label='技能加速';v.next=now+1.5
      break
    case 1:{
      const gain=Math.min(8,shieldMax(p)-p.sh)
      if(gain<=0||range(hit.origin||p,e)>8)return
      p.sh+=gain
      label=gain<8?'护盾回满':'护盾 +8';v.next=now+1.5
      break
    }
    case 2:{
      if(!kill||!originalGun(p,hit))return
      const size=cap(p,slot),gain=Math.min(size-p.ammo[slot],Math.ceil(size/5))
      if(gain<=0)return
      p.ammo[slot]+=gain
      label='补弹 +'+gain;v.next=now+1.2
      break
    }
    case 3:
      if(power===1)return
      label='远射 +12%'
      break
    case 4:
      if(power===1)return
      label='追击 +30%';v.next=now+1.5
      break
    case 5:
      if(!reaction||!(p.dash>0))return
      p.dash=Math.max(0,p.dash-1)
      label='冲刺加速';v.next=now+2
      break
  }
  if(a&&v.id!==3)a.favorPaid=true
  if(v.notice>now)return
  v.notice=now+5
  room.event('confluence',{by:p.id,label:favors[v.id].name+' · '+label,pos})
}

export function harm(room,p,e,amount,critical=false,source='gun',hit={}){
  if(!e.hp)return
  let ambush=false
  if(e.post){
    if(room.phase==='forge'||source!=='gun'||hit.allowPost===false)return
    if(e.post===4){
      ambush=critical&&range(point(p,EYE),weak(e))>=firstShotRange
      room.wave(4,p.id,ambush?'ambush':'alert')
    }else engage(room,e,p)
  }
  const {element,lucky}=hit,direct=source==='gun',g=guns[hit.weapon]||equippedGun(p)
  const weaponDirect=direct&&!hit.derivative
  let active=e.status?.until>room.time?e.status:null
  if(weaponDirect)active=borrowMark(room,p,e,element,hit,active)
  const reaction=active&&element&&element!==active.element&&!(e.reactionAt>room.time)?
    reactions[[element,active.element].sort().join(':')]:undefined
  const linked=direct&&e.tag?.t>room.time&&(e.tag.p!==p.id||e.tag.g!==g.id)
  const assisted=active&&active.by!==p.id
  const resonance=active&&active.element===hit.resonance?1+lootTuning.elementDamage:1
  const favor=weaponDirect&&favorState(room,p,hit),power=favor?favorPower(room,p,e,hit,favor):1
  const base=amount*(hit.gearScale??1)*resonance*(1+.095*(p.rank||0))*power
  const weakpoint=direct&&critical?g.crit*(1+.5*p.mods[4])*(weaponDirect&&p.mods[build.hawkeye]?tuning.hawkeyeWeak:1):1
  const mark=direct&&critical&&e.weaponMark?.until>room.time&&!hit.marking?e.weaponMark:null
  if(mark)e.weaponMark=null
  const defense=roleDefense(room,hit.origin||p,e,{source,critical})*(e.kind==='titan'?(direct?(critical?1.09:.69):.82):1)
  const vulnerable=(linked?1+.5*p.mods[9]:1)*(active?.element==='shock'?1.09:1)*
    (e.brittleUntil>room.time?1.12:1)*(assisted?1+tuning.teamworkPerRank*p.mods[build.teamwork]:1)
  const style=(e.elite||e.kind==='titan'?1+p.mods[10]*.45:1)*(p.hero===1&&range(point(p,1.2),center(e))<10?1.25:1)*
    (p.hero===2&&p.over>0?1.4:1)*(element||source==='burn'?1+tuning.elementPerRank*p.mods[build.element]:1)*
    (p.mods[build.overdrive]?tuning.overdriveDamage:1)
  if(direct){
    if(critical){
      if(p.hero===0)p.skill=Math.max(0,p.skill-.26)
      if(p.mods[4])restore(p,0,p.mods[4]*3)
      p.crits++
    }
    e.tag={t:room.time+1.8,p:p.id,g:g.id}
  }
  // Direct gun relics live outside the quality ledger and never boost its
  // chain/split derivatives. Check exposure before spending either layer.
  const gunBonus=weaponDirect?(p.mods[build.chamber]?tuning.chamberDamage:1)*(p.mods[build.heavy]?tuning.heavyDamage:1):1
  const exposedPenalty=p.mods[build.breaker]&&!e.sh&&!e.ar?tuning.breakerBare:1
  const relicBonus=gunBonus*(source==='burn'&&p.mods[build.pyre]?tuning.pyreBurn:1)*exposedPenalty
  const raw=(base*weakpoint*(lucky?1.55:1)*vulnerable*style*(response[reaction]?.[0]||1)+(mark?.bonus||0))*defense*relicBonus
  const split=splitDamage(e,raw,element,reaction,(1+tuning.sunderPerRank*p.mods[build.sunder])*(p.mods[build.breaker]?tuning.breakerLayer:1),weaponDirect&&hit.mechanism===9)
  const opening=ambush?Math.round(e.max*.04*exposedPenalty):0
  const health=Math.min(e.hp,split.flesh+opening)
  e.hp-=health
  const dealt=split.shield+split.armor+health
  p.damage+=dealt;e.aggro=p.id;e.until=room.time+1
  if(element&&e.hp&&dealt){
    e.status=reaction?null:{element,by:p.id,until:room.time+2.8+tuning.markSecondsPerRank*p.mods[build.element],
      next:active?.element===element?active.next:room.time+.6}
    if(reaction)e.reactionAt=room.time+.88
    if(reaction==='shatter')e.brittleUntil=room.time+(p.mods[build.crystal]?tuning.crystalSeconds:1.85)
  }
  let stun=ambush,teamBreak
  if(e.hp&&direct&&critical&&(e.phase==='wind'||forging(e)||maintainingAttack(room,e)||e.kind==='hawk'&&e.phase==='strike')&&!e.steadfast&&!e.ward){
    const team=e.kind==='titan'&&e.breakBy!==p.id&&e.breakUntil>room.time
    if(e.kind==='titan'){e.breakBy=p.id;e.breakUntil=room.time+1.45}
    e.stress=(e.stress||0)+dealt*(team?1.55:1)
    const threshold=channeling(e)?eclipseLimit(e):forging(e)?wheelLimit(e):e.kind==='titan'?e.max*.049:e.max*(e.kind==='hawk'?.215:.27)
    if(e.stress>=threshold){
      if(channeling(e))room.event('eclipsed',{pos:weak(e)})
      if(forging(e))room.event('quenched',{pos:weak(e)})
      if(e.kind==='titan'){e.guardNext=true;teamBreak=team||undefined}
      e.stress=0;stun=true;change(e,'stun',e.kind==='titan'?(team?1.61:1.23):.7);p.breaks++
    }
  }
  if(e.link&&e.hp&&direct&&critical&&dealt&&interruptRelay(room,e,p.id)){
    change(e,'stun',.74);stun=true;p.breaks++
  }
  if(hit.interrupt&&e.hp&&dealt&&!stun){stun=true;p.breaks++}
  if(direct){
    chargeUltimate(p,dealt,critical,stun,weaponDirect)
    if(e.kind==='titan'&&e.hp)reply(room,e,p)
  }
  if(e.hp)noteThreat(room,p,e,dealt,{source})
  const pos=critical?weak(e):center(e),kill=!e.hp,origin=hit.origin||point(p,EYE)
  const distance=Math.hypot(pos.x-origin.x,pos.y-origin.y,pos.z-origin.z)
  const direction=distance>.001?{x:(pos.x-origin.x)/distance,y:(pos.y-origin.y)/distance,z:(pos.z-origin.z)/distance}:undefined
  if(kill||stun)e.stoppedBy={by:p.id,t:room.t}
  room.event('hit',{by:p.id,mob:e.id,d:dealt,crit:critical,kill,stun,pos,direction,source,lucky,element,reaction,
    // A matching live mark can boost damage even while reactions are cooling down.
    ...(resonance>1&&dealt>0?{resonated:true}:null),
    layer:split.layer,broken:split.broken||undefined,health,shield:split.shield||undefined,armor:split.armor||undefined,teamBreak,
    weapon:hit.weapon,gun:hit.slot,kit:hit.kit,activation:hit.activation?.id,mechanism:hit.mechanism||undefined,target:hit.activation?.target})
  if(kill){
    if(e.link){
      const king=room.enemies.find(b=>b.kind==='titan'&&b.hp)
      if(king&&king.ward&&!--king.ward){
        room.event('unbound',{pos:center(king)})
      }
    }
    e.resonanceCD=undefined
    p.kills++;room.fallen++;room.rewardKill?.(p,e)
    eliteDeath(room,e)
    if(room.time-p.lastKill<2.5&&p.mods[7])p.ammo[p.gun]=cap(p)
    p.lastKill=room.time
    restore(p,p.mods[11]*5,p.mods[5]*6)
    if(p.mods[build.blood]&&p.hp>0){
      const hp=p.hp
      restore(p,tuning.bloodHeal,0)
      if(p.hp>hp)room.event('relic',{by:p.id,boon:build.blood,value:p.hp-hp})
    }
    change(e,'dead',e.kind==='titan'?1.32:.82)
    e.vx=e.vz=0
    if(e.elite||room.rand()<.18){
      room.drops.push({x:e.x,z:e.z,y:e.base||0,id:room.uid(),mob:e.id,kind:e.elite?'core':'heal',life:28})
    }
  }
  if(favor&&dealt)applyFavor(room,p,e,hit,favor,power,critical,split.broken,reaction,kill,pos)
  if(weaponDirect&&dealt)onDirect(room,p,e,harm,critical,reaction,split.broken,kill)
  if(source==='burn'&&kill)spreadFire(room,p,e,harm)
  if(reaction==='flashover'){
    let left=3
    for(const f of room.enemies)if(f!==e&&f.hp&&!f.post&&reach(e,f)<4&&line(pos,center(f),room.map)){
      harm(room,p,f,Math.min(55,amount*.28),false,'flashover')
      if(!--left)break
    }
  }
  if(kill&&p.mods[1]&&source!=='blast'){
    room.event('blast',{pos,r:5})
    for(const f of room.enemies)
      if(f.hp&&range(pos,center(f))<5&&line(pos,center(f),room.map))harm(room,p,f,66*p.mods[1],false,'blast')
  }
  return dealt
}
function chain(room,p,start,count,damage,skip){
  const selected=new Set([skip])
  let pos=start
  for(let i=0;i<count;i++){
    let foe=null,len=i?13:36
    for(const e of room.enemies){
      if(!e.hp||e.post||selected.has(e.id))continue
      const to=center(e),d=range(pos,to)
      if(d>len||!line(pos,to,room.map))continue
      len=d;foe=e
    }
    if(!foe)break
    selected.add(foe.id)
    const end=center(foe)
    room.event('bolt',{from:pos,to:end,hero:0})
    harm(room,p,foe,damage,false,'arc',{element:'shock'})
    pos=end
  }
}

export function reloadBurst(room,p){
  const o=point(p,1.2)
  room.event('blast',{by:p.id,pos:o,r:5})
  let left=4
  for(const e of room.enemies)if(e.hp&&!e.post&&range(o,center(e))<5&&line(o,center(e),room.map)){
    harm(room,p,e,45,false,'eject',{element:'shock'})
    if(!--left)break
  }
}

const luckyRoll=(room,p)=>room.hitRand()<tuning.luckyBase+tuning.luckyPerRank*p.mods[build.lucky]
// Extra weapons inherit the inscription pair by element, independently of
// grip and slot. Keep trigger choices through swaps and staggered impacts.
function inscription(p,g,alt){
  if(g.id<3)return
  const first=school(g)*2
  const proc=engraved(p,first)&&(first!==4||alt)
  const boost=engraved(p,first+1)&&(first!==2||p.ads)
  if(proc||boost)return {proc,boost,eye:point(p,EYE)}
}
function runeHit(room,p,e,spec,distance){
  const {rune,element,weapon,slot,activation}=spec
  if(!rune.proc||element==='ember'&&distance>10)return
  rune.proc=false
  if(element==='shock'){
    p.arcHits=((p.arcHits??0)+1)%4
    if(p.arcHits)return
  }
  // Flat, secondary damage never borrows the shot's quality, lucky roll or
  // legendary mechanism. Keep attribution but never re-enter weaponHit.
  const hit={element,weapon,slot,activation,kit:spec.kit,origin:spec.origin,derivative:true}
  const fx={by:p.id,gun:weapon,hero:spec.hero,activation:activation.id,serial:activation.serial}
  let pos=center(e)
  const skip=new Set([e.id])
  if(element==='ember'){
    room.event('blast',{...fx,pos,r:4})
    for(const {e:foe} of near(room,pos,4,4,skip))harm(room,p,foe,55,false,'blast',hit)
    return
  }
  for(let i=0,n=element==='shock'?2:1;i<n;i++){
    const [target]=near(room,pos,8,1,skip)
    if(!target)break
    skip.add(target.e.id)
    room.event('bolt',{...fx,from:pos,to:target.pos})
    harm(room,p,target.e,element==='shock'?45:65,false,'arc',hit)
    pos=target.pos
  }
}
function shotSpec(p,g,alt=false,serial=p.shots){
  const slot=p.gun,kit=p.kit??0,resonance=resonanceElement(p),k=alt?g.alt:g.primaryParams
  const pair=resonance?p.resonance.slots.map(s=>equippedGun(p,s).id).sort((a,b)=>a-b).join(','):null
  return {weapon:g.id,slot,kit,hero:p.hero??0,element:g.element,rune:inscription(p,g,alt),gearScale:gearDamage(p)/g.dmg,resonance,
    resonancePair:pair?`${p.id}:${pair}`:null,origin:point(p),mechanism:gearMechanism(p),
    activation:{id:`${p.id}:${kit}:${slot}:${serial}`,serial,raw:g.dmg*(alt?k.mult:1)*(p.prime?2:1),
      rounds:alt?(k.pulses??1):g.pellets*(k.rounds??k.pulses??1),visited:new Set(),spent:false,target:null}}
}
function prepareShot(spec,raw,targets=[]){
  const a=spec.activation
  if(!a.prepared){a.raw=raw*a.rounds;a.prepared=true}
  for(const e of targets)if(e)a.visited.add(e.id)
}
function legendary(room,p,e,spec){
  const a=spec.activation,chain=spec.mechanism===6,start=center(e)
  let from=start,left=a.raw*.3
  for(const fraction of [.2,.1]){
    let foe,len=chain?6:3
    for(const f of room.enemies){
      if(!f.hp||f.post||a.visited.has(f.id))continue
      const pos=center(f),d=range(chain?from:start,pos)
      if(d>len||!line(chain?from:start,pos,room.map))continue
      // Keep the whole legendary chain within six metres of its origin too.
      if(chain&&range(start,pos)>6)continue
      len=d;foe=f
    }
    if(!foe)break
    a.visited.add(foe.id)
    const to=center(foe)
    if(!chain&&fraction===.2)room.event('blast',{by:p.id,pos:start,r:3,gun:spec.weapon,weapon:spec.weapon,
      serial:a.serial,activation:a.id,mechanism:7,target:a.target})
    room.event('bolt',{by:p.id,gun:spec.weapon,weapon:spec.weapon,hero:spec.hero,mode:chain?'chain':'split',
      serial:a.serial,from:chain?from:start,to,activation:a.id,mechanism:spec.mechanism,target:a.target})
    const raw=Math.min(a.raw*fraction,left)
    left-=raw
    harm(room,p,foe,raw,false,chain?'arc':'blast',{...spec,derivative:true,resonancePair:null})
    from=to
  }
}
function weaponHit(room,p,e,raw,critical,spec,details={}){
  if(!e.hp)return
  const a=spec.activation,direct=!details.derivative
  if(direct){
    prepareShot(spec,raw,[e])
    a.target??=e.id
  }
  const proc=direct&&!a.spent&&(spec.mechanism===6||spec.mechanism===7)
  if(proc)a.spent=true // Reserve before any synchronous elemental/kill derivatives.
  const rune=direct&&spec.rune
  const distance=rune&&range(rune.eye,center(e))
  if(rune?.boost){
    if(spec.element==='shock'&&e.sh)raw*=1.2
    if(spec.element==='ember')raw*=1.15
    if(spec.element==='frost'&&distance>15)raw*=1.22
  }
  const dealt=harm(room,p,e,raw,critical,'gun',{...spec,...details})
  if(proc)legendary(room,p,e,spec)
  if(rune?.proc&&dealt)runeHit(room,p,e,spec,distance)
}

export function fireWeapon(room,p,c,g,alt,commit){
  if(!alt&&(g.id<3||g.id===SIDEARM)){commit();shoot(room,p,c);return true}
  const spec=shotSpec(p,g,alt,(p.shots??0)+1),prime=p.prime
  let counted=false,rolled=false,lucky=false
  const confirm=()=>{if(!counted){p.hits++;counted=true}}
  const shot=(from,to,contact,visual={})=>{
    commit();p.prime=false;p.series=p.focusId=0
    room.event('shot',{by:p.id,n:c.n,serial:p.shots,gun:p.gun,weapon:g.id,alt,from,to,hit:contact,...visual})
  }
  if(!alt&&fieldShot(room,p,c,g,shot)){confirm();return true}
  return weaponAction(room,p,c,g,alt,{
    shot,confirm,mechanism:spec.mechanism,
    prepare(raw,targets){prepareShot(spec,raw*(prime?2:1),targets)},
    hit(e,raw,critical,details){
      const first=!rolled
      if(first){lucky=luckyRoll(room,p);rolled=true}
      confirm()
      weaponHit(room,p,e,raw*(prime?2:1),critical,spec,{...details,lucky:lucky||undefined,marking:alt&&g.alt.mode==='weak-mark'})
      if(first&&p.mods[0]&&p.hits%5===0)chain(room,p,center(e),3,65*p.mods[0],e.id)
      if(first&&prime)primeBlast(room,p,e)
    }
  })
}

function fieldShot(room,p,c,g,shot){
  const trail=nearbyBell(room.map,room,p),seeking=g.id!==9&&room.projectiles.some(b=>b.seek)
  if(!trail&&!seeking&&!room.danger.some(h=>h.type==='prism'&&h.facets))return false
  const o=point(p,EYE),d=aim(p.yaw,p.pitch),k=g.primaryParams
  const reach=k.range??k.speed*k.fuse
  let limit=Math.min(reach,cast(o,d,room.map,room.targets(c.at)).length)
  const lens=firstLens(room.danger,o,d,limit)
  if(lens)limit=lens.distance
  const bell=trail&&bellHit(o,d,trail.bell,limit)
  let orb
  const back=Math.min(.18,Math.max(0,(room.t-(c.at||room.t))/60))
  for(const b of room.projectiles)if(seeking&&b.seek){
    const x=b.x-b.vx*back-o.x,y=b.y-b.vy*back-o.y,z=b.z-b.vz*back-o.z,f=x*d.x+y*d.y+z*d.z
    if(f>=0&&f<limit&&x*x+y*y+z*z-f*f<.49){orb=b;limit=f}
  }
  const visual={charge:g.primary==='charge'||g.primary==='longbow'?p.weaponCharge:undefined}
  if(bell&&(!orb||bell<limit)&&ring(room,p,trail)){
    shot(o,tip(o,d,bell),true,visual);return true
  }
  if(!orb&&!lens)return false
  shot(o,orb?point(orb):tip(o,d,limit),true,visual)
  if(orb){
    room.projectiles.splice(room.projectiles.indexOf(orb),1)
    room.event('intercept',{by:p.id,pos:point(orb)})
  }else chip(room,p,lens.h)
  return true
}

function primeBlast(room,p,e){
  const pos=center(e)
  room.event('blast',{pos,r:4})
  for(const f of room.enemies)if(f.hp&&f!==e&&reach(e,f)<4&&line(pos,center(f),room.map))
    harm(room,p,f,71,false,'shock',{element:'shock'})
}

export function shoot(room,p,c){
  const g=equippedGun(p),spec=shotSpec(p,g),o=point(p,EYE),targets=room.targets(c.at)
  const hits=new Map(),branch=coreBranch(p,g)
  let end=null,intercepted=false,blocked=false
  const trail=nearbyBell(room.map,room,p)
  const pellets=g.id===1?[]:undefined
  const choke=g.id===1&&p.ads&&engraved(p,3)
  const cone=g.cone*(choke?.265:p.ads?.58:1)
  for(let i=0;i<g.pellets;i++){
    const theta=i*2.4+p.shots*1.28
    const r=i===0?0:Math.sqrt(i/(g.pellets-1))*cone
    const dir=branch==='broadside'&&!p.ads?curtainAim(p,i):aim(p.yaw+Math.cos(theta)*r,p.pitch+Math.sin(theta)*r)
    const {length,id,critical}=cast(o,dir,room.map,targets)
    // The visible homing core can be shot. A lag-compensated, slightly
    // forgiving radius keeps this viable while strafing on a remote server.
    let near=length,index=-1
    for(let j=0;j<room.projectiles.length;j++){
      const b=room.projectiles[j]
      if(!b.seek)continue
      const back=Math.min(.18,Math.max(0,(room.t-(c.at||room.t))/60))
      const x=b.x-b.vx*back-o.x,y=b.y-b.vy*back-o.y,z=b.z-b.vz*back-o.z
      const f=x*dir.x+y*dir.y+z*dir.z
      if(f>=0&&f<near&&x*x+y*y+z*z-f*f<.49){near=f;index=j}
    }
    const lens=firstLens(room.danger,o,dir,near)
    if(pellets&&i%2)pellets.push(tip(o,dir,lens?.distance??near))
    if(lens){
      chip(room,p,lens.h)
      if(!i)end=tip(o,dir,lens.distance)
      intercepted=true
      if(g.id!==2)continue
    }
    if(trail&&!i){
      const hit=bellHit(o,dir,trail.bell,near)
      if(hit&&ring(room,p,trail)){
        end=tip(o,dir,hit);intercepted=true
        break
      }
    }
    if(index>=0){
      const [b]=room.projectiles.splice(index,1)
      room.event('intercept',{by:p.id,pos:point(b)})
      if(!i)end=point(b)
      intercepted=true
      if(g.id!==2)continue
    }
    if(!i)end=tip(o,dir,length)
    const e=room.enemies.find(e=>e.id===id&&e.hp>0)
    if(!e)continue
    // Opening a distant encounter is a deliberate centre hit. A pellet
    // beside the reticle, a penetrator exiting a different target or a
    // round used to destroy an orb must not pull an untouched outpost.
    if(e.post&&(i&&!hits.has(e)||!i&&intercepted))continue
    const dmg=g.dmg*(g.id===1?Math.min(1,(choke?24:12)/Math.max(1,length)):1)*(choke?1.15:1)
    const a=hits.get(e)||{d:0,critical:false}
    a.d+=dmg
    if(branch==='vortex')a.count=(a.count??0)+1
    if(!e.post||!i)a.critical||=critical
    hits.set(e,a)
    // The rail weapon can pass through one target, never a piece of cover.
    if(g.id===2){
      const b=cast(o,dir,room.map,targets,id)
      blocked=b.id!==null
      const other=room.enemies.find(f=>f.id===b.id&&f.hp&&!f.post)
      if(other)hits.set(other,{d:g.dmg*.8,critical:b.critical})
      if(other)end=tip(o,dir,b.length)
    }
  }
  const fork=branch&&planCore(room,p,g,branch,hits,o,blocked||intercepted)
  const charge=g.id===2&&engraved(p,5)?p.charge:0
  room.event('shot',{by:p.id,n:c.n,serial:p.shots,gun:p.gun,weapon:g.id,from:o,to:end,hit:hits.size>0||intercepted,charge,pellets})
  if(hits.size||intercepted)p.hits++
  if(!hits.size||g.id!==0)p.series=p.focusId=0
  const lucky=hits.size>0&&luckyRoll(room,p)
  // Reserve all pellet/penetration targets together, before the first proc.
  // Scatter's budget is its possible pellet sum, not the first target's share.
  prepareShot(spec,g.dmg*(p.prime?2:1)*(1+charge*.9)*(choke?1.15:1),hits.keys())
  let ignited=false
  for(const [e,h] of hits){
    let bonus=1+charge*.9
    if(!g.id&&engraved(p,1)){
      p.series=e.id===p.focusId&&room.time<p.focusUntil?Math.min(p.series+1,4):0
      p.focusId=e.id;p.focusUntil=room.time+.84;bonus+=p.series*.12
    }
    if(!g.id&&spec.activation.target===null)spec.activation.raw=h.d*(p.prime?2:1)*bonus
    weaponHit(room,p,e,h.d*(p.prime?2:1)*bonus,h.critical,spec,{lucky:lucky||undefined})
    if(!g.id&&engraved(p,0)&&++p.bursts%4===0)chain(room,p,center(e),2,65,e.id)
    if(g.id===2&&h.critical&&engraved(p,4))chain(room,p,center(e),1,148,e.id)
    if(g.id===1&&!fork?.anchor&&e.hp&&range(o,center(e))<8)impulse(room,e,o,Math.min(1.75,h.d/g.dmg*.2))
    if(g.id===1&&engraved(p,2)&&range(o,center(e))<=10&&!ignited){
      ignited=true;room.event('blast',{pos:center(e),r:4})
      for(const f of room.enemies)if(f!==e&&f.hp&&reach(f,e)<=4&&line(center(f),center(e),room.map))
        harm(room,p,f,98,false,'shock',{element:'ember'})
    }
    if(p.mods[0]&&p.hits%5===0)chain(room,p,center(e),3,65*p.mods[0],e.id)
    if(p.prime)primeBlast(room,p,e)
  }
  if(fork)resolveCore(room,p,branch,fork,spec,harm,restore)
  p.prime=false
}
export function ability(room,p){
  if(p.skill>0)return
  p.skill=skillCD(p);p.casts++
  if(p.mods[6])p.inv=Math.max(p.inv,2)
  const o=point(p,1.2)
  room.event('ability',{by:p.id,hero:p.hero,pos:o})
  if(awakening(room,p,o,{harm:(e,raw,source,element)=>harm(room,p,e,raw,false,source,{element}),restore}))return
  if(p.hero===0){
    p.ammo[p.gun]=cap(p);p.reload=0
    chain(room,p,o,6,139)
  }else if(p.hero===1){
    for(const q of room.alive)restore(q,0,48)
    room.projectiles=room.projectiles.filter(b=>range(o,b)>11)
    for(const e of room.enemies)if(e.hp&&!e.post&&range(o,center(e))<11&&line(o,center(e),room.map)){
      harm(room,p,e,158,false,'pulse',{element:'ember'})
      if(e.hp&&e.kind!=='titan'){
        const a=angle(p,e)
        e.vx=Math.sin(a)*22;e.vz=-Math.cos(a)*22;change(e,'stun',.8)
      }
    }
  }else{
    p.dash=0;p.hide=1.55;p.inv=Math.max(p.inv,1.55)
    const list=room.enemies.filter(e=>e.hp&&!e.post&&range(o,center(e))<40&&line(o,center(e),room.map)).sort((a,b)=>range(o,center(a))-range(o,center(b))).slice(0,4)
    for(const e of list)for(let n=0;n<2;n++){
      const from={...o,x:p.x+(n-.5)*1.45,y:p.y+1.65}
      room.event('bolt',{from,to:center(e),hero:2})
      harm(room,p,e,85,false,'blade',{element:'frost'})
    }
  }
}
