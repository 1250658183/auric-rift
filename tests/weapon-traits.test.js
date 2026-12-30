import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {beginLootZone,claimOffer,giveOffers,grantCoins,lootState,marketAction,smith} from '../server/loot.js'
import {affixes,affixPool,gearDamage,gearCap,gearReload,gearAltAmmo,weaponTrait} from '../shared/loot.js'
import {rollAttributes} from '../shared/market.js'
import {guns} from '../shared/weapons.js'
import {target} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {cycle,ALT,RELOAD,EYE} from '../shared/rules.js'

function scene(act=0){
  const room=new Run('TRAITS',false,174)
  const p=room.join('first',0),q=room.join('second',0)
  room.start();weaponBench(room)
  if(act){
    room.zones=[0,2,1,3];room.act=act;room.begin()
  }
  room.site=1;room.forge(false)
  for(const seat of room.players){
    const {x,y,z}=seat.stations[0]
    Object.assign(seat,{x,y,z})
    grantCoins(seat,500)
  }
  return {room,p,q,act:(action,data={},owner=p)=>marketAction(room,owner,{action,...data})}
}
const shop=p=>lootState(p).market
const aim=(p,o)=>Object.assign(p,o.ground)
const stats=p=>[gearDamage(p),gearCap(p),gearReload(p),gearAltAmmo(p)]

test('every affix keeps its seeded interval and admits only effective fixed traits',()=>{
  for(const gun of guns)for(const rarity of [2,3]){
    const options=affixPool(gun.id,rarity)
    const ids=gun.alt.ammo>(rarity===2?2:1)?[1,2,3,4,5]:[1,2,3,5]
    for(const [i,affix] of options.entries())for(const [j,trait] of ids.entries()){
      const sample=(i+(j+.5)/ids.length)/options.length
      const result=rollAttributes(gun.id,rarity,sample,true)
      assert.deepEqual(result,{affix,trait})
      const item={gun:gun.id,level:1,rarity,...result},p={gun:0,loadout:[gun.id],gear:[item]}
      const text=weaponTrait(item),a=affixes[affix],base=rarity===3?1.51:1.36
      assert.ok(text.name&&text.info&&text.short&&Object.isFrozen(text))
      const extra=Math.ceil(gun.mag*(a.mag??0)),delta=Math.ceil(gun.mag*.15)
      assert.equal(gearCap(p),gun.mag+extra+(trait===2?delta:trait===5?-delta:0))
      assert.ok(Math.abs(gearDamage(p)-gun.dmg*base*(a.damage??1)*(trait===1?1.08:trait===5?1.11:1))<1e-8)
      assert.equal(gearReload(p),gun.reload*(a.reload??1)*(trait===1?1.10:trait===3?.86:1))
      const cost=Math.max(1,gun.alt.ammo-(a.altSave??0))
      assert.equal(gearAltAmmo(p),cost-Number(trait===4))
      assert.ok(gearAltAmmo(p)>0&&gearCap(p)>=gearAltAmmo(p))
    }
  }
})

test('old items, impossible traits and a stale model cannot activate a bonus or survive in new gear',()=>{
  const {p}=scene()
  for(const rarity of [0,1,2,3]){
    p.gear[0]={gun:0,level:2,rarity,affix:affixPool(0,rarity)[0]}
    const base=stats(p)
    for(const bad of [undefined,null,0,'2',-1,99,3.5,NaN,...(rarity<2?[1]:[])]){
      p.gear[0].trait=bad
      assert.equal(weaponTrait(p.gear[0]),undefined)
      assert.deepEqual(stats(p),base)
      assert.ok(!('trait' in lootState(p).gear[0]))
    }
  }
  assert.equal(weaponTrait({gun:1,rarity:3,trait:4}),undefined)
  p.gear[0]={gun:4,level:1,rarity:3,affix:6,trait:1}
  assert.equal(gearDamage(p),guns[0].dmg)
  assert.ok(!('trait' in lootState(p).gear[0]))
})

test('natural rare drops from act two, every legendary, and no ordinary shop or early contract bonus',()=>{
  for(let act=0;act<4;act++){
    const {room,p}=scene(act)
    room.lootRand=()=>.99
    const [rare,legend]=shop(p).items.filter(item=>item.kind==='gun')
    assert.ok(!('trait' in rare)&&weaponTrait(legend))
    const drops=giveOffers(room,p,'guardian',p)
    assert.equal(drops.length,2)
    for(const o of drops){
      assert.equal(o.rarity,[1,2,2,3][act])
      assert.equal(!!weaponTrait(o),act>0)
    }
    const [bounty]=giveOffers(room,p,'bounty',p)
    assert.ok(weaponTrait(bounty)&&bounty.rarity===3)
    assert.ok(smith(room,p,'risk'))
    const contract=p.offers.find(o=>!o.ground)
    assert.equal(!!weaponTrait(contract),act>0)
    assert.ok(claimOffer(room,p,contract.id,0))
    assert.equal(p.gear[0].trait,contract.trait)
    assert.ok(room.snapshot().players.every(q=>!('gear' in q||'trait' in q)))
  }
})

test('both recast decisions, refresh, slot change and seat resume preserve the server-quoted body',()=>{
  const {room,p,act}=scene()
  const product=shop(p).items.find(i=>i.rarity===3)
  const fixed=product.trait
  product.trait=99
  assert.ok(act('buy',{slot:0,id:product.id,trait:99}))
  assert.equal(p.gear[0].trait,fixed)
  const before={...p.gear[0]}
  assert.ok(act('recast',{slot:0}))
  const first=shop(p).recast
  assert.ok(act('keep',{id:first.id}))
  assert.deepEqual(p.gear[0],before)
  assert.ok(act('recast',{slot:0}))
  const second=shop(p).recast
  assert.ok(act('swap',{slot:0,other:1}))
  assert.ok(act('refresh',{rev:shop(p).rev}))
  const reconnect=lootState(p)
  p.online=false;beginLootZone(room,p);p.online=true
  assert.deepEqual(lootState(p),reconnect)
  assert.equal(shop(p).recast.slot,1)
  assert.equal(act('accept',{id:first.id}),false)
  assert.ok(act('accept',{id:second.id,trait:99}))
  assert.deepEqual(p.gear[1],{...before,affix:second.affix})
  assert.ok(smith(room,p,'upgrade',1))
  assert.equal(lootState(p).gear[1].trait,fixed)
  assert.equal(p.gear[1].level,before.level+1)
  assert.equal(p.ammo[1],gearCap(p,1))
})

test('sharing and re-donating preserve fixed traits and ammunition but apply mastery per recipient',()=>{
  const {room,p,q,act}=scene(1)
  room.lootRand=()=>.95
  const [o]=giveOffers(room,p,'elite',p)
  aim(p,o);aim(q,o)
  assert.ok(act('share',{id:o.id}))
  assert.ok(claimOffer(room,q,o.id,0))
  assert.equal(claimOffer(room,p,o.id,0),false)
  assert.ok(smith(room,q,'upgrade',0))
  q.ammo[0]=1
  assert.ok(act('donate',{slot:0},q))
  assert.ok(!('trait' in q.gear[0]))
  const gift=p.offers.find(g=>g.sharedBy===q.id)
  assert.equal(gift.trait,o.trait)
  aim(p,gift)
  assert.ok(claimOffer(room,p,gift.id,0))
  assert.equal(p.gear[0].trait,o.trait)
  assert.equal(p.ammo[0],1)
  assert.equal(lootState(p).mastery[o.gun],0)
  assert.equal(lootState(q).mastery[o.gun],o.level+1)
  assert.ok(q.offers.every(g=>g.id!==gift.id))
  assert.ok(act('recast',{slot:0}))
  const quote=shop(p).recast
  assert.ok(act('donate',{slot:0}))
  assert.equal(shop(p).recast,null)
  assert.equal(act('accept',{id:quote.id}),false)
  assert.ok(!('trait' in p.gear[0]))
  const back=q.offers.find(g=>g.sharedBy===p.id)
  aim(q,back)
  assert.ok(claimOffer(room,q,back.id,0))
  assert.equal(q.gear[0].trait,o.trait)
  assert.equal(q.ammo[0],1)
})

test('only the fixed trait changes on an otherwise identical pickup and old equipment remains recoverable',()=>{
  const {room,p}=scene(1)
  room.lootRand=()=>.95
  const [drop]=giveOffers(room,p,'encounter',p)
  const slot=p.loadout.indexOf(drop.gun)
  const {gun,level,rarity,affix}=drop
  p.gear[slot]={gun,level,rarity,affix,trait:drop.trait}
  aim(p,drop)
  assert.equal(claimOffer(room,p,drop.id,slot),false)
  p.gear[slot].trait=1
  assert.notEqual(drop.trait,1)
  assert.ok(claimOffer(room,p,drop.id,slot))
  assert.equal(p.gear[slot].trait,drop.trait)
  const old=p.offers.find(o=>o.dropped)
  assert.equal(old.trait,1)
  aim(p,old)
  assert.ok(claimOffer(room,p,old.id,slot))
  assert.equal(p.gear[slot].trait,1)
  room.start()
  assert.ok(p.gear.every(i=>!('trait' in i)))
})

test('private gear predicts real alternate-fire cost, including stacked ammo saving, and actual reload duration',()=>{
  for(const trait of [1,2,3,4,5]){
    const {room,p}=scene()
    room.phase='play'
    p.gear[0]={gun:0,level:2,rarity:2,affix:4,trait}
    p.ammo[0]=gearCap(p)
    const predicted=structuredClone({...p,gear:lootState(p).gear}),full=p.ammo[0]
    const cmd={alt:true,n:1,f:0,r:0,yaw:0,pitch:0}
    assert.ok(cycle(predicted,cmd)&ALT)
    room.control(p,cmd)
    assert.equal(p.ammo[0],full-(trait===4?1:2))
    assert.deepEqual(p.ammo,predicted.ammo)
    const reload={...cmd,alt:false,reload:true,n:2}
    assert.ok(cycle(predicted,reload)&RELOAD)
    room.control(p,reload)
    assert.equal(p.reload,predicted.reload)
    assert.equal(p.reload,gearReload(p)*.82)
  }
})

test('a higher recipient mastery raises a shared weapon level without replacing its original trait',()=>{
  const {room,p,q,act}=scene(1)
  for(let i=0;i<3;i++)assert.ok(smith(room,q,'upgrade',0))
  const draws=[0,0,.99,.18]
  room.lootRand=()=>draws.shift()??0
  const [drop]=giveOffers(room,p,'encounter',p)
  assert.equal(drop.gun,0)
  assert.equal(drop.level,1)
  assert.ok(weaponTrait(drop))
  aim(p,drop);aim(q,drop)
  assert.ok(act('share',{id:drop.id}))
  const view=q.offers.find(o=>o.id===drop.id)
  assert.equal(view.level,3)
  assert.equal(view.trait,drop.trait)
  assert.equal(p.offers.find(o=>o.id===drop.id).level,1)
  assert.ok(claimOffer(room,q,drop.id,0))
  assert.equal(q.gear[0].trait,drop.trait)
  assert.equal(q.gear[0].level,3)
  assert.equal(lootState(q).mastery[0],3)
  assert.equal(lootState(p).mastery[0],0)
})

test('server body hits honor the predicted damage of the fixed and refreshable attributes together',()=>{
  for(const trait of [undefined,1,5]){
    const {room,p}=scene()
    Object.defineProperty(room,'map',{value:{w:64,d:160,blocks:[],pads:[]}})
    Object.assign(room,{phase:'play',events:[],enemies:[],hitRand:()=>1})
    Object.assign(p,{x:0,y:0,z:0,yaw:0,gun:0,swap:0,reload:0})
    const e=Object.assign(room.spawn('guard',false,{x:0,z:-10}),{hp:5000,max:5000,sh:0,ar:0})
    room.targets=()=>[target(e)]
    p.pitch=Math.atan2(torsoHeight(e)-EYE,-e.z)
    p.gear[0]={gun:0,level:3,rarity:2,affix:1,trait}
    const expected=gearDamage({...p,gear:lootState(p).gear})
    room.control(p,{fire:true,n:1,f:0,r:0,yaw:0,pitch:p.pitch})
    const hit=room.events.find(h=>h.type==='hit'&&h.by===p.id)
    assert.equal(hit?.d,Math.round(expected*.97))
  }
})
