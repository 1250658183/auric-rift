import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'

function room(trial=true){
  const r=new Run('TEST',false,13)
  if(trial)r.hiveTrial=true
  const p=r.join('先锋',2,[4,8,11])
  r.start(0)
  return {r,p}
}
function select(r,p,hive){
  r.choose(p,p.options[0]??-1,1,undefined,false,hive)
}

test('trial is opt-in, keeps loadouts slot-local and gates late arrivals',()=>{
  for(const mode of [false,true]){
    const {r,p}=room(mode)
    assert.equal(p.gun,mode?0:p.hero)
    const later=r.join('游侠',1,[6,4,10])
    assert.deepEqual(p.loadout,mode?[12,1,2]:[4,8,11])
    assert.deepEqual(later.loadout,mode?[12,1,2]:[6,4,10])
    assert.equal(JSON.parse(JSON.stringify(r.snapshot())).hiveTrial,mode||undefined)
    r.group=2;r.forge(false)
    select(r,p,'wire');select(r,later,'drill')
    assert.deepEqual(r.snapshot().players.map(q=>q.hive),mode?['wire','drill']:[undefined,undefined])
    select(r,p,'drill')
    assert.equal(p.hive,mode?'wire':undefined)
    r.advance()
    assert.equal(later.hive,mode?'drill':undefined)
    r.forge(true)
    for(const q of r.players){select(r,q,'wire');assert.equal(q.hive,undefined)}
  }
})
test('untrusted hive requests never create a new mode or bypass draft acceptance',()=>{
  const {r,p}=room()
  r.group=2;r.forge(false)
  r.choose(p,888,1,undefined,false,'wire')
  assert.equal(p.choice,null);assert.equal(p.hive,undefined)
  for(const invalid of ['swarm','wire ',['wire'],{},true,42,null,undefined]){
    r.forge(false);select(r,p,invalid);assert.equal(p.hive,undefined)
  }
  r.act=1;r.group=2;r.forge(false);select(r,p,'drill')
  assert.equal(p.hive,undefined)
  r.act=0;r.forge(false);r.choose(p,-2,1,null,true,'drill')
  assert.equal(p.hive,'drill')
  r.start(0);assert.equal(p.hive,undefined)
  assert.deepEqual(p.loadout,[12,1,2])
})
