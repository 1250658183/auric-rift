// GAME_URL=http://127.0.0.1:18430/rift/ node tests/forks-party.js
// Normal multiplayer. All draft and combat evidence comes from public sockets.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {PROTOCOL,EYE,angle,dist,line,padAt,point} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {torsoHeight} from '../shared/guardians.js'
import {hiveReady} from '../shared/hive.js'
import {branches} from '../shared/forks.js'
import {pilot,preferred} from './pilot.js'
import {campPilot,atCamp} from './camp-pilot.js'

const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
const stream=new URL('stream',base)
stream.protocol=base.protocol==='https:'?'wss:':'ws:'
const party=[],sockets=new Set()
const loadout=[0,12,13]
const stock=[{},{},{},{}]
const first=[{0:'battery'},{12:'wire'},{13:'beacon'},{12:'drill'}]
const second=[{0:'relay'},{12:'drill'},{},{12:'drill'}]

async function until(test){
  const end=performance.now()+8000
  while(performance.now()<end){
    if(test())return
    await delay(20)
  }
  throw Error('No update for '+test)
}

async function connect(msg){
  const ws=new WebSocket(stream,{origin:base.origin,handshakeTimeout:5000})
  sockets.add(ws)
  const q={ws,n:0,frames:0,log:[],send:m=>ws.send(JSON.stringify(m))}
  ws.on('message',raw=>{
    const m=JSON.parse(raw)
    if(m.type==='problem')throw Error(m.message)
    if(m.type==='welcome')Object.assign(q,m)
    if(m.type==='pong')q.pong=m.t
    if(m.type!=='state')return
    assert.equal(m.hiveTrial,undefined)
    q.state=m
    q.me=m.players.find(p=>p.id===q.id)
    q.frames++
    for(const e of m.events)if(['shot','hive','fork'].includes(e.type))q.log.push([m.t,e])
  })
  await once(ws,'open')
  q.send({...msg,version:PROTOCOL})
  await until(()=>q.state)
  return q
}

async function sync(q){
  const t=performance.now()
  q.send({type:'ping',t})
  await until(()=>q.pong===t)
  const frame=q.frames
  await until(()=>q.frames>frame)
}

function verify(s,expected){
  assert.deepEqual(s.players.map(p=>p.forks),expected)
  for(const [i,p] of s.players.entries()){
    assert.equal(p.id,party[i].id)
    assert.equal(p.hive,expected[i][12])
    assert.deepEqual(p.loadout,[loadout[p.hero],null,18])
  }
}

async function ready(expected){
  await until(()=>party.every(q=>q.state.wait))
  for(const q of party){
    verify(q.state,expected)
    q.send({type:'ready',epoch:q.state.epoch})
  }
  await until(()=>party.every(q=>!q.state.wait))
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

function choice(q,gun,id){
  const {me:p,state:s}=q
  const m={type:'choice',stay:true,run:s.run,epoch:s.epoch,rev:p.offerRev,n:preferred(p)??-1,route:1}
  if(id){
    assert.ok(id==='stock'||branches(gun).some(b=>b.id===id),id+' absent from weapon catalog')
    m.fork={gun,id,kit:p.kit}
  }
  return m
}

// Each malformed transaction has an otherwise valid blessing. Accepting
// the blessing and silently dropping a bad modification is also a failure.
async function rejectInvalid(before){
  const [q]=party,{kit}=q.me
  const m=choice(q,0,'battery')
  for(const fork of [
    {gun:0,id:'battery',kit:kit+1},{gun:0,id:'battery'},
    {gun:'0',id:'battery',kit},{gun:1,id:branches(1)[0].id,kit},
    {gun:13,id:'wire',kit},{gun:12,id:'missing',kit}
  ])q.send({...m,fork})
  q.send({...m,rev:m.rev-1})
  q.send({...m,n:-99})
  await sync(q)
  verify(q.state,before)
  assert.ok(q.state.players.every(p=>p.choice===null))
  assert.equal(q.me.offerRev,m.rev)
}

async function draft(){
  const [a,b,c,d]=party
  await rejectInvalid(stock)
  const m=choice(a,0,'battery')
  a.send({...m,id:b.id,hive:'wire'})
  await until(()=>party.every(q=>q.state.players[0].choice===m.n))
  a.send(choice(a,0,'stock'))
  await sync(a)
  verify(a.state,[first[0],{},{},{}])
  assert.equal(a.state.players[1].choice,null)
  b.send(choice(b,12,'wire'))
  c.send(choice(c,13,'beacon'))
  await until(()=>party.every(q=>q.state.players.slice(0,3).every(p=>p.choice!==null)))
  const partial=[...first.slice(0,3),{}]
  for(const q of party)verify(q.state,partial)

  b.ws.close()
  await until(()=>!a.state.players[1].online)
  const restored=await connect({type:'resume',code:b.code,token:b.token,forks:{12:'drill'}})
  party[1]=restored
  assert.equal(restored.id,b.id)
  verify(restored.state,partial)
  assert.notEqual(restored.me.choice,null)
  d.send(choice(d,12,'drill'))
  await depart(party)
  await until(()=>party.every(q=>q.state.phase==='play'))
  for(const q of party){
    verify(q.state,first)
    q.log=[]
  }
  a.send(choice(a,0,'stock'))
  console.log('Invalid and replayed drafts rejected; seat-local choices and reconnect passed')
}

function command(q,gun){
  const {state:s,me:p}=q,map=maps[s.zone]
  const c=pilot(s,p,++q.n,true)
  if(c.gun===2)return c
  assert.equal(p.loadout[c.gun],gun)
  if(c.jump)c.pad=padAt(p,map)?.site??0
  if(c.use||gun!==12||!p.hive)return c
  const own=s.traces.filter(f=>f.by===p.id)
  const plan=hiveReady(p,s.traces,map)
  if(plan.mode===p.hive&&p.ammo[c.gun]>=2&&!p.reload){
    c.alt=true
    c.fire=c.held=c.reload=c.skill=false
    return c
  }
  // Spread wire shots over visible bodies. Drill focuses one durable
  // enemy and follows the small, offset cluster after deployment.
  const eye=point(p,EYE),center=e=>point(e,torsoHeight(e))
  const marked=e=>own.some(f=>f.mode==='sting'&&f.mob===e.id)
  const score=e=>p.hive==='wire'?(marked(e)?-100:0)-dist(p,e):e.hp+(marked(e)?1e5:0)
  const [target]=s.mobs.filter(e=>e.hp&&!e.post&&!e.ward&&e.phase!=='spawn'&&dist(p,e)<42&&line(eye,center(e),map))
    .sort((a,b)=>score(b)-score(a))
  const aim=own.find(f=>f.mode==='drill')||(target&&center(target))
  if(aim){
    const yaw=angle(p,aim),d=c.yaw-yaw,{f,r}=c
    c.f=f*Math.cos(d)-r*Math.sin(d)
    c.r=f*Math.sin(d)+r*Math.cos(d)
    c.yaw=yaw
    c.pitch=Math.atan2(aim.y-eye.y,dist(p,aim))
    c.fire=c.held=c.ads=true
    c.reload=c.skill=false
  }
  return c
}

async function fight(expected,guns,finished){
  let next=performance.now()
  const end=next+150000
  while(!party.every(finished)){
    if(performance.now()>end)throw Error('Combat timeout: '+finished)
    for(const [i,q] of party.entries()){
      const {state:s,me:p}=q
      assert.equal(q.ws.readyState,WebSocket.OPEN)
      assert.notEqual(s.phase,'lost')
      verify(s,expected)
      if(s.wait||!p.hp)continue
      if(s.phase==='forge'){
        if(!atCamp(s,p))q.send({type:'commands',epoch:s.epoch,kit:p.kit,cmd:[campPilot(s,p,++q.n),campPilot(s,p,++q.n)]})
        continue
      }
      if(s.phase!=='play')continue
      q.send({type:'commands',epoch:s.epoch,kit:p.kit,cmd:[command(q,guns[i]),command(q,guns[i])]})
    }
    next+=1000/30
    await delay(Math.max(1,next-performance.now()))
  }
  for(const q of party)verify(q.state,expected)
}

function verifyCombat(guns){
  const log=party[0].log
  for(const [i,q] of party.entries()){
    assert.deepEqual(q.log,log)
    const events=log.filter(([,e])=>e.by===q.id).map(([,e])=>e)
    assert.ok(events.some(e=>e.type==='shot'&&e.weapon===guns[i]))
    const branch=first[i][guns[i]]
    const triggers=events.filter(e=>e.type==='fork'||e.type==='hive'&&e.intent==='set')
    for(const e of triggers){
      assert.equal(e.weapon??e.gun,guns[i])
      assert.equal(e.branch??e.mode,branch)
    }
    assert.ok(triggers.length>0,'missing '+branch+' combat event')
    console.log('Seat',i,branch,'activations',triggers.length)
  }
  console.log('Matched four combat logs',log.length,'events,',log.filter(([,e])=>e.type==='fork').length,'fork triggers')
}

try{
  const host=await connect({type:'create',loadout,forks:first[0]})
  party.push(host)
  for(const hero of [1,2,1])party.push(await connect({type:'join',code:host.code,hero,loadout,hiveTrial:true}))
  host.send({type:'start'})
  await ready(stock)
  await fight(stock,[0,12,13,12],arrived)
  assert.equal(host.state.cleared,false)
  console.log('First camp at',host.state.time)
  await draft()
  const guns=[0,12,13,12]
  await fight(first,guns,q=>arrived(q)&&q.state.cleared)
  verifyCombat(guns)
  await rejectInvalid(first)
  const [a,b,c,d]=party
  a.send(choice(a,0,'relay'))
  b.send(choice(b,12,'drill'))
  c.send(choice(c,13,'stock'))
  await until(()=>party.every(q=>q.state.players.slice(0,3).every(p=>p.choice!==null)))
  for(const q of party)verify(q.state,second)
  d.send(choice(d))
  await depart(party)
  await ready(second)
  for(const q of party)q.log=[]
  await fight(second,[0,12,13,12],q=>q.log.some(([,e])=>e.type==='shot'&&e.by===q.id))
  assert.ok(party.every(q=>q.state.act===1))
  console.log('Second act at',a.state.time,'replace, restore stock, retain:',JSON.stringify(second))
}finally{
  for(const ws of sockets)if(ws.readyState===WebSocket.OPEN)ws.close()
}
