import test from 'node:test'
import assert from 'node:assert/strict'
import {guns,fanOffsets} from '../shared/weapons.js'
import {affixPool,affixes,rarities} from '../shared/loot.js'
import {hiveTuning} from '../shared/hive.js'
import {branches} from '../shared/forks.js'
import {fieldTechniques} from '../src/field-techniques.js'

test('each candidate resolves its own conversion independently of slot, rarity and affix',()=>{
  assert.equal(guns.length,18)
  for(const g of guns){
    const options=branches(g.id)
    assert.equal(options.length,2,g.name)
    const item={gun:g.id,rarity:0,level:0,affix:0}
    const plain=fieldTechniques(item)
    assert.deepEqual(fieldTechniques(item,undefined,'invalid'),plain)
    assert.equal(plain.fork,undefined)
    for(const option of options){
      const card=fieldTechniques(item,undefined,option.id)
      assert.equal(card.fork,option)
      assert.ok(card.fork.tip&&card.fork.short)
      assert.equal(card.cost,plain.cost)
      assert.notDeepEqual([card.primary,card.secondary],[plain.primary,plain.secondary],option.name)
      if(g.id===12)assert.deepEqual(card,fieldTechniques(item,option.id))
      for(const [rarity] of rarities.entries())for(const affix of affixPool(g.id,rarity)){
        const t=fieldTechniques({...item,rarity,affix},undefined,option.id)
        assert.equal(t.fork,option)
        assert.equal(t.cost,Math.max(1,g.alt.ammo-(affixes[affix].altSave??0)))
        assert.equal(t.primary,card.primary)
        assert.equal(t.secondary,card.secondary)
        assert.doesNotMatch(t.primary+t.secondary,/NaN|undefined|null/)
      }
    }
  }
})

test('branch trigger prompts do not promise the stock area, direction or target',()=>{
  const card=(gun,id)=>fieldTechniques({gun,level:1,rarity:1,affix:3},undefined,id)
  assert.doesNotMatch(card(3,'nova').primary,/贯穿/)
  assert.doesNotMatch(card(5,'impact').primary,/聚敌/)
  assert.match(card(6,'cascade').secondary,/冰棱/)
  assert.match(card(8,'triple').primary,/同一/)
  assert.match(card(10,'daisy').secondary,/连爆/)
  assert.match(card(13,'barrage').secondary,/火线/)
  assert.doesNotMatch(card(13,'barrage').secondary,/5 米/)
  assert.match(card(14,'crossbow').primary,/横/)
  assert.match(card(14,'shatter').secondary,/霜/)
  assert.match(card(16,'wildfire').secondary,/扩大/)
  assert.doesNotMatch(card(16,'wildfire').secondary,/传火/)
  assert.match(card(17,'undertow').secondary,/远程/)
  assert.doesNotMatch(card(17,'undertow').secondary,/周身/)
  assert.match(card(17,'drift').primary,/转火/)
  assert.equal(card(0,'wire').fork,undefined)
  assert.equal(card(12,'beacon').fork,undefined)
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
