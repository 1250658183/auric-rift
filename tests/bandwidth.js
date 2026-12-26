// Compare WebSocket compression settings on the same 20 Hz room snapshots.
// Only game state is in this stream. Never include private messages or tickets.
import assert from 'node:assert/strict'
import {createDeflateRaw,constants,inflateRawSync} from 'node:zlib'
import {Run} from '../server/run.js'
import {round} from '../server/inputs.js'
import {pilot} from './pilot.js'
import {chapters,simulate} from './sequence.js'

const frames=[]
const append=s=>frames.push(Buffer.from(JSON.stringify({...s,wait:false,epoch:s.zone+1},round)))
const r=new Run('SAMPLE',false,490)
for(let i=0;i<4;i++)r.join(['如风','青藤','星河','暮云'][i],i%3)
r.start()
for(let i=0;i<60*21&&r.phase==='play';i++){
  const state=r.snapshot()
  const inputs=new Map(r.players.map(p=>[p.id,pilot(state,p,i+1)]))
  r.step(inputs)
  if(i%3===2){r.remember();append(r.snapshot());r.events=[]}
}
for(const ch of chapters.filter(q=>['wingmates','party'].includes(q.id)))
  for(const state of simulate(ch,20))append(state)
assert.ok(frames.length>475)

async function sample(level,reuse){
  const stream=createDeflateRaw({level})
  const sizes=[]
  let block=[]
  stream.on('data',b=>block.push(b))
  const aggregate=[]
  const start=performance.now()
  for(const f of frames){
    block=[]
    stream.write(f)
    await new Promise((resolve,reject)=>stream.flush(constants.Z_SYNC_FLUSH,e=>e?reject(e):resolve()))
    const b=Buffer.concat(block)
    sizes.push(b.length-4)
    if(reuse)aggregate.push(b)
    else{
      assert.deepEqual(inflateRawSync(b,{finishFlush:constants.Z_SYNC_FLUSH}),f)
      stream.reset()
    }
  }
  const elapsed=performance.now()-start
  stream.destroy()
  if(reuse)assert.deepEqual(inflateRawSync(Buffer.concat(aggregate),{finishFlush:constants.Z_SYNC_FLUSH}),Buffer.concat(frames))
  return stats(level,reuse,sizes,elapsed)
}
function stats(level,reuse,a,ms){
  const avg=a.reduce((s,b)=>s+b)/a.length
  a.sort((a,b)=>a-b)
  return {level,reuse,frames:a.length,mean:Math.round(avg),p95:a[Math.floor(a.length*.95)],
    peak:a.at(-1),kbitPerSeat:Math.round(avg*20*8/1000),ms:Math.round(ms)}
}
const raw=stats(0,false,frames.map(b=>b.length),0)
const results=[raw,await sample(2,false)]
for(const level of [1,2,3,5,6])results.push(await sample(level,true))
console.table(results)
assert.ok(results[3].mean<results[1].mean)
