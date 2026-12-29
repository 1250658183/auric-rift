import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {branch,branches} from '../shared/forks.js'
import {hiveTuning} from '../shared/hive.js'
import {forkParams} from '../server/mid-forks.js'

test('every weapon explains both actions and each conversion fits the two compact prompt sizes',()=>{
  for(const g of guns){
    const paths=branches(g.id)
    assert.equal(paths.length,2)
    assert.notEqual(paths[0].short,paths[1].short)
    for(const b of paths){
      assert.ok(b.short.length>=6&&b.short.length<=10,b.name)
      assert.ok(b.tip.length>=26&&b.tip.length<=38,b.name)
    }
    for(const line of [g.info,g.alt.info,...paths.map(b=>b.tip)]){
      assert.match(line,/。$/,g.name)
      assert.doesNotMatch(line,/主火|副火|副攻|装填|腰射|换靶|打眼|首靶|回四点盾|；/,g.name)
    }
  }
})

test('displayed distances, durations and hit limits agree with the weapon catalogue',()=>{
  for(const [id,stat,unit] of [[0,'stagger','秒'],[1,'range','米'],[3,'markTime','秒'],[3,'markBonus','点'],
    [8,'backstep','米'],[10,'radius','米'],[12,'maxNeedles','针'],[12,'seekRange','米'],
    [13,'reach','米'],[14,'arrows','箭'],[15,'duration','秒'],[15,'pulseCap','枚'],[17,'radius','米']]){
    const {alt}=guns[id]
    assert.ok(alt.info.includes(alt[stat]+' '+unit),alt.name+' '+stat)
  }
  for(const [id,stat,unit] of [[4,'hopRadius','米'],[10,'armTime','秒'],[12,'duration','秒'],
    [13,'pulseCap','轮'],[14,'pierceCap','名'],[16,'duration','秒'],[17,'maxStacks','层']]){
    const g=guns[id]
    assert.ok(g.info.includes(g.primaryParams[stat]+' '+unit),g.name+' '+stat)
  }
})

test('fork tradeoffs describe the actual modified flight and trigger windows',()=>{
  for(const [id,key,stat] of [[5,'sink','pullRadius'],[5,'sink','radius'],[5,'impact','radius'],
    [9,'orbit','range'],[10,'ambush','triggerRadius'],[10,'ambush','radius']]){
    const g=guns[id],params=forkParams(g.primaryParams,g.primary,key)
    assert.ok(branch(id,key).tip.includes(params[stat]+' 米'),key+' '+stat)
  }
  for(const key of ['bank','shards']){
    const g=guns[7]
    assert.equal(forkParams(g.primaryParams,g.primary,key).bounceMult,1)
    assert.ok(branch(g.id,key).tip.includes(Math.round((g.primaryParams.bounceMult-1)*100)+'%'))
  }
  for(const [id,value] of Object.entries(hiveTuning)){
    assert.ok(branch(12,id).tip.includes(value.duration+' 秒'))
  }
  assert.match(branch(12,'drill').tip,/副射.*主射.*45%/)
})
