import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {replayArmory,rollArmory} from '../src/quartermaster.js'
import {loadoutSheet} from '../src/loadout-sheet.js'

const code=i=>String(i).padStart(6,'0')
const rng=(a,b)=>({getRandomValues(out){
  assert.ok(out instanceof Uint32Array)
  assert.equal(out.length,2)
  out.set([a,b])
  return out
}})

test('challenge accepts six decimal digits only and callers cannot mutate replays',()=>{
  for(const raw of [null,undefined,{},123456,'',[],'0','12345','0000000',' 12345','12345 ','+00000','12345e','１２３４５６','000000\n']){
    assert.equal(replayArmory(raw),null)
  }
  const initial=replayArmory('000000')
  assert.deepEqual(initial,[0,1,14])
  initial[0]=17
  assert.deepEqual(replayArmory('000000'),[0,1,14])
  assert.deepEqual(rollArmory([12,13,15],rng(0,0)),{code:'000000',ids:[0,1,14]})
})

test('challenge v1 pool covers every weapon and three different elements and styles per hand',()=>{
  const styles=[[0,8,11],[2,3,14],[1,9,15],[5,10,13],[4,6,7],[12,16,17]]
  const hands=new Set(),covered=new Set()
  for(let i=0;i<696;i++){
    const ids=replayArmory(code(i))
    assert.equal(new Set(ids.map(id=>guns[id].element)).size,3)
    assert.equal(new Set(ids.map(id=>styles.findIndex(row=>row.includes(id)))).size,3)
    assert.ok(ids.some(id=>id>=12))
    hands.add(ids.join(','))
    ids.forEach(id=>covered.add(id))
  }
  assert.equal(hands.size,696)
  assert.equal(covered.size,18)
  assert.deepEqual(replayArmory(code(696)),replayArmory('000000'))
})

test('every possible previous trio can be replaced completely and replayed by a friend',()=>{
  let count=0
  for(let a=0;a<18;a++)for(let b=a+1;b<18;b++)for(let c=b+1;c<18;c++){
    const previous=[a,b,c]
    const draw=rollArmory(previous,rng(count++*65537,0xffffffff))
    assert.match(draw.code,/^\d{6}$/)
    assert.deepEqual(replayArmory(draw.code),draw.ids)
    assert.ok(draw.ids.every(id=>!previous.includes(id)))
  }
  assert.equal(count,816)
})

test('bow DPS includes full draw time and beacon DPS uses the deployed turret cadence',()=>{
  const player={hero:0,rank:0,loadout:[14,13,17]}
  const bow=guns[14],turret=guns[13]
  assert.equal(loadoutSheet(player,0).dps,bow.dmg*bow.primaryParams.maxMult/(bow.period+bow.primaryParams.chargeTime))
  assert.equal(loadoutSheet(player,1).dps,turret.dmg/.5)
})
