import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {observeCombat} from './combat-log.js'
import {furnace} from './wheel-stage.js'

test('diagnostics preserve the opening fight, classify releases and count actual damage',()=>{
  const create=()=>{
    const r=new Run('READ',true,20)
    r.join('林',0)
    r.start(false)
    return r
  }
  const r=create(),mirror=create(),log=observeCombat(r)
  let dealt=0
  for(let i=0;i<420;i++){
    log.before();r.step(new Map());log.after()
    mirror.step(new Map())
    if(!(i%31))assert.deepEqual(r.snapshot(),mirror.snapshot())
    for(const e of r.events)if(e.type==='hurt')dealt+=e.amount
    r.events=[];mirror.events=[]
  }
  const {types,hits}=log.acts[0].field
  assert.equal(Object.values(hits).reduce((a,b)=>a+b,0),dealt)
  assert.ok(dealt&&types.wing.casts&&types.hound.active)
  assert.ok(types.wing.active<=types.wing.count)
})
test('a paired wheel is one committed attack with two possible contacts per player',()=>{
  const {r}=furnace(4),log=observeCombat(r)
  for(let i=0;i<370;i++){
    log.before();r.step(new Map());log.after()
    r.events=[]
  }
  const {types,hits,skills}=log.acts[r.act].boss
  assert.equal(skills.wheel,1)
  assert.equal(types.titan.casts,1)
  assert.equal(types.titan.active,1)
  assert.equal(hits.wheel,8*55)
})
