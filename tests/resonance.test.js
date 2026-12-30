import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {resonancePair,activeResonance,resonanceOptions} from '../src/resonance.js'
import {canResonate,gearCap,smithPrice,lootTuning} from '../shared/loot.js'
import {DT,EYE,SWAP,boons,cycle,guns,point} from '../shared/rules.js'
import {build} from '../shared/buildcraft.js'
import {target} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {Run} from '../server/run.js'
import {fireWeapon} from '../server/arsenal.js'
import {initKit,smith,beginLootZone,marketAction,lootState} from '../server/loot.js'
import {maps} from '../shared/maps.js'

function kit(ids=[0,1,2],tiers=[2,2,2]){
  const p=initKit({id:1,hero:0,online:true,hp:100,sh:0,mods:boons.map(()=>0),refire:0,swap:0,reload:0},ids)
  p.gear.forEach((item,i)=>item.rarity=tiers[i])
  p.coins=90
  return p
}

test('all ordered weapon pairs use the shared tier and element gates without mutating inventory',()=>{
  for(const a of guns)for(const b of guns)if(a!==b){
    const c=guns.find(g=>g!==a&&g!==b)
    for(const tiers of [[2,3,0],[1,2,0],[3,0,1]]){
      const p=kit([a.id,b.id,c.id],tiers)
      const before=JSON.stringify(p)
      const plan=resonancePair(p,0,1)
      for(const kind of ['element','reload']){
        const lesson=plan[kind]
        assert.equal(lesson.eligible,canResonate(p,kind,0,1))
        assert.equal(lesson.trigger,kind==='element'?'开火':'切枪')
        assert.equal(lesson.price,smithPrice(p,kind))
        assert.ok(lesson.benefit.length<=4&&lesson.detail.length<=64)
        assert.doesNotMatch(lesson.detail+lesson.benefit,/NaN|undefined/)
      }
      assert.equal(JSON.stringify(p),before)
    }
  }
})

test('automatic pairing skips ineligible slots, prefers a live pair and never duplicates a combination',()=>{
  const p=kit([0,4,1],[0,1,3])
  assert.deepEqual(resonanceOptions(p,0),{rare:[2],pairs:[]})
  p.gear[1].rarity=2
  assert.deepEqual(resonanceOptions(p,0).pairs,[[1,2]])
  p.gear[0].rarity=2;p.coins=0
  const same=resonancePair(p,0,1)
  assert.ok(!same.element.eligible&&same.reload.eligible)
  assert.deepEqual(resonanceOptions(p,0).pairs,[[0,2],[0,1],[1,2]])
  assert.deepEqual(resonanceOptions(p,1).pairs,[[1,2],[0,1],[0,2]])
  p.resonance={mode:'reload',slots:[1,0]}
  assert.deepEqual(resonanceOptions(p,2).pairs,[[0,1],[0,2],[1,2]])
  p.gear[2].rarity=0
  assert.deepEqual(resonanceOptions(p,2).pairs,[[0,1]])
  assert.ok(!resonancePair(p,0,0).reload.eligible)
  assert.ok(!resonancePair(p,0,-1).reload.eligible)
  assert.deepEqual(resonanceOptions({},0).pairs,[])
  assert.equal(activeResonance(null,0),null)
})

test('a paid link follows a swap, can be replaced once paid, and breaks on losing the required tier',()=>{
  const p=kit(),q=kit()
  q.id=2
  const room={phase:'forge',act:0,zone:0,map:maps[0],players:[p,q],time:1}
  Object.assign(p,room.map.points[0])
  beginLootZone(room,p);beginLootZone(room,q)
  const fee=smithPrice(p,'element')
  assert.equal(fee,18)
  assert.equal(smith(room,p,'element',2,0),true)
  assert.equal(smith(room,p,'element',0,2),false)
  assert.equal(activeResonance(lootState(p),2).other,0)
  assert.equal(activeResonance(p,1),null)
  assert.equal(marketAction(room,p,{action:'swap',slot:0,other:1}),true)
  assert.deepEqual(resonanceOptions(p,0).pairs[0],[1,2])
  assert.equal(smith(room,p,'reload',1,0),true)
  assert.equal(p.coins,90-2*fee)
  assert.equal(activeResonance(p,2),null)
  assert.equal(activeResonance(p,1).kind,'reload')
  assert.equal(marketAction(room,p,{action:'donate',slot:0}),true)
  assert.equal(activeResonance(p,1),null)
  assert.equal(p.coins,90-2*fee)
})

test('supply lessons match a real empty swap with affixes, boons and the reverse direction',()=>{
  const p=kit()
  p.gear[0].affix=3
  p.mods[2]=1;p.mods[build.recovery]=1
  assert.ok(smith({phase:'forge'},p,'reload',0,1))
  for(const slot of [0,1]){
    const lesson=activeResonance(p,slot)
    assert.equal(lesson.other,1-slot)
    assert.ok(lesson.summary.includes(guns[1-slot].name+'　切枪自动装弹'))
    p.ammo[slot]=0
    assert.ok(cycle(p,{gun:1-slot})&SWAP)
    const seconds=p.backgroundReload[slot]
    assert.ok(seconds>0&&lesson.detail.includes(guns[slot].name+' '+Number(seconds.toFixed(2))+' 秒'))
    for(let i=0;i<=Math.ceil(seconds/DT);i++)cycle(p,{})
    assert.equal(p.ammo[slot],gearCap(p,slot))
  }
})

for(const [ids,reaction,label] of [[[0,1,2],'overload','过载'],[[0,2,1],'shatter','碎裂'],[[2,1,0],'flashover','闪燃']]){
  test(label+' lesson matches actual direct shots, without a swap, before and after the borrow cooldown',()=>{
    const r=new Run('RESONANCE',false,310),p=r.join('test',0,ids)
    r.start();weaponBench(r)
    Object.defineProperty(r,'map',{value:{w:64,d:160,heart:10,blocks:[],pads:[]}})
    Object.assign(r,{enemies:[],events:[],group:2,time:1,t:60,phase:'forge'})
    Object.assign(p,{x:0,y:0,z:0,yaw:0,gun:0,rank:0,coins:66,swap:0,reload:0,runes:0,prime:false})
    p.gear.forEach(item=>item.rarity=2)
    r.hitRand=()=>1;r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
    const e=Object.assign(r.spawn('guard',false,{x:0,z:-10}),{hp:5000,max:5000,sh:0,ar:0})
    p.pitch=Math.atan2(point(e,torsoHeight(e)).y-EYE,10)
    assert.ok(smith(r,p,'element',0,1))
    assert.equal(activeResonance(p,2),null)
    const {detail,summary}=activeResonance(p,0)
    assert.ok(summary.includes('开火'+label)&&summary.includes(guns[ids[1]].name))
    assert.ok(summary.length<=17)
    assert.ok(detail.includes('1.2 秒')&&detail.includes(lootTuning.elementDamage*100+'%'))
    r.phase='play'
    for(const time of [1,1.94,2.2]){
      r.time=time;r.t=Math.round(time/DT);p.refire=0
      cycle(p,{fire:true},DT,(gun,alt,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},gun,alt,commit))
    }
    assert.deepEqual(r.events.filter(e=>e.type==='hit').map(e=>e.reaction),[reaction,undefined,reaction])
  })
}
