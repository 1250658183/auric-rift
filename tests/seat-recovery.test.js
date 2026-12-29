// Exercise the real gateway over an isolated loopback port. Static assets
// and the current build do not participate in the WebSocket handshake.
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {WebSocket} from 'ws'
import {PROTOCOL} from '../shared/rules.js'
import {createVersion} from '../shared/version.js'

async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'auric-seats-'))
  mkdirSync(join(dir,'public'))
  writeFileSync(join(dir,'public/version.json'),JSON.stringify(createVersion()))
  const sockets=new Set()
  const server=spawn(process.execPath,[fileURLToPath(new URL('../server/main.js',import.meta.url))],{
    cwd:dir,stdio:['ignore','pipe','inherit'],
    env:{...process.env,PORT:'0',HOST:'127.0.0.1',PREFIX:'/',NODE_ENV:'test'}
  })
  t.after(async()=>{
    for(const ws of sockets)ws.terminate()
    if(server.exitCode===null&&server.signalCode===null){
      const done=once(server,'exit')
      server.kill()
      await done
    }
    rmSync(dir,{recursive:true,force:true})
  })
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)})
  const port=/port: (\d+)/.exec(line.toString())?.[1]
  assert.ok(port,'fixture did not bind a new port')
  return async function open(message){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/stream')
    sockets.add(ws)
    const send=m=>ws.send(JSON.stringify(m))
    const queue=[]
    ws.on('message',data=>queue.push(JSON.parse(data)))
    const next=async(type,pred=()=>true)=>{
      while(true){
        const m=queue.shift()
        if(!m){
          await once(ws,'message',{signal:AbortSignal.timeout(5000)})
          continue
        }
        if(m.type==='problem'&&type!=='problem')assert.fail(m.message)
        if(m.type===type&&pred(m))return m
      }
    }
    await once(ws,'open')
    send({version:PROTOCOL,...message})
    return {ws,send,next,state:pred=>next('state',pred)}
  }
}

test('room reservations, host migration and loading readiness survive real socket changes',async t=>{
  const open=await fixture(t)
  const host=await open({type:'create'}),ticket=await host.next('welcome')
  const {code,id,token}=ticket
  const join=()=>open({type:'join',code})
  const resume=()=>open({type:'resume',code,token})
  const guest=await join(),member=await guest.next('welcome')
  const self=s=>s.players.find(p=>p.id===id)
  const peer=s=>s.players.find(p=>p.id===member.id)
  host.send({type:'start'})
  const {epoch}=await host.state(s=>s.wait)
  host.send({type:'ready',epoch})
  await guest.state(s=>s.wait&&self(s).ready)
  host.ws.terminate()
  const offline=await guest.state(s=>!self(s).online)
  assert.equal(offline.host,member.id)
  const back=await resume()
  assert.equal((await back.next('welcome')).id,id)
  const resumed=await back.state()
  assert.equal(resumed.host,member.id)
  assert.equal(resumed.epoch,epoch)
  assert.equal(self(resumed).ready,false,'new page must finish loading before the seat is ready')
  back.send({type:'ready',epoch:epoch-1})
  guest.send({type:'ready',epoch})
  const pending=await back.state(s=>peer(s).ready)
  assert.equal(pending.wait,true)
  assert.equal(self(pending).ready,false)
  back.send({type:'ready',epoch})
  const playing=await guest.state(s=>!s.wait&&s.phase==='play')
  const third=await join(),fourth=await join()
  await third.next('welcome')
  const last=await fourth.next('welcome')
  const live=await fourth.state()
  assert.equal(live.wait,false)
  assert.equal(live.players.length,4)
  assert.equal(live.epoch,epoch)
  assert.equal(live.run,playing.run)
  // The elected host stops driving inputs. Its background/pause request
  // cannot freeze a multiplayer game or prevent a peer's command.
  guest.send({type:'pause',pause:true})
  const rider=live.players.find(p=>p.id===last.id)
  fourth.send({type:'commands',epoch,kit:rider.kit,cmd:[{n:1,f:1,yaw:0}]})
  const moving=await fourth.state(s=>s.players.some(p=>p.id===last.id&&p.ack===1))
  assert.equal(moving.paused,false)
  assert.ok(moving.t>live.t)
  const closed=once(back.ws,'close')
  const fresh=await resume()
  assert.equal((await fresh.next('welcome')).id,id)
  assert.equal((await closed)[0],4000)
  const taken=await fresh.state(s=>s.t>live.t)
  assert.ok(self(taken).online&&taken.players.length===4)
  fourth.ws.terminate()
  await guest.state(s=>s.players.some(p=>p.id===last.id&&!p.online))
  const overflow=await join()
  assert.match((await overflow.next('problem')).message,/已满/)
  const returning=await open({type:'resume',code,token:last.token})
  assert.equal((await returning.next('welcome')).id,last.id)
  returning.send({type:'leave'})
  await returning.next('bye')
  const replacement=await join()
  const next=await replacement.next('welcome')
  assert.notEqual(next.id,last.id)
  const seats=(await replacement.state()).players
  assert.equal(new Set(seats.map(p=>p.slot)).size,4)
  assert.equal(seats.find(p=>p.id===next.id).slot,live.players.find(p=>p.id===last.id).slot)
})
