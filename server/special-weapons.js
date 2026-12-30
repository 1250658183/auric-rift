// Persistent objects share the room's existing effect budget. Their original
// activation owns delayed impacts. No callback or live actor goes on the wire.
import {aim,angle,clamp,line,mix,point,tip,wall} from '../shared/rules.js'
import {weaponTime,center,delta,dot,distance,canHit,event,bolt,damage,ray,near} from './weapon-geometry.js'
import {change} from './ai.js'
import {barrage,breach,crossWire,directSentry,drift,forkCue,rebound,shatter,shieldPoint,smelt,undertow,wildfire} from './special-forks.js'
import {breakDrill,hiveCenter,hiveTrace,isHive,launchHive,stepHive} from './hive.js'
import {fanOffsets} from '../shared/weapons.js'
import {deployDistance,volleyStep} from '../shared/reticle.js'

const EPS=1e-8,projectile={projectile:true}
const active=(room,f)=>!f.spent&&f.p.hp>0&&f.p.online!==false&&
  (!room.players||room.players.includes(f.p))&&f.p.loadout?.[f.slot]===f.equipped&&f.p.gear?.[f.slot]===f.item&&
  (!f.foe||canHit(f.foe)&&room.enemies.includes(f.foe))
const expires=(room,f)=>weaponTime(room)+EPS>=f.until
const position=f=>f.foe?center(f.foe):f.pos
const visible=(room,o,f,range)=>distance(o,position(f))<=range&&line(o,position(f),room.map)
const retire=f=>{f.spent=true}

function freeze(e,time){
  if(!canHit(e)||e.kind==='titan'||e.elite||e.ward||e.steadfast||!['wind','move','recover'].includes(e.phase))return
  e.vx=e.vz=0
  change(e,'stun',time)
  return true
}

function detonate(room,f,radius,mult){
  const pos=position(f),targets=near(room,pos,radius,4)
  retire(f)
  event(room,f,'blast',{pos,r:radius})
  for(const {e} of targets)damage(f,e,f.raw*mult,false,false,undefined,true)
  return targets.length
}

// Restrict a returning needle to an exposed route. A hornet circling its host
// must also have room for its short takeoff, or the needle stays attached.
function swarm(room,a,o,d,pins,shot){
  const targets=near(room,o,a.params.seekRange,room.enemies.length)
    .map(t=>({...t,score:dot(delta(o,t.pos),d)/Math.max(t.d,.001)}))
    .filter(t=>t.score>=.95).sort((a,b)=>b.score-a.score).slice(0,a.params.targetCap)
  if(!targets.length)return false
  const flights=[]
  for(const f of pins){
    const from=position(f)
    if(!visible(room,o,f,f.params.range))continue
    while(f.r&&flights.length<a.params.maxNeedles){
      const n=flights.length,first=n%targets.length
      const target=targets.slice(first).concat(targets.slice(0,first)).find(t=>line(from,t.pos,room.map))
      if(!target)break
      const start=target.e===f.foe?tip(from,aim(n*2.4,.62),.84):from
      if(!line(start,target.pos,room.map))break
      flights.push({from:start,...target});f.r--
    }
    if(!f.r)retire(f)
  }
  if(!flights.length)return false
  shot(flights[0].pos,true,projectile)
  a.prepare?.(a.raw*flights.length,flights.map(t=>t.e))
  for(const {from,e,pos} of flights){bolt(room,a,from,pos);damage(a,e)}
  return true
}

function fan(room,a,aimed,shot,current){
  const {p,mode}=a,arrows=mode==='volley',step=volleyStep(arrows,p.ads)
  const hits=new Map(),pellets=[]
  let main
  for(const i of fanOffsets){
    const h=aimed(aim(p.yaw+i*step,p.pitch))
    if(i)pellets.push(h.to)
    else main=h
    if(canHit(h.e,!arrows&&!i))hits.set(h.e,arrows?1:1+(hits.get(h.e)||0))
  }
  shot(main.to,!!hits.size,{pellets})
  a.prepare?.(a.raw,[...hits.keys()])
  for(const [e,count] of hits)damage(a,e,a.raw*count,false,!!e.post)
  if(arrows&&a.branch==='shatter')shatter(room,a,hits,current('frost-wire'))
  if(!arrows&&a.branch==='breach')breach(room,a,current('bulwark')[0],main,freeze)
  return true
}

function bow(room,a,o,d,boxes,shot,place){
  const k=a.params,charge=clamp(a.p.weaponCharge||0,0,1),drawn=charge>=1-EPS
  const raw=a.raw*mix(k.minMult,k.maxMult,charge),hits=[],seen=new Set()
  const end=Math.min(k.range,wall(o,d,room.map,0,k.range))
  let to=tip(o,d,end)
  for(let i=0;i<(drawn?k.pierceCap:1);i++){
    const h=ray(room,o,d,k.range,boxes.filter(b=>!seen.has(b.id)),true)
    if(!canHit(h.e,!i))break
    hits.push(h);seen.add(h.e.id)
    if(!drawn)to=h.to
  }
  shot(to,!!hits.length,{charge})
  a.prepare?.(raw,hits.map(h=>h.e))
  for(const [i,h] of hits.entries())damage(a,h.e,i?raw*.74:raw,h.critical,!i)
  const length=Math.min(34,end-.08)
  if(drawn&&length>1.5){
    // Traversal tests use this fixed segment, never the archer's later aim.
    const bar=crossWire(room,a,o,hits[0])
    const path=bar||{pos:point(o),to:tip(o,d,length),dir:d,length}
    if(place('frost-wire',2.2,2,{...path,hits:new Set()})&&bar)forkCue(room,a,bar.pos,bar.to)
  }
  return true
}

export function specialAction(room,a,o,d,{full,shot,owned,add,aimed,boxes}){
  const {p,mode}=a
  a.branch=p.forks?.[a.gun]
  const current=type=>owned(type).filter(f=>active(room,f)&&!expires(room,f))
  const place=(type,span,limit,fields)=>{
    if(full())return false
    const effects=current(type)
    if(effects.length>=limit)retire(effects[0])
    return add({special:true,item:p.gear?.[a.slot],mode:type,span,until:weaponTime(room)+span,...fields})
  }
  switch(mode){
  case 'swarm':{
    const pins=current('sting')
    if((p.hive==='wire'||p.hive==='drill')&&!current(p.hive).length){
      const result=launchHive(room,a,pins,shot,place)
      if(result!==undefined)return result
    }
    return swarm(room,a,o,d,pins,shot)
  }
  case 'sentry':case 'bulwark':{
    const shield=mode==='bulwark',limit=a.params.hostCap
    if(full()||current(mode).length>=limit)return false
    const dir=shield?aim(p.yaw):d,length=deployDistance(room.map,o,dir,shield)
    if(length<1)return false
    const pos=tip(o,dir,length)
    shot(pos,false,projectile)
    return place(mode,a.params.duration,limit,{pos,yaw:p.yaw,r:shield?2.6:undefined,next:weaponTime(room)+.18,left:a.params.pulseCap})
  }
  case 'scuttle':case 'kindle':{
    const burn=mode==='kindle',targets=current(burn?'brand':'sentry').filter(f=>visible(room,o,f,burn?f.params.range:a.params.reach))
    if(!targets.length)return false
    shot(position(targets[0]),burn,projectile)
    const wide=burn&&wildfire(room,a,targets)
    const radius=burn?(wide?4:2.8):barrage(room,a,targets)
    const skip=new Set(targets.map(t=>t.foe?.id))
    for(const f of targets){
      const pos=position(f)
      if(detonate(room,f,radius,burn?.72:a.params.mult))a.confirm?.()
      if(!burn||wide)continue
      const [link]=near(room,pos,7,1,skip)
      if(link){skip.add(link.e.id);bolt(room,a,pos,link.pos);damage(a,link.e)}
    }
    return true
  }
  case 'longbow':return bow(room,a,o,d,boxes(),shot,place)
  case 'volley':case 'fan':return fan(room,a,aimed,shot,current)
  case 'whiteout':{
    const [mark]=current('twin'),remote=undertow(room,a,o,mark)
    const pos=remote||o,r=remote?6:a.params.radius,targets=near(room,pos,r,5)
    shot(pos,!!targets.length,projectile)
    if(remote)forkCue(room,a,pos)
    event(room,a,'blast',{pos,r})
    a.prepare?.(a.raw,targets.map(v=>v.e))
    for(const {e} of targets){
      const stacks=mark?.foe===e?mark.r:0
      if(stacks)retire(mark)
      damage(a,e,a.raw*(1+.32*stacks));freeze(e,.18+.1*stacks)
    }
    return true
  }
  case 'sting':case 'brand':case 'twin':{
    const h=aimed(d,true),e=h.e,twin=mode==='twin',hand=a.serial%2?1:-1
    const marks=current(mode),prior=marks.find(f=>f.foe===e)
    shot(h.to,canHit(e,true),twin?{hand}:undefined)
    if(twin&&marks.length&&!prior)retire(marks[0])
    if(!damage(a,e,a.raw,h.critical,true)||!canHit(e))return true
    if(mode==='sting'&&p.hive==='drill'&&breakDrill(room,a,e,current('drill'),boxes))return true
    if(mode==='brand'){
      if(place(mode,a.params.duration,a.params.hostCap,{foe:e})&&a.branch==='smelt')
        smelt(room,a,current(mode),detonate)
    }else if(prior){
      const link=!twin||prior.serial===a.serial-1&&prior.hand!==hand
      prior.r=link?Math.min(a.params.maxStacks,prior.r+1):1
      prior.hand=hand;prior.serial=a.serial;prior.until=weaponTime(room)+prior.span
    }else if(place(mode,a.params.duration,a.params.hostCap,{foe:e,r:1,hand})&&twin){
      drift(room,a,marks[0],freeze)
    }
    return true
  }
  default:return false
  }
}

function wire(room,f){
  for(const e of room.enemies){
    if(f.hits.size>=5)break
    if(!canHit(e)||f.hits.has(e.id))continue
    const to=center(e),t=dot(delta(f.pos,to),f.dir)
    if(t<0||t>f.length)continue
    const from=tip(f.pos,f.dir,t)
    if(distance(from,to)>1.12||!line(from,to,room.map))continue
    f.hits.add(e.id);bolt(room,f,from,to)
    damage(f,e,f.raw*.25,false,false,undefined,true);freeze(e,.43)
  }
}

export function stepSpecial(room,f){
  if(isHive(f))return stepHive(room,f,active(room,f),expires(room,f))
  if(!active(room,f))return false
  if(expires(room,f)){
    if(f.mode==='brand')detonate(room,f,2.8,.72)
    return false
  }
  if(f.mode==='sentry'&&f.left>0&&weaponTime(room)+EPS>=f.next){
    f.next+=.5
    const target=directSentry(room,f)??near(room,f.pos,16,1)[0]
    if(target){
      f.yaw=angle(f.pos,target.pos);f.left--
      bolt(room,f,f.pos,target.pos);damage(f,target.e)
    }
  }
  if(f.mode==='frost-wire'&&weaponTime(room)>f.born)wire(room,f)
  return true
}

export function specialTrace(room,f){
  if(!active(room,f)||expires(room,f))return
  if(isHive(f))return hiveTrace(room,f)
  const {id,mode,gun,r,yaw,to,left}=f
  const pos=mode==='sting'&&f.p.hive?hiveCenter(f.foe):position(f)
  return {id,mode,gun,by:f.p.id,...point(pos),life:clamp((f.until-weaponTime(room))/f.span,0,1),
    ...(mode==='sting'?{mob:f.foe.id}:{}),...(r?{r}:{}),...(left!==undefined?{left}:{}),...(yaw!==undefined?{yaw}:{}),...(to?{to:point(to)}:{})}
}

// Test the actual swept segment after seeker steering and terrain collision.
export function interceptBarrier(room,b,next){
  for(const f of room.weaponEffects??[]){
    if(f.mode!=='bulwark'||!active(room,f)||expires(room,f))continue
    const hit=shieldPoint(room,f,b,next)
    if(!hit)continue
    event(room,f,'intercept',{pos:hit});f.confirm?.()
    rebound(room,f,hit)
    if(!--f.left)retire(f)
    return true
  }
  return false
}
