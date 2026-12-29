import test from 'node:test'
import assert from 'node:assert/strict'
import {resonancePair,activeResonance,resonanceGuide,resonancePolicy,resonanceCue} from '../src/resonance.js'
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
        assert.equal(!lesson.reason,lesson.eligible)
        assert.equal(lesson.price,smithPrice(p,kind))
        assert.ok(lesson.reason.length<=24&&lesson.tip.length<=40&&lesson.benefit.length<=24)
        assert.doesNotMatch(lesson.tip+lesson.benefit,/NaN|undefined/)
      }
      assert.equal(JSON.stringify(p),before)
    }
  }
})

test('explain the unusable weapon, offer another valid slot, and separate slot choice from price',()=>{
  const p=kit([0,4,1],[0,1,3])
  assert.match(resonancePair(p,0,1).element.reason,/风隼为普通.*精良.*稀有或传说/)
  assert.match(resonanceGuide(p,0).tip,/保留熔脉/)
  p.gear[1].rarity=2
  assert.match(resonanceGuide(p,0).tip,/2 号.*3 号熔脉/)
  p.gear[0].rarity=2;p.coins=0
  const same=resonancePair(p,0,1)
  assert.match(same.element.reason,/同为电弧.*供弹/)
  assert.ok(same.reload.eligible)
  assert.equal(resonanceGuide(p,0).other,2)
  assert.ok(resonancePair(p,0,2).element.recommended)
  p.gear[2].rarity=0
  assert.equal(resonanceGuide(p,0).kind,'reload')
  assert.ok(resonancePair(p,0,1).reload.recommended)
  assert.match(resonancePair(p,0,0).reload.reason,/另一槽/)
  assert.match(resonancePair(p,0,-1).reload.reason,/先选/)
  assert.match(resonanceGuide({},0).tip,/同步/)
  assert.equal(activeResonance(null,0),null)
})

test('a paid link follows a swap, can be replaced once paid, and breaks on losing the required tier',()=>{
  const p=kit(),q=kit()
  q.id=2
  const room={phase:'forge',act:0,zone:0,map:maps[0],players:[p,q],time:1}
  Object.assign(p,room.map.points[0])
  beginLootZone(room,p);beginLootZone(room,q)
  const fee=smithPrice(p,'element')
  assert.ok(resonancePolicy.includes(String(fee)))
  assert.equal(smith(room,p,'element',2,0),true)
  assert.equal(smith(room,p,'element',0,2),false)
  assert.equal(activeResonance(lootState(p),2).other,0)
  assert.equal(activeResonance(p,1),null)
  assert.equal(marketAction(room,p,{action:'swap',slot:0,other:1}),true)
  assert.equal(resonanceGuide(p,1).other,2)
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
    assert.ok(lesson.tip.includes(guns[slot].name+'缺弹时直接切到'+guns[1-slot].name))
    p.ammo[slot]=0
    assert.ok(cycle(p,{gun:1-slot})&SWAP)
    const seconds=p.backgroundReload[slot]
    assert.ok(resonanceCue(p).includes(guns[slot].name+'装填中'))
    assert.ok(seconds>0&&lesson.benefit.includes(String(Number(seconds.toFixed(2)))))
    for(let i=0;i<=Math.ceil(seconds/DT);i++)cycle(p,{})
    assert.equal(p.ammo[slot],gearCap(p,slot))
    assert.ok(resonanceCue(p).includes('切到'+guns[slot].name))
  }
})

for(const [ids,reaction,label] of [[[0,1,2],'overload','过载'],[[0,2,1],'shatter','碎裂'],[[2,1,0],'flashover','闪燃']]){
  test(label+' lesson matches actual direct shots, without a swap, before and after the borrow cooldown',()=>{
    const r=new Run('RESONANCE',false,310),p=r.join('test',0,ids)
    r.start()
    Object.defineProperty(r,'map',{value:{w:64,d:160,heart:10,blocks:[],pads:[]}})
    Object.assign(r,{enemies:[],events:[],group:2,time:1,t:60,phase:'forge'})
    Object.assign(p,{x:0,y:0,z:0,yaw:0,gun:0,rank:0,coins:66,swap:0,reload:0,runes:0,prime:false})
    p.gear.forEach(item=>item.rarity=2)
    r.hitRand=()=>1;r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
    const e=Object.assign(r.spawn('guard',false,{x:0,z:-10}),{hp:5000,max:5000,sh:0,ar:0})
    p.pitch=Math.atan2(point(e,torsoHeight(e)).y-EYE,10)
    assert.ok(smith(r,p,'element',0,1))
    assert.ok(resonanceCue(p).includes('借'+guns[ids[1]].name+'印记'))
    assert.equal(resonanceCue({...p,gun:2}),'')
    const {tip,benefit}=activeResonance(p,0)
    assert.match(tip,/无需切枪.*1\.2 秒/)
    assert.ok(benefit.includes(label)&&benefit.includes(lootTuning.elementDamage*100+'%'))
    r.phase='play'
    for(const time of [1,1.94,2.2]){
      r.time=time;r.t=Math.round(time/DT);p.refire=0
      cycle(p,{fire:true},DT,(gun,alt,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},gun,alt,commit))
    }
    assert.deepEqual(r.events.filter(e=>e.type==='hit').map(e=>e.reaction),[reaction,undefined,reaction])
  })
}
