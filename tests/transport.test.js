import test from 'node:test'
import assert from 'node:assert/strict'
import {compression,send,broadcast} from '../server/transport.js'
import {ArrivalMeter} from '../src/motion.js'

test('the recent delivery peak expires and clears across loading screens',()=>{
  const meter=new ArrivalMeter()
  for(const t of [0,50,100,510,516,550,600])meter.push(t)
  assert.equal(meter.peak,410)
  for(let t=650;t<=3650;t+=50)meter.push(t)
  assert.equal(meter.peak,50)
  meter.clear()
  meter.push(45143)
  assert.equal(meter.peak,0)
  meter.push(45205)
  assert.equal(meter.peak,62)
})

const seat=(readyState=1,bufferedAmount=0)=>{
  const log=[]
  return {log,ws:{readyState,bufferedAmount,send:(s,opts)=>log.push([s,opts.compress])}}
}
test('only state snapshots use the outbound compression history',()=>{
  const client=seat()
  const ticket={type:'welcome',token:'sample'},control={type:'pong',t:143.8}
  const frame=JSON.stringify({type:'state',t:33,players:[{id:2}]})
  send(client.ws,ticket)
  broadcast([client],frame)
  send(client.ws,control)
  assert.deepEqual(client.log,[[JSON.stringify(ticket),false],[frame,true],[JSON.stringify(control),false]])
  assert.ok(!compression.serverNoContextTakeover)
  assert.ok(compression.clientNoContextTakeover)
})
test('backlog on a single connection cannot block healthy players or a fresh frame',()=>{
  const fast=seat(),slow=seat(1,140000),closed=seat(3)
  const players=new Set([fast,slow,closed,{ws:null}])
  broadcast(players,'first')
  slow.ws.bufferedAmount=32
  broadcast(players,'second')
  assert.deepEqual(fast.log,[['first',true],['second',true]])
  assert.deepEqual(slow.log,[['second',true]])
  assert.deepEqual(closed.log,[])
})
