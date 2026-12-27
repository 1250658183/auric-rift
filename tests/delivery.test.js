import test from 'node:test'
import assert from 'node:assert/strict'
import {Delivery} from '../src/delivery.js'
function frame(t,events=[],phase='play',epoch=1){
  return {t,epoch,run:1,phase,events:events.map(type=>({type,t})),players:[{ack:t-2}]}
}
function bench(){
  const frames=[],d=new Delivery(s=>frames.push(s))
  d.push(frame(3),1000)
  return {frames,d}
}
test('normal 20 Hz combat updates and common jitter have no added delay',()=>{
  const {frames,d}=bench()
  for(let i=1;i<=240;i++){
    d.push(frame(i*3+3,['shot']),1000+50*i+20*Math.sin(i*1.5))
    assert.equal(frames.length,i+1)
    assert.equal(frames.at(-1).events.length,1)
  }
  assert.equal(d.interrupted(13012),false)
})
test('a three second ordered burst can only produce one frame of shots and damage effects',()=>{
  const {frames,d}=bench()
  assert.ok(d.interrupted(1570))
  for(let i=1;i<=66;i++){
    const events=['shot','shot','hit','hurt']
    if(i===2)events.push('travel')
    if(i===15)events.push('wave')
    if(i===44)events.push('loot','revive')
    if(i===49)events.push('hunt')
    if(i===60)events.push('guardianLoot')
    d.push(frame(i*3+3,events),4320+i*.02)
  }
  assert.equal(frames.length,1)
  assert.ok(!d.interrupted(4325))
  d.flush();d.flush()
  const latest=frames.at(-1)
  assert.equal(frames.length,2)
  assert.equal(latest.t,201)
  assert.equal(latest.players[0].ack,199)
  assert.deepEqual(latest.events.map(e=>e.type),['travel','wave','loot','revive','hunt','guardianLoot','shot','shot','hit','hurt'])
  d.push(frame(204),4370)
  assert.equal(frames.length,3)
})
test('buffers are cleared across pause, loading, defeat and rejoining',()=>{
  for(const props of [{phase:'forge'},{wait:true},{paused:true},{phase:'lost'},{epoch:2},{run:2},{t:1}]){
    const {frames,d}=bench()
    d.push(frame(6,['shot']),1800)
    d.push({...frame(9),...props},1810)
    d.flush()
    assert.equal(frames.length,2)
    assert.deepEqual(frames[1].events,[])
    d.clear()
    assert.equal(d.interrupted(2600),false)
  }
})
test('a complete and recent frame after a lull goes directly to the player',()=>{
  const {frames,d}=bench()
  d.push(frame(48,['shot']),1750)
  assert.equal(frames.length,2)
  assert.equal(frames[1].events.length,1)
})
test('separate render intervals may each use their newest frame, and memory stays bounded',()=>{
  const {frames,d}=bench()
  for(let i=1;i<=40;i++){
    d.push(frame(3+i*3,['loot','hit']),3110+i*.04)
    if(i%10===0)d.flush()
  }
  assert.deepEqual(frames.map(q=>q.t),[3,33,63,93,123])
  assert.ok(frames.every(q=>q.events.length<=10))
  assert.equal(frames[4].events.filter(e=>e.type==='hit').length,1)
})
