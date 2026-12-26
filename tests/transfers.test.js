import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {assetTier,Transfers} from '../server/assets.js'

class Peer extends EventEmitter {
  pieces=[]
  writeHead(status){this.status=status;return this}
  write(piece){
    this.pieces.push(piece)
    this.writableNeedDrain=this.pause
    return !this.pause
  }
  resume(){this.pause=this.writableNeedDrain=false;this.emit('drain')}
  end(piece){if(piece)this.pieces.push(piece);this.done=true;this.emit('close')}
  close(){this.destroyed=true;this.emit('close')}
  get bytes(){return Buffer.concat(this.pieces)}
}
const serve=(queue,name,content,method='GET')=>{
  const peer=new Peer()
  queue.serve({method},peer,name,content)
  assert.equal(peer.status,200)
  return peer
}
function piece(q){
  clearTimeout(q.timer)
  q.last=-1;q.pump()
}
const data=Buffer.from(Array.from({length:88888},(_,i)=>i%251))

test('active combat lowers bulk traffic, keeps a floor, and caps debt after lobby bursts',()=>{
  const q=new Transfers(720)
  const texture=serve(q,'/sky.webp',data)
  const idle=q.budget()
  const engine=serve(q,'/part-ABCDEFGH.js',data)
  assert.equal(q.budget(),q.rate)
  q.players=4
  const active=q.budget()
  assert.ok(active<q.rate&&active>idle)
  engine.close()
  assert.ok(q.budget()<idle)
  const four=q.budget()
  q.players=8
  assert.ok(q.budget()<four)
  q.players=200
  assert.equal(q.budget(),q.rate*.19)
  for(let i=0;i<60;i++)serve(q,'/game.js',data.subarray(0,19900))
  assert.equal(q.credit,-q.rate*180)
  q.players=0
  assert.equal(q.budget(),idle)
  texture.close()
  assert.ok(!q.timer)
})

test('small lobby files and HEAD responses bypass the bulk queue',()=>{
  const q=new Transfers(720)
  const big=serve(q,'/sky.webp',data)
  assert.equal(big.pieces.length,0)
  for(const path of ['/game.js','/game.css','/index.html','/squad-start.webp']){
    const buf=data.subarray(0,23900)
    assert.deepEqual(serve(q,path,buf).bytes,buf)
  }
  const head=serve(q,'/part-ABCDEFGH.js',data,'HEAD')
  assert.ok(head.done&&!head.bytes.length)
  assert.equal(q.queue.length,1)
  big.close()
  assert.ok(!q.timer)
})
test('the renderer takes precedence and peers of equal priority alternate',()=>{
  const q=new Transfers(720)
  const audio=serve(q,'/wind.mp3',data)
  const a=serve(q,'/part-ABCDEFGH.js',data),b=serve(q,'/part-ABCDEFGH.js',data)
  assert.ok(assetTier('/wind.mp3',data.length)>assetTier('/stone.webp',data.length))
  piece(q);piece(q)
  assert.equal(audio.pieces.length,0)
  assert.equal(a.pieces.length,1)
  assert.equal(b.pieces.length,1)
  for(let i=0;i<40&&q.queue.length;i++)piece(q)
  for(const peer of [a,b,audio]){
    assert.deepEqual(peer.bytes,data)
    assert.ok(peer.pieces.every(p=>p.length<=8192))
  }
  assert.ok(!q.timer)
})
test('a stalled or disconnected receiver does not delay others or keep the sender awake',()=>{
  const q=new Transfers(720)
  const slow=serve(q,'/title.webp',data),done=serve(q,'/score.mp3',data)
  slow.pause=true
  for(let i=0;i<20&&q.timer;i++)piece(q)
  assert.deepEqual(done.bytes,data)
  assert.equal(slow.pieces.length,1)
  assert.equal(q.timer,null)
  slow.resume()
  assert.ok(q.timer)
  piece(q)
  assert.equal(slow.pieces.length,2)
  slow.close()
  assert.equal(q.queue.length,0)
  assert.equal(q.timer,null)
})
test('default deployments without a configured bandwidth budget finish directly',()=>{
  for(const kib of [0,NaN,undefined,-1]){
    const q=new Transfers(kib)
    assert.deepEqual(serve(q,'/part-ABCDEFGH.js',data).bytes,data)
    assert.ok(!q.timer&&!q.queue.length)
  }
})
