// node tests/favors-party.js — real loopback gateway, no private commands,
// accelerated clock or injected room state. Leave a solo run to fall in
// combat while separately testing the party so we can replay on the same seat.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {PROTOCOL} from '../shared/rules.js'
import {favors} from '../shared/favors.js'
import {pilot} from './pilot.js'

const sockets=new Set()
let origin,failure
async function until(check,timeout=8000){
  const end=performance.now()+timeout
  while(!check()){
    if(failure)throw failure
    if(performance.now()>end)throw Error('No update for '+check)
    await delay(15)
  }
}
async function connect(message){
  const ws=new WebSocket(new URL('/rift/stream',origin.replace('http:','ws:')),{origin,handshakeTimeout:5000})
  sockets.add(ws)
  const q={ws,n:0,frames:0,send:m=>ws.send(JSON.stringify(m))}
  ws.on('error',err=>{failure=err})
  ws.on('message',raw=>{
    const m=JSON.parse(raw)
    if(m.type==='problem')failure=Error(m.message)
    if(m.type==='welcome')Object.assign(q,m)
    if(m.type==='pong')q.pong=m.t
    if(m.type==='state'){
      q.state=m;q.frames++
      q.me=m.players.find(p=>p.id===q.id)
    }
  })
  await once(ws,'open')
  q.send({...message,version:PROTOCOL})
  await until(()=>q.me)
  return q
}

// Force a complete server round trip and subsequent broadcast before
// checking that an invalid packet left the draft unchanged.
async function sync(q){
  const t=performance.now()
  q.send({type:'ping',t})
  await until(()=>q.pong===t)
  const n=q.frames
  await until(()=>q.frames>n)
}
const ready=(q,favor)=>({type:'ready',epoch:q.state.epoch,favor})
const seat=(q,id)=>q.state.players.find(p=>p.id===id)
const active=q=>q.state.phase==='play'&&!q.state.wait&&q.state.mobs.length>0
function inspect(q,tier){
  assert.equal(q.state.tier,tier)
  assert.equal(q.state.hard,tier>0)
  assert.equal(q.state.zone,0)
  assert.equal(q.me.ready,false)
  assert.equal(q.me.favor,tier>=2?null:undefined)
  const ids=q.me.favorOptions??[]
  assert.equal(ids.length,tier>=2?3:0)
  assert.equal(new Set(ids).size,ids.length)
  assert.ok(ids.every(n=>Number.isInteger(n)&&n>=0&&n<favors.length))
  return ids
}
async function solo(tier){
  const q=await connect({type:'create',solo:true,tier})
  assert.equal(q.state.tier,tier)
  q.send({type:'start'})
  await until(()=>q.state.wait)
  const ids=inspect(q,tier)
  if(tier<2){
    q.send(ready(q,0))
    await sync(q)
    assert.ok(q.state.wait)
    inspect(q,tier)
  }
  const id=tier===2?undefined:ids[2] // old clients send only the epoch
  q.send(ready(q,id))
  await until(()=>active(q))
  assert.equal(q.me.favor,id??ids[0])
  assert.equal(q.me.favorOptions,undefined)
  if(tier!==5)q.ws.close()
  return q
}
async function replay(q){
  const {run,epoch}=q.state,first=q.me.favor
  await until(()=>q.state.phase==='lost',120000)
  q.send({type:'start',tier:3})
  await until(()=>q.state.wait&&q.state.run===run+1)
  assert.ok(q.state.epoch>epoch)
  const ids=inspect(q,3)
  const next=ids.find(n=>n!==first)
  q.send({type:'ready',epoch,favor:next})
  await sync(q)
  assert.deepEqual(inspect(q,3),ids)
  q.send(ready(q,next))
  await until(()=>active(q))
  assert.equal(q.me.favor,next)
  console.log('Fresh choice after a real wipe, stale epoch rejected')
}

async function resume(q,peer){
  q.ws.close()
  await until(()=>seat(peer,q.id)?.online===false)
  const restored=await connect({type:'resume',token:q.token,code:q.code})
  assert.equal(restored.id,q.id)
  await until(()=>seat(peer,q.id)?.online)
  return restored
}
function agree(group,choices){
  for(const q of group){
    assert.equal(q.state.players.length,group.length)
    for(const [i,rider] of group.entries()){
      const p=seat(q,rider.id)
      assert.equal(p.favor,choices[i],'wrong star favor for seat '+i)
      if(choices[i]!==null)assert.equal(p.favorOptions,undefined)
    }
  }
}
async function fight(group,choices){
  const end=performance.now()+20000
  while(!group.every(q=>q.me.shots>0&&q.me.damage>0)){
    if(failure)throw failure
    assert.ok(performance.now()<end,'not all riders landed a shot')
    agree(group,choices)
    for(const q of group){
      assert.equal(q.state.phase,'play')
      const aim=()=>({...pilot(q.state,q.me,++q.n,true),skill:false})
      q.send({type:'commands',epoch:q.state.epoch,kit:q.me.kit,cmd:[aim(),aim()]})
    }
    await delay(33)
  }
  await until(()=>group.every(q=>q.state.players.every(p=>p.shots>0&&p.damage>0)))
  agree(group,choices)
}
async function party(){
  const a=await connect({type:'create',tier:0})
  let b=await connect({type:'join',code:a.code,hero:1})
  b.send({type:'difficulty',tier:5})
  await sync(b)
  assert.equal(b.state.tier,0)
  a.send({type:'difficulty',tier:4})
  await until(()=>[a,b].every(q=>q.state.tier===4))
  a.send({type:'start'})
  await until(()=>[a,b].every(q=>q.state.wait))
  const left=inspect(a,4),right=inspect(b,4)
  const x=left[2],y=right.find(id=>id!==x)
  const absent=favors.findIndex((_,i)=>!right.includes(i))
  for(const invalid of [absent,-1,favors.length,1.5,String(y),null,false,[y]]){
    b.send(ready(b,invalid))
  }
  await sync(b)
  assert.deepEqual(inspect(b,4),right)
  agree([a,b],[null,null])

  b.send(ready(b,y))
  await until(()=>[a,b].every(q=>seat(q,b.id).ready))
  agree([a,b],[null,y])
  const mods=b.me.mods
  const other=right.find(id=>id!==y)
  b.send(ready(b,y))
  b.send(ready(b,other))
  await sync(b)
  agree([a,b],[null,y])
  assert.deepEqual(b.me.mods,mods)
  // Refreshing during loading resets the page's ready flag, never the pick.
  b=await resume(b,a)
  assert.equal(b.me.ready,false)
  agree([a,b],[null,y])
  b.send(ready(b,other))
  await sync(b)
  assert.equal(b.me.ready,false,'changing a committed pick must not mark a refreshed seat ready')
  agree([a,b],[null,y])
  b.send(ready(b,y))
  await until(()=>[a,b].every(q=>seat(q,b.id).ready))
  assert.deepEqual(b.me.mods,mods)
  a.send(ready(a,x))
  await until(()=>[a,b].every(active))
  agree([a,b],[x,y])

  const c=await connect({type:'join',code:a.code,hero:2})
  await until(()=>[a,b,c].every(q=>q.state.players.length===3))
  const z=c.me.favor
  assert.equal(c.me.favorOptions,undefined)
  assert.ok(Number.isInteger(z)&&favors[z])
  const choices=[x,y,z]
  agree([a,b,c],choices)
  b.send(ready(b,other))
  a.send(ready(a,left[0]))
  c.send(ready(c,(z+1)%favors.length))
  await Promise.all([a,b,c].map(sync))
  agree([a,b,c],choices)
  await fight([a,b,c],choices)
  b=await resume(b,a)
  await until(()=>seat(c,b.id)?.online)
  agree([a,b,c],choices)
  assert.deepEqual(b.me.mods,mods)
  assert.ok(b.me.damage>0)
  for(const q of [a,b,c])q.ws.close()
  console.log('Independent picks, invalid IDs, retries, loading and combat reconnects, late join and real hits passed')
}

// Unlike a mid-combat arrival, a slow-loading client has already seen its
// options. Check exactly which one was assigned after the 18 s grace period.
async function slowLoad(){
  const a=await connect({type:'create',tier:2})
  a.send({type:'start'})
  await until(()=>a.state.wait)
  const b=await connect({type:'join',code:a.code})
  const x=inspect(a,2)[1],y=inspect(b,2)[0]
  const start=performance.now()
  a.send(ready(a,x))
  await until(()=>[a,b].every(q=>seat(q,a.id).ready))
  await until(()=>[a,b].every(active),30000)
  assert.ok(performance.now()-start>=18000,'room started before the loading grace period')
  agree([a,b],[x,y])
  a.ws.close();b.ws.close()
  console.log('Slow-loading rider received its own first option after the grace period')
}

const server=spawn(process.execPath,['server/main.js'],{
  cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],
  env:{...process.env,HOST:'127.0.0.1',PORT:'0',PREFIX:'/rift/',NODE_ENV:'test'}
})
try{
  const [line]=await Promise.race([
    once(server.stdout,'data',{signal:AbortSignal.timeout(30000)}),
    once(server,'exit').then(([code])=>{throw Error('Gateway exited '+code)})
  ])
  const port=line.toString().match(/port: (\d+)/)?.[1]
  assert.ok(port,'gateway did not bind a loopback port')
  origin='http://127.0.0.1:'+port
  const seats=await Promise.all([0,1,2,3,4,5].map(solo))
  console.log('All six solo tiers entered combat, including no favor and implicit first pick')
  await Promise.all([party(),slowLoad(),replay(seats[5])])
}finally{
  for(const ws of sockets)ws.terminate()
  if(server.exitCode===null&&server.signalCode===null){
    const done=once(server,'exit')
    server.kill()
    await done
  }
}
