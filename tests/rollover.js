// Hold a test lobby on the previous release through the Nginx reload. New
// requests should see the target protocol while the lobby keeps its old one.
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
import {PROTOCOL} from '../shared/rules.js'
const base=new URL(process.env.GAME_URL)
const url=new URL('stream',base)
url.protocol=base.protocol==='https:'?'wss:':'ws:'
async function health(){
  const r=await fetch(new URL('health',base),{signal:AbortSignal.timeout(5000),headers:{Connection:'close'}})
  assert.ok(r.ok)
  return (await r.json()).version
}
const old=await health()
async function tag(){
  const r=await fetch(new URL('game.js',base),{method:'HEAD',signal:AbortSignal.timeout(5000),headers:{Connection:'close'}})
  assert.ok(r.ok&&r.headers.has('etag'))
  return r.headers.get('etag')
}
const before=await tag()
const prev=await fetch(new URL('game.js',base),{signal:AbortSignal.timeout(15000),headers:{Connection:'close'}})
const chunks=[...new Set((await prev.text()).match(/part-[A-Z0-9]{8}\.js/g)||[])]
const room=new WebSocket(url,{origin:base.origin})
const send=m=>room.send(JSON.stringify(m))
let welcome=false,states=0,reply=0,last=0
room.on('message',raw=>{
  const m=JSON.parse(raw)
  if(m.type==='welcome')welcome=true
  if(m.type==='state'&&m.phase==='lobby')states++
  if(m.type==='pong'){reply=m.version;last=m.t}
})
try{
  await once(room,'open',{signal:AbortSignal.timeout(7500)})
  send({type:'create',version:old,name:'航路',solo:true})
  send({type:'ping',t:1})
  for(let i=0;i<20&&(!welcome||!states||!reply);i++)await wait(150)
  assert.ok(welcome&&states&&reply===old)
  console.log('Holding test lobby on protocol',old)
  let current=before
  for(let i=0;i<35&&current===before;i++){
    await wait(2300)
    current=await tag()
  }
  assert.notEqual(current,before)
  const v=await health()
  assert.equal(v,PROTOCOL)
  const script=await fetch(new URL('game.js',base),{signal:AbortSignal.timeout(15000),headers:{Connection:'close'}})
  assert.ok(script.ok&&readFileSync('public/game.js').equals(Buffer.from(await script.arrayBuffer())))
  for(const name of chunks){
    const part=await fetch(new URL(name,base),{signal:AbortSignal.timeout(5000),method:'HEAD',headers:{Connection:'close'}})
    assert.equal(part.status,200,name)
    assert.match(part.headers.get('cache-control'),/immutable/)
  }
  console.log('Retained',chunks.length,'chunks from the previous entry')
  const initial=states
  send({type:'ping',t:2})
  await wait(1800)
  assert.ok(states>initial)
  assert.equal(last,2)
  assert.equal(reply,old)
  console.log('Existing lobby',reply,'new connections',v,'snapshots after reload',states-initial)
}finally{
  if(room.readyState===1)send({type:'leave'})
  room.close()
}
