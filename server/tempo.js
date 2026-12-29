// Pacing is local to one field fight. No rolls, extra bodies, cancelled
// attacks or hidden changes to damage. All deadlines run on simulation time.
import {dist,line,point} from '../shared/rules.js'
import {inFormation} from '../shared/factions.js'

export function openTempo(room){
  if(room.site===4||!room.act&&room.site===0)return room.tempo=null
  const market=room.map.bazaar&&room.map.index===0&&room.site===1&&
    room.alive.some(p=>dist(p,room.map.points[1])<=29)
  return room.tempo={beat:'probe',since:room.time,rest:0,rearm:0,peak:0,incoming:0,
    seats:new Map(),market:market?(((room.marketOffset??room.firstStory)+room.run)%2?'low':'slope'):undefined}
}
export function tempoSnapshot(room){
  const s=room.tempo
  if(s&&room.phase==='play'&&!room.travel.length)return {beat:s.beat,market:s.market,district:s.district,focus:s.focus}
}
function seat(s,p,t){
  if(!s.seats.has(p.id))s.seats.set(p.id,{x:p.x,z:p.z,since:t,hurt:0,at:t,shots:p.shots,
    down:false,incoming:0,owners:new Set()})
  const q=s.seats.get(p.id)
  q.hurt=Math.max(0,q.hurt-(t-q.at)*19)
  q.at=t
  return q
}
// Called after immunity and shields have been checked by Run.hurt.
export function hurtTempo(room,p,dmg){
  if(!room.tempo)return
  const q=seat(room.tempo,p,room.time)
  q.hurt=Math.min(95,q.hurt+dmg)
}

// Count actual inbound casts, not the number of segments in a fan. Count
// bullets only if their next half-second intersects this rider's capsule.
function incoming(room,p,q){
  const owners=q.owners
  owners.clear()
  for(const e of room.enemies)if(e.hp&&e.victim===p.id&&(e.phase==='wind'||e.phase==='strike'))owners.add(e.id)
  for(const h of room.danger){
    if(h.life<=0)continue
    if(h.to===p.id||(h.type==='formation'?inFormation(h,p):
      h.r&&Math.abs(h.y-p.y)<3&&dist(h,p)<h.r+.5))owners.add(h.owner??h.id)
  }
  for(const b of room.projectiles){
    const dx=p.x-b.x,dz=p.z-b.z,v=b.vx*b.vx+b.vz*b.vz
    if(!v)continue
    const t=(dx*b.vx+dz*b.vz)/v
    if(t>0&&t<=Math.min(.5,b.ttl)&&Math.abs(b.y+t*b.vy-p.y-1)<1.3&&
      (dx-t*b.vx)**2+(dz-t*b.vz)**2<.84)owners.add(b.id)
  }
  return owners.size
}
export function stepTempo(room){
  const s=room.tempo
  if(!s)return
  const t=room.time,previous=s.beat
  let peak=0,threat=0,down=false,focus,score=0
  for(const p of room.players){
    if(!p.online)continue
    const q=seat(s,p,t)
    if(q.down!==(!p.hp)){
      q.down=!p.hp
      s.rest=Math.max(s.rest,t+(q.down?2.15:1.05))
      q.since=t
    }
    if(!p.hp){
      down=true
      if(p.saved)s.rest=Math.max(s.rest,t+.36)
      continue
    }
    q.incoming=incoming(room,p,q)
    peak=Math.max(peak,q.hurt)
    threat=Math.max(threat,q.incoming)
    if(p.hide||p.flight||p.air||p.inv>0||dist(p,q)>1.9){
      q.x=p.x;q.z=p.z;q.since=t;q.shots=p.shots
    }
    const held=t-q.since
    if(held<1.46||q.hurt>18||q.incoming>=2)continue
    const value=held+Math.min(2,(p.shots-q.shots)*.25)
    if(value>score){focus=p.id;score=value}
  }
  s.peak=peak;s.incoming=threat
  const age=t-s.since
  // A rescue gets an immediate window. A permanently fallen seat cannot
  // freeze the queue, and even sustained danger permits staggered attacks.
  if((previous==='cross'&&age>=3.8)||(previous==='ease'&&age>=1.3)){
    s.rest=Math.max(s.rest,t+.75)
    s.rearm=t+2.1
  }
  if(t<s.rest)s.beat='recover'
  else if(((peak>=38||threat>=3)&&t>=s.rearm)||(previous==='ease'&&age<.55))s.beat='ease'
  else if(!down&&peak<26&&threat<3&&t>=s.rearm&&
    (focus||previous==='cross'&&age<1.15))s.beat='cross'
  else s.beat='probe'
  if(s.beat!==previous)s.since=t
  s.focus=s.beat==='cross'?focus:undefined
}

// Only gates new wind-ups. Active attacks, weak-point breaks, taunts and
// the returning sentry's first beam keep their original deadlines.
export function attackBudget(room,e,p){
  const s=room.tempo
  if(!s||e.post||e.link||e.kind==='titan'||e.counterShot&&!e.pattern)return 4
  const q=s.seats.get(p.id)
  if(s.beat==='recover')return 1
  if(q?.incoming>=3||q?.hurt>=38)return 1
  if(s.beat==='ease')return 2
  return s.beat==='cross'?4:3
}

// One reserved firing lane can focus an exposed stationary shooter. Never
// acquire through cover, follow a dodge, or interrupt a stronger taunt.
export function focusLane(room,e){
  const s=room.tempo
  if(!s?.focus||s.markUntil>room.time||e.bounty||e.tauntUntil>room.time)return
  const p=room.alive.find(p=>p.id===s.focus)
  if(!p||p.hide||dist(e,p)>29||!line(point(e,.95),point(p,1.1),room.map))return
  s.markUntil=room.time+1.25
  return p
}
