import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {grantCoins} from '../server/loot.js'
import {boons} from '../shared/rules.js'
import {activeAwakening,awakeningRank,build,draftCost} from '../shared/buildcraft.js'

const pairs=[[build.rail,build.relay],[build.bulwark,build.challenge],[build.execute,build.veil]]
const routes=p=>p.options.filter(i=>boons[i].kind==='awakening')
function firstCamp(heroes,{trial=false}={}){
  const r=new Run('OPEN',heroes.length===1,413)
  r.hiveTrial=trial
  for(const hero of heroes)r.join('行者',hero)
  r.start()
  r.group=2;r.site=1;r.forge(false)
  return r
}
function opening(p){
  assert.deepEqual(p.options.map(i=>boons[i].kind),['boon','awakening','awakening'])
  assert.deepEqual(new Set(routes(p)),new Set(pairs[p.hero]))
}
function regular(p){
  assert.equal(boons[p.options[0]].kind,'boon')
  assert.equal(new Set(p.options).size,3)
  assert.equal(routes(p).length,1)
  assert.ok(pairs[p.hero].includes(routes(p)[0]))
  assert.ok(['boon','relic'].includes(boons[p.options[2]].kind))
}

test('each seat sees its own two routes, including a late arrival after a teammate has chosen',()=>{
  const r=firstCamp([0,1,2]),[a,b,c]=r.players
  r.snapshot().players.forEach(opening)
  const hands=[b,c].map(p=>p.options.slice())
  r.choose(a,b.options[2])
  assert.equal(a.choice,null)
  r.choose(a,a.options[2])
  const late=r.join('增援',a.hero)
  assert.equal(activeAwakening(late),undefined)
  opening(late)
  assert.deepEqual([b.options,c.options],hands)
  assert.equal(r.reroll(b),true)
  regular(b);opening(c);opening(late)
})

test('both free redraws and a paid redraw return to one awakening and two general cards',()=>{
  for(const hero of [0,1,2]){
    const r=firstCamp([hero]),[p]=r.players
    opening(p)
    grantCoins(p,draftCost)
    for(const paid of [false,false,true]){
      const rev=p.offerRev
      assert.equal(r.reroll(p,paid),true)
      regular(p)
      assert.equal(p.offerRev,rev+1)
      assert.equal(p.coins,paid?0:draftCost)
    }
    assert.equal(p.rerolls,0)
    assert.equal(activeAwakening(p),undefined)
  }
})

test('either opening route upgrades across camps, excludes its rival and disappears at rank three',()=>{
  for(const [hero,pair] of pairs.entries())for(const pick of pair){
    const r=firstCamp([hero]),[p]=r.players,other=pair.find(i=>i!==pick)
    opening(p)
    for(const rank of [1,2,3]){
      if(rank>1){
        assert.deepEqual(routes(p),[pick])
        assert.equal(r.reroll(p),true)
        assert.deepEqual(routes(p),[pick])
        r.choose(p,other)
        assert.equal(p.choice,null)
      }
      r.choose(p,pick)
      assert.equal(activeAwakening(p),pick)
      assert.equal(awakeningRank(p),rank)
      assert.equal(p.mods[other],0)
      r.step(new Map())
      assert.equal(r.phase,'play')
      // Skip combat, alternating guardian and mid-zone rewards. Keep actual
      // choices, rank advancement and act transitions under Run's control.
      const boss=rank!==2
      r.group=boss?5:2;r.site=boss?4:1;r.forge(boss)
    }
    assert.equal(r.act,1)
    assert.deepEqual(routes(p),[])
    for(const n of pair)r.choose(p,n)
    assert.equal(p.choice,null)
    assert.equal(p.mods[pick],3)
    assert.equal(p.mods[other],0)
    r.start();r.group=2;r.forge(false)
    assert.equal(awakeningRank(p),0)
    opening(p)
  }
})

test('deferring an awakening does not repeat the comparison at another camp or in a trial',()=>{
  for(const hero of [0,1,2]){
    const trial=firstCamp([hero],{trial:true})
    regular(trial.players[0])
    const r=firstCamp([hero]),[p]=r.players
    r.choose(p,p.options[0]);r.step(new Map())
    assert.equal(activeAwakening(p),undefined)
    r.group=4;r.forge(false);regular(p)
    r.choose(p,p.options[0]);r.step(new Map())
    r.group=5;r.forge(true);regular(p)
    r.choose(p,p.options[0]);r.step(new Map())
    assert.equal(r.act,1)
    r.group=2;r.forge(false);regular(p)
  }
})
