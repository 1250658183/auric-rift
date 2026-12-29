// node tests/camp-freedom.js — two real seats, two camps, one live 60 s clock.
// Uses the normal gateway and pilot, without run fixtures or a time override.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {PROTOCOL,angle,dist,padAt} from '../shared/rules.js'
import {skipCoins} from '../shared/buildcraft.js'
import {smithPrice} from '../shared/loot.js'
import {maps} from '../shared/maps.js'
import {pilot,preferred} from './pilot.js'

const party=[],sockets=new Set()
const every=check=>party.every(check)
const seat=(q,id)=>q.state.players.find(p=>p.id===id)
const packet=(q,type,fields)=>({type,run:q.state.run,epoch:q.state.epoch,rev:type==='market'?q.inventory.market.rev:q.me.offerRev,...fields})
const ready=(q,value)=>packet(q,'campReady',{ready:value})
let failure
async function until(check,ms=8000){
  const end=performance.now()+ms
  while(!check()){
    if(failure)throw failure
    if(performance.now()>end)throw Error('No update for '+check)
    await delay(15)
  }
}

async function connect(msg){
  const ws=new WebSocket('ws://127.0.0.1:18841/rift/stream',{origin:'http://127.0.0.1:18841',handshakeTimeout:5000})
  sockets.add(ws)
  const q={ws,n:0,frames:0,send:m=>ws.send(JSON.stringify(m))}
  ws.on('error',err=>{failure=err})
  ws.on('message',raw=>{
    const m=JSON.parse(raw)
    if(m.type==='problem')failure=Error(m.message)
    if(m.type==='welcome')Object.assign(q,m)
    if(m.type==='inventory')q.inventory=m
    if(m.type==='pong')q.pong=m
    if(m.type==='state'){
      q.state=m;q.me=seat(q,q.id);q.frames++
    }
  })
  await once(ws,'open')
  q.send({version:PROTOCOL,...msg})
  await until(()=>q.me)
  return q
}

// A pong followed by another snapshot proves rejection on this connection.
async function sync(q){
  const t=performance.now()
  q.send({type:'ping',t})
  await until(()=>q.pong?.t===t)
  assert.equal(q.pong.version,PROTOCOL)
  const frame=q.frames
  await until(()=>q.frames>frame)
}

async function load(){
  await until(()=>every(q=>q.state.wait))
  for(const q of party)q.send({type:'ready',epoch:q.state.epoch})
  await until(()=>every(q=>q.state.phase==='play'&&!q.state.wait))
}
function command(q){
  const c=pilot(q.state,q.me,++q.n,true)
  if(c.jump)c.pad=padAt(q.me,maps[q.state.zone])?.site??0
  return c
}
async function fight(cleared){
  let next=performance.now()
  const end=next+150000
  while(!every(q=>q.state.phase==='forge')){
    if(failure)throw failure
    assert.ok(performance.now()<end,'pilot did not reach camp')
    for(const q of party){
      const {phase,epoch}=q.state
      if(phase==='forge')continue
      assert.equal(phase,'play')
      q.send({type:'commands',epoch,kit:q.me.kit,cmd:[command(q),command(q)]})
    }
    next+=1000/30
    await delay(Math.max(1,next-performance.now()))
  }
  console.log('Reached',cleared?'post-boss camp':'first camp',party[0].state.t,'ticks')
  await until(()=>every(q=>!q.me.air&&q.inventory?.kit===q.me.kit))
  for(const q of party){
    assert.equal(q.state.cleared,cleared)
    assert.ok(q.state.left>=58&&q.state.left<=60)
    assert.ok(q.state.players.every(p=>p.choice===null&&p.campReady===false))
  }
}

async function walk(q){
  const origin=q.me,station=origin.stations.find(s=>s.kind==='blessing')
  const yaw=angle(origin,station)
  for(let i=0;i<3;i++){
    const cmd=Array.from({length:6},()=>({n:++q.n,yaw,pitch:0,f:1,gun:origin.gun,fire:true}))
    q.send(packet(q,'commands',{cmd,kit:origin.kit}))
    await until(()=>q.me.ack>=q.n)
  }
  await until(()=>every(u=>seat(u,q.id).ack===q.n))
  for(const u of party){
    const p=seat(u,q.id)
    assert.ok(dist(origin,p)>.45,'selected seat must be free to walk')
    assert.equal(p.shots,origin.shots,'firing is disabled at camp')
  }
}

async function upgrade(q,shop){
  const {coins,kit,market,gear}=q.inventory
  const item=market.items.find(i=>i.kind==='upgrade')
  const price=shop?item.price:smithPrice(q.inventory,'upgrade',0,q.state.act)
  assert.ok(price>0&&coins>=price)
  const m=packet(q,shop?'market':'smith',{kit,slot:0,...(shop?{action:'buy',id:item.id}:{action:'upgrade'})})
  q.send({...m,run:m.run-1})
  await sync(q)
  assert.equal(q.inventory.coins,coins)
  assert.equal(q.me.kit,kit)
  q.send(m);q.send(m)
  await sync(q)
  assert.equal(q.me.kit,kit+1)
  assert.equal(q.inventory.coins,coins-price)
  assert.equal(q.inventory.gear[0].level,gear[0].level+1)
  if(shop)assert.ok(q.inventory.market.items.some(i=>i.id===item.id&&i.sold))
}

async function stayAndLeave(){
  const [a,b]=party,{t,left}=a.state
  const yes=ready(a,true),n=preferred(a.me),mods=a.me.mods.slice()
  const take=packet(a,'choice',{n,stay:true}),skip=packet(b,'choice',{n:-2,skip:true,stay:true})
  const coins=b.inventory.coins
  a.send(yes)
  await sync(a)
  assert.equal(a.me.campReady,false)
  a.send(take);b.send(skip)
  await until(()=>every(q=>seat(q,a.id).choice===n&&seat(q,b.id).choice===-2))
  mods[n]++
  a.send(take)
  a.send({...take,n:-2,skip:true,stay:false})
  a.send(packet(a,'reroll',{paid:false}))
  b.send(skip)
  await Promise.all(party.map(sync))
  assert.equal(b.inventory.coins,coins+skipCoins)
  assert.deepEqual(a.me.mods,mods)
  assert.equal(a.me.offerRev,take.rev)
  assert.equal(a.me.choice,n)
  assert.ok(every(q=>q.state.players.every(p=>p.campReady===false)))
  await walk(a)
  a.send(yes)
  await until(()=>every(q=>seat(q,a.id).campReady))
  for(const bad of [{rev:undefined},{rev:yes.rev-1},{epoch:yes.epoch+1},{run:yes.run-1},{ready:0}]){
    a.send({...yes,ready:false,...bad})
  }
  await sync(a)
  assert.ok(a.me.campReady&&!b.me.campReady)
  await upgrade(a,false)
  await upgrade(b,true)
  await until(()=>every(q=>q.state.left<left))
  const remaining=a.state.left
  a.ws.close()
  await until(()=>!seat(b,a.id).online)
  const r=party[0]=await connect({type:'resume',token:a.token,code:a.code})
  await until(()=>r.inventory&&seat(b,r.id).online)
  assert.equal(r.id,a.id)
  assert.equal(r.me.offerRev,take.rev)
  assert.equal(r.me.choice,n)
  assert.deepEqual(r.me.mods,mods)
  assert.equal(r.me.campReady,true)
  assert.ok(r.state.left<=remaining)
  assert.equal(r.inventory.coins,a.inventory.coins)
  assert.deepEqual(r.inventory.gear,a.inventory.gear)
  r.send(ready(r,false))
  await until(()=>every(q=>!seat(q,r.id).campReady))
  b.send(ready(b,true))
  await until(()=>every(q=>seat(q,b.id).campReady&&!seat(q,r.id).campReady))
  assert.ok(every(q=>q.state.t===t&&q.state.phase==='forge'&&q.state.left>1))
  r.send(yes)
  await until(()=>every(q=>q.state.phase==='play'&&q.state.t>t))
  assert.deepEqual(r.me.mods,mods)
  assert.ok(every(q=>q.me.choice===null&&!q.me.campReady))
  console.log('Camp 1 passed: walk, smith, shop, replay rejection, ready, reconnect, revoke and departure')
  return yes
}

async function timeout(oldReady){
  const [a,b]=party,{t,epoch}=a.state
  assert.equal(oldReady.epoch,epoch)
  assert.notEqual(oldReady.rev,a.me.offerRev)
  const etch=a.me.blueprints.find(i=>i>=0),n=preferred(a.me),mods=a.me.mods.slice()
  a.send(packet(a,'choice',{n,etch,stay:true}))
  b.send(packet(b,'choice',{n:preferred(b.me)})) // legacy implicit ready
  await until(()=>every(q=>seat(q,a.id).choice===n&&seat(q,b.id).campReady))
  mods[n]++
  assert.deepEqual(a.me.mods,mods)
  assert.ok(a.me.runes&1<<etch)
  a.send(oldReady)
  await sync(a)
  assert.equal(a.me.campReady,false)
  const start=performance.now(),left=a.state.left
  await until(()=>{
    for(const q of party){
      assert.equal(q.state.phase,'forge')
      assert.equal(q.state.t,t)
      assert.equal(seat(q,a.id).campReady,false)
      assert.equal(seat(q,b.id).campReady,true)
    }
    return every(q=>q.state.left===1)
  },85000)
  assert.ok(performance.now()-start>(left-3)*1000,'countdown ended too early')
  await load()
  assert.ok(every(q=>q.state.act===1&&q.state.epoch>epoch&&q.me.choice===null&&!q.me.campReady))
  assert.deepEqual(a.me.mods,mods)
  assert.ok(a.me.runes&1<<etch)
  console.log('Camp 2 passed: old revision rejected, legacy ready, live countdown and next zone')
}

const server=spawn(process.execPath,['server/main.js'],{
  cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],
  env:{...process.env,HOST:'127.0.0.1',PORT:'18841',PREFIX:'/rift/',NODE_ENV:'test'}
})
try{
  const [line]=await Promise.race([
    once(server.stdout,'data',{signal:AbortSignal.timeout(30000)}),
    once(server,'exit').then(([code])=>{throw Error('Gateway exited '+code)})
  ])
  assert.match(line.toString(),/port: 18841/)
  party.push(await connect({type:'create',hero:0}))
  party.push(await connect({type:'join',code:party[0].code,hero:1}))
  party[0].send({type:'start'})
  await load()
  await fight(false)
  const oldReady=await stayAndLeave()
  await fight(true)
  await timeout(oldReady)
}finally{
  for(const ws of sockets)ws.terminate()
  if(server.exitCode===null&&server.signalCode===null){
    const done=once(server,'exit')
    server.kill()
    await done
  }
}
