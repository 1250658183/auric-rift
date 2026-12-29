import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {factions} from '../shared/factions.js'
import {record,verify} from './chronicles-party.js'

// Feed real serialized snapshots into the same recorder as tests/online.js.
// A send drains the event queue, independently of when the target dies.
function frames(split=false,id=0){
  const r=new Run('ABC123',false,47319)
  const p=r.join('P',0,[13,17,15])
  r.firstStory=id
  r.start()
  const packets=[]
  function send(){
    packets.push(JSON.parse(JSON.stringify(r.snapshot())))
    r.events=[]
  }
  send()
  r.wave(1)
  r.step(new Map())
  const target=r.enemies.find(e=>e.id===r.story.mark)
  if(split)send()
  r.step(new Map())
  harm(r,p,target,1e6)
  // Satisfy the independent first-camp roster check in verify().
  for(const role of factions[0].roles)r.spawn(role,false,r.map.points[1]).biome=r.zone
  send()
  return packets
}
function replay(packets){
  const q={}
  for(const s of packets){q.state=s;record(q,s,false)}
  verify([q],false)
}

test('a mark killed before the next broadcast retains its ordered mark, kill and resolution',()=>{
  for(const id of [0,1]){
    const packets=frames(false,id),end=packets.at(-1)
    assert.ok(packets.every(s=>s.story.mark===0))
    assert.equal(end.story.won,id===0?1:0)
    replay(packets)
  }
})
test('a mark lasting across broadcasts must identify a visible target',()=>{
  const packets=frames(true),active=packets[1]
  assert.ok(active.story.mark)
  replay(packets)
  active.mobs=[]
  assert.throws(()=>replay(packets),/marked target not visible/)
})
test('missing mark event, missing active state and false same-tick joins still fail',()=>{
  const packets=frames(),end=packets.at(-1)
  end.events=end.events.filter(e=>e.state!=='mark')
  assert.throws(()=>replay(packets),assert.AssertionError)
  const split=frames(true)
  split[1].story.mark=split[1].story.until=0
  split[1].t=split[2].t
  assert.throws(()=>replay(split),/missing active mark or same-packet completion/)
})
test('instant resolution rejects a missing, uncredited or out-of-order kill and a mismatched result',()=>{
  const packets=frames(),end=packets.at(-1)
  const hit=end.events.find(e=>e.type==='hit'&&e.kill)
  end.events=end.events.filter(e=>e!==hit)
  assert.throws(()=>replay(packets),/no credited kill/)
  end.events.unshift(hit)
  assert.throws(()=>replay(packets),/no credited kill/)
  end.events.shift()
  end.events.splice(end.events.findIndex(e=>e.state==='won'),0,{...hit,by:-1})
  assert.throws(()=>replay(packets),/no credited kill/)
  end.events.find(e=>e.type==='hit').by=hit.by
  end.story.won=0
  assert.throws(()=>replay(packets),assert.AssertionError)
})
