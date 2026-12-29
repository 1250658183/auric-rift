import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {guns} from '../shared/rules.js'

function arena(act=0,seats=1){
  const r=new Run('FIRE',seats===1,12)
  for(let i=0;i<seats;i++)r.join('P'+i,0)
  r.start(0);r.act=act;r.begin();r.wave(4)
  const b=r.enemies.find(e=>e.kind==='titan')
  Object.assign(b,{phase:'move',steadfast:false,stress:0})
  r.events=[]
  return {r,p:r.players[0],b}
}

test('guardian damage uses the same defenses on the first and next hits in a tick',()=>{
  const {r,p,b}=arena()
  const amount=1000
  const expected=[690,820,820,690]
  const actual=['gun','burn','arc','gun'].map(type=>harm(r,p,b,amount,false,type))
  assert.deepEqual(actual,expected)
  assert.equal(p.damage,3020)
  assert.equal(b.hp,b.max-p.damage)
  assert.equal(r.events.filter(e=>e.type==='hit').length,4)
  assert.equal(r.snapshot().mobs.find(m=>m.id===b.id).braced,undefined)
})

for(const [act,action,phase,signal] of [
  [2,'wheel','strike','quenched'],[3,'eclipse','wind','eclipsed']
]){
  test(action+' can be interrupted by a damaging weak hit across a phase boundary',()=>{
    const {r,p,b}=arena(act)
    r.bossStage=2
    const start=Math.floor(b.max*.34)+10
    Object.assign(b,{hp:start,phase,action,progress:.14,duration:4})
    const damage=Math.round(500*guns[2].crit*1.09)
    assert.equal(harm(r,p,b,500,true,'gun',{weapon:2}),damage)
    assert.equal(b.hp,start-damage)
    assert.equal(b.phase,'stun')
    assert.equal(p.breaks,1)
    assert.equal(r.events.filter(e=>e.type===signal).length,1)
    assert.ok(r.events.some(e=>e.type==='hit'&&e.d===damage&&e.stun))
    r.step(new Map())
    assert.equal(r.bossStage,3)
    assert.equal(b.hp,start-damage)
  })

  test(action+' cannot postpone death or generate duplicate kill credit while channeling',()=>{
    const {r,p,b}=arena(act)
    r.bossStage=2
    const remaining=Math.floor(b.max*.34)+10
    Object.assign(b,{hp:remaining,phase,action,progress:.14,duration:4})
    assert.equal(harm(r,p,b,1e6,false,'burn'),remaining)
    harm(r,p,b,1e6,true)
    assert.equal(b.phase,'dead')
    assert.equal(b.hp,0)
    assert.equal(p.damage,remaining)
    assert.equal(p.kills,1)
    assert.equal(p.breaks,0)
    assert.equal(r.events.filter(e=>e.type==='hit'&&e.kill).length,1)
    assert.ok(r.guardianDrop)
    r.step(new Map())
    assert.equal(r.events.some(e=>e.type==='enrage'||e.type===signal),false)
  })
}

test('links protect a wind-up until the final guard falls without reducing health damage',()=>{
  const {r,p,b}=arena(0,4)
  Object.assign(b,{phase:'wind',action:'nova',duration:2,progress:.1})
  r.protect(b)
  const [first,last]=r.enemies.filter(e=>e.link)
  const strike=()=>harm(r,p,b,650,true,'gun',{weapon:2})
  const damage=Math.round(650*guns[2].crit*1.09)
  for(const link of [first,last]){
    assert.equal(strike(),damage)
    assert.equal(b.phase,'wind')
    assert.equal(p.breaks,0)
    harm(r,p,link,1e6)
  }
  assert.equal(b.ward,0)
  assert.equal(strike(),damage)
  assert.equal(b.phase,'stun')
  assert.equal(p.breaks,1)
  assert.equal(r.events.filter(e=>e.type==='unbound').length,1)
  for(const h of r.events.filter(e=>e.type==='hit'&&e.mob===b.id)){
    assert.equal(h.layer,'flesh')
    assert.equal(h.health,damage)
  }
})
