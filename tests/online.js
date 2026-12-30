// Exercise normal public game commands only. No test endpoint on the server.
import {WebSocket} from 'ws'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {PROTOCOL,angle,dist,padAt,RADIUS} from '../shared/rules.js'
import {warmNavigation} from '../server/nav.js'
import {maps} from '../shared/maps.js'
import {preferred,toward} from './pilot.js'
import {campPilot,atCamp} from './camp-pilot.js'
import {withPass,withHunt,chooseTrail} from './trail-pilot.js'

// STAR_CACHE=1 follows the actual post-clear objective, with no test endpoints.
const starCache=process.env.STAR_CACHE==='1'
if(starCache)assert.ok(process.env.FULL,'STAR_CACHE=1 requires FULL=1')
function followCache(c,s,p){
  if(s.zone!==3||!s.travel.includes(4)||s.journal.includes('altar:lore')||c.use)return
  const marker=s.expedition.markers[0]
  Object.assign(c,{fire:false,held:false,skill:false,dash:false,jump:false,f:0,r:0,ads:false})
  if(!marker||p.id!==(marker.by??s.players.find(q=>q.online&&q.hp)?.id))return
  const gap=dist(p,marker)
  c.yaw=angle(p,toward(maps[3],p,marker,c.n))
  c.pitch=0
  c.f=gap>1.28?1:0
  c.interact=gap<1.95&&c.n%12===0
}

// FORKS=1 exercises an optional, ordinary camp transaction every time.
// Visit each slot before replacing an earlier branch on a later visit.
const forks=['1','middle'].includes(process.env.FORKS)?await import('../shared/forks.js'):null
if(forks)assert.ok(process.env.FULL,'FORKS=1 requires FULL=1')
function campPath(p,index){
  const gun=p.loadout[index%2]??p.loadout[0]
  return {gun,id:forks.branches(gun)[(p.slot+Math.floor(index/3))%2].id,kit:p.kit}
}
const pass=process.env.PASS,hunt=process.env.HUNT||'',pilot=withPass(pass,withHunt(hunt,true)),watch=hunt==='watch'
const market=process.env.MARKET==='1'
const volley=['1','2'].includes(process.env.VOLLEY)?await import('./volley-party.js'):null
const chronicles=['1','2'].includes(process.env.CHRONICLES)
const campaign=chronicles||process.env.FULL?await import('./chronicles-party.js'):null
const firstCamp=market||chronicles&&!process.env.FULL
if(chronicles&&(volley||market||hunt||pass))throw Error('Run CHRONICLES=1 alone or with FULL=1')
const middle=process.env.FORKS==='middle'
if(middle)assert.ok(!chronicles&&!volley,'Run FORKS=middle separately from CHRONICLES/VOLLEY')
const armaments=middle?[[7,3,5],[6,4,9],[10,11,8],[2,0,1]]:chronicles?campaign.armaments:volley?.armaments
if(volley&&(market||hunt||pass||process.env.FULL))throw Error('Run VOLLEY=1 as a standalone weapon scenario')
if(market&&(hunt||pass||process.env.FULL))throw Error('Run MARKET=1 as a standalone first-camp scenario')
const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
const url=new URL('stream',base);url.protocol=base.protocol==='https:'?'wss:':'ws:'
const all=[]
function approachCamp(q){
  const {state:s,me:p}=q
  if(atCamp(s,p))return true
  q.send({type:'commands',epoch:s.epoch,kit:p.kit,cmd:[campPilot(s,p,++q.n),campPilot(s,p,++q.n)]})
  return false
}
// Keep bot-only pathfinding work out of the transport measurements.
for(const map of maps)warmNavigation(map,[RADIUS])
async function until(condition,ms=8500){
  const end=Date.now()+ms
  while(Date.now()<=end){if(condition())return;await delay(24)}
  throw Error('Timeout waiting for '+condition)
}
async function client(m){
  const ws=new WebSocket(url,{origin:base.origin})
  const a={ws,n:0,cache:[],gifts:[],flights:[],arrivals:[],inAir:new Map(),warnings:[],stars:new Set(),moves:[],hunts:[],wheel:[],send(msg){if(ws.readyState===1)ws.send(JSON.stringify(msg))}}
  a.hawks=new Set();a.volley=[];a.relays=[];a.lenses=[];a.approach=[]
  all.push(a)
  ws.on('message',raw=>{
    const p=JSON.parse(raw)
    if(p.type==='pong'&&p.t===1)a.loadoutAck=true
    if(p.type==='pong'&&p.t===2)a.marketAck=true
    if(p.type==='pong'&&a.measure)a.rtts.push(performance.now()-p.t)
    if(p.type==='welcome')Object.assign(a,p)
    if(p.type==='inventory')a.inventory=p
    if(p.type==='problem')a.error=p.message
    if(p.type==='state'){
      const previous=a.state
      a.state=p;a.me=p.players.find(q=>q.id===a.id)
      if(volley&&p.phase==='play')volley.recordVolley(a,p)
      if(campaign&&p.phase!=='lobby')campaign.record(a,p,chronicles)
      for(const q of p.players){
        const to=a.inAir.get(q.id)
        if(q.flight&&!to){
          a.flights.push([p.zone,q.id,q.flight,p.t])
          a.inAir.set(q.id,q.flight)
        }else if(to&&!q.flight){
          a.arrivals.push([p.zone,q.id,to,p.t,+dist(q,maps[p.zone].pads[to-1]).toFixed(3)])
          a.inAir.delete(q.id)
        }
      }
      for(const star of p.shots)if(star.cutoff&&!a.stars.has(star.id)){
        a.stars.add(star.id)
        a.warnings.push(['cutoff',star.id,star.seek,p.t])
      }
      for(const e of p.mobs)if(e.kind==='hawk')a.hawks.add(e.id)
      const king=p.mobs.find(e=>e.kind==='titan')
      if(king){
        const tag=king.id+' '+king.phase+' '+king.action
        if(tag!==a.previous&&['wind','strike','stun'].includes(king.phase))
          a.moves.push([p.zone,king.phase,king.action,p.t])
        a.previous=tag
      }
      for(const event of p.events||[]){
        if(starCache&&p.zone===3){
          if(event.type==='expedition'&&['relay','primed','failed','recorded'].includes(event.intent))
            a.cache.push([event.intent,event.by,p.t])
          if(event.type==='expeditionGift')a.gifts.push(event)
        }
        if(event.type==='discovered'||event.type==='loot'&&event.pass)
          a.approach.push([p.zone,p.t,event.type,event.to||event.id])
        if(event.type==='wave'&&event.site===4){
          const q=p.players.find(v=>v.id===event.by)
          const hit=p.events.find(e=>e.type==='hit'&&e.mob===king?.id&&e.by===event.by)
          const d=q&&king?+dist(q,king).toFixed(1):0
          a.approach.push([p.zone,p.t,'boss',event.opening||'near',event.by,d,!!hit?.crit,!!hit?.stun])
        }
        if(['mirrors','chip','shatter','fixed','sunline'].includes(event.type)){
          assert.equal(p.zone,3)
          a.lenses.push([p.t,event])
        }
        if(event.type==='relay'){
          assert.equal(event.aspect,p.zone)
          a.relays.push([p.zone,event.id,event.owner,event.to,event.intent,p.t])
        }
        if(event.type==='wind'&&event.action==='strafe'&&a.hawks.has(event.mob))a.volley.push(['start',p.zone,p.t,event.mob,event.to])
        if(event.type==='ember'&&a.hawks.has(event.owner))a.volley.push(['hit',p.zone,p.t,event.pos.x,event.pos.z])
        if(event.type==='hit'&&event.stun&&a.hawks.has(event.mob))a.volley.push(['stop',p.zone,p.t,event.mob,event.by])
        if(watch&&event.type==='wave'&&event.by&&event.index===2){
          const shooter=p.players.find(q=>q.id===event.by)
          const sentry=previous?.mobs.find(q=>q.post===event.site)
          const hit=p.events.find(e=>e.type==='hit'&&e.by===event.by&&e.mob===sentry?.id)
          a.hunts.push({zone:p.zone,t:p.t,site:p.site,by:event.by,leader:sentry?.id,crit:hit?.crit,answer:event.answer,
            range:sentry?+dist(shooter,sentry).toFixed(1):0,objective:+dist(shooter,maps[p.zone].points[p.site]).toFixed(1)})
        }
        if(event.type==='hunt'){
          const leader=p.mobs.find(m=>m.id===p.hunt?.leader)
          a.hunts.push({zone:p.zone,t:p.t,site:event.site,by:event.by,leader:leader?.id,kind:leader?.kind,rank:a.me.rank})
        }
        const h=a.hunts.at(-1)
        if(h&&h.zone===p.zone&&!h.loot&&event.type==='loot'&&event.kind==='core'&&event.mob===h.leader){
          h.loot=p.t;h.after=a.me.rank;h.collector=event.id
        }
        if(event.type==='pinned')a.warnings.push(['leap',event.to,event.pos,p.t])
        if(event.type==='wind'&&event.action==='eclipse')a.sun=true
        if(event.type==='wind'&&event.action==='wheel'||['wheel','quenched'].includes(event.type))a.wheel.push([event.type,p.t])
        if(['eclipsed','sunburst'].includes(event.type))a.resolution=event.type
      }
      const eclipse=p.mobs.find(e=>e.phase==='wind'&&e.action==='eclipse')
      if(eclipse)a.peak=Math.max(a.peak||0,eclipse.disruption)
      const field=p.hazards.find(e=>e.type==='wheel')
      if(field){
        const before=previous?.hazards.find(e=>e.id===field.id)
        for(const q of p.players)if(field.grace[q.slot]&&(!before||!before.grace[q.slot]))
          a.wheel.push(['pass',p.t,q.id,q.air?'air':q.inv?'protected':'ground'])
      }
      a.received=performance.now()
      if(a.measure&&p.phase==='play'&&!p.wait){
        const at=a.received
        if(a.lastFrame){
          const ms=Math.round(at-a.lastFrame)
          a.gaps.push(at-a.lastFrame)
          if(ms>=260)console.log('Gap',JSON.stringify({id:a.id,zone:p.zone,t:p.t,ms,
            ticks:p.t-previous.t,ack:a.me.ack,phase:p.phase,site:p.site,at:new Date().toISOString()}))
        }
        a.lastFrame=at
        a.frameCount++
        a.json+=raw.length
      }else a.lastFrame=null
      if(p.wait&&!a.me.ready&&a.auto)a.send({type:'ready',epoch:p.epoch})
    }
  })
  await once(ws,'open')
  a.send({...m,version:PROTOCOL})
  await until(()=>a.state||a.error)
  return a
}

try{
  const a=await client({type:'create',name:'远征'})
  const join=(name,hero)=>client({type:'join',name,hero,code:a.code})
  const other=await client({type:'create',name:'对照'})
  const [b,c,d]=await Promise.all([join('雾松',1),join('风铃',2),join('月影',0)])
  assert.match((await join('超员',1)).error,/已满/)
  assert.notEqual(other.code,a.code)
  c.send({type:'start'});await delay(240)
  assert.equal(a.state.phase,'lobby')
  a.ws.close();await until(()=>b.state.host!==a.id)
  const r=await client({type:'resume',token:a.token,code:a.code})
  assert.equal(r.id,a.id)
  const group=[r,b,c,d],host=group.find(q=>q.id===b.state.host)
  assert.notEqual(host.id,a.id)
  if(armaments){
    // A pong on the same socket acknowledges all prior loadout requests.
    group.forEach((q,i)=>{
      q.send({type:'loadout',loadout:armaments[i]})
      q.send({type:'ping',t:1})
    })
    await until(()=>group.every(q=>q.loadoutAck))
  }
  host.send({type:'start'})
  await until(()=>group.every(q=>q.state.wait))
  for(const q of group.slice(0,3))q.send({type:'ready',epoch:q.state.epoch})
  await delay(620)
  assert.ok(group.every(q=>q.state.t===0&&q.state.wait))
  for(const q of group){q.auto=true;q.send({type:'ready',epoch:q.state.epoch})}
  await until(()=>group.every(q=>q.state.phase==='play'&&!q.state.wait))
  assert.equal(other.state.phase,'lobby')
  other.send({type:'leave'});other.ws.close()
  console.log('Independent rooms, seat cap, authority, leader migration, restored seat and loading barrier passed')
  let next=performance.now(),key='',saved=0
  const began=next
  for(const q of group)Object.assign(q,{measure:true,rtts:[],gaps:[],lastPing:0,frameCount:0,json:0,rx:q.ws._socket.bytesRead})
  const max=next+(process.env.FULL?14*60000:firstCamp?120000:volley?16000:hunt?90000:1000*Number(process.env.SECONDS_TO_TEST||5.5))
  const epochs=new Set()
  const guardians=new Set(),visits=new Set(),mechanics=new Set()
  const scouts=new Set(),aiming=new Set(),locked=new Set(),bridges=new Set()
  while(performance.now()<max&&['play','forge'].includes(b.state.phase)){
    const s=b.state,name=[s.phase,s.zone,s.group].join('/')
    if(name!==key){
      console.log(name,'t',+s.time.toFixed(1),'revives',s.revives,hunt?JSON.stringify(b.hunts.at(-1)||''):'')
      key=name
    }
    // MARKET checks the freshly dropped weapons before walking to the stalls.
    if(firstCamp&&group.every(q=>q.state.phase==='forge'&&(market||atCamp(q.state,q.me))))break
    if(volley?.demonstrated(group))break
    if(hunt&&!process.env.FULL&&group.every(q=>q.state.group>=2))break
    epochs.add(s.epoch)
    if(s.phase==='play'&&!s.wait&&!s.travel.length)visits.add(s.zone+'/'+s.site)
    if(s.drops.some(d=>d.kind==='spring'&&!d.pass))bridges.add(s.zone)
    for(const e of s.mobs)if(e.kind==='ray'){
      scouts.add(e.id)
      if(e.beam){
        aiming.add(e.id)
        if(e.beam.locked)locked.add(e.id)
      }
    }
    for(const e of s.mobs)if(e.kind==='titan'){
      guardians.add(e.aspect)
      if(e.phase==='strike')mechanics.add(e.action)
    }
    for(const q of group){
      const {state,me}=q
      if(q.ws.readyState!==1||performance.now()-q.received>7500)throw Error('Disconnected or stalled')
      if(performance.now()-q.lastPing>1130){q.lastPing=performance.now();q.send({type:'ping',t:q.lastPing})}
      if(state.wait)continue
      if(state.phase==='forge'){
        if(market||!approachCamp(q)||firstCamp)continue
        const draft={run:state.run,epoch:state.epoch,rev:me.offerRev}
        if(me.choice===null)q.send({type:'choice',...draft,stay:true,
          fork:forks?campPath(me,state.act*2+Number(!!state.cleared)):undefined,
          n:preferred(me)??-1,route:chronicles?campaign.ballot(state.act):2})
        else if(!me.campReady)q.send({type:'campReady',...draft,ready:true})
        continue
      }
      if(!me.hp||state.phase!=='play')continue
      const cmd=[]
      for(let j=0;j<2;j++){
        const c=pilot(state,me,++q.n,false)
        // The ground player can open the next fight while the others are
        // still running to the pad. Keep one scout committed to the flight,
        // even if the objective has changed. Rescue still takes priority.
        if(me.slot===0&&!c.use&&!me.flight&&!q.flights.some(v=>v[0]===state.zone)){
          const goal=state.group===2?state.travel[0]:state.group===3?state.site:0
          const map=maps[state.zone],pad=map.pads.find(a=>a.to===goal)
          if(pad){
            const turn=angle(me,toward(map,me,pad,q.n))-c.yaw
            const d=dist(me,pad)
            c.f=d<.9?0:Math.cos(turn);c.r=d<.9?0:Math.sin(turn)
            c.dash=!me.dash&&d>11
            c.jump=d<1.23&&padAt(me,map)?.site===pad.site
          }
        }
        if(starCache)followCache(c,state,me)
        // Only aim at the bell on the approach, never fire at a lookout.
        if(hunt&&!watch&&state.travel.length===2&&!state.hunt){
          c.skill=false
          if(c.yaw!==angle(me,chooseTrail(maps[state.zone],hunt).bell))c.fire=c.held=false
        }
        if(c.jump)c.pad=padAt(me,maps[state.zone])?.site??0
        if(volley)volley.volleyInput(c,state,me)
        if(chronicles)campaign.fight(c,q)
        cmd.push(c)
      }
      q.send({type:'commands',epoch:state.epoch,kit:me.kit,cmd})
    }
    next+=1000/30
    await delay(Math.max(1,next-performance.now()))
  }
  console.log('Final',b.state.phase,b.state.zone,b.state.time,b.state.players.map(p=>[p.kills,p.shots,p.damage,p.saves]))
  console.log('Wheel',JSON.stringify(b.wheel))
  const percentile=(values,p)=>Math.round(values.sort((a,b)=>a-b)[Math.floor(values.length*p)]||0)
  const sec=(performance.now()-began)/1000
  console.log('Transport',JSON.stringify(group.map(q=>({id:q.id,frames:q.frameCount,
    kbit:Math.round((q.ws._socket.bytesRead-q.rx)*.008/sec),JSON:Math.round(q.json*.008/sec),
    gap95:percentile(q.gaps,.95),gap99:percentile(q.gaps,.99),worst:percentile(q.gaps,.999999),
    rtt:percentile(q.rtts,.5),rtt95:percentile(q.rtts,.95)}))))
  if(volley)await volley.verifyVolley(group,until)
  if(campaign){
    const finish=process.env.FULL?'won':'forge'
    await until(()=>group.every(q=>q.state.phase===finish),3500)
    campaign.verify(group,chronicles)
  }
  if(market){
    assert.equal(b.state.phase,'forge','four players must reach first camp in time')
    const {verifyCamp}=await import('./camp-party.js')
    await verifyCamp(group,client,until,approachCamp)
  }
  if(hunt){
    console.log(watch?'Lookouts':'Hunts',JSON.stringify(b.hunts))
    for(const q of group)assert.deepEqual(q.hunts,b.hunts)
    assert.equal(b.hunts.length,process.env.FULL?4:1)
    assert.equal(new Set(b.hunts.map(o=>o.zone)).size,b.hunts.length)
    for(const h of b.hunts){
      const trail=chooseTrail(maps[h.zone],hunt)
      assert.equal(h.site,trail.site)
      if(watch)assert.ok(h.leader&&h.by&&h.range>22&&h.objective>18.5&&h.crit!==undefined&&h.answer)
      else{
        assert.equal(h.kind,trail.high?'ray':'guard')
        assert.ok(h.loot>h.t&&h.after===h.rank+1&&h.collector)
      }
    }
    assert.ok(b.state.group>=2)
  }
  if(process.env.FULL){
    assert.equal(epochs.size,4)
    assert.equal(b.state.zone,3)
    if(starCache){
      console.log('Summit relay',b.cache,b.gifts)
      assert.deepEqual(b.cache.map(q=>q[0]),['relay','primed','recorded'])
      assert.equal(new Set(b.cache.map(q=>q[1])).size,1)
      assert.ok(b.cache[2][2]-b.cache[0][2]<16*60)
      assert.equal(b.gifts.length,1)
      assert.equal(b.gifts[0].by,b.cache[0][1])
      for(const q of group){
        assert.deepEqual(q.cache,b.cache)
        assert.deepEqual(q.gifts,b.gifts)
        assert.ok(q.state.journal.includes('altar:lore'))
      }
    }
    for(const q of group){
      assert.ok(q.me.shots>0&&q.me.casts>0&&q.me.damage>0)
      assert.equal(q.me.mods.reduce((sum,x)=>sum+x,0),7+q.gifts.filter(g=>g.by===q.id&&g.boon!==undefined).length)
      assert.equal(q.me.runes.toString(2).split('1').length-1,3)
      assert.deepEqual(q.state.players.map(x=>x.damage),b.state.players.map(x=>x.damage))
    }
    if(forks){
      const expected=b.state.players.map(p=>p.forks)
      for(const p of b.state.players){
        const paths={}
        for(let i=0;i<7;i++){
          const {gun,id}=campPath(p,i)
          paths[gun]=id
        }
        assert.deepEqual(p.forks,paths)
        assert.equal(p.hive,paths[12])
      }
      for(const q of group)assert.deepEqual(q.state.players.map(p=>p.forks),expected)
      console.log('Seven camp choices, all weapon branches agree',expected)
    }
    assert.equal(guardians.size,4)
    assert.equal(visits.size,20)
    assert.equal(bridges.size,4)
    console.log('Passes',JSON.stringify(b.approach))
    const openings=b.approach.filter(q=>q[2]==='boss')
    assert.equal(openings.length,4)
    for(const entry of openings)if(entry[3]==='ambush')assert.ok(entry[4]&&entry[5]>30&&entry[6]&&entry[7])
    if(pass==='both'){
      assert.ok(b.approach.some(q=>q[2]==='loot'&&q[0]===1))
      assert.ok(openings.some(q=>q[3]==='seen'&&q[0]===2))
      assert.ok(openings.some(q=>q[3]==='ambush'))
    }
    if(pass==='split')assert.ok(b.approach.filter(q=>q[2]==='loot').length>=3)
    const totals=['start','hit','stop'].map(k=>b.volley.filter(q=>q[0]===k).length)
    console.log('Hawks',b.hawks.size,'volleys',totals[0],'impacts',totals[1],'cancelled',totals[2])
    assert.ok(b.hawks.size>0&&totals[0]>0&&totals[1]>0)
    assert.ok(!b.volley.some(q=>q[1]===0))
    const orders=b.relays.filter(e=>e[4]==='start')
    for(const [zone,id,owner,target,intent,t] of b.relays){
      const order=orders.find(e=>e[1]===id)
      assert.deepEqual(order.slice(0,4),[zone,id,owner,target])
      if(intent==='impact')assert.ok(t-order[5]>=75)
    }
    console.log('Linked orders',orders.length,'impacts',b.relays.filter(e=>e[4]==='impact').length)
    const lensEvents=b.lenses.map(([,event])=>event)
    const mirrors=lensEvents.filter(e=>e.type==='mirrors')
    console.log('Mirrors',JSON.stringify(lensEvents.map(e=>[e.type,e.count??e.id,e.cut??e.left,e.to,e.by??e.hit])))
    assert.equal(mirrors.length,1)
    assert.ok(mirrors[0].count>0)
    assert.ok(lensEvents.some(e=>e.type==='fixed'||e.type==='shatter'))
    for(const e of lensEvents.filter(e=>e.type==='sunline')){
      const lock=lensEvents.find(q=>q.type==='fixed'&&q.id===e.id&&q.cut===e.cut)
      assert.deepEqual(lock.mark,e.mark)
    }
    console.log('Routes',b.flights,'arrivals',b.arrivals)
    for(const q of group){
      assert.deepEqual(q.flights,b.flights)
      assert.deepEqual(q.arrivals,b.arrivals)
      assert.deepEqual(q.moves,b.moves)
      assert.deepEqual(q.hawks,b.hawks)
      assert.deepEqual(q.relays,b.relays)
      assert.deepEqual(q.volley,b.volley)
      assert.deepEqual(q.lenses,b.lenses)
      assert.deepEqual(q.approach,b.approach)
      assert.deepEqual(q.wheel,b.wheel)
      assert.deepEqual(q.warnings,b.warnings)
    }
    assert.equal(b.arrivals.length,b.flights.length)
    assert.ok(b.arrivals.every(a=>a[4]<1.8))
    assert.equal(new Set(b.arrivals.map(a=>a[0])).size,4)
    assert.ok(scouts.size>0)
    console.log('Bridge springs',bridges.size,'marksmen',scouts.size,'charged',aiming.size,'locked',locked.size)
    console.log('Sites',visits.size,'Guardians',...guardians,'Attacks',...mechanics)
    console.log('Telegraphs',b.warnings.length,'locked leaps',b.warnings.length-b.stars.size,'cutoff stars',b.stars.size)
    for(const zone of guardians)console.log('Guardian',zone,b.moves.filter(m=>m[0]===zone).map(m=>m[1]+':'+m[2]).join(' '))
    console.log('Channel',group.map(q=>[q.sun||false,q.peak??0,q.resolution||'none']))
    if(b.wheel.length)assert.equal(b.wheel[0][0],'wind')
    if(group.some(q=>q.sun)){
      assert.ok(group.every(q=>q.sun&&q.peak>=0&&q.peak<=1))
      assert.ok(group.every(q=>q.resolution===b.resolution))
    }
    const nextStory=(b.state.story.id+1)%3
    host.send({type:'start',tier:1})
    await until(()=>group.every(q=>q.state.phase==='play'&&q.state.hard&&q.state.zone===0))
    for(const q of group)assert.deepEqual(q.state.story,{id:nextStory,choices:[],won:0,done:0,mark:0,until:0,progress:0})
    if(forks)for(const q of group)assert.deepEqual(q.me.forks,{})
    console.log('Synchronized win, seven blessings, three weapon upgrades, restart on hard passed')
  }else assert.ok(b.state.players.every(p=>p.shots>0&&p.damage>0))
}finally{
  for(const q of all)if(q.ws.readyState===1){q.send({type:'leave'});q.ws.close()}
}
