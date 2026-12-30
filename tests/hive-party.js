// GAME_URL=http://127.0.0.1:18430/rift/ node tests/hive-party.js
// Drive two real rooms with public messages only. No room codes, reconnect
// tickets, usernames or raw packets belong in the test output.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {PROTOCOL,EYE,point,dist,angle,line,padAt,guns} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {torsoHeight} from '../shared/guardians.js'
import {hiveReady} from '../shared/hive.js'
import {pilot,preferred} from './pilot.js'
import {campPilot,atCamp} from './camp-pilot.js'

const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
const url=new URL('stream',base)
url.protocol=base.protocol==='https:'?'wss:':'ws:'
const sockets=new Set()
const special=m=>m==='drill'||m==='wire'
const selected=['wire','drill',undefined,undefined]
const hiveKit=[12,null,18],customKit=[12,17,15]
const altCost=guns[12].alt.ammo
const view=s=>s.players.map(p=>p.hive)

async function until(test,timeout=8000){
  const end=performance.now()+timeout
  while(performance.now()<end){
    if(test())return
    await delay(20)
  }
  throw Error('Timed out waiting for '+test)
}

async function connect(message,trial){
  const ws=new WebSocket(url,{origin:base.origin,handshakeTimeout:5000})
  sockets.add(ws)
  const q={ws,n:0,frames:0,shots:[],events:[],effects:[],plans:new Map(),send:m=>ws.send(JSON.stringify(m))}
  ws.on('message',raw=>{
    const m=JSON.parse(raw)
    if(m.type==='problem')throw Error(m.message)
    if(m.type==='welcome')Object.assign(q,m)
    if(m.type==='pong')q.pong=m.t
    if(m.type!=='state')return
    assert.equal(m.hiveTrial,trial?true:undefined)
    q.frames++
    q.state=m
    q.me=m.players.find(p=>p.id===q.id)
    if(!trial||m.act>0)assert.ok(m.players.every(p=>p.hive===undefined),'fork leaked outside trial window')
    for(const e of m.events){
      if(e.type==='shot'&&e.weapon===12&&e.alt)q.shots.push([m.t,e])
      if(e.type==='hive')q.events.push([m.t,e])
    }
    for(const f of m.traces)if(special(f.mode))q.effects.push([m.t,f])
  })
  await once(ws,'open')
  q.send({...message,version:PROTOCOL})
  await until(()=>q.state)
  return q
}

// A pong acknowledges earlier messages on this socket. Wait for the next
// broadcast too, including when the server ignored the attempted change.
async function sync(q){
  const t=performance.now()
  q.send({type:'ping',t})
  await until(()=>q.pong===t)
  const n=q.frames
  await until(()=>q.frames>n)
}

async function start(group,trial){
  const [host,guest]=group
  guest.send({type:'start',hiveTrial:!trial})
  guest.send({type:'loadout',loadout:customKit})
  await sync(guest)
  assert.equal(guest.state.phase,'lobby')
  host.send({type:'start'})
  await until(()=>group.every(q=>q.state.wait))
  for(const q of group){
    assert.equal(q.state.players.length,group.length)
    for(const p of q.state.players){
      assert.deepEqual(p.loadout,trial?hiveKit:[customKit[p.hero],null,18])
      assert.equal(p.gun,0)
      assert.equal(p.hive,undefined)
    }
    q.send({type:'ready',epoch:q.state.epoch})
  }
  await until(()=>group.every(q=>!q.state.wait))
}

const arrived=q=>q.state.phase==='forge'&&atCamp(q.state,q.me)

// Every seat must see the committed drafts before anyone signals departure.
async function depart(group){
  await until(()=>group.every(q=>q.state.players.every(p=>p.choice!==null)))
  for(const {state:s,me:p,send} of group){
    assert.equal(s.phase,'forge')
    assert.equal(s.left,0)
    assert.equal(p.campReady,false)
    send({type:'campReady',run:s.run,epoch:s.epoch,rev:p.offerRev,ready:true})
  }
}

function choose(q,hive){
  const {state:s,me:p}=q
  return {type:'choice',stay:true,run:s.run,epoch:s.epoch,rev:p.offerRev,n:preferred(p)??-1,route:1,hive}
}

async function draft(group){
  const [first,second,third,fourth]=group
  const wire=choose(first,'wire')
  for(const change of [{rev:wire.rev-1},{epoch:wire.epoch-1},{run:wire.run+1},{n:-99}])
    first.send({...wire,...change})
  await sync(first)
  assert.ok(first.state.players.every(p=>p.choice===null&&!p.hive),'invalid draft applied')

  // Supplying a different seat's ID must never choose on its behalf.
  first.send({...wire,id:second.id})
  await until(()=>group.every(q=>q.state.players[0].choice===wire.n))
  first.send({...wire,hive:'drill'})
  await sync(first)
  assert.equal(first.state.players[1].choice,null)
  assert.equal(first.me.hive,'wire')

  first.ws.close()
  await until(()=>!second.state.players[0].online)
  const resumed=await connect({type:'resume',code:first.code,token:first.token,hive:'drill'},true)
  group[0]=resumed
  assert.equal(resumed.id,first.id)
  assert.equal(resumed.me.choice,wire.n)
  assert.equal(resumed.me.hive,'wire')
  second.send(choose(second,'drill'))
  third.send(choose(third,'swarm'))
  await until(()=>group.every(q=>q.state.players.slice(0,3).every(p=>p.choice!==null)))
  for(const q of group)assert.deepEqual(view(q.state),selected)
  fourth.send(choose(fourth))
  await depart(group)
  await until(()=>group.every(q=>q.state.phase==='play'))
  for(const q of group){
    assert.deepEqual(view(q.state),selected)
    q.shots=[];q.events=[];q.effects=[];q.plans.clear()
  }
  // A post-departure replay cannot switch or remove a locked-in fork.
  resumed.send({...wire,hive:'drill'})
  console.log('Trial kit, seat authority, draft revisions, duplicate vote and restored wire seat passed')
}

function aimAt(c,p,target){
  const yaw=angle(p,target),d=c.yaw-yaw,f=c.f,r=c.r
  c.f=f*Math.cos(d)-r*Math.sin(d)
  c.r=f*Math.sin(d)+r*Math.cos(d)
  c.yaw=yaw
  c.pitch=Math.atan2(target.y-p.y-EYE,dist(p,target))
  c.fire=c.held=c.ads=true
  c.reload=false
}

function command(q){
  const {state:s,me:p}=q,map=maps[s.zone]
  const c=pilot(s,p,++q.n,true)
  if(c.gun===2)return c
  if(c.jump)c.pad=padAt(p,map)?.site??0
  if(c.use)return c
  const plan=hiveReady(p,s.traces,map)
  const own=s.traces.filter(f=>f.by===p.id)
  const cluster=own.find(f=>f.mode==='drill')
  if(cluster){
    aimAt(c,p,cluster)
    c.skill=false
  }else if(p.hive&&plan.mode==='swarm'){
    // Paint two different bodies for wire. Drill sticks to a durable
    // host for three hits, then tracks the small offset cluster itself.
    const pins=own.filter(f=>f.mode==='sting')
    const marked=e=>pins.some(f=>f.mob===e.id)
    const center=e=>point(e,torsoHeight(e))
    const eye=point(p,EYE)
    const score=e=>p.hive==='wire'?(marked(e)?-100:0)-dist(p,e):e.hp+(marked(e)?1e5:0)
    const [target]=s.mobs.filter(e=>e.hp&&!e.post&&e.phase!=='spawn'&&!e.ward&&dist(p,e)<42&&line(eye,center(e),map))
      .sort((a,b)=>score(b)-score(a))
    if(target){
      aimAt(c,p,center(target))
      c.skill=false
    }
  }
  if(!cluster&&plan.pins&&plan.mode===(p.hive??'swarm')&&p.ammo[0]>=altCost&&!p.reload&&c.fire){
    c.alt=true
    c.fire=c.held=c.reload=c.skill=false
    q.plans.set(c.n,plan)
  }
  return c
}

async function drive(group,done,timeout=140000){
  let next=performance.now()
  const end=next+timeout
  while(!group.every(done)){
    if(performance.now()>end)throw Error('No progress: '+done)
    for(const q of group){
      const {state:s,me:p}=q
      assert.equal(q.ws.readyState,WebSocket.OPEN)
      assert.notEqual(s.phase,'lost')
      if(s.wait||!p.hp)continue
      if(s.phase==='forge'){
        if(!atCamp(s,p))q.send({type:'commands',epoch:s.epoch,kit:p.kit,cmd:[campPilot(s,p,++q.n),campPilot(s,p,++q.n)]})
        continue
      }
      if(s.phase!=='play')continue
      if(s.hiveTrial&&s.act===0&&s.group>=3)assert.deepEqual(view(s),selected)
      q.send({type:'commands',kit:p.kit,epoch:s.epoch,cmd:[command(q),command(q)]})
    }
    next+=1000/30
    await delay(Math.max(1,next-performance.now()))
  }
}

async function controlRoom(){
  const a=await connect({type:'create',loadout:customKit},false)
  const b=await connect({type:'join',code:a.code,hiveTrial:true,loadout:customKit},false)
  const group=[a,b]
  await start(group,false)
  await drive(group,arrived)
  const camp=a.state.t
  for(const q of group)q.send({...choose(q,'wire'),hiveTrial:true})
  await depart(group)
  await drive(group,q=>q.state.group>=3&&q.shots.some(([t,e])=>t>camp&&e.by===q.id))
  for(const q of group){
    assert.equal(q.events.length+q.effects.length,0)
    assert.ok(q.shots.every(([,e])=>e.mode==='swarm'))
    q.ws.close()
  }
  console.log('Ordinary room kept custom gear and original recall despite trial join and draft fields')
}

async function reconnectWithPins(group){
  const [observer]=group
  const pin=()=>observer.state.traces.find(f=>f.mode==='sting'&&f.by!==observer.id)
  await drive(group,()=>pin(),20000)
  const id=pin().by,index=group.findIndex(q=>q.id===id),old=group[index]
  old.ws.close()
  const others=group.filter(q=>q!==old)
  await until(()=>others.every(q=>!q.state.players[index].online))
  for(const q of others)assert.ok(!q.state.traces.some(f=>f.by===id&&f.gun===12))
  const restored=await connect({type:'resume',code:old.code,token:old.token,hive:'wire'},true)
  group[index]=restored
  assert.equal(restored.id,id)
  assert.deepEqual(restored.me.loadout,hiveKit)
  assert.equal(restored.me.hive,undefined)
  assert.ok(!restored.state.traces.some(f=>f.by===id&&f.gun===12))
  console.log('Live disconnect cleared the absent seat’s pins; resume preserved its kit')
}

function combatReport(group){
  const [host]=group
  for(const [i,q] of group.entries()){
    assert.deepEqual(q.shots,host.shots)
    assert.deepEqual(q.events,host.events)
    assert.deepEqual(q.effects,host.effects)
    const mode=selected[i]??'swarm'
    const alts=q.shots.map(([,e])=>e).filter(e=>e.by===q.id)
    const casts=alts.filter(e=>e.mode===mode)
    const events=q.events.map(([,e])=>e).filter(e=>e.by===q.id)
    const effects=q.effects.map(([,f])=>f).filter(f=>f.by===q.id)
    const sets=events.filter(e=>e.intent==='set')
    assert.ok(q.me.damage>0&&casts.length>0,mode+' was not exercised')
    assert.ok(alts.every(e=>e.mode===mode||e.mode==='swarm'))
    if(special(mode)){
      assert.equal(casts.length,sets.length)
      assert.ok(effects.some(f=>f.mode===mode))
    }else assert.equal(events.length+effects.length,0)
    const terminals=new Set()
    for(const e of events){
      assert.equal(e.mode,mode)
      assert.equal(e.gun,12)
      const cast=casts.find(c=>c.serial===e.serial)
      assert.equal(cast?.pins,e.pins)
      assert.ok(e.pins>=(mode==='drill'?3:2)&&e.pins<=6)
      if(e.intent==='set'||e.intent==='cancel')continue
      assert.ok(mode==='wire'?e.intent==='hit':e.intent==='break'||e.intent==='timeout')
      const key=mode==='wire'?e.id+'/'+e.mob:e.id
      assert.ok(!terminals.has(key),'duplicate payout on one enemy')
      terminals.add(key)
    }
    const count=intent=>events.filter(e=>e.intent===intent).length
    const hits=count('hit'),breaks=count('break')
    if(mode==='wire')assert.ok(hits&&effects.every(f=>f.to&&f.other!==f.mob))
    if(mode==='drill')assert.ok(breaks,'cluster was not broken with a follow-up shot')
    // Prediction is sampled at the input, not reconstructed after kills.
    const inputs=casts.map(e=>q.plans.get(e.n))
    assert.ok(inputs.every(plan=>plan?.mode===mode))
    const mean=inputs.reduce((sum,plan)=>sum+plan.hosts,0)/inputs.length
    console.log('Seat',i,mode,'casts',casts.length,'mean marked hosts at input',+mean.toFixed(2),
      'wire hits',hits,'clusters broken',breaks,'timeouts',count('timeout'),'cancelled',count('cancel'),
      'alt ammo spent',altCost*alts.length)
  }
  console.log('Matched four observers:',host.shots.length,'alternate shots,',host.events.length,
    'hive events,',host.effects.length,'wire or drill trace samples')
}

async function trialRoom(){
  const host=await connect({type:'create',hiveTrial:true,hero:2,loadout:customKit},true)
  const group=[host]
  for(const hero of [1,0,2])group.push(await connect({type:'join',code:host.code,hero,hiveTrial:false,loadout:customKit},true))
  await start(group,true)
  await reconnectWithPins(group)
  await drive(group,arrived)
  for(const q of group){
    assert.equal(q.state.act,0)
    assert.ok(!q.state.cleared)
    assert.deepEqual(view(q.state),Array(4).fill(undefined))
    assert.equal(q.events.length+q.effects.length,0)
  }
  console.log('First camp at',host.state.time,'seconds')
  await draft(group)
  await drive(group,q=>arrived(q)&&q.state.cleared)
  combatReport(group)
  const end=group[0].state.t
  for(const q of group){
    assert.deepEqual(view(q.state),Array(4).fill(undefined))
    assert.ok(!q.state.traces.some(f=>special(f.mode)))
    q.send(choose(q,'wire'))
  }
  await depart(group)
  await until(()=>group.every(q=>q.state.act===1&&q.state.wait))
  for(const q of group)q.send({type:'ready',epoch:q.state.epoch})
  await drive(group,q=>q.shots.some(([t,e])=>t>end&&e.by===q.id&&e.mode==='swarm'),45000)
  for(const q of group){
    assert.ok(q.events.every(([t])=>t<=end))
    assert.ok(q.effects.every(([t])=>t<=end))
    assert.ok(q.shots.every(([t,e])=>t<=end||e.mode==='swarm'))
  }
  console.log('Guardian camp expired both forks at tick',end,'and all four seats recalled normally in act two')
}

try{
  await Promise.all([trialRoom(),controlRoom()])
}finally{
  for(const ws of sockets)if(ws.readyState===WebSocket.OPEN)ws.close()
}
