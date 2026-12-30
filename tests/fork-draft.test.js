import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {branches,branch} from '../shared/forks.js'
import {guns} from '../shared/weapons.js'
import {Run} from '../server/run.js'
import {marketAction} from '../server/loot.js'

function squad(kit=[12,0,1],trial=false){
  const r=new Run('CAMP',false,13)
  if(trial)r.hiveTrial=true
  const p=r.join('甲',1,kit),q=r.join('乙',0,kit)
  r.start(0);weaponBench(r);r.group=2;r.forge(false)
  return {r,p,q}
}
const request=(p,gun,id)=>({gun,id,kit:p.kit})
function pick(r,p,fork){
  r.choose(p,p.options[0]??-1,1,null,false,undefined,fork)
}
test('all 18 weapon templates have two distinct selectable branches and a stock state',()=>{
  assert.equal(guns.length,18)
  for(const g of guns){
    const options=branches(g.id)
    assert.equal(options.length,2,g.name)
    assert.equal(new Set(options.map(v=>v.id)).size,2)
    for(const opt of options){
      assert.match(opt.id,/^[a-z][a-z0-9-]*$/);assert.notEqual(opt.id,'stock')
      assert.match(opt.color,/^#[a-f0-9]{6}$/i)
      assert.ok(opt.tip&&opt.name&&opt.short)
      assert.equal(branch(g.id,opt.id),opt)
      const {r,p,q}=squad([g.id,(g.id+1)%guns.length,(g.id+2)%guns.length])
      pick(r,p,request(p,g.id,opt.id))
      const before=r.snapshot()
      assert.equal(before.players[0].forks[g.id],opt.id)
      assert.deepEqual(q.forks,{})
      pick(r,p,request(p,g.id,'stock'))
      assert.equal(p.forks[g.id],opt.id)
      r.advance();r.forge(true)
      assert.equal(p.forks[g.id],opt.id)
      pick(r,p,request(p,g.id,'stock'))
      assert.deepEqual(p.forks,{})
      assert.equal(before.players[0].forks[g.id],opt.id)
      assert.equal(p.hive,undefined)
    }
  }
  for(const bad of [-1,false,{},[],null,undefined,'0',.1,'__proto__',18])assert.deepEqual(branches(bad),[])
})
test('tampered and stale kit choices cannot spend a draft or claim skip currency',()=>{
  const {r,p,q}=squad()
  const valid=request(p,12,'wire')
  const invalid=[null,false,[],1,'wire',{},[valid],{gun:12,id:'wire'},
    ...[{},[],false,'12',-1,2.1,17,'__proto__'].map(gun=>({...valid,gun})),
    ...[[],['wire'],true,null,123,'Wire','constructor','drill ','relay'].map(id=>({...valid,id})),
    ...[NaN,{},'1',p.kit+1].map(kit=>({...valid,kit}))]
  const coins=p.coins
  for(const data of invalid){
    r.choose(p,-2,1,null,true,undefined,data)
    assert.equal(p.choice,null);assert.equal(p.coins,coins);assert.deepEqual(p.forks,{})
  }
  for(const key of ['wait','paused']){
    r[key]=true;pick(r,p,valid);r[key]=false
    assert.equal(p.choice,null)
  }
  p.online=false;pick(r,p,valid);p.online=true
  assert.equal(p.choice,null)
  const fake={...p};pick(r,fake,valid)
  assert.equal(fake.choice,null)
  r.choose(p,999,1,null,false,undefined,valid)
  assert.equal(p.choice,null);assert.equal(p.hive,undefined)
  assert.ok(marketAction(r,p,{action:'swap',slot:0,other:1}))
  pick(r,p,valid);assert.equal(p.choice,null)
  r.choose(p,-2,1,null,true,undefined,request(p,12,'wire'))
  assert.ok(p.coins>coins);assert.equal(p.hive,'wire')
  pick(r,q,request(q,12,'drill'))
  assert.equal(q.hive,'drill');assert.equal(p.hive,'wire')
})
test('runs accumulate independent per-model paths and reset only on restart',()=>{
  const {r,p,q}=squad()
  pick(r,p,request(p,12,'drill'));r.advance()
  assert.ok(marketAction(r,p,{action:'swap',slot:0,other:1}))
  assert.equal(p.hive,'drill');assert.equal(p.loadout[1],12)
  r.forge(true);pick(r,p,request(p,0,'battery'));r.advance()
  assert.deepEqual(p.forks,{0:'battery',12:'drill'})
  assert.equal(r.act,1)
  const late=r.join('丙',0,[12,1,2])
  assert.deepEqual(late.forks,{});assert.equal(late.hive,undefined)
  r.group=2;r.forge(false)
  assert.ok(r.reroll(p));pick(r,p,request(p,12,'wire'))
  pick(r,q);r.advance()
  assert.equal(p.hive,'wire');assert.equal(p.forks[0],'battery')
  r.forge(true);r.advance()
  assert.deepEqual(p.forks,{0:'battery',12:'wire'})
  r.start(0)
  for(const player of r.players){assert.deepEqual(player.forks,{});assert.equal(player.hive,undefined)}
})
test('trial retains its single temporary fork and cannot accumulate normal-room paths',()=>{
  const {r,p}=squad(undefined,true)
  pick(r,p,request(p,12,'wire'));assert.equal(p.choice,null)
  r.choose(p,p.options[0],1,null,false,'wire')
  assert.equal(p.hive,'wire');assert.deepEqual(p.forks,{})
  r.advance();r.forge(true)
  assert.equal(p.hive,undefined);assert.deepEqual(p.forks,{})
})
