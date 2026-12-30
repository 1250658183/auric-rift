import {SIDEARM} from '../shared/weapons.js'
import {target} from '../shared/target.js'
import {forkParams,cue,fanOut,forkChain,discharge,linkedMine} from './mid-forks.js'
import {DT,EYE,RADIUS,beasts,shotTime,aim,clamp,line,dist,mix,point,slide,tip,wall,xyz} from '../shared/rules.js'
import {weaponTime,center,delta,norm,scale,dot,distance,canHit,bodies,event,bolt,damage,sphere,ray,near,blast} from './weapon-geometry.js'
import {specialAction,stepSpecial,specialTrace} from './special-weapons.js'
import {deck,ground} from '../shared/terrain.js'
import {change} from './ai.js'

const EPS=1e-8, SKIN=.025, MAX_EFFECTS=96
function hops(room,a,e){
  const skip=new Set([e.id]), k=a.params
  let from=center(e),raw=a.raw
  for(let i=0;i<k.hops;i++){
    const [next]=near(room,from,k.hopRadius,1,skip)
    if(!next)break
    bolt(room,a,from,next.pos)
    damage(a,next.e,raw*=k.hopMult,false,false,undefined,true)
    skip.add(next.e.id);from=next.pos
  }
}

function solid(map,o,d,max){
  const length=wall(o,d,map,0,max+EPS)
  if(length>=0&&length<=max)return {length,pos:tip(o,d,length)}
}
function face(p,d,x,y,z,X,Y,Z){
  if(p.x<x-EPS||p.x>X+EPS||p.y<y-EPS||p.y>Y+EPS||p.z<z-EPS||p.z>Z+EPS)return
  if(d.y<0&&Math.abs(p.y-Y)<EPS)return xyz(0,1,0)
  if(d.y>0&&Math.abs(p.y-y)<EPS)return xyz(0,-1,0)
  if(d.x>0&&Math.abs(p.x-x)<EPS)return xyz(-1,0,0)
  if(d.x<0&&Math.abs(p.x-X)<EPS)return xyz(1,0,0)
  if(d.z>0&&Math.abs(p.z-z)<EPS)return xyz(0,0,-1)
  if(d.z<0&&Math.abs(p.z-Z)<EPS)return xyz(0,0,1)
}
// Identify the face reported by wall, not another solid farther along the ray.
function surface(map,p,d){
  if(Math.abs(p.x)>=map.w||Math.abs(p.z)>=map.d)return
  for(const b of map.blocks){
    const n=face(p,d,b.x-b.w,-2,b.z-b.d,b.x+b.w,b.top??b.h,b.z+b.d)
    if(n)return {n,walkable:n.y>0,reflect:!n.y,pos:tip(p,n,SKIN)}
  }
  const b=map.bridge
  const n=b&&face(p,d,b.x-b.w,b.y-.46,b.lo,b.x+b.w,b.y,b.hi)
  if(n)return {n,walkable:n.y>0,pos:tip(p,n,SKIN)}
  const y=ground(map,p.x,p.z)
  if(Math.abs(p.y-y)<SKIN)return {walkable:true,pos:xyz(p.x,y+SKIN,p.z)}
}
function floor(p,map){
  let y=deck(map,p.x,p.z,p.y,RADIUS-.0001)
  for(const b of map.blocks){
    const top=b.top??b.h
    if(p.y>=top-.001&&Math.abs(p.x-b.x)<b.w+RADIUS-.0001&&Math.abs(p.z-b.z)<b.d+RADIUS-.0001)y=Math.max(y,top)
  }
  return y
}
const grounded=(p,map)=>!p.air&&!p.flight&&Math.abs(p.y-floor(p,map))<=.34

function acquire(room,o,d,k){
  let best,cos=Math.cos(k.lockAngle),length=Infinity
  for(const e of room.enemies)if(canHit(e)){
    const pos=center(e),v=delta(o,pos),l=norm(v),c=l>EPS?dot(v,d)/l:1
    if(l<=k.lockRange&&(c>cos||c===cos&&l<length)&&line(o,pos,room.map)){
      best=e;cos=c;length=l
    }
  }
  return best
}
function turnToward(d,v,turn){
  const want=scale(v,1/norm(v)),cos=clamp(dot(d,want),-1,1)
  if(cos>=Math.cos(turn))return want
  let side=tip(want,d,-cos)
  if(norm(side)<EPS)side=Math.abs(d.y)<.8?xyz(-d.z,0,d.x):xyz(0,d.z,-d.y)
  return tip(scale(d,Math.cos(turn)),side,Math.sin(turn)/norm(side))
}
function turnDisc(f){f.returning=true;f.hits.clear();f.wings=0;f.core=0}

// Use the same collision footprint as the AI. A field never moves a dormant
// sentry, displaces an anchored boss or pulls across a low solid obstruction.
export function impulse(room,e,source,amount){
  if(!canHit(e)||e.kind==='titan'||e.ward||e.steadfast||e.phase==='spawn'||e.phase==='strike')return
  const dx=e.x-source.x,dz=e.z-source.z,length=Math.hypot(dx,dz)
  if(length<.05||!line(source,center(e),room.map))return
  const distance=(e.elite?.35:1)*Math.max(-length,amount),steps=Math.ceil(Math.abs(distance)/.2)
  const scale=distance/(steps*length),radius=beasts[e.kind].r
  for(let i=0;i<steps;i++)slide(e,room.map,dx*scale,dz*scale,radius,e.base??e.y)
}

// Sigils belong to the shooter, not to the weapon currently in their hand.
// Replacing/switching guns cannot transfer a stored detonation to a teammate.
function inscribe(room,f,e){
  const marks=e.inscriptions??=new Map(),prior=marks.get(f.p.id)
  for(const [by,v] of marks)if(v.until<=weaponTime(room))marks.delete(by)
  const stacks=Math.min(3,1+(prior?.until>weaponTime(room)?prior.stacks:0))
  if(f.branch==='quarry'&&stacks===3){
    marks.delete(f.p.id)
    cue(room,f,center(e))
    damage(f,e,f.raw*1.42,false,false,undefined,true)
    return
  }
  marks.set(f.p.id,{until:weaponTime(room)+4,stacks})
}
export function sigils(e,now){
  if(!e.hp||!e.inscriptions?.size)return
  const result={}
  for(const [by,v] of e.inscriptions)if(v.until>now)result[by]=v.stacks
  return Object.keys(result).length?result:undefined
}
function detonateSigils(room,a,o){
  // Reserve every visible marked host before emitting any shards. A
  // later host must never be struck by a shard from an earlier host.
  const hosts=room.enemies.filter(e=>{
    const mark=e.inscriptions?.get(a.p.id)
    if(!canHit(e)||!mark||mark.until<=weaponTime(room))return false
    const pos=center(e)
    return distance(o,pos)<=46&&line(o,pos,room.map)
  })
  const shards=a.branch==='cascade'?new Set(hosts.map(e=>e.id)):null
  for(const e of hosts){
    const pos=center(e),mark=e.inscriptions.get(a.p.id)
    e.inscriptions.delete(a.p.id)
    event(room,a,'blast',{pos,mode:'sigil',r:.7+.4*mark.stacks})
    damage(a,e,a.raw*(shards?.27:.38)*mark.stacks,false,false,undefined,true)
    if(shards)fanOut(room,a,pos,3.5,2,a.raw*.22,shards)
  }
}

function bladeCharge(f){
  const p=f.p
  if(p.hp&&p.gun===f.slot&&(p.kit??0)===f.kit&&p.loadout?.[p.gun]===f.equipped)p.edge=Math.min(3,(p.edge||0)+1)
}
function bladeSweep(room,f,o,d,stop){
  const {params:k,hits}=f
  // Sweep the leading edge and two wing tips. Each lane cuts once per leg.
  // A parry opens a second centre strike, rewarding an aggressive intercept.
  const along=pos=>clamp(dot(delta(o,pos),d),0,stop)
  const side=xyz(-d.z,0,d.x),span=norm(side)||1
  const across=pos=>dot(delta(o,pos),side)/span
  const lane=(pos,halfHeight)=>{
    const point=tip(o,d,along(pos)),x=across(pos)
    if(Math.abs(x)>k.arc)return
    const axis=tip(point,side,x/span)
    if(distance(pos,axis)>halfHeight||!line(point,pos,room.map))return
    return x<-.62?1:x>.62?2:0
  }
  const orbs=room.projectiles??[]
  for(let i=orbs.length-1;i>=0&&(f.parries||0)<4;i--){
    const orb=orbs[i]
    if(lane(orb,.62)===undefined)continue
    orbs.splice(i,1);f.parries=(f.parries||0)+1;f.confirm?.();bladeCharge(f)
    event(room,f,'intercept',{pos:point(orb)})
  }
  const returnMult=f.mechanism===8?1:k.returnMult
  const raw=f.raw*(f.returning?returnMult:1)
  if((f.core||0)<k.maxHitsPerLeg+(f.parries?1:0)){
    const {e}=ray(room,o,d,stop,bodies(room,e=>canHit(e)&&!hits.has(e.id)))
    if(e){
      hits.add(e.id);f.core=(f.core||0)+1;damage(f,e,raw);bladeCharge(f)
    }
  }
  if(f.wings===3)return
  for(const e of room.enemies){
    if(!canHit(e)||hits.has(e.id))continue
    const wing=lane(center(e),.71)
    if(!wing||f.wings&wing)continue
    hits.add(e.id);f.wings|=wing
    damage(f,e,raw*.68);bladeCharge(f)
    if(f.wings===3)break
  }
}

const armed=(f,time)=>f.armAt!==undefined&&time+EPS>=f.armAt&&time<f.expires-EPS

// Cycle commits ammo, recovery and the next serial after acceptance. Retain
// the activation's hit callback and serial even if the shooter swaps guns.
export function weaponAction(room,p,c,g,alt,ops){
  if(!p.hp||p.online===false)return false
  const base=alt?g.alt:g.primaryParams,mode=alt?base.mode:g.primary
  const branch=p.forks?.[g.id],k=branch?forkParams(base,mode,branch):base
  const o=point(p,EYE),d=aim(p.yaw,p.pitch),list=room.weaponEffects??[]
  const a={p,mode,branch,params:k,gun:g.id,hero:p.hero??0,raw:g.dmg*(alt?k.mult:1),born:weaponTime(room),
    serial:(p.shots??0)+1,slot:p.gun,kit:p.kit??0,equipped:p.loadout?.[p.gun],mechanism:ops.mechanism??0,
    hit:ops.hit,confirm:ops.confirm,prepare:ops.prepare}
  const owned=m=>list.filter(f=>f.p===p&&f.mode===m)
  const full=()=>list.length>=MAX_EFFECTS||k.maxActive&&owned(mode).length>=k.maxActive
  let boxes
  const aimed=(dir,crit=false)=>ray(room,o,dir,k.range,boxes??=room.targets(c?.at),crit)
  const shot=(to,contact=false,visual)=>{
    ops.shot(o,to,contact,{mode,...visual})
    return true
  }
  const add=fields=>{
    (room.weaponEffects??=list).push(Object.assign(a,fields,{id:room.uid()}))
    return true
  }
  const projectile={projectile:true}
  const impact=(pos,targets,r,to=pos,visual)=>{
    shot(to,!!targets.length,visual);blast(room,a,pos,r,targets);return true
  }
  if(g.id>=12&&g.id!==SIDEARM)return specialAction(room,a,o,d,{g,full,shot,owned,add,aimed,boxes:()=>boxes??=room.targets(c?.at)})
  switch(mode){
  case 'lob':case 'homing':case 'return':case 'mine':case 'stagger-bolt':case 'flak':
    if(full())return false
    shot(o,false,projectile)
    if(mode==='flak')detonateSigils(room,a,o)
    if(mode==='return'&&branch)cue(room,a,tip(o,d,1.5))
    return add({pos:point(o),dir:d,vy:d.y*k.speed,left:k.range??Infinity,life:k.fuse??k.flightTTL??k.ttl??Infinity,
      lock:mode==='homing'?acquire(room,o,d,k):undefined,hits:mode==='return'?new Set():undefined})

  case 'ember-patch':case 'surface-burst':{
    if(full()&&mode==='ember-patch')return false
    const hit=solid(room.map,o,d,k.range),s=hit&&surface(room.map,hit.pos,d)
    if(!s||mode==='ember-patch'&&!s.walkable)return false
    if(mode==='surface-burst')return impact(s.pos,near(room,s.pos,k.radius,k.maxTargets),k.radius,hit.pos)
    shot(hit.pos,false,projectile)
    return add({pos:s.pos,r:k.radius,next:weaponTime(room)+k.interval,left:k.pulses})
  }
  case 'pulse-ring':{
    const pos=point(p,1.2)
    return impact(pos,near(room,pos,k.radius,k.maxTargets),k.radius,o,projectile)
  }
  case 'recall':{
    if(p.edge>=3){
      const foes=near(room,o,22,5)
      if(foes.length){
        shot(foes[0].pos,true,projectile);p.edge=0
        a.prepare?.(a.raw,foes.map(v=>v.e))
        for(const {e,pos} of foes){
          event(room,a,'bolt',{mode:'blade-rain',from:o,to:pos})
          damage(a,e)
        }
        return true
      }
    }
    const f=owned('return').find(f=>!f.returning&&weaponTime(room)-f.born+EPS>=k.minAge)
    if(!f)return false
    shot(point(f.pos),false,projectile)
    turnDisc(f)
    return true
  }
  case 'detonate':{
    let chosen,limit=wall(o,d,room.map,0,k.range+EPS)
    for(const f of owned('mine'))if(armed(f,weaponTime(room))){
      const t=sphere(o,d,f.pos,k.aimRadius)
      if(t<limit&&line(o,f.pos,room.map)){chosen=f;limit=t}
    }
    if(!chosen)return false
    const linked=branch==='daisy'&&linkedMine(room,chosen,owned('mine'),o,armed)
    const targets=near(room,chosen.pos,k.radius,chosen.params.maxTargets)
    shot(chosen.pos,!!targets.length,projectile)
    list.splice(list.indexOf(chosen),1)
    // Detonation spends a new command, not a new mine. Keep the mine's launch
    // hit/gear/proc owner while retaining this command's visual serial and radius.
    blast(room,a,chosen.pos,k.radius,targets,chosen.raw*k.mult,chosen)
    if(linked){
      list.splice(list.indexOf(linked),1)
      cue(room,a,chosen.pos,linked.pos)
      blast(room,a,linked.pos,linked.params.radius,near(room,linked.pos,linked.params.radius,linked.params.maxTargets),linked.raw*k.mult,linked)
    }
    return true
  }
  case 'sweep':{
    const rays=Array.from({length:k.rays},(_,i)=>aimed(aim(p.yaw+mix(-k.halfAngle,k.halfAngle,i/(k.rays-1)),p.pitch)))
    const middle=Math.floor(k.rays/2),hit=new Set()
    shot(rays[middle].to,rays.some(h=>canHit(h.e)))
    a.prepare?.(a.raw,rays.filter(h=>canHit(h.e)).map(h=>h.e))
    for(const [i,h] of rays.entries()){
      if(i!==middle)bolt(room,a,o,h.to)
      if(canHit(h.e)&&!hit.has(h.e.id)){hit.add(h.e.id);damage(a,h.e)}
    }
    return true
  }
  case 'ricochet':{
    const first=aimed(d,true),legs=[]
    let h=first,v=d,left=k.range,raw=a.raw
    for(let i=0;i<k.bounces&&!h.e;i++){
      const s=surface(room.map,h.to,v)
      if(!s?.reflect||(left-=h.length+SKIN)<=0)break
      v=tip(v,s.n,-2*dot(v,s.n))
      const next=ray(room,tip(h.to,v,SKIN),v,left,boxes)
      legs.push([h.to,next.to]);h=next;raw*=k.bounceMult
    }
    const direct=!legs.length
    shot(first.to,canHit(h.e,direct))
    for(const [from,to] of legs)bolt(room,a,from,to)
    if(damage(a,h.e,raw,direct&&h.critical,direct)&&!direct&&branch==='shards')
      fanOut(room,a,center(h.e),3,2,raw*.36,new Set([h.e.id]))
    if(branch==='bank'&&legs.length===2)cue(room,a,...legs[1])
    return true
  }
  case 'charge':case 'chain':case 'burst':case 'tether':case 'slug':case 'weak-mark':case 'feedback':case 'backstep-shot':{
    if(mode==='backstep-shot'&&!grounded(p,room.map))return false
    const canCrit=['charge','chain','burst','slug','backstep-shot'].includes(mode)
    const h=aimed(d,canCrit),e=h.e,contact=canHit(e,!alt)
    if((mode==='burst'||mode==='backstep-shot'||mode==='tether'&&contact)&&full())return false
    const charge=mode==='charge'?clamp(p.weaponCharge??0,0,1):undefined
    const from=mode==='feedback'&&contact?center(e):null
    const relay=from?near(room,from,k.hopRadius,1,new Set([e.id]))[0]:null
    let raw=from?(relay?a.raw:g.dmg*k.fallbackMult):charge===undefined?a.raw:a.raw*mix(k.minMult,k.maxMult,charge)
    if((charge>=1-EPS||branch==='lance'&&charge>=.5)&&contact){
      // All shots sample one rewind frame. Never wake a second outpost
      // behind the reticle target or extend this ray through solid cover.
      const hits=[h],seen=new Set([e.id])
      let last=h
      const limit=branch==='lance'?2:branch==='nova'?1:Infinity
      while(seen.size<Math.min(boxes.length,limit)){
        last=ray(room,o,d,k.range,boxes.filter(box=>!seen.has(box.id)),true)
        if(!last.e||!canHit(last.e)||seen.has(last.e.id))break
        hits.push(last);seen.add(last.e.id)
      }
      shot(hits.at(-1).to,true,{charge})
      a.prepare?.(raw,hits.map(v=>v.e))
      const critical=hits.find(v=>v.critical)
      for(const [i,v] of hits.entries())damage(a,v.e,i?raw*.72:raw,v.critical,!i)
      if(branch==='lance'&&hits.length>1)cue(room,a,h.to,hits[1].to)
      if(branch!=='lance'&&(critical||branch==='nova')){
        const pos=(critical||h).to
        if(branch==='nova')cue(room,a,pos)
        event(room,a,'blast',{pos,r:3.4})
        for(const {e} of near(room,pos,3.4,3,seen))damage(a,e,raw*.45,false,false,undefined,true)
      }
      return true
    }
    let visual=charge===undefined?undefined:{charge}
    if(mode==='tether'){
      // Only a completed, uninterrupted channel can prime the next lock.
      const prev=p.beamLink
      const streak=contact&&prev?.id===e.id&&prev.until>=weaponTime(room)&&prev.kit===a.kit?Math.min(3,prev.streak+1):0
      p.beamLink=null
      a.streak=streak;a.heat=streak/3
      raw*=1.12**streak*(p.vent>0?1.35:1)
      a.raw=raw
      // Accelerated beam builds must complete all four pulses before
      // spending the next cell, or separate channels can overlap.
      if(p.mods)a.params={...k,interval:shotTime(p)/k.pulses}
      visual={heat:a.heat,vent:p.vent>0}
    }
    shot(h.to,contact,visual)
    const struck=damage(a,e,raw,h.critical,!alt)
    if(relay)bolt(room,a,from,relay.pos)
    if(mode==='chain'&&struck&&!forkChain(room,a,e))hops(room,a,e)
    if(mode==='weak-mark'&&struck&&e.hp)e.weaponMark={until:weaponTime(room)+k.markTime,bonus:k.markBonus,by:p.id}
    if(mode==='burst'||mode==='tether'&&struck&&e.hp)return add({foe:e,next:weaponTime(room)+a.params.interval,left:(k.rounds??k.pulses)-1})
    if(mode==='backstep-shot')return add({dir:aim(p.yaw),left:k.stepTime})
    return true
  }
  default:return false // Legacy primaries are owned by arsenal.js.
  }
}

function channel(room,f){
  const {p,params:k,mode}=f
  if(!p.hp||p.reload||p.swap||p.gun!==f.slot||(p.kit??0)!==f.kit||p.loadout?.[p.gun]!==f.equipped)return false
  const o=point(p,EYE),e=f.foe,tether=mode==='tether'
  const to=tether&&e?.hp?center(e):null
  if(tether&&(!p.weaponHeld||!canHit(e)||!room.enemies.includes(e)||distance(o,to)>k.range||!line(o,to,room.map)))return false
  if(weaponTime(room)+EPS<f.next)return true
  f.next+=k.interval
  if(tether){
    const ramp=f.mechanism===11?1+.08*(k.pulses-f.left):1
    event(room,f,'bolt',{from:o,to,heat:f.heat});damage(f,e,f.raw*ramp)
    if(f.branch==='conduct'&&f.left===1)fanOut(room,f,to,6,2,f.raw*.52,new Set([e.id]))
    if(f.branch==='grasp'&&e.hp&&dist(p,e)>2){
      const x=e.x,z=e.z
      impulse(room,e,o,-Math.min(1.5,dist(p,e)-2))
      if(e.x!==x||e.z!==z)cue(room,f,to,center(e))
    }
    if(f.left===1&&e.hp)p.beamLink={id:e.id,until:weaponTime(room)+.5,streak:f.streak,kit:f.kit}
  }
  else{
    const offset=f.branch==='rake'&&!p.ads?(f.left===2?-.13:.13):0
    const h=ray(room,o,aim(p.yaw+offset,p.pitch),k.range,bodies(room),true)
    bolt(room,f,o,h.to);damage(f,h.e,f.raw,h.critical)
    if(offset&&h.e)cue(room,f,h.to)
    if(f.branch==='triple'){
      if(h.e!==e)f.foe=null
      else if(e&&f.left===1)discharge(room,f,center(e),2.8,f.raw*.68,3)
    }
  }
  return --f.left>0&&(!tether||e.hp>0)
}
function backstep(room,f){
  const {p,params:k,dir}=f,map=room.map
  if(!p.hp||!grounded(p,map))return false
  const dt=Math.min(DT,f.left),amount=k.backstep*dt/k.stepTime
  slide(p,map,-dir.x*amount,-dir.z*amount,RADIUS)
  const y=floor(p,map)
  if(p.y-y>.34)p.air=true
  else p.y=y
  return (f.left-=dt)>EPS&&!p.air
}
function flak(room,f,o,d,stop,cover){
  const {params:k}=f,orbs=room.projectiles??[]
  const body=ray(room,o,d,stop,bodies(room,canHit))
  let first=body.e?body.length:Infinity,orb
  const check=(pos,b)=>{
    const t=sphere(o,d,pos,k.triggerRadius)
    if(t<first&&t<=stop&&(!cover||t<stop)&&line(tip(o,d,t),pos,room.map)){first=t;orb=b}
  }
  for(const e of room.enemies)if(canHit(e))check(center(e))
  for(const b of orbs)if(b.seek)check(b,b)
  if(first===Infinity)return false
  if(orb){orbs.splice(orbs.indexOf(orb),1);f.confirm?.();event(room,f,'intercept',{pos:point(orb)})}
  const pos=tip(o,d,first)
  blast(room,f,pos,k.radius,near(room,pos,k.radius,k.maxTargets))
  return true
}
function burstAt(room,f){
  const {pos,params:k}=f
  if(f.branch==='impact'||f.branch==='sink'||f.branch==='ambush')cue(room,f,pos)
  blast(room,f,pos,k.radius,near(room,pos,k.radius,k.maxTargets))
  return false
}
function flight(room,f){
  const {mode,params:k,p,pos:o}=f,map=room.map,dt=Math.min(f.life,DT)
  f.life-=dt
  const alive=f.life>EPS
  // Aim low for a planted gravity well. A high airburst leaves the enemy
  // formation untouched until impact and can clear distant cover.
  if(f.rest&&f.life<=k.pullTime+EPS){
    for(const {e} of near(room,o,k.pullRadius,6))impulse(room,e,o,-dt*10)
  }
  if(f.rest)return alive||burstAt(room,f) // Only a lob rests before its fuse expires.
  if(f.lock){
    const pos=center(f.lock),v=delta(o,pos)
    if(!canHit(f.lock)||!room.enemies.includes(f.lock)||!line(o,pos,map))f.lock=null
    else if(norm(v)>EPS)f.dir=turnToward(f.dir,v,k.turnRate*dt)
  }
  let d=f.dir,max=f.left,len=k.speed*dt
  if(k.gravity){
    const v=scale(d,len)
    v.y=(f.vy-k.gravity*dt*.5)*dt;f.vy-=k.gravity*dt
    len=norm(v)
    if(len>EPS)d=scale(v,1/len)
  }
  if(f.returning){
    const v=delta(o,point(p,EYE)),l=norm(v)
    if(l<=k.catchRadius)return false
    d=scale(v,1/l);len=k.returnSpeed*dt;max=l-k.catchRadius
  }
  len=Math.min(len,max)
  const cover=solid(map,o,d,len),stop=cover?.length??len
  if(mode==='flak'&&flak(room,f,o,d,stop,cover))return false
  if(mode==='homing'||mode==='stagger-bolt'){
    const {e}=ray(room,o,d,stop,bodies(room))
    if(e){
      const stagger=k.stagger&&e.kind!=='titan'&&!e.elite&&!e.ward&&!e.steadfast&&
        !['spawn','stun','dead'].includes(e.phase)
      if(damage(f,e,f.raw,false,false,stagger&&e.phase==='wind')&&e.hp){
        if(stagger)change(e,'stun',k.stagger)
        if(mode==='homing')inscribe(room,f,e)
      }
      return false
    }
  }
  if(mode==='return'){
    bladeSweep(room,f,o,d,stop)
    if(f.returning){
      f.pos=tip(o,d,len)
      return alive&&!cover&&len<max-EPS
    }
    f.pos=tip(o,d,cover?Math.max(0,stop-SKIN):len)
    if(cover||(f.left-=len)<=EPS)turnDisc(f)
    return alive
  }
  if(cover){
    if(mode!=='lob'&&mode!=='mine')return false
    const s=surface(map,cover.pos,d)
    if(mode==='mine'){
      if(!s?.walkable)return false
      f.pos=s.pos;f.armAt=weaponTime(room)+k.armTime;f.expires=weaponTime(room)+k.ttl;f.r=k.triggerRadius
      return true
    }
    f.pos=s?.pos??tip(o,d,Math.max(0,stop-SKIN));f.rest=true
    if(f.branch==='impact')return burstAt(room,f)
  }else f.pos=tip(o,d,len)
  if(mode==='lob')return alive||burstAt(room,f)
  return alive&&(f.left-=len)>EPS
}

function mineTriggered(room,f){
  const r=f.params.triggerRadius
  if(f.branch!=='ambush')return near(room,f.pos,r,1).length>0
  // A small pressure pad tests the feet. Using torso distance here would
  // make tall guards immune even while standing directly on the mine.
  return room.enemies.some(e=>canHit(e)&&distance(f.pos,target(e))<=r&&line(f.pos,center(e),room.map))
}

export function stepWeaponActions(room){
  if(!room.weaponEffects?.length)return
  room.weaponEffects=room.weaponEffects.filter(f=>{
    if(f.p.online===false||room.players&&!room.players.includes(f.p))return false
    if(f.special)return stepSpecial(room,f)
    if(f.mode==='burst'||f.mode==='tether')return channel(room,f)
    if(weaponTime(room)<=f.born)return true
    if(f.mode==='backstep-shot')return backstep(room,f)
    if(f.mode==='ember-patch'){
      if(weaponTime(room)+EPS<f.next)return true
      f.next+=f.params.interval;burstAt(room,f)
      return --f.left>0
    }
    if(f.armAt!==undefined){
      if(weaponTime(room)>=f.expires-EPS)return false
      return !armed(f,weaponTime(room))||!mineTriggered(room,f)||burstAt(room,f)
    }
    return flight(room,f)
  })
}

export function weaponTraces(room){
  const traces=[]
  for(const f of room.weaponEffects??[]){
    if(f.special){
      const t=specialTrace(room,f)
      if(t)traces.push(t)
    }else if(f.pos){
      const {id,pos,mode,gun,r,rest}=f
      traces.push({id,...point(pos),mode,gun,...(r?{r}:{}),...(rest?{well:true}:{})})
    }
  }
  return traces
}
