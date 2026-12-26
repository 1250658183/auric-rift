import {aim,point,tip,EYE,guns,cap,engraved,shieldMax,lifeMax,line,skillCD,angle} from '../shared/rules.js'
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
const center=e=>point(e,torsoHeight(e))
// Ranged perks and explosions have a finite vertical reach, including when
// the shooter is riding twenty metres above the target.
const range=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const reach=(a,b)=>range(center(a),center(b))
const restore=(p,h,s)=>{p.hp=Math.min(lifeMax(p),p.hp+h);p.sh=Math.min(shieldMax(p),p.sh+s)}

export function harm(room,p,e,amount,critical=false,source='gun'){
  if(!e.hp)return
  let ambush=false
  if(e.post){
    if(source!=='gun')return
    if(e.post===4){
      ambush=critical&&range(point(p,EYE),weak(e))>=firstShotRange
      room.wave(4,p.id,ambush?'ambush':'alert')
    }else engage(room,e,p)
  }
  const distance=range(point(p,1.2),center(e)),direct=source==='gun'
  let multiplier=1+.095*(p.rank||0)
  if(e.ward)multiplier*=.23
  if(e.kind==='titan'){
    if(direct)multiplier*=critical?1.09:.69
    else multiplier*=.82
  }
  if(e.elite||e.kind==='titan')multiplier*=1+p.mods[10]*.45
  if(p.hero===1&&distance<10)multiplier*=1.25
  if(p.hero===2&&p.over>0)multiplier*=1.4
  if(direct){
    if(critical){
      multiplier*=guns[p.gun].crit*(1+.5*p.mods[4])
      if(p.hero===0)p.skill=Math.max(0,p.skill-.26)
      if(p.mods[4])restore(p,0,p.mods[4]*3)
      p.crits++
    }
    if(e.tag&&e.tag.t>room.time&&(e.tag.p!==p.id||e.tag.g!==p.gun))
      multiplier*=1+.5*p.mods[9]
    e.tag={t:room.time+1.8,p:p.id,g:p.gun}
  }
  const dealt=Math.min(e.hp,Math.round(amount*multiplier+(ambush?e.max*.04:0)))
  e.hp-=dealt;p.damage+=dealt;e.aggro=p.id;e.until=room.time+1
  let stun=ambush
  if(e.hp&&direct&&critical&&(e.phase==='wind'||forging(e)||e.kind==='hawk'&&e.phase==='strike')&&!e.steadfast&&!e.ward){
    e.stress=(e.stress||0)+dealt
    const threshold=channeling(e)?eclipseLimit(e):forging(e)?wheelLimit(e):e.kind==='titan'?e.max*.049:e.max*(e.kind==='hawk'?.215:.27)
    if(e.stress>=threshold){
      if(channeling(e))room.event('eclipsed',{pos:weak(e)})
      if(forging(e))room.event('quenched',{pos:weak(e)})
      if(e.kind==='titan')e.guardNext=true
      e.stress=0;stun=true;change(e,'stun',e.kind==='titan'?1.23:.7);p.breaks++
    }
  }
  if(direct&&e.kind==='titan'&&e.hp)reply(room,e,p)
  const pos=critical?weak(e):center(e)
  room.event('hit',{by:p.id,mob:e.id,d:dealt,crit:critical,kill:!e.hp,stun,pos,source})
  if(e.hp)return
  if(e.link){
    const king=room.enemies.find(b=>b.kind==='titan'&&b.hp)
    if(king&&king.ward&&!--king.ward)room.event('unbound',{pos:center(king)})
  }
  p.kills++;room.fallen++
  if(room.time-p.lastKill<2.5&&p.mods[7])p.ammo[p.gun]=cap(p)
  p.lastKill=room.time
  restore(p,p.mods[11]*5,p.mods[5]*6)
  change(e,'dead',e.kind==='titan'?1.32:.82)
  e.vx=e.vz=0
  if(e.elite||room.rand()<.18){
    room.drops.push({x:e.x,z:e.z,y:e.base||0,id:room.uid(),mob:e.id,kind:e.elite?'core':'heal',life:28})
  }
  if(p.mods[1]&&source!=='blast'){
    room.event('blast',{pos,r:5})
    for(const f of room.enemies)
      if(f.hp&&range(pos,center(f))<5&&line(pos,center(f),room.map))harm(room,p,f,66*p.mods[1],false,'blast')
  }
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
    harm(room,p,foe,damage,false,'arc')
    pos=end
  }
}

export function shoot(room,p,c){
  const g=guns[p.gun],o=point(p,EYE),targets=room.targets(c.at)
  const hits=new Map()
  let end=null,intercepted=false
  const trail=nearbyBell(room.map,room,p)
  const choke=p.gun===1&&p.ads&&engraved(p,3)
  const cone=g.cone*(choke?.265:p.ads?.58:1)
  for(let i=0;i<g.pellets;i++){
    const theta=i*2.4+p.shots*1.28
    const r=i===0?0:Math.sqrt(i/(g.pellets-1))*cone
    const dir=aim(p.yaw+Math.cos(theta)*r,p.pitch+Math.sin(theta)*r)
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
    if(lens){
      chip(room,p,lens.h)
      if(!i)end=tip(o,dir,lens.distance)
      intercepted=true
      if(p.gun!==2)continue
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
      if(p.gun!==2)continue
    }
    if(!i)end=tip(o,dir,length)
    const e=room.enemies.find(e=>e.id===id&&e.hp>0)
    if(!e)continue
    // Opening a distant encounter is a deliberate centre hit. A pellet
    // beside the reticle, a penetrator exiting a different target or a
    // round used to destroy an orb must not pull an untouched outpost.
    if(e.post&&(i&&!hits.has(e)||!i&&intercepted))continue
    const dmg=g.dmg*(p.gun===1?Math.min(1,(choke?24:12)/Math.max(1,length)):1)*(choke?1.15:1)
    const a=hits.get(e)||{d:0,critical:false}
    a.d+=dmg
    if(!e.post||!i)a.critical||=critical
    hits.set(e,a)
    // The rail weapon can pass through one target, never a piece of cover.
    if(p.gun===2){
      const b=cast(o,dir,room.map,targets,id)
      const other=room.enemies.find(f=>f.id===b.id&&f.hp&&!f.post)
      if(other)hits.set(other,{d:g.dmg*.8,critical:b.critical})
      if(other)end=tip(o,dir,b.length)
    }
  }
  const charge=p.gun===2&&engraved(p,5)?p.charge:0
  room.event('shot',{by:p.id,n:c.n,serial:p.shots,gun:p.gun,from:o,to:end,hit:hits.size>0||intercepted,charge})
  if(hits.size||intercepted)p.hits++
  if(!hits.size||p.gun!==0)p.series=p.focusId=0
  let ignited=false
  for(const [e,h] of hits){
    let bonus=1+charge*.9
    if(!p.gun&&engraved(p,1)){
      p.series=e.id===p.focusId&&room.time<p.focusUntil?Math.min(p.series+1,4):0
      p.focusId=e.id;p.focusUntil=room.time+.84;bonus+=p.series*.12
    }
    harm(room,p,e,h.d*(p.prime?2:1)*bonus,h.critical)
    if(!p.gun&&engraved(p,0)&&++p.bursts%4===0)chain(room,p,center(e),2,65,e.id)
    if(p.gun===2&&h.critical&&engraved(p,4))chain(room,p,center(e),1,148,e.id)
    if(p.gun===1&&engraved(p,2)&&range(o,center(e))<=10&&!ignited){
      ignited=true;room.event('blast',{pos:center(e),r:4})
      for(const f of room.enemies)if(f!==e&&f.hp&&reach(f,e)<=4&&line(center(f),center(e),room.map))
        harm(room,p,f,98,false,'shock')
    }
    if(p.mods[0]&&p.hits%5===0)chain(room,p,center(e),3,65*p.mods[0],e.id)
    if(p.prime){
      room.event('blast',{pos:center(e),r:4})
      for(const f of room.enemies)if(f.hp&&f!==e&&reach(e,f)<4&&line(center(e),center(f),room.map))
        harm(room,p,f,71,false,'shock')
    }
  }
  p.prime=false
}
export function ability(room,p){
  if(p.skill>0)return
  p.skill=skillCD(p);p.casts++
  if(p.mods[6])p.inv=Math.max(p.inv,2)
  const o=point(p,1.2)
  room.event('ability',{by:p.id,hero:p.hero,pos:o})
  if(p.hero===0){
    p.ammo[p.gun]=cap(p);p.reload=0
    chain(room,p,o,6,139)
  }else if(p.hero===1){
    for(const q of room.alive)restore(q,0,48)
    room.projectiles=room.projectiles.filter(b=>range(o,b)>11)
    for(const e of room.enemies)if(e.hp&&!e.post&&range(o,center(e))<11&&line(o,center(e),room.map)){
      harm(room,p,e,158,false,'pulse')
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
      harm(room,p,e,85,false,'blade')
    }
  }
}
