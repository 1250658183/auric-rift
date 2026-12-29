import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {shieldMax,school} from '../shared/rules.js'
import {reward,mission} from '../shared/chronicle.js'
import {ballot,objective,epilogue,storyArchive,cleanArchive,dispatch} from '../src/chronicle.js'
import {tales} from '../src/tales.js'

function room(id=0,n=2){
  const r=new Run('ABC123',false,47319)
  for(let i=0;i<n;i++)r.join('P'+i,i%3,[13,17,15])
  r.firstStory=id
  r.start()
  return r
}
const step=r=>r.step(new Map())
function vote(r,...choices){
  r.forge(true)
  for(const [i,p] of r.online.entries())if(choices[i])r.choose(p,p.options[0],choices[i])
  if(choices.length<r.online.length)r.left=0
  step(r)
}
function target(r){
  r.wave(1);step(r)
  const e=r.enemies.find(e=>e.id===r.story.mark)
  assert.ok(e?.hp>0&&!e.bounty)
  return e
}
test('each room rotates all three leads on retry and resets decisions and mission clocks',()=>{
  const r=room(2)
  const ids=[]
  for(let i=0;i<6;i++){
    ids.push(r.story.id)
    assert.deepEqual(r.story.choices,[])
    assert.equal(r.story.done|r.story.mark|r.story.until,0)
    target(r)
    const before=r.snapshot()
    vote(r,2,2)
    assert.equal(before.story.choices.length,0)
    r.start()
  }
  assert.deepEqual(ids,[2,0,1,2,0,1])
})
test('timed hunt pauses, expires before the finishing shot and never blocks progression',()=>{
  const r=room(),e=target(r)
  assert.match(objective(r.snapshot(),r.players[0]),/16 秒内/)
  r.time=r.story.until-.001
  r.paused=true;step(r)
  assert.equal(r.story.mark,e.id)
  r.paused=false;step(r)
  assert.equal(r.story.mark,0)
  harm(r,r.players[0],e,1e6)
  assert.equal(r.story.done,1);assert.equal(r.story.won,0)
  assert.equal(r.events.filter(e=>e.type==='letter'&&e.state==='lost').length,1)
  vote(r,1,1)
  assert.equal(r.zone,1)
  assert.equal(mission(r.story.id,r.zone).guards,3)
})
test('a shared kill pays each online seat once, keeps the bit through a late join and rejects duplicate events',()=>{
  const r=room(0,3),[p,q,out]=r.players,e=target(r)
  out.online=false
  harm(r,q,e,1e6)
  const hit=r.events.find(event=>event.type==='hit'&&event.kill)
  r.event('hit',hit)
  assert.equal(r.story.won,1)
  assert.deepEqual([p.coins,q.coins,out.coins],[reward,reward+(e.elite?3:1),0])
  const late=r.join('late',2)
  assert.equal(late.coins,0)
  assert.equal(r.snapshot().story.won,1)
  assert.equal(r.events.filter(e=>e.type==='letter'&&e.state==='won').length,1)
})
test('protect the marked singer until three other kills, or lose the clue on early death',()=>{
  for(const success of [false,true]){
    const r=room(1),[p,q]=r.players,e=target(r)
    for(let i=0;i<(success?3:2);i++)harm(r,i%2?p:q,r.spawn('guard',false,r.map.points[1]),1e6)
    if(success)assert.equal(r.story.mark,0)
    else assert.match(objective(r.snapshot(),p),/2\/3/)
    harm(r,p,e,1e6)
    assert.equal(r.story.won,Number(success))
    assert.equal(r.story.done,1)
  }
})
test('ranged finish uses the credited player, including the exact distance boundary',()=>{
  for(const range of [11.99,12]){
    const r=room(2),e=target(r),[p,q]=r.players
    Object.assign(p,{x:e.x,z:e.z+range})
    Object.assign(q,{x:e.x,z:e.z+2})
    harm(r,p,e,1e6)
    assert.equal(r.story.won,Number(range>=12))
  }
})
test('majority, host tie, offline and timeout abstentions settle three distinct chapter choices',()=>{
  const r=room(1,4),[p,q,,away]=r.players
  vote(r,2,1,1,2)
  assert.deepEqual(r.zones,[0,2,1,3])
  r.forge(true)
  for(const x of r.players)r.choose(x,x.options[0],x.id===p.id||x.id===away.id?2:1)
  away.online=false
  step(r)
  assert.equal(r.zone,1)
  for(const x of [p,q]){
    x.inv=0;x.sh=1
    r.hurt(x,2,x)
    assert.equal(x.sh,shieldMax(x))
    x.inv=0;x.sh=1
    r.hurt(x,2,x)
    assert.equal(x.sh,0)
  }
  vote(r,2)
  assert.deepEqual(r.story.choices,[2,1,2])
  r.enemies=[];r.wave(4)
  r.protect(r.enemies.find(e=>e.kind==='titan'))
  const link=r.enemies.find(e=>e.link)
  assert.ok(link.max<r.health(link.kind,false))
  assert.ok(r.events.some(e=>e.type==='aid'&&e.effect==='sabotage'))
})
test('ambush hits only the first two reserves and allied aid arrives on final guardian contact',()=>{
  const r=room(2)
  vote(r,1,1);vote(r,2,2)
  for(let i=0;i<3;i++){r.nextSpawn=0;step(r)}
  const [a,b,c]=r.enemies
  for(const e of [a,b])assert.equal(e.hp,Math.ceil(e.max*.6))
  assert.equal(c.hp,c.max)
  vote(r,1,1)
  const [p]=r.players
  p.sh=p.ult=0
  r.wave(4)
  assert.equal(p.ult,1);assert.equal(p.sh,shieldMax(p))
  assert.equal(r.events.filter(e=>e.type==='aid'&&e.effect==='lastStand').length,1)
})
test('inscription suggestions follow weapon element even with a nonstandard starting kit',()=>{
  const r=room()
  r.forge(true)
  const [p]=r.players
  for(const [slot,index] of [1,2,0].entries()){
    p.gun=slot
    assert.equal(r.validRune(p),p.blueprints[index])
  }
  assert.equal(school({element:'shock'}),0)
})
test('archive persists only earned endings and keeps older discoveries alongside new ones',()=>{
  const r=room(),s=r.snapshot(),old={archive:['rift:lore','unknown'],endings:['tide','missing'],letters:0}
  cleanArchive(old)
  assert.deepEqual(old.archive,['rift:lore'])
  assert.deepEqual(old.endings,['tide'])
  let saves=0
  const g={opts:old,save(){saves++}}
  assert.equal(ballot(s,1),'')
  s.cleared=true
  assert.match(ballot(s,2),/data-route="2" aria-pressed="true"/)
  s.phase='won';s.ending='forge';s.story.choices=[2,1,2];s.story.won=15
  const ending=tales[0].endings[2]
  assert.match(epilogue(s),new RegExp(ending.name))
  assert.ok(!storyArchive(old.letters).includes(ending.text))
  const original=globalThis.document
  try{
    globalThis.document={getElementById:()=>({})}
    dispatch(g,s);dispatch(g,s)
    assert.equal(saves,1)
    assert.deepEqual(old.endings,['tide','forge'])
    assert.equal(old.letters,4)
    assert.ok(storyArchive(old.letters).includes(ending.text))
    assert.ok(!storyArchive(old.letters).includes(tales[2].endings[1].text))
  }finally{if(original)globalThis.document=original;else delete globalThis.document}
})
