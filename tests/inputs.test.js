import test from 'node:test'
import assert from 'node:assert/strict'
import {enqueue,consume} from '../server/inputs.js'
import {Run} from '../server/run.js'
const cmd=(n,extra)=>({n,f:0,r:0,gun:0,...extra})

test('simulated 15 FPS, 20 FPS, 30 FPS and 60 FPS players keep every movement tick',()=>{
  for(const batch of [4,3,2,1]){
    const seat={pending:[],p:{vx:0,vz:0,gun:0}}
    for(let i=1;i<=360;i++){
      if((i-1)%batch===0)for(let j=0;j<batch;j++)enqueue(seat.pending,cmd(i+j,{f:1,fire:true,held:true}))
      assert.equal(consume(seat).n,i)
    }
  }
})
test('a stall during stationary aim does not delay a fresh shot by eight ticks',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  for(let i=1;i<=7;i++)enqueue(s.pending,cmd(i))
  enqueue(s.pending,cmd(8,{fire:true}))
  consume(s)
  assert.equal(consume(s).n,8)
})
test('preserves action edges when the receive buffer overflows',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  const actions=[{dash:true},{reload:true},{skill:true},{jump:true},{fire:true},{interact:true},{gun:1}]
  for(let i=1;i<=24;i++)enqueue(s.pending,cmd(i,i<=actions.length?actions[i-1]:{gun:1,f:1}))
  assert.ok(s.pending.length<=8)
  for(let i=0;i<actions.length;i++)assert.deepEqual(consume(s),cmd(i+1,actions[i]))
})
test('slowly drains persistent input lag without simulating extra movement',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  const move=n=>enqueue(s.pending,cmd(n,{f:1}))
  for(let i=0;i<6;i++)move(i)
  let last=-1
  for(let i=6;i<120;i++){
    move(i)
    const n=consume(s).n
    assert.ok(n>last&&n<=last+2)
    last=n
  }
  assert.equal(s.pending.length,1)
})
test('confirmed rounds have a unique serial across input skips and gun changes',()=>{
  const room=new Run('INPUT',true,1800)
  const p=room.join('如风',0)
  room.start()
  for(let i=0;i<132;i++)room.control(p,cmd(i*2+1,{gun:i<56?0:1,fire:true,held:true}))
  const rounds=room.events.filter(e=>e.type==='shot')
  assert.ok(rounds.length>7&&rounds.at(-1).gun===1)
  assert.deepEqual(rounds.map(e=>e.serial),Array.from({length:p.shots},(_,i)=>i+1))
})
