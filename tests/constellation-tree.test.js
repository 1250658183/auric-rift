import test from 'node:test'
import assert from 'node:assert/strict'
import {treePaths,encodeTree,treeBudget,sanitizeTree,treeLevels} from '../shared/constellation-tree.js'
import {Run} from '../server/run.js'
import {gearItem,gearCap,gearDamage} from '../shared/loot.js'
import {tradeIds} from '../server/confluence.js'
import {pieceCount,constellations} from '../shared/buildcraft.js'
import {shieldMax} from '../shared/rules.js'

test('tree encoding covers four complete paths and rejects malformed or overspent input',()=>{
  assert.equal(treePaths.flatMap(p=>p.nodes).length,16)
  for(let code=0;code<625;code++){
    const ranks=[code%5,Math.floor(code/5)%5,Math.floor(code/25)%5,Math.floor(code/125)%5]
    const used=ranks.reduce((a,b)=>a+b,0)
    assert.equal(encodeTree(ranks),used<=7?code:0)
    assert.deepEqual(treeLevels(code),used<=7?ranks:[0,0,0,0])
    assert.equal(sanitizeTree(code,99),used<=7?code:0)
    for(let n=2;n<=7;n++)assert.equal(sanitizeTree(code,n),used<=n?code:0)
  }
  for(const value of [-1,625,23.5,Infinity,NaN,'4',[4],{},true,null,2**48])assert.equal(sanitizeTree(value),0)
  for(const v of [[4,4,0,0],[1,-1,1,1],[1,,1,1],['1',0,0,0],[5,0,0,0],[],null])assert.equal(encodeTree(v),0)
})

test('local progression starts at two and earns five more points across fifteen completed runs',()=>{
  assert.deepEqual([0,1,2,3,5,6,9,10,14,15,90,'15',null,-1].map(treeBudget),
    [2,3,3,4,4,5,5,6,6,7,7,2,2,2])
})

function start(code,hero=0){
  const room=new Run('TREE',false,177)
  const p=room.join('tester',hero,[11,9,3],1,code)
  room.start()
  return {room,p}
}
test('each successive point changes actual starting state. No path grants a transferable book',()=>{
  for(let path=0;path<4;path++){
    let previous
    for(let tier=0;tier<=4;tier++){
      const {p}=start(tier*5**path,2)
      const state=[p.coins,p.ult,p.rerolls,p.mods,p.gear]
      if(tier)assert.notDeepEqual(state,previous)
      if(tier===4)assert.ok(pieceCount(p,constellations[treePaths[path].key])>=2)
      assert.deepEqual(tradeIds(p),[])
      assert.equal(p.tuning,1)
      assert.equal(p.sh,shieldMax(p))
      assert.equal(p.ammo[p.gun],gearCap(p))
      assert.deepEqual(p.gear.slice(1),[null,18].map(gun=>({gun,level:gun===18?p.gear[0].level:0,rarity:0,affix:0})))
      previous=state
    }
  }
})
test('equipment paths combine on the held slot only and do not reapply after changing regions',()=>{
  const {p,room}=start(encodeTree([0,0,3,4]),1)
  assert.deepEqual(gearItem(p),{gun:9,level:1,rarity:2,affix:5})
  assert.equal(p.rerolls,3)
  assert.ok(gearDamage(p)>gearDamage(start(0,1).p))
  p.rerolls=0;p.coins=1;p.gear[p.gun].level=2
  room.act=1;room.begin()
  assert.equal(p.rerolls,0);assert.equal(p.coins,1);assert.equal(gearItem(p).level,2)
  room.start()
  assert.equal(p.rerolls,3);assert.equal(gearItem(p).level,1)
})
test('late arrivals cannot mint a fresh starting wallet, reroll, gear or ultimate',()=>{
  const {room,p}=start(encodeTree([1,1,1,4]))
  assert.equal(p.ult,.25);assert.equal(p.coins,6);assert.equal(p.rerolls,3)
  const q=room.join('late',1,[11,9,3],0,encodeTree([1,1,1,4]))
  assert.equal(q.ult,0);assert.equal(q.coins,0);assert.equal(q.rerolls,2)
  assert.equal(gearItem(q).rarity,0)
  const {p:bad}=start(624)
  assert.equal(bad.startingTree,0);assert.equal(bad.coins,0);assert.equal(bad.rerolls,2)
})
