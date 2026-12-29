// Accelerated normal runs, unchanged Run.step. No network or build needed.
// SEEDS=42,43,44 PARTIES=1,4 STYLES=standard,forge,focus node tests/pressure-bench.js [--json]
// HUNT=both alternates bell routes. --json emits one record per run.
// HOLD=1 suppresses movement inputs for each boss's opening eight seconds.
// To measure an extracted git archive with
// this same script: cd <archive>/tests && node --input-type=module - --json < <script>
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {smith} from '../server/loot.js'
import {HZ,angle,dist,line,padAt,point} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {preferred} from './pilot.js'
import {chooseTrail,withHunt} from './trail-pilot.js'

const seeds=(process.env.SEEDS||'42,43,44').split(',').map(Number)
const parties=(process.env.PARTIES||'1,4').split(',').map(Number)
const styles=(process.env.STYLES||'standard,forge').split(',')
const hunt=process.env.HUNT||''
const hold=process.env.HOLD==='1',openingTicks=8*HZ
const json=process.argv.includes('--json')
assert.ok(seeds.every(Number.isSafeInteger))
assert.ok(parties.every(n=>Number.isInteger(n)&&n>=1&&n<=4))
assert.ok(styles.every(s=>['standard','forge','focus'].includes(s)))
assert.ok(['','both','high','low'].includes(hunt))
const round=n=>+n.toFixed(2)
const seconds=t=>round(t/HZ)
const pct=(n,d)=>d?round(100*n/d):null
function median(a){
  if(!a.length)return null
  a.sort((x,y)=>x-y)
  return round((a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2)
}

// Standard is the existing online pilot (angular error, one starter per
// hero). Forge spends earned coins only. Focus is a high-accuracy stress
// case: perfect tracking, every player uses the starter precision rifle.
function draft(room,style){
  for(const p of room.players){
    const gun=style==='focus'?2:p.hero
    const n=(style==='focus'?[4,10,9,2].find(i=>p.options.includes(i)):undefined)??preferred(p)??-1
    let fork
    if(style!=='standard'){
      while(smith(room,p,'upgrade',gun)){} // Stops at the stage cap or budget.
      fork={gun,id:['battery','broadside','backstop'][gun],kit:p.kit}
    }
    room.choose(p,n,1,undefined,false,undefined,fork)
    assert.notEqual(p.choice,null,'draft rejected')
  }
  room.step(new Map())
  assert.equal(room.phase,'play')
}

function section(){return {hurt:0,downs:0,peakHurt:0,saves:0}}
function interruptions(){return {reasons:{},assists:0,credited:0,covered:0}}
function startZone(r){
  return {act:r.act,zone:r.zone,start:r.t,field:section(),bossFight:section(),mobs:new Map(),
    beats:{},focusTicks:0,maxIncoming:0,formation:interruptions(),relay:interruptions(),
    links:new Map(),relays:new Map(),nearReplies:new Set(),opening:{ticks:0,hurt:0,downs:0,damage:0,nearReplies:0}}
}
// A real attack can miss or be dodged. Count the first contact frame of a
// swing/volley or the authority's release event, not the start of an animation.
function release(m,t,action){
  if(!m||m.released)return
  m.released=true
  m.releaseAt??=t
  if(m.group==='boss')m.releases.push(action)
}
// End-of-tick observations, not authoritative reasons for withholding a
// cast. Exclude the caller's own newly placed warning from overlap counts.
function openingView(r,event){
  const owner=r.enemies.find(e=>e.id===event.mob)
  const p=r.players.find(p=>p.id===event.to)
  if(!owner||!p)return
  const peer=r.enemies.find(e=>e.id!==owner.id&&e.district===owner.district&&e.market===owner.market&&
    e.pair===owner.pair&&e.squad===owner.squad)
  const eye=e=>point(e,torsoHeight(e))
  return {to:p.id,flight:!!p.flight,hide:!!p.hide,inv:round(p.inv),peer:peer?.phase,
    incoming:r.danger.filter(h=>h.owner!==owner.id&&h.life>0&&h.to===p.id).length,
    gap:peer&&round(dist(owner,peer)),pairVisible:peer&&line(eye(owner),eye(peer),r.map),
    targetVisible:peer&&line(eye(peer),point(p,1),r.map)}
}
function record(zone,r){
  const t=r.t
  // Record site 1 wherever the ordinary route reaches it. No site is forced
  // and an early sentry shot may legitimately pre-empt a district opening.
  if(r.site===1&&!zone.district){
    const entry=r.alive.map(p=>({id:p.id,x:round(p.x),y:round(p.y),z:round(p.z),yaw:round(p.yaw),
      distance:round(dist(p,r.map.points[1]))})).sort((a,b)=>a.distance-b.distance)
    zone.district={at:t,entry,group:r.group,layout:r.tempo?.district??r.tempo?.market,
      members:[],links:[],casts:[],hurt:0,downs:0}
  }
  const site=r.site===1?zone.district:null
  if(site&&(r.visited&2))site.cleared??=seconds(t-site.at)
  if(r.tempo&&r.phase==='play'&&!r.travel.length&&r.alive.length){
    const {beat,focus,incoming}=r.tempo
    zone.beats[beat]=(zone.beats[beat]||0)+1
    if(focus!=null)zone.focusTicks++
    zone.maxIncoming=Math.max(zone.maxIncoming,incoming)
  }
  for(const e of r.enemies){
    // Inactive lookouts (including the boss on the pass) are not fighting.
    if(e.post)continue
    let m=zone.mobs.get(e.id)
    if(!m){
      const group=e.kind==='titan'?'boss':r.site===4?'escort':r.hunt?.leader===e.id?'hunt':e.elite?'elite':'mob'
      m={group,at:t,hits:0,winds:0,strikes:0,passive:!!e.bounty}
      zone.mobs.set(e.id,m)
      if(group==='elite'||e.district||e.market){
        Object.assign(m,{id:e.id,role:e.role||e.kind,site:r.site,
          range:round(Math.min(...r.alive.map(p=>dist(p,e))))})
        if(site&&(e.district||e.market)){
          site.members.push(e.id)
          m.pair=e.pair
        }
      }
      if(group==='boss'){
        zone.boss=m
        Object.assign(m,{hp:e.max,stages:0,actions:[],releases:[],interrupts:0,damage:0,
          tick:0,peakTick:0,peakSecond:0,window:[],best:{d:0}})
      }
    }
    if(m.group==='elite'){
      // The last live phase distinguishes a lethal shot during a warning
      // from a non-lethal stagger. Count each interrupted actor only once.
      if(e.hp&&e.phase==='stun'&&m.phase!=='stun'){
        m.stunAt??=t
        if(m.releaseAt==null&&['wind','strike'].includes(m.phase))m.interrupted=true
      }
      if(e.committed&&e.phase==='wind')m.lunge=true
      if(e.committed&&e.phase==='strike'&&e.contact>0)m.lungeReleased=true
      if(!e.hp)m.deathPhase??=m.phase
    }
    // Count strike entries, including missed attacks. A wind-up cancelled
    // before transition never counts, nor does each pellet of a volley.
    if(e.phase==='strike'&&m.phase!=='strike'){
      m.strikes++
      m.released=false
      if(m.group==='boss')m.actions.push(e.action)
    }
    // Tide needs a live shield event. A solo conch may never create one.
    if(e.phase==='strike'&&e.contact>0&&e.action!=='tide')release(m,t,e.action)
    if(m.group==='boss'&&e.hp)m.lastState=[e.phase,e.action]
    m.phase=e.phase
  }
  const b=zone.boss
  const phase=b?zone.bossFight:zone.field
  const opening=b&&!b.finished&&t>b.at&&t-b.at<=openingTicks
  if(opening)zone.opening.ticks++
  if(b)for(const h of r.danger)if(h.type==='storm'&&h.reply===3&&!zone.nearReplies.has(h.id)){
    zone.nearReplies.add(h.id)
    if(opening)zone.opening.nearReplies++
  }
  for(const e of r.events){
    if(e.type==='hurt'){
      // Server damage after mitigation, including shields and lethal excess.
      // Encounter total includes escorts and hazards, not only direct attacks.
      phase.hurt+=e.amount
      phase.peakHurt=Math.max(phase.peakHurt,e.amount)
      if(opening)zone.opening.hurt+=e.amount
      if(site&&site.cleared==null)site.hurt+=e.amount
    }
    if(e.type==='down'){
      phase.downs++
      if(opening)zone.opening.downs++
      if(site&&site.cleared==null)site.downs++
    }
    if(e.type==='revive'&&e.by)phase.saves++
    if(e.type==='formation'||e.type==='relay'){
      if(site&&e.intent==='link'&&site.members.includes(e.owner)&&site.members.includes(e.partner)){
        const pair=zone.mobs.get(e.owner).pair
        assert.equal(zone.mobs.get(e.partner).pair,pair,'cross-pair district warning')
        site.links.push(e.id)
        site.casts.push({id:e.id,pair,owner:e.owner,partner:e.partner,start:t-site.at})
      }
      // Multi-part combos announce one link, keyed to its first paired
      // hazard. Count the outcome of that ID only, not its extra fragments.
      const marks=e.type==='formation'?zone.links:zone.relays
      if(e.intent==='link'||e.intent==='start')marks.set(e.id,'pending')
      else if(marks.get(e.id)==='pending'){
        marks.set(e.id,e.intent)
        const cast=site?.casts.find(c=>c.id===e.id)
        if(cast)Object.assign(cast,{outcome:e.intent,end:t-site.at,reason:e.reason,by:e.by,broken:e.broken})
        if(e.intent==='cancel'){
          const stats=zone[e.type]
          const reason=e.reason??'unknown'
          stats.reasons[reason]=(stats.reasons[reason]||0)+1
          if(e.by!=null){
            stats.credited++
            if(e.to!=null&&e.by!==e.to)stats.assists++
          }
          // Only the authority can confirm the targeted ally was still exposed.
          if(e.covered!=null)stats.covered++
        }
      }
      if(e.type==='formation'&&e.intent==='impact')release(zone.mobs.get(e.owner),t,e.role)
    }
    if(e.type==='regional')release(zone.mobs.get(e.owner),t,e.role)
    const m=zone.mobs.get(e.mob)
    if(!m)continue
    if(e.type==='wheel')release(m,t,'wheel')
    if(e.type==='encounter'&&e.beat==='counter')m.answered=true
    if(e.type==='wind'){
      if(m.pair!=null&&!m.winds)m.view=openingView(r,e)
      m.winds++;m.windAt??=t
    }
    if(e.type!=='hit'||!e.d)continue
    m.first??=t
    m.hits++
    if(e.kill)m.dead=t
    if(m!==b)continue
    if(opening)zone.opening.damage+=e.d
    if(e.stun)b.interrupts++
    b.damage+=e.d
    b.tick+=e.d
    if(e.d>b.best.d){
      const p=r.players.find(p=>p.id===e.by)
      b.best={d:e.d,source:e.source,gun:e.weapon,crit:e.crit,lucky:e.lucky,
        rank:p?.rank,hero:p?.hero,level:p?.gear?.[e.gun]?.level,mods:p?.mods.slice()}
    }
  }
  if(b&&!b.finished){
    b.stages=Math.max(b.stages,r.bossStage)
    b.peakTick=Math.max(b.peakTick,b.tick)
    b.window.push(b.tick)
    if(b.window.length>HZ)b.window.shift()
    b.peakSecond=Math.max(b.peakSecond,b.window.reduce((sum,x)=>sum+x,0))
    b.tick=0
    b.finished=!!b.dead
  }
}

function pack(zone){
  const {act,zone:map,field,bossFight,boss:b}=zone
  const all=[...zone.mobs.values()]
  function cohort(key){
    const seen=all.filter(m=>m.group===key),dead=seen.filter(m=>m.dead)
    const fighters=seen.filter(m=>!m.passive)
    const winds=fighters.filter(m=>m.windAt!==undefined),released=fighters.filter(m=>m.releaseAt!==undefined)
    return {seen:seen.length,killed:dead.length,attacked:seen.filter(m=>m.strikes).length,
      counters:seen.filter(m=>m.answered).length,active:seen.filter(m=>m.strikes||m.answered).length,
      fighters:fighters.length,started:winds.length,released:released.length,
      firstWindSeconds:median(winds.map(m=>seconds(m.windAt-m.at))),
      firstReleaseSeconds:median(released.map(m=>seconds(m.releaseAt-m.at))),
      // Summed ticks allow a weighted mean across maps without re-averaging medians.
      firstReleaseTicks:released.reduce((s,m)=>s+m.releaseAt-m.at,0),
      winds:seen.reduce((s,m)=>s+m.winds,0),strikes:seen.reduce((s,m)=>s+m.strikes,0),
      sameTick:dead.filter(m=>m.first===m.dead).length,
      oneHit:dead.filter(m=>m.hits===1).length,under1s:dead.filter(m=>m.dead-m.first<HZ).length,
      aliveSeconds:median(dead.map(m=>seconds(m.dead-m.at))),
      combatSeconds:median(dead.map(m=>seconds(m.dead-m.first)))}
  }
  function outcomes(marks){
    const statuses=[...marks.values()]
    return {warnings:marks.size,impacts:statuses.filter(v=>v==='impact').length,cancels:statuses.filter(v=>v==='cancel').length}
  }
  function timeline(m){
    const since=t=>t==null?undefined:t-m.at
    return {id:m.id,site:m.site,role:m.role,range:m.range,hit:since(m.first),wind:since(m.windAt),
      release:since(m.releaseAt),stun:since(m.stunAt),interrupted:m.interrupted,
      death:since(m.dead),deathPhase:m.deathPhase,lunge:m.lunge,lungeReleased:m.lungeReleased}
  }
  const d=zone.district
  const district=d&&{...d,members:d.members.map(id=>{
    const m=zone.mobs.get(id)
    return {...timeline(m),spawn:m.at-d.at,pair:m.pair,view:m.view}
  }),
    links:d.links.map(id=>zone.links.get(id))}
  return {act,zone:map,field,district,eliteTicks:all.filter(m=>m.group==='elite').map(timeline),
    combos:{...outcomes(zone.links),...zone.formation},relays:{...outcomes(zone.relays),...zone.relay},
    tempo:{ticks:zone.beats,focusTicks:zone.focusTicks,maxIncoming:zone.maxIncoming},
    mobs:cohort('mob'),elite:cohort('elite'),hunt:cohort('hunt'),
    boss:b?{...bossFight,hp:b.hp,damage:b.damage,stages:b.stages,
      nearReplies:zone.nearReplies.size,
      start:seconds(b.at-zone.start),seconds:b.dead?seconds(b.dead-b.at):null,
      fromFirst:b.dead?seconds(b.dead-b.first):null,lastState:b.lastState,
      winds:b.winds,strikes:b.strikes,actions:b.actions,releases:b.releases,interrupts:b.interrupts,
      opening:zone.opening,firstReleaseSeconds:b.releaseAt===undefined?null:seconds(b.releaseAt-b.at),
      singlePct:pct(b.best.d,b.hp),tickPct:pct(b.peakTick,b.hp),secondPct:pct(b.peakSecond,b.hp),best:b.best}:null}
}

function play(seed,n,style){
  const r=new Run('BENCH',n===1,seed)
  const pilot=withHunt(hunt)
  for(let i=0;i<n;i++)r.join('P'+i,((seed+i)%3+3)%3)
  r.start(0)
  const zones=[]
  let state
  while(['play','forge'].includes(r.phase)&&r.t<900*HZ){
    if(r.phase==='forge'){
      draft(r,style)
      state=null
      continue
    }
    if(zones.at(-1)?.act!==r.act)zones.push(startZone(r))
    // Snapshot and lag compensation at the normal 20 Hz, controls at 60 Hz.
    if(!state||r.t%3===0){r.remember();state=r.snapshot()}
    const commands=new Map()
    for(const p of state.players)if(p.hp){
      const c=pilot(state,p,r.t+1,style==='focus')
      // A stray shot at a lookout starts the next wave and locks out the
      // side route. Hold fire on the approach until aiming at the bell.
      if(hunt&&state.travel.length===2&&!state.hunt){
        c.skill=false
        if(c.yaw!==angle(p,chooseTrail(r.map,hunt).bell))c.fire=c.held=false
      }
      // Keep aiming, shooting, skill use and all server physics intact. No
      // teleport or immobilisation: knockback and a dash in progress still work.
      const boss=zones.at(-1).boss
      if(hold&&boss&&!boss.dead&&r.t-boss.at<openingTicks){
        c.f=c.r=0
        c.jump=c.dash=false
      }
      if(c.jump)c.pad=padAt(p,r.map)?.site??0
      commands.set(p.id,c)
    }
    r.step(commands)
    record(zones.at(-1),r)
    r.events=[]
  }
  const result=['won','lost'].includes(r.phase)?r.phase:'timeout'
  return {style,n,seed,hunt,hold,hz:HZ,result,seconds:seconds(r.t),heroes:r.players.map(p=>p.hero),zones:zones.map(pack)}
}

for(const style of styles)for(const n of parties)for(const seed of seeds){
  const run=play(seed,n,style)
  if(json)console.log(JSON.stringify(run))
  else{
    console.log(style,n+'P',seed,run.result,run.seconds+'s')
    console.table(run.zones.map(({zone,field,mobs,elite,combos,hunt:h,boss:b})=>({
      zone,fieldHurt:field.hurt,fieldDown:field.downs,mobCastPct:pct(mobs.attacked,mobs.seen),
      mobWindPct:pct(mobs.started,mobs.fighters),mobReleasePct:pct(mobs.released,mobs.fighters),
      mobFirstSec:mobs.firstReleaseSeconds,comboReleases:combos.impacts+'/'+combos.warnings,
      eliteCastPct:pct(elite.attacked,elite.seen),eliteSec:elite.combatSeconds,
      ...(hunt?{huntSeconds:h.aliveSeconds,huntStrikes:h.strikes}:{}),
      bossSec:b?.seconds,afterHit:b?.fromFirst,stage:b?.stages,winds:b?.winds,strikes:b?.strikes,
      bossFightHurt:b?.hurt,bossFightDown:b?.downs,singlePct:b?.singlePct,secondPct:b?.secondPct
    })))
  }
}
