// SEEDS=42,43,44,45,46,47 PARTIES=1,2,3,4 node tests/bazaar-bench.js > proof/west/current.jsonl
// From <archive>/tests use node --input-type=module - < /path/to/tests/bazaar-bench.js
// Ordinary controls and the real tutorial. Never create a wave, warp a player
// or consume a game RNG value to force a layout. Timings start at site activation.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {HZ,angle,dist,padAt} from '../shared/rules.js'
import {pilot,toward} from './pilot.js'

const seeds=(process.env.SEEDS||'42,43,44,45,46,47').split(',').map(Number)
const parties=(process.env.PARTIES||'1,2,3,4').split(',').map(Number)
const routes=(process.env.ROUTES||'move,hold,flank').split(',')
assert.ok(seeds.every(Number.isSafeInteger))
assert.ok(parties.every(n=>Number.isInteger(n)&&n>=1&&n<=4))
assert.ok(routes.every(r=>['move','hold','flank'].includes(r)))
const seconds=t=>+(t/HZ).toFixed(3)
const role=e=>e.role||e.kind

function sample(seed,n,route){
  const r=new Run('WEST',n===1,seed)
  for(let i=0;i<n;i++)r.join('P'+i,((seed+i)%3+3)%3)
  r.start(0)
  const site=r.map.points[1]
  const trail=[{x:site.x-10,z:site.z+9},{x:site.x-10,z:site.z-1}]
  const next=Array(n).fill(0),anchors=new Map(),pair=new Map(),links=new Map()
  const first={},beats={},preexisting=new Set(),stops={}
  const pos=e=>({id:e.id,x:+e.x.toFixed(2),z:+e.z.toFixed(2),yaw:+e.yaw.toFixed(3)})
  let arrival,lookout
  let state,start,layout,closest,lastExchange,hurt=0,downs=0,longestStop=0,quiet=0
  let mobStop=0,focusTicks=0,maxIncoming=0
  function stop(actor,moving,kind){
    const a=anchors.get(actor.id)
    if(!moving)anchors.delete(actor.id)
    else if(!a||dist(a,actor)>.75)anchors.set(actor.id,{x:actor.x,z:actor.z,t:r.t})
    else{
      const ticks=r.t-a.t
      if(ticks>=2*HZ&&ticks>(stops[kind]?.ticks??0))
        stops[kind]={...pos(actor),role:role(actor),ticks,at:seconds(a.t-start)}
      return ticks
    }
    return 0
  }
  while(r.phase==='play'&&!(r.visited&2)&&r.t<150*HZ){
    if(!state||r.t%3===0){r.remember();state=r.snapshot()}
    const commands=new Map()
    for(const p of state.players)if(p.hp){
      const cmd=pilot(state,p,r.t+1)
      // Do not trigger a distant counter-sniper by accident on the approach.
      if(state.travel.length===2)cmd.fire=cmd.held=cmd.skill=false
      if(state.site===1&&r.t-start<6*HZ&&!cmd.use){
        if(route==='hold'){
          cmd.f=cmd.r=0
          cmd.dash=cmd.jump=false
        }else if(route==='flank'){
          const goal=trail[next[p.slot]]
          if(goal&&dist(p,goal)<1.65)next[p.slot]++
          else if(goal){
            const dir=angle(p,toward(r.map,p,goal,cmd.n))-cmd.yaw
            cmd.f=Math.cos(dir);cmd.r=Math.sin(dir)
          }
        }
      }
      if(cmd.jump)cmd.pad=padAt(p,r.map)?.site??0
      if(state.site===1&&Math.hypot(cmd.f,cmd.r)>.5)
        first.move??={at:seconds(cmd.n-start),by:p.id,yaw:+(cmd.yaw+Math.atan2(cmd.r,cmd.f)).toFixed(3)}
      commands.set(p.id,cmd)
    }
    if(r.site!==1)for(const e of r.enemies){
      preexisting.add(e.id)
      if(e.post===1)lookout=e.id
    }
    r.step(commands)
    const events=r.events
    r.events=[]
    if(r.site!==1)continue
    if(start===undefined){
      start=lastExchange=r.t
      closest=+Math.min(...r.alive.map(p=>dist(p,site))).toFixed(2)
      arrival={players:r.alive.map(p=>({...pos(p),hp:p.hp,sh:p.sh})),queue:r.queue.length,lookout,
        existing:r.enemies.filter(e=>e.hp&&!e.post&&preexisting.has(e.id)).map(e=>({...pos(e),role:role(e),hp:e.hp}))}
    }
    const at=seconds(r.t-start)
    const active=r.alive.length>0
    if(r.tempo&&active&&r.phase==='play'){
      const {beat,market}=r.tempo
      layout??=market
      if(beat)beats[beat]=(beats[beat]||0)+1
      if(r.tempo.focus!=null)focusTicks++
      maxIncoming=Math.max(maxIncoming,r.tempo.incoming)
    }
    // A possible stall is continuous travel input without leaving a 75 cm
    // disc. Ignore intentional stops, rescue and knockdown. A flag alone
    // does not prove a collision or navigation bug.
    for(const p of r.players){
      const cmd=commands.get(p.id)
      const moving=cmd&&p.hp&&!cmd.use&&Math.hypot(cmd.f,cmd.r)>=.5
      longestStop=Math.max(longestStop,stop(p,moving,'player'))
    }
    // Keep patrols and the pre-existing lookout out of garrison response
    // times. A shot at either still counts for the team's first actual hit.
    const fresh=e=>e&&!preexisting.has(e.id)&&!e.post
    function observe(id,key){
      const e=r.enemies.find(m=>m.id===id)
      if(!fresh(e))return
      first[key]??={at,role:role(e)}
      const actor=pair.get(id)
      if(actor)actor[key]??=at
    }
    for(const e of r.enemies)if(fresh(e)){
      // During a full-party knockdown the server freezes AI including velocity.
      mobStop=Math.max(mobStop,stop(e,active&&e.phase==='move'&&Math.hypot(e.vx,e.vz)>1,'mob'))
      if(e.market&&!pair.has(e.id))pair.set(e.id,{id:e.id,role:role(e),spawn:at})
      if(e.phase==='strike'&&e.contact>0&&e.action!=='tide')observe(e.id,'release')
    }
    for(const e of events){
      if(e.type==='shot')first.shot??=at
      if(e.type==='wind')observe(e.mob,'wind')
      if(e.type==='regional')observe(e.owner,'release')
      if(e.type==='hit'&&e.d){
        lastExchange=r.t
        const victim=r.enemies.find(m=>m.id===e.mob)
        first.hit??={at,role:victim?role(victim):null}
        observe(e.mob,'hitGarrison')
        if(e.kill)observe(e.mob,'killed')
      }
      if(e.type==='hurt'){first.hurt??=at;hurt+=e.amount;lastExchange=r.t}
      if(e.type==='down')downs++
      if(e.type!=='formation')continue
      if(e.intent==='impact')observe(e.owner,'release')
      // One linked cast can have multiple fragments. Only the announced
      // hazard ID qualifies as the outcome of that link.
      if(e.intent==='link')links.set(e.id,{id:e.id,at,owner:e.owner,partner:e.partner,role:e.role,to:e.to})
      else if(links.has(e.id))Object.assign(links.get(e.id),{outcome:e.intent,end:at,
        reason:e.reason,broken:e.broken,by:e.by,covered:e.covered})
    }
    quiet=Math.max(quiet,r.t-lastExchange)
  }
  return {seed,n,route,heroes:r.players.map(p=>p.hero),layout:layout||null,closest,
    result:r.visited&2?'cleared':r.phase==='lost'?'lost':'timeout',
    seconds:start===undefined?null:seconds(r.t-start),first,pair:[...pair.values()],links:[...links.values()],
    beats,focusTicks,maxIncoming,hurt,downs,arrival,stops,longestStop:seconds(longestStop),
    mobStop:seconds(mobStop),quiet:seconds(quiet),flankSteps:next}
}
for(const n of parties)for(const seed of seeds)for(const route of routes)console.log(JSON.stringify(sample(seed,n,route)))
