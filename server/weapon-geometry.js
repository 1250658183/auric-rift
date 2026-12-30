import {line,point,tip,xyz} from '../shared/rules.js'
import {cast,target,weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'

export const weaponTime=room=>room.campTime??room.time
const center=e=>point(e,torsoHeight(e))
const delta=(a,b)=>xyz(b.x-a.x,b.y-a.y,b.z-a.z)
const norm=v=>Math.hypot(v.x,v.y,v.z)
const scale=(v,k)=>xyz(v.x*k,v.y*k,v.z*k)
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const distance=(a,b)=>norm(delta(a,b))
const canHit=(e,allowPost=false)=>e?.hp>0&&(!e.post||allowPost)
const bodies=(room,keep=e=>e.hp>0)=>room.enemies.filter(e=>keep(e)).map(target)
const event=(room,a,type,data)=>room.event(type,{by:a.p.id,gun:a.gun,hero:a.hero,mode:a.mode,serial:a.serial,...data})
const bolt=(room,a,from,to)=>event(room,a,'bolt',{from,to})

function damage(a,e,raw=a.raw,critical=false,allowPost=false,interrupt,derivative=false){
  if(!canHit(e,allowPost))return false
  a.hit(e,raw,critical,{allowPost,interrupt,derivative})
  return true
}
function sphere(o,d,pos,r){
  const v=delta(o,pos),along=dot(v,d),gap=dot(v,v)-r*r
  if(gap<=0)return 0
  const disc=along*along-gap
  return along>0&&disc>=0?along-Math.sqrt(disc):Infinity
}
function ray(room,o,d,range,boxes,canCrit=false){
  const h=cast(o,d,room.map,boxes),length=Math.min(range,h.length)
  const e=h.id!==null&&h.length<=range?room.enemies.find(e=>e.id===h.id&&e.hp>0):undefined
  const w=canCrit&&e&&h.critical&&(boxes.find(t=>t.id===e.id)?.weak??weak(e))
  return {e,length,to:tip(o,d,length),critical:!!w&&sphere(o,d,w,w.r)<=range}
}
function near(room,o,r,count,skip){
  return room.enemies.filter(e=>canHit(e)&&!skip?.has(e.id)).map(e=>{
    const pos=center(e)
    return {e,pos,d:distance(o,pos)}
  }).filter(v=>v.d<=r&&line(o,v.pos,room.map)).sort((a,b)=>a.d-b.d).slice(0,count)
}
function blast(room,a,pos,r,targets,raw=a.raw,payload=a){
  event(room,a,'blast',{pos,r})
  payload.prepare?.(raw,targets.map(({e})=>e))
  for(const {e} of targets)damage(payload,e,raw)
}
export {center,delta,norm,scale,dot,distance,canHit,bodies,event,bolt,damage,sphere,ray,near,blast}
