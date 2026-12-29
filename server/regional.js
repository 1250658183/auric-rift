// These attacks use fixed, authoritative ground marks. Only a conch's live
// aura moves. An interrupted wind-up cannot leave an invisible damage timer.
import {DT,angle,clamp,diff,dist,free,line,moves,point,slide} from '../shared/rules.js'
import {deck,onBridge} from '../shared/terrain.js'
import {moveRate,torsoHeight} from '../shared/guardians.js'
import {enemyRoles} from '../shared/enemy-roles.js'

const contact={burrow:.12,tide:.1,anvil:.08,omen:.08}
const regional=e=>Object.hasOwn(contact,e.action)
const centre=e=>point(e,torsoHeight(e))
const feet=e=>({x:e.x,y:e.base??e.y,z:e.z})
const shieldRadius=7.8
const friend=(e,f)=>f!==e&&f.hp>0&&f.kind!=='titan'&&f.role!=='conch'&&!f.post&&!f.link&&!f.bounty
const tideCovers=(room,e,f)=>friend(e,f)&&dist(e,f)<=shieldRadius&&
  Math.abs((e.base??e.y)-(f.base??f.y))<=2.4&&line(centre(e),centre(f),room.map)

// An isolated conch fires the ordinary volley. With friends it follows the
// nearest formation until the actual dome can cover them, then anchors.
export function tideOrder(room,e,p){
  if(room.danger.some(h=>h.type==='regional'&&h.owner===e.id&&h.role==='conch'))
    return {position:feet(e),canAttack:false}
  if(dist(e,p)>=enemyRoles.conch.range)return {position:p,canAttack:false}
  let nearest,d=30
  for(const f of room.enemies){
    if(!friend(e,f))continue
    if(tideCovers(room,e,f))return {position:feet(e),canAttack:true,shield:true}
    const gap=dist(e,f)
    if(gap<d){nearest=f;d=gap}
  }
  if(nearest)return {position:feet(nearest),canAttack:false}
  return {position:p,canAttack:true}
}

export function tideDefense(room,p,e){
  for(const h of room.danger||[]){
    if(h.type!=='regional'||h.role!=='conch'||h.life<=0)continue
    if(dist(h,p)<=h.r&&Math.abs(p.y-h.y)<=2.4)continue
    const owner=room.enemies.find(f=>f.id===h.owner&&f.hp&&f.phase!=='stun')
    if(owner&&tideCovers(room,owner,e))return .42
  }
  return 1
}

function mark(room,e,pos,r,span){
  const h={id:room.uid(),type:'regional',role:e.role,owner:e.id,to:e.victim,
    x:pos.x,y:pos.y,z:pos.z,r,span,life:span}
  room.danger.push(h)
  return h
}
function signal(room,h){
  room.event('regional',{role:h.role,owner:h.owner,r:h.r,pos:point(h)})
}

// Count ticks rather than integrating another attack clock. stepThreats
// advances on the creation tick as well, hence the extra tick before wind.
function duration(room,e){
  const tick=DT*moveRate(false,room.hard)
  return DT*(1+Math.ceil(e.duration/tick)+Math.ceil(moves[e.action].strike*contact[e.action]/tick))
}

function predict(room,e,p,span){
  const speed=Math.hypot(p.vx,p.vz),lead=Math.min(span,14/Math.max(.01,speed))
  // Recede to the last visible fraction when sprinting toward a wall.
  for(const factor of [1,.75,.5,.25,0]){
    const x=p.x+p.vx*lead*factor,z=p.z+p.vz*lead*factor
    const q={x,z,y:deck(room.map,x,z,p.y,.37)}
    if(free(x,z,.15,room.map,q.y)&&line(centre(e),point(q,1),room.map)&&
      line(point(p,1),point(q,1),room.map))return q
  }
}

export function regionalWind(room,e,p){
  if(!regional(e))return
  e.vx=e.vz=0
  const span=duration(room,e),base=feet(e),map=room.map
  if(e.action==='burrow'){
    const at={x:p.x,z:p.z,y:deck(map,p.x,p.z,p.y,.37)}
    e.dest=at
    e.tunnel={...base,progress:0}
    mark(room,e,at,2.7,span)
  }else if(e.action==='anvil'){
    e.yaw=angle(e,p)
    let previous=base
    for(let i=0;i<3;i++){
      const distance=3+4*i,x=e.x+Math.sin(e.yaw)*distance,z=e.z-Math.cos(e.yaw)*distance
      const q={x,z,y:deck(map,x,z,previous.y,.37)}
      if(!free(x,z,.15,map,q.y)||Math.abs(q.y-previous.y)>2.4||
        !line(point(previous,.48),point(q,.48),map,.1))break
      mark(room,e,q,2.3,span+i*.31)
      previous=q
    }
  }else if(e.action==='omen'){
    const q=predict(room,e,p,span-DT)
    if(!q)return
    e.dest=q
    mark(room,e,q,2.65,span)
  }
}

// The scorpion stays shootable throughout. Slide its real body through the
// collision solver over the final portion of the tell, never teleport.
export function regionalMotion(room,e,level){
  if(!regional(e))return false
  if((e.action==='omen'||e.action==='burrow')&&dist(e,e.dest)>.2)
    e.yaw+=clamp(diff(e.yaw,angle(e,e.dest)),-.068,.068)
  if(e.action==='burrow'&&e.tunnel&&e.progress>.68){
    const start=e.tunnel,dest=e.dest,t=clamp((e.progress-.68)/.32,0,1)
    const progress=t*t*(3-2*t),delta=progress-start.progress
    slide(e,room.map,(dest.x-start.x)*delta,(dest.z-start.z)*delta,enemyRoles.sapper.r,level)
    start.progress=progress
  }
  return true
}

export function openTide(room,e){
  if(!room.enemies.some(f=>tideCovers(room,e,f)))return
  const h=mark(room,e,feet(e),shieldRadius,3.4)
  signal(room,h)
}

export function resolveRegional(room,h,alive){
  const owner=room.enemies.find(f=>f.id===h.owner&&f.hp&&f.role===h.role)
  if(!owner||owner.phase==='stun')return false
  if(h.role==='conch'){
    h.x=owner.x;h.y=owner.base;h.z=owner.z
    // A visible firing window after each pulse, even when several allies
    // crowd the emitter. Never immediately recast as the last dome falls.
    if(h.life<=1e-8)owner.cool=Math.max(owner.cool,1.15)
    return h.life>1e-8
  }
  if(owner.phase!=='wind'&&owner.phase!=='strike')return false
  const oracle=h.role==='oracle'
  if(oracle){
    const p=alive.find(q=>q.id===h.to)
    if(!p||p.hide||!line(centre(owner),point(p,1.06),room.map))return false
  }
  if(h.life>1e-8)return true
  // A wall or a different bridge layer can stop the burrow before it lands.
  if(h.role==='sapper'&&(dist(owner,h)>1||Math.abs(owner.base-h.y)>1.3||
    onBridge(room.map,h.x,h.z,h.y)!==onBridge(room.map,owner.x,owner.z,owner.base)))return false
  signal(room,h)
  for(const p of alive){
    if(!p.hp||p.hide||dist(h,p)>h.r)continue
    if(oracle){
      if(p.id!==h.to||Math.abs(p.y-h.y)>3.8)continue
    }else{
      const floor=deck(room.map,p.x,p.z,p.y,.37)
      if(Math.abs(floor-h.y)>2.4||p.y-floor>1)continue
    }
    if(line(point(h,.55),point(p,1.06),room.map))room.hurt(p,moves[owner.action].dmg,owner)
  }
  return false
}
