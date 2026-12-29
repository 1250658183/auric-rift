import {HZ,dist,line,point,rescueTarget} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {expeditionRegions,expeditionTuning as tuning,nearbyExpedition,cacheEligible} from '../shared/expedition.js'

// No geometry, actors, enemy budget, or combat RNG is owned by this module.
const scenes=new WeakMap()
function sceneFor(room){
  const s=scenes.get(room)
  if(s&&s.zone===room.zone&&s.run===room.run)return s
}
const playing=room=>room.phase==='play'&&!room.paused&&!room.wait
const elapsed=(room,until)=>room.time+1e-8>=until
function anchors(map,zone){
  const floor=(x,z)=>({x,y:ground(map,x,z),z})
  if(zone===0){
    const {x,y,lo,hi}=map.bridge,z=(lo+hi)*.5
    // On the deck, offset from the spring and the lower abutments.
    return [{x,y,z:z+8},{x,y,z:z-8}]
  }
  if(zone===1){
    const low=map.trails.find(t=>!t.high)
    return [floor(low.x,low.z+7),floor(low.x,low.z-4)]
  }
  if(zone===2){
    const pier=map.pass.routes[0].gate[1]
    return [floor(pier.x-Math.sign(pier.x)*(pier.w+1.55),pier.z)]
  }
  const site=map.points[tuning.cacheSite]
  // A clear two-leg run around the eastern ruins, away from the boss gate.
  return [floor(site.x+4,site.z+4),floor(site.x+18,site.z+4),floor(site.x+4,site.z-12)]
}

const clearTicks=tuning.clear*HZ,period=(tuning.clear+tuning.fog)*HZ
export function openExpedition(room){
  const {zone,map}=room,region=expeditionRegions[zone]
  if(!region||!map){scenes.delete(room);return}
  let offset=0
  if(zone===1){
    const random=room.worldRand?.()??((Math.imul(room.seed??0,1664525)+1013904223)>>>0)/2**32
    offset=Math.floor(Math.max(0,Math.min(.999999,random))*period)
  }
  const points=anchors(map,zone).map((a,i)=>({id:region.markers[i],...a}))
  scenes.set(room,{zone,run:room.run,region,offset,opened:room.time,serial:0,
    first:points[0],last:points.at(-1),echo:points[1],cooldown:new WeakMap(),
    progress:0,until:0,by:undefined,done:false,routes:0,guardian:false,finale:false})
}

function tide(s,time){
  const tick=Math.max(0,Math.round((time-s.opened)*HZ))+s.offset,phase=tick%period
  const fog=phase>=clearTicks,end=fog?period:clearTicks
  return {state:fog?'fog':end-phase<tuning.relayLead*HZ?'closing':'ready',until:s.opened+(tick-phase+end-s.offset)/HZ}
}
const hasFight=room=>room.site===tuning.cacheSite&&!room.travel.length&&
  (room.queue.length>0||room.enemies.some(e=>e.hp&&!e.post&&e.kind!=='titan'))
// The room records 'visited' after the last death animation. Include the
// short settlement window, but never the approach to the occupied summit.
// Once the summit is cleared, a teammate starting the boss or a patrol
// elsewhere cannot take this route away from the runner.
const clearedSummit=room=>room.site===tuning.cacheSite&&!room.travel.length&&!hasFight(room)||
  !!(room.visited&(1<<tuning.cacheSite))&&(room.travel.includes(4)||room.site===4)
const ATTUNED=2,RELAY=3
const ventOpen=(room,s)=>!s.guardian&&(room.travel.includes(4)||room.site===4)

function marker(a,state='ready',until,by){
  const view={...a,state}
  if(until!==undefined)view.until=until
  if(by!==undefined)view.by=by
  return [view]
}
// A scene has at most one visible interaction at a time. All labels/radii
// live in the shared catalog; deadlines are absolute simulation seconds.
export function expeditionState(room){
  const s=sceneFor(room)
  if(!s||s.done)return []
  const {first:a,last:b}=s
  switch(s.zone){
    case 0:return marker(s.progress?b:a)
    case 1:{
      if(s.progress)return elapsed(room,s.until)?[]:marker(b,'ready',s.until,s.by)
      const w=tide(s,room.time)
      return marker(a,w.state,w.until)
    }
    case 2:return s.progress?marker(a,'armed',s.until,s.by):marker(a,ventOpen(room,s)?'ready':'locked')
    case 3:
      if(s.progress&&elapsed(room,s.until))return []
      if(s.progress===ATTUNED)return marker(b,'ready',s.until,s.by)
      if(s.progress===RELAY)return marker(s.echo,'ready',s.until,s.by)
      if(s.progress)return marker(a,'armed',s.until,s.by)
      if(s.guardian||!elapsed(room,s.retryAt??0))return []
      if(clearedSummit(room))return marker({...a,relay:true})
      return marker(a,hasFight(room)?'ready':'locked')
  }
  return []
}

function emit(room,s,intent,body){
  const id=`${s.run}:${s.zone}:${++s.serial}`
  room.event('expedition',{id,zone:s.zone,intent,...body})
  return id
}
function arm(s,p,until){s.progress=1;s.by=p.id;s.until=until}
function relay(room,s){
  s.progress=RELAY
  emit(room,s,'relay',{by:s.by,pos:s.echo,until:s.until})
}
function prime(room,s){
  s.progress=ATTUNED
  emit(room,s,'primed',{by:s.by,pos:s.last,until:s.until})
}
function fail(room,s,pos,retry=false,reason){
  const by=s.by
  s.done=!retry;s.progress=0;s.by=undefined;s.until=0
  const body={by,pos}
  if(reason){
    body.reason=reason
    if(retry)body.retryAt=s.retryAt=room.time+tuning.cacheRetry
  }
  emit(room,s,'failed',body)
}
function record(room,s,p,pos){
  s.done=true
  const collect=`${s.region.key}:lore`,reward={...s.region.reward}
  // This event is a display/journal intent, never a second grant path.
  const id=emit(room,s,'recorded',{by:p.id,pos,collect,reward})
  room.grantExpedition?.(p,{...reward,id})
}

// Interaction uses a press edge so a completed rescue cannot arm a hazard.
export function useExpedition(room,p){
  const s=sceneFor(room)
  if(!s||s.done||!playing(room)||!p?.online||!p.hp||!room.players.includes(p)||
    !elapsed(room,s.cooldown.get(p)??0)||rescueTarget(p,room.players,room.map))return false
  const m=nearbyExpedition(room.map,expeditionState(room),p)
  if(!m)return false
  const {first:a,last:b}=s
  s.cooldown.set(p,room.time+tuning.cooldown)
  switch(s.zone){
    case 0:
    case 1:
      if(s.progress)record(room,s,p,b)
      else{
        if(s.zone===0)s.progress=1
        else arm(s,p,m.until)
        emit(room,s,'linked',{by:p.id,pos:b})
      }
      break
    case 2:
    case 3:
      if(s.progress===ATTUNED)record(room,s,p,b)
      else if(s.progress===RELAY)prime(room,s)
      else{
        arm(s,p,room.time+(s.zone===2?tuning.fuse:tuning.cacheTime))
        if(m.relay)relay(room,s)
        else emit(room,s,'armed',{by:p.id,pos:a,until:s.until})
      }
      break
  }
  return true
}

const keeper=(room,id)=>room.players.find(p=>p.id===id&&p.online&&p.hp>0)
function exposed(room,p,a){
  return dist(p,a)<tuning.blast&&Math.abs(p.y-a.y)<tuning.blastHeight&&
    line(point(a,1),point(p,1),room.map)
}
export function stepExpedition(room){
  const s=sceneFor(room)
  if(!s||s.done||!s.progress||s.zone===0||!playing(room))return
  const {first:a,last:b}=s,p=keeper(room,s.by),late=elapsed(room,s.until)
  if(s.zone===1){
    if(!p||late)fail(room,s,b,true)
  }else if(s.zone===2){
    // A guardian defeat cancels even this optional pending threat. It never
    // splashes uninvolved teammates, enemies, or a player behind masonry.
    if(s.guardian){fail(room,s,a);return}
    if(!late)return
    if(!p){fail(room,s,a);return}
    if(exposed(room,p,a)){
      room.hurt(p,tuning.damage,{...a,type:'expedition'})
      fail(room,s,a)
    }else record(room,s,p,a)
  }else if(!p||late){
    const pos=s.progress===ATTUNED?b:s.progress===RELAY?s.echo:a
    const reason=late?'timeout':room.players.some(q=>q.id===s.by&&q.online)?'down':'offline'
    fail(room,s,pos,!s.guardian,reason)
  }else if(s.progress===1&&clearedSummit(room)){
    // A teammate, a status tick or a distant kill can exhaust the wave.
    // Never award a free kill or restart the clock on this transition.
    relay(room,s)
  }
}

// Call for trusted hit events synchronously, before a dead actor is pruned.
// Route/finale checkpoints are called by the room as it completes a stage,
// not accepted as a client command or inferred from proximity.
export function expeditionEvent(room,e){
  if(e.type!=='hit'&&e.type!=='route'&&e.type!=='guardianClear')return
  const s=sceneFor(room)
  if(!s)return
  if(e.type==='route'){
    const site=e.site,bit=1<<site
    if((site!==1&&site!==2)||room.site!==site||!(room.visited&bit)||s.routes&bit||room.queue.length||
      room.enemies.some(m=>m.hp&&!m.post))return
    s.routes|=bit
    emit(room,s,'route',{site,collect:`${s.region.key}:route:${site}`})
    return
  }
  if(e.type==='guardianClear'){
    if(!s.guardian||s.finale||room.site!==4||room.enemies.length)return
    s.finale=true
    emit(room,s,'finale',{collect:`${s.region.key}:finale`})
    return
  }
  const cache=s.zone===3&&!s.done&&s.progress===1&&room.site===tuning.cacheSite&&!room.travel.length&&
    s.by===e.by&&!elapsed(room,s.until)
  if(!e.kill||!cache&&room.site!==4)return
  const mob=room.enemies.find(m=>m.id===e.mob&&m.hp===0&&!m.post)
  if(!mob)return
  if(mob.kind==='titan'){
    if(room.site===4)s.guardian=true
    return
  }
  if(!cache)return
  const p=keeper(room,e.by)
  if(cacheEligible(p,s.first)&&cacheEligible(mob,s.first))prime(room,s)
}
