import {EYE,aim,line,point,tip} from '../shared/rules.js'
import {deployDistance} from '../shared/reticle.js'
import {bodies,bolt,canHit,center,damage,delta,distance,dot,event,near,ray} from './weapon-geometry.js'

// Delayed objects retain the activation's fork and damage callback. A change
// of the equipped branch cannot retrofit a pending shot or another player's kit.
const has=(a,id)=>a.branch===id&&a.p.forks?.[a.gun]===id
export function forkCue(room,a,pos,to){
  if(a.cues>=2)return
  a.cues=(a.cues||0)+1
  room.event('fork',{by:a.p.id,weapon:a.gun,branch:a.branch,pos:point(pos),...(to?{to:point(to)}:{})})
}
const extra=(a,e,mult)=>damage(a,e,a.raw*mult,false,false,undefined,true)

export function directSentry(room,f){
  const p=f.p
  if(!has(f,'beacon')||!p.ads||p.gun!==f.slot)return
  const {e}=ray(room,point(p,EYE),aim(p.yaw,p.pitch),25,bodies(room))
  if(!canHit(e))return
  const pos=center(e)
  if(distance(f.pos,pos)>16||!line(f.pos,pos,room.map))return
  forkCue(room,f,f.pos,pos)
  return {e,pos}
}

// Keep the normal blast budget near each emitter. Only the gap between
// reduced circles deals line damage, even when a monster touches both.
export function barrage(room,a,targets){
  const radius=a.params.blastRadius
  if(!has(a,'barrage')||targets.length!==2||targets.some(f=>f.branch!==a.branch))return radius
  const [{pos:from},{pos:to}]=targets,len=distance(from,to)
  if(len<7||len>18||!line(from,to,room.map))return radius
  forkCue(room,a,from,to)
  bolt(room,a,from,to)
  const axis=delta(from,to),r=3.5
  let left=4
  for(const e of room.enemies){
    if(!canHit(e))continue
    const c=center(e),t=dot(delta(from,c),axis)/(len*len)
    if(t<0||t>1||distance(c,from)<=r||distance(c,to)<=r)continue
    const on=tip(from,axis,t)
    if(distance(c,on)>1.35||!line(on,c,room.map))continue
    extra(a,e,1)
    if(!--left)break
  }
  return r
}

export function crossWire(room,a,o,first){
  if(!first||!has(a,'crossbow'))return
  const middle=center(first.e)
  if(distance(o,middle)>34||!line(o,middle,room.map))return
  const dir=aim(a.p.yaw+Math.PI/2)
  const reach=d=>Math.max(0,Math.min(6,deployDistance(room.map,middle,d,false)))
  const left=reach(aim(a.p.yaw-Math.PI/2)),right=reach(dir)
  if(left+right<=1.5)return
  return {pos:tip(middle,dir,-left),to:tip(middle,dir,right),dir,length:left+right}
}

export function shatter(room,a,hits,wires){
  if(!has(a,'shatter'))return
  for(const e of hits.keys()){
    const wire=wires.find(f=>f.branch===a.branch&&f.hits.has(e.id))
    if(!wire)continue
    const pos=center(e)
    if(!line(point(a.p,EYE),pos,room.map))continue
    wire.spent=true
    forkCue(room,a,pos)
    event(room,a,'blast',{pos,r:3.2})
    for(const t of near(room,pos,3.2,3))extra(a,t.e,.5)
    return
  }
}

// Both shots and enemy missiles test the exact same finite, clipped plane.
export function shieldPoint(room,f,from,to,outbound=false){
  const n=aim(f.yaw),start=dot(delta(f.pos,from),n),end=dot(delta(f.pos,to),n)
  if(start*end>0||Math.abs(start-end)<1e-8||outbound&&(start>=0||end<=0))return
  const hit=tip(from,delta(from,to),start/(start-end))
  if(Math.abs(hit.y-f.pos.y)>1.65||distance({...hit,y:f.pos.y},f.pos)>f.r||!line(f.pos,hit,room.map))return
  return hit
}

export function rebound(room,f,hit){
  if(!has(f,'rebound')||f.params.pulseCap-f.left>=2)return
  const n=aim(f.yaw)
  const t=near(room,hit,14,room.enemies.length).find(v=>dot(n,delta(f.pos,v.pos))>0)
  if(!t)return
  forkCue(room,f,hit,t.pos)
  bolt(room,f,hit,t.pos)
  extra(f,t.e,1.4)
}

export function breach(room,a,shield,hit,freeze){
  if(!has(a,'breach')||!a.p.ads||shield?.branch!==a.branch||!canHit(hit.e))return
  const through=shieldPoint(room,shield,point(a.p,EYE),hit.to,true)
  if(!through||!line(through,center(hit.e),room.map)||!freeze(hit.e,.52))return
  if(!--shield.left)shield.spent=true
  forkCue(room,a,through,hit.to)
}

export function smelt(room,a,marks,detonate){
  if(!has(a,'smelt'))return
  const batch=marks.filter(f=>f.branch===a.branch&&f.foe===a.foe)
  if(batch.length<3)return
  forkCue(room,a,center(a.foe))
  for(const mark of batch.slice(0,3))detonate(room,mark,2.8,.72)
}

export function wildfire(room,a,marks){
  if(!has(a,'wildfire')||marks.some(f=>f.branch!==a.branch))return false
  const other=marks.find(f=>f.foe!==marks[0].foe)
  if(!other)return false
  forkCue(room,a,center(marks[0].foe))
  forkCue(room,a,center(other.foe))
  return true
}

export function undertow(room,a,o,mark){
  if(!has(a,'undertow')||mark?.branch!==a.branch||mark.r<3)return
  const pos=center(mark.foe)
  if(distance(o,pos)>24||!line(o,pos,room.map))return
  return pos
}

export function drift(room,a,old,freeze){
  if(!has(a,'drift')||old?.branch!==a.branch||old.r<3||old.serial!==a.serial-1||!canHit(old.foe))return
  const from=center(old.foe),to=center(a.foe)
  const eye=point(a.p,EYE)
  if(distance(from,to)>8||!line(from,to,room.map)||!line(eye,from,room.map)||!line(eye,to,room.map))return
  a.r=Math.min(a.params.maxStacks,1+Math.floor(old.r/2))
  freeze(old.foe,.44)
  forkCue(room,a,from,to)
}
