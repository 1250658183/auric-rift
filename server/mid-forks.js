import {point,line} from '../shared/rules.js'
import {weaponTime,bolt,center,damage,distance,event,near} from './weapon-geometry.js'

// Derive a private flight profile at the instant of launch. The catalogue
// and other players' bullets must never pick up this shooter's changes.
export function forkParams(base,mode,id){
  if(mode==='lob'&&id==='sink')return {...base,pullTime:.6,pullRadius:8,radius:2.5}
  if(mode==='lob'&&id==='impact')return {...base,pullTime:0,radius:4}
  if(mode==='return'&&id==='orbit')return {...base,range:10,arc:2.45}
  if(mode==='return'&&id==='skewer')return {...base,maxHitsPerLeg:2,arc:.78}
  if(mode==='mine'&&id==='ambush')return {...base,triggerRadius:1,radius:4}
  if(mode==='ricochet'&&(id==='bank'||id==='shards'))return {...base,bounces:id==='bank'?2:1,bounceMult:1}
  return base
}

export function cue(room,a,pos,to){
  if(!a.branch||(a.notices||0)>=2)return
  a.notices=(a.notices||0)+1
  event(room,a,'fork',{weapon:a.gun,branch:a.branch,pos:point(pos),to:to&&point(to)})
}

// Secondary hits use the original activation and cannot recursively proc.
// 'visited' can span multiple simultaneous detonations on the same trigger.
export function fanOut(room,a,pos,radius,limit,raw,visited){
  for(const {e,pos:dest} of near(room,pos,radius,limit,visited)){
    visited.add(e.id)
    cue(room,a,pos,dest)
    bolt(room,a,pos,dest)
    damage(a,e,raw,false,false,undefined,true)
  }
}
export function forkChain(room,a,e){
  if(a.branch!=='star'&&a.branch!=='span')return false
  const split=a.branch==='star'
  fanOut(room,a,center(e),split?6:12,split?3:1,a.raw*(split?.4:.76),new Set([e.id]))
  return true
}

// A bonus discharge does not prime a second legendary or rune activation.
export function discharge(room,a,pos,radius,raw,limit){
  cue(room,a,pos)
  event(room,a,'blast',{pos,r:radius})
  for(const {e} of near(room,pos,radius,limit))damage(a,e,raw,false,false,undefined,true)
}

export function linkedMine(room,first,mines,eye,armed){
  return mines.find(m=>m!==first&&m.kit===first.kit&&armed(m,weaponTime(room))&&
    distance(first.pos,m.pos)<=8&&line(first.pos,m.pos,room.map)&&
    distance(eye,m.pos)<=26&&line(eye,m.pos,room.map))
}
