import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {claimOffer,giveOffers,lootState,marketAction,smith} from '../server/loot.js'
import {canResonate,gearCap,smithPrice} from '../shared/loot.js'
import {SIDEARM,cycleSlot,pickupSlot,stockMax,guns} from '../shared/weapons.js'
import {seedSecond} from './weapon-bench.js'
import {pairCue} from '../src/resonance-cue.js'

function game(id=0){
  const r=new Run('KIT',false,910)
  const p=r.join('A',0,[id,...guns.map(g=>g.id).filter(i=>i!==id).slice(0,2)])
  const q=r.join('B',2,[0,1,14])
  r.start()
  const step=(cmd={},n=1)=>{while(n--)r.weaponStep(p,cmd)}
  return {r,p,q,step}
}

test('one hero starter, an empty slot and a fixed sidearm survive snapshots and restart',()=>{
  const {r,p,q,step}=game(17)
  assert.deepEqual(p.loadout,[17,null,SIDEARM])
  assert.deepEqual(q.loadout,[14,null,SIDEARM])
  assert.deepEqual(p.stock,[144,0,-1])
  assert.deepEqual(p.ammo,[36,0,12])
  assert.deepEqual(lootState(p).loadout,p.loadout)
  assert.deepEqual(r.snapshot().players[0].stock,p.stock)
  step({gun:1},30);assert.equal(p.gun,0)
  assert.equal(cycleSlot(p,0),2)
  step({gun:2},30);assert.equal(p.gun,2)
  const [first,next]=giveOffers(r,p,'encounter',p)
  assert.equal(first.gun,17)
  assert.ok(guns[next.gun]&&next.gun!==17)
  assert.equal(pickupSlot(p,next.gun),1)
  assert.equal(claimOffer(r,p,next.id,2),false)
  assert.ok(claimOffer(r,p,next.id,1))
  assert.equal(p.offers.some(o=>o.gun===null),false)
  assert.equal(p.stock[1],guns[next.gun].mag*4)
  assert.equal(pickupSlot(p,next.gun),1)
  assert.equal(pickupSlot(p,17),0)
  for(const i of [0,1,2])for(const dir of [1,2])assert.equal(cycleSlot(p,i,dir),i?0:1)
  p.stock[0]=0;r.start()
  assert.deepEqual(p.loadout,[17,null,SIDEARM]);assert.equal(p.stock[0],144)
})
test('empty reserves stop reload loops. Both pistol triggers work and reload indefinitely',()=>{
  const {p,r,step}=game()
  p.ammo[0]=2;p.stock[0]=1
  step({reload:true});step({},100)
  assert.deepEqual([p.ammo[0],p.stock[0],p.reload],[3,0,0])
  step({fire:true},90)
  assert.equal(p.shots,3)
  step({reload:true},200)
  assert.deepEqual([p.ammo[0],p.reload],[0,0])
  step({gun:2},30);step({alt:true})
  assert.equal(p.ammo[2],9);assert.equal(p.lastAlt,true)
  step({fire:true},600)
  assert.ok(p.shots>29)
  assert.ok(r.events.some(e=>e.type==='shot'&&e.weapon===SIDEARM))
  assert.deepEqual(p.stock,[0,0,-1])
})
test('scatter inserts only the last two shells and tether idle recharge cannot create ammo',()=>{
  for(const id of [1,11]){
    const {p,step}=game(id)
    p.ammo[0]=1;p.stock[0]=2
    if(id===1)step({reload:true})
    step({},200)
    assert.deepEqual([p.ammo[0],p.stock[0],p.reload],[3,0,0])
  }
})
test('same-element rares auto-load from real reserves. No empty-stock prompt or background refill',()=>{
  const {p,r,step}=game()
  p.gear[0].rarity=2
  seedSecond(r,p,guns.find(g=>g.id&&g.element===guns[0].element).id,3)
  assert.deepEqual(p.resonance,{mode:'reload',slots:[0,1]})
  p.ammo[0]=1;p.stock[0]=3
  step({gun:1});step({},130)
  assert.equal(p.ammo[0],4);assert.equal(p.stock[0],0)
  step({gun:0},30)
  assert.equal(pairCue({state:r.snapshot()},p),undefined)
  step({gun:2},120);assert.equal(p.ammo[0],4)
})
test('quality gates the pair, activation and mode changes are free, upgrades do not raise quality',()=>{
  for(const rarity of [1,2,3]){
    const {p,r}=game()
    Object.assign(p.gear[0],{level:5,rarity})
    seedSecond(r,p,1,2)
    r.forge(false)
    if(rarity===1){
      assert.equal(p.resonance,null)
      assert.equal(smith(r,p,'reload',0,1),false)
      continue
    }
    assert.deepEqual(p.resonance,{mode:'element',slots:[0,1]})
    p.coins=0
    assert.equal(smithPrice(p,'reload',0),0)
    assert.ok(smith(r,p,'reload',0,1))
    assert.equal(p.coins,0)
    assert.equal(smith(r,p,'reload',0,1),false)
    assert.ok(smith(r,p,'element',1,0))
    assert.equal(canResonate(p,'reload',0,2),false)
    const drop=giveOffers(r,p,'elite',p)[0]
    Object.assign(p.offers.find(o=>o.id===drop.id),{rarity:1,affix:0})
    assert.ok(claimOffer(r,p,drop.id,1));assert.equal(p.resonance,null)
  }
})
test('pistol and empty slot reject swap, smith, shelf upgrade and donation. Departure refills reserves',()=>{
  const {r,p}=game()
  r.forge(false);p.coins=300
  const {market}=lootState(p)
  for(const slot of [1,2]){
    for(const action of ['upgrade','recast'])assert.equal(smithPrice(p,action,slot),null)
    for(const action of ['swap','donate','recast'])assert.equal(marketAction(r,p,{action,slot,other:0}),false)
    assert.equal(marketAction(r,p,{action:'buy',id:market.items.find(i=>i.kind==='upgrade').id,slot}),false)
  }
  assert.equal(marketAction(r,p,{action:'buy',id:market.items.find(i=>i.kind==='gun').id,slot:2}),false)
  p.stock[0]=3;p.ammo[0]=5
  assert.ok(smith(r,p,'upgrade',0))
  assert.equal(p.gear[2].level,1)
  assert.deepEqual([p.stock[0],p.ammo[0]],[3,5])
  r.advance()
  assert.equal(p.stock[0],stockMax(p,0));assert.equal(p.ammo[0],gearCap(p,0))
})
test('drop, trade and seat transfer conserve magazines and reserves, including slot compaction',()=>{
  const {p,q,r}=game(12)
  seedSecond(r,p,1)
  p.ammo[0]=4;p.stock[0]=7
  assert.ok(marketAction(r,p,{action:'swap',slot:0,other:1}))
  assert.deepEqual([p.ammo[1],p.stock[1]],[4,7])
  assert.ok(marketAction(r,p,{action:'swap',slot:1,other:0}))
  assert.ok(marketAction(r,p,{action:'donate',slot:0}))
  assert.deepEqual(p.loadout,[1,null,SIDEARM])
  assert.deepEqual(p.stock,[28,0,-1])
  const gift=q.offers.find(o=>o.gun===12)
  Object.assign(q,gift.ground)
  assert.ok(claimOffer(r,q,gift.id,1))
  assert.deepEqual([q.ammo[1],q.stock[1]],[4,7])
  assert.equal(p.offers.some(o=>o.id===gift.id),false)
})
test('every third grunt and every elite drop a capped squad refill with proximity and height checks',()=>{
  const {r,p,q}=game()
  seedSecond(r,p,1)
  const kill=elite=>r.rewardKill(p,{...p,id:r.uid(),kind:'guard',elite})
  const packs=()=>r.drops.filter(d=>d.kind==='ammo'&&d.life>0)
  kill(false);kill(false);assert.equal(packs().length,0)
  kill(false);assert.equal(packs().length,1)
  r.collectDrops(p);assert.equal(packs().length,1)
  p.stock=[0,26,-1];q.stock[0]=0;q.online=false
  const pack=packs()[0],x=pack.x,y=pack.y
  pack.x+=10;r.collectDrops(p);assert.equal(p.stock[0],0)
  pack.x=x;pack.y+=4;r.collectDrops(p);assert.equal(p.stock[0],0)
  pack.y=y;r.collectDrops(p);r.collectDrops(p)
  assert.deepEqual(p.stock,[30,28,-1])
  assert.equal(q.stock[0],8)
  assert.equal(packs().length,0)
  kill(true);assert.equal(packs().length,1)
  for(let i=0;i<20;i++)kill(true)
  assert.ok(packs().length<=16)
})
