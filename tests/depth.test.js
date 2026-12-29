import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {depthElite,stepDepth} from '../server/depth.js'
import {breachTime} from '../server/director.js'
import {harm} from '../server/arsenal.js'
import {stepThreats} from '../server/fields.js'
import {expeditionState,useExpedition} from '../server/expedition.js'
import {DT,point} from '../shared/rules.js'

function wave(tier,n=1,site=1,zone=0){
  const r=new Run('TEST',n===1,74)
  for(let i=0;i<n;i++)r.join('rider'+i,i%3)
  r.start(tier)
  if(zone){r.act=zone;r.begin()}
  const at=r.map.points[site]
  for(const p of r.players)Object.assign(p,point(at),{x:at.x+p.slot*9,inv:0})
  if(site)r.wave(site)
  r.events=[]
  return r
}
const tells=r=>r.events.filter(e=>e.type==='pursuit')

test('only a mid-wave ordinary pressure slot can become a hunter, never an extra body',()=>{
  for(const zone of [0,1,2,3])for(const n of [1,2,4]){
    const r=wave(3,n,zone%3+1,zone),roster=r.queue.slice(),total=r.total
    const chosen=[]
    while(r.queue.length){
      stepDepth(r)
      const i=roster.length-r.queue.length,part=r.director[i],kind=r.queue[0]
      if(depthElite(r)){
        assert.equal(part.beat,'pressure')
        assert.ok(!part.courier&&!part.pair&&!['ray','hawk'].includes(kind))
        assert.ok(i>=roster.length/3&&r.queue.length>4)
        chosen.push(i)
      }
      assert.equal(r.queue.shift(),roster[i])
      if(!i)r.spawn(kind,false,r.map.points[0],true)
    }
    assert.equal(r.total,total)
    assert.equal(chosen.length,1)
    assert.equal(tells(r).length,1)
  }
})

test('live portals stay vulnerable and an instant clear can skip the entire interception',()=>{
  for(const burst of [true,false]){
    const r=wave(3),p=r.players[0],count=r.total
    p.inv=60
    let hunters=0
    for(let t=0;t<1500&&r.phase==='play';t++){
      r.step(new Map())
      const alive=r.enemies.filter(e=>e.hp)
      for(const e of alive){
        if(e.hunter){
          hunters++
          assert.ok(e.elite&&e.affix)
          assert.equal(e.phase,'spawn')
          assert.equal(e.duration,breachTime)
          assert.equal(tells(r).length,1)
        }else if(!burst&&r.queue.length&&e===alive.at(-1))continue
        harm(r,p,e,1e6)
        assert.equal(e.hp,0)
      }
    }
    assert.equal(hunters,burst?0:1)
    assert.equal(r.fallen,count)
    assert.equal(r.phase,'forge')
  }
})

test('hunter bounty reaches each online ally once, in addition to normal elite loot',()=>{
  for(const [tier,coins] of [[3,4],[4,6],[5,8]]){
    const r=wave(tier,3),[p,ally,away]=r.players
    away.online=false
    for(const q of r.online)q.inv=60
    let e
    for(let i=0;i<700&&!e;i++){
      r.step(new Map())
      e=r.enemies.find(m=>m.hunter)
      if(!e)for(const f of r.enemies.filter(f=>f.hp).slice(1))harm(r,p,f,1e6)
    }
    assert.ok(e?.elite)
    const before=r.players.map(q=>q.coins)
    harm(r,p,e,1e6)
    harm(r,ally,e,1e6)
    assert.deepEqual(r.players.map((q,i)=>q.coins-before[i]),[coins+3,coins,0])
    assert.equal(tells(r).length,2)
  }
})

// Isolate the authoritative hazard clock from actor movement and attacks.
// The queue is drained, but a soldier or the guardian is still alive.
function arena(tier,n=1,site=1,zone=0){
  const r=wave(tier,n,site,zone)
  r.queue.length=0
  if(site===4)r.enemies[0].phase='move'
  else r.spawn('guard',false,r.map.points[0],true)
  stepDepth(r)
  r.time=4
  return r
}
function tick(r,frames){
  for(let i=0;i<frames;i++){
    r.time+=DT;r.t++
    stepDepth(r);stepThreats(r)
  }
}

test('legacy tiers, first groups, travel, hunts and active side objectives are left alone',()=>{
  for(const r of [arena(0),arena(1),arena(2),arena(5,1,0),arena(4,1,4)]){
    tick(r,120)
    assert.equal(tells(r).length,0)
    assert.equal(depthElite(r),false)
  }
  const r=arena(5)
  r.travel=[2];tick(r,1)
  assert.equal(tells(r).length,0)
  r.travel=[]
  const hunter=r.spawn('guard',true,r.map.points[0])
  r.hunt={leader:hunter.id};hunter.squad=-hunter.id
  tick(r,1)
  assert.equal(tells(r).length,0)
  const star=arena(5,1,3,3),p=star.players[0]
  Object.assign(p,point(expeditionState(star)[0]))
  assert.ok(useExpedition(star,p))
  tick(star,120)
  assert.equal(tells(star).length,0)
  assert.equal(expeditionState(star)[0].state,'armed')
})

test('a fixed field strike rewards movement, hurts stationary riders and has a finite budget',()=>{
  const r=arena(4),p=r.players[0],hp=p.hp+p.sh
  tick(r,1)
  const [h]=r.snapshot().hazards
  assert.equal(h.type,'storm')
  assert.equal(h.to,p.id)
  assert.ok(h.span>=1.3)
  const lock=point(h)
  p.x+=5
  tick(r,90)
  assert.deepEqual(point(h),lock)
  assert.equal(p.hp+p.sh,hp)
  tick(r,500)
  assert.ok(p.hp+p.sh<hp)
  tick(r,1200)
  assert.equal(tells(r).length,2)
  assert.equal(r.events.filter(e=>e.type==='meteor').length,2)
})

test('boss volley staggers two different targets, never doubles up, and yields to arena attacks',()=>{
  for(const n of [1,2,4]){
    const r=arena(5,n,4)
    tick(r,1)
    assert.equal(r.danger.length,Math.min(n,2))
    if(n>1){
      const [a,b]=r.danger
      assert.notEqual(a.to,b.to)
      assert.ok(b.span-a.span>=.49)
      tick(r,74)
      assert.deepEqual(r.events.filter(e=>e.type==='hurt').map(e=>e.id),[a.to])
      tick(r,30)
      assert.deepEqual(r.events.filter(e=>e.type==='hurt').map(e=>e.id),[a.to,b.to])
    }
  }
  const r=arena(5,2,4)
  Object.assign(r.players[1],point(r.players[0]))
  tick(r,1)
  assert.equal(r.danger.length,1)
  const king=r.enemies[0]
  Object.assign(king,{phase:'wind',action:'eclipse'})
  tick(r,110)
  assert.equal(r.danger.length,0)
  assert.ok(!r.events.some(e=>e.type==='hurt'))
  king.phase='move';r.time+=10
  for(const type of ['wheel','echo','wave','prism','relay','brand','line']){
    const hazard={type,life:2}
    r.danger=[hazard];stepDepth(r)
    assert.deepEqual(r.danger,[hazard])
  }
})

test('a kill on the last warning tick cancels only pursuit before a field or guardian impact',()=>{
  for(const site of [1,4]){
    const r=arena(5,1,site)
    tick(r,1)
    const [h]=r.danger
    h.life=DT/2
    const other={...h,id:r.uid(),x:h.x+10,life:1}
    r.danger.push(other)
    harm(r,r.players[0],r.enemies[0],1e6)
    tick(r,1)
    assert.deepEqual(r.danger,[other])
    assert.ok(!r.events.some(e=>e.type==='meteor'||e.type==='hurt'))
  }
})

test('only the safe interior of an outgoing nova reopens and the boss budget ends at four volleys',()=>{
  const r=arena(5,1,4),p=r.players[0]
  const wave={type:'wave',x:p.x,z:p.z-12,r:12}
  r.danger.push(wave)
  stepDepth(r)
  assert.equal(tells(r).length,0)
  wave.r=17
  stepDepth(r)
  assert.equal(tells(r).length,1)
  r.danger.shift()
  for(let i=0;i<6;i++){
    p.x+=i%2?-5:5
    tick(r,450)
  }
  assert.equal(tells(r).length,4)
  assert.equal(r.events.filter(e=>e.type==='meteor').length,4)
})
