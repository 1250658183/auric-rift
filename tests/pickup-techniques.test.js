import test from 'node:test'
import assert from 'node:assert/strict'
import {guns,fanOffsets} from '../shared/weapons.js'
import {affixPool,affixes,rarities} from '../shared/loot.js'
import {hiveTuning} from '../shared/hive.js'
import {fieldTechniques,showTechniques} from '../src/field-techniques.js'

test('pickup rollout stays on the study trio in normal runs and covers the arsenal in trials',()=>{
  assert.equal(guns.length,18)
  for(const g of guns){
    const item={gun:g.id}
    const featured=['蜂巢','烽灯','弦月'].includes(g.name)
    for(const flag of [false,undefined,1])assert.equal(showTechniques(item,{hiveTrial:flag}),featured)
    assert.equal(showTechniques(item,{hiveTrial:true}),true)
  }
})

test('ordinary and all legal affixes preserve both moves and cost the candidate’s actual ammo',()=>{
  for(const g of guns){
    const base=fieldTechniques({gun:g.id,level:0,rarity:0,affix:0})
    for(const [rarity] of rarities.entries())for(const affix of affixPool(g.id,rarity)){
      const item={gun:g.id,level:1,rarity,affix}
      const {primary,secondary,cost,name}=fieldTechniques(item)
      assert.ok(primary&&secondary)
      assert.doesNotMatch(primary+secondary,/undefined|NaN|null/)
      assert.equal(primary,base.primary)
      assert.equal(secondary,base.secondary)
      assert.equal(name,g.alt.name)
      assert.equal(cost,Math.max(1,g.alt.ammo-(affixes[affix].altSave??0)))
    }
  }
})

test('time windows, limits and evolved hive prompts use the actual combat parameters',()=>{
  const moves=(gun,hive)=>fieldTechniques({gun,level:1,rarity:1,affix:3},hive)
  const p=i=>guns[i].primaryParams,a=i=>guns[i].alt
  assert.match(moves(12).primary,/寄针/)
  assert.ok(moves(12).primary.includes(p(12).duration+' 秒'))
  assert.ok(moves(12).primary.includes(p(12).maxStacks+' 针'))
  assert.match(moves(12).secondary,/召回.*准星.*可见敌人/)
  assert.ok(moves(12).secondary.includes(a(12).maxNeedles+' 针'))
  assert.ok(moves(13).primary.includes(p(13).hostCap+' 座'))
  assert.ok(moves(13).secondary.includes(p(13).duration+' 秒内引爆可见浮炮'))
  assert.ok(moves(13).secondary.includes(a(13).blastRadius+' 米'))
  assert.ok(moves(14).primary.includes(p(14).chargeTime+' 秒松弦'))
  assert.ok(moves(14).primary.includes(p(14).pierceCap+' 敌'))
  assert.ok(moves(14).secondary.includes('横射 '+fanOffsets.length+' 箭'))
  assert.ok(moves(15).secondary.includes(a(15).duration+' 秒'))
  assert.ok(moves(15).secondary.includes(a(15).pulseCap+' 枚'))
  assert.ok(moves(16).primary.includes(p(16).duration+' 秒'))
  assert.ok(moves(17).primary.includes(p(17).maxStacks+' 层'))
  for(const [hive,k] of Object.entries(hiveTuning)){
    const t=moves(12,hive)
    assert.equal(t.name,k.name)
    assert.ok(t.primary.includes(String(k.minHosts??k.minPins)))
    assert.ok(t.secondary.includes(k.duration+' 秒'))
    assert.deepEqual(moves(13,hive),moves(13))
  }
})
