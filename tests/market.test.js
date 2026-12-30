import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {marketAction,claimOffer,giveOffers,lootState,lootRevision,grantCoins,spendCoins,
  beginLootZone,smith,expireOffers} from '../server/loot.js'
import {salvagePrice} from '../shared/market.js'
import {affixPool,smithPrice,lootTuning} from '../shared/loot.js'
import {lifeMax,shieldMax,boons} from '../shared/rules.js'

function create(count=2,seed=722){
  const room=new Run('MARKET',count===1,seed)
  for(let i=0;i<count;i++)room.join('seat'+i,i%3)
  room.start();weaponBench(room)
  room.forge(false)
  const [p,q]=room.players
  for(const player of room.players)grantCoins(player,200)
  return {room,p,q,shop:()=>lootState(p).market,
    act:(action,data={},seat=p)=>marketAction(room,seat,{action,...data})}
}
function reject(room,p,fn){
  const old=structuredClone(p),inv=lootState(p),rev=lootRevision(p),events=structuredClone(room.events)
  assert.equal(fn(),false)
  assert.deepEqual(p,old)
  assert.deepEqual(lootState(p),inv)
  assert.equal(lootRevision(p),rev)
  assert.deepEqual(room.events,events)
}
const at=(p,o)=>Object.assign(p,o.ground)
const marker=room=>room.map.points[0]

test('six named products, two unique curses, two distinct off-kit weapons, reproducible rolls isolated from combat',()=>{
  const {room,p,q,shop,act}=create(),copy=create()
  const before=shop()
  assert.deepEqual(copy.shop(),before)
  assert.deepEqual(before.items.map(i=>i.kind),['heal','relic','relic','gun','gun','upgrade'])
  assert.notEqual(before.items[1].boon,before.items[2].boon)
  for(const item of before.items.slice(1,3)){
    assert.equal(boons[item.boon].kind,'relic')
    assert.ok(boons[item.boon].name)
  }
  const guns=before.items.slice(3,5)
  assert.deepEqual(guns.map(i=>i.rarity),[2,3]);assert.notEqual(guns[0].gun,guns[1].gun)
  for(const gun of guns){
    assert.ok(!p.loadout.includes(gun.gun))
    assert.ok(affixPool(gun.gun,gun.rarity).includes(gun.affix))
  }
  const foreign=lootState(q).market
  reject(room,p,()=>act('buy',{id:foreign.items[3].id,slot:0}))
  before.items[0].price=0
  assert.equal(shop().items[0].price,5,'editor cannot mutate the authoritative cost')
  assert.equal(act('refresh',{rev:before.rev}),true)
  assert.equal(p.coins,200-before.price)
  const after=shop()
  assert.ok(after.price>before.price)
  assert.ok(after.items.every(item=>!before.items.some(old=>old.id===item.id)))
  assert.notDeepEqual(after.items.map(i=>i.gun),before.items.map(i=>i.gun))
  assert.deepEqual(lootState(q).market,foreign)
  reject(room,p,()=>act('refresh',{rev:before.rev}))
  reject(room,p,()=>act('buy',{id:before.items[3].id,slot:0}))
  for(const key of ['rand','hitRand','lootRand','worldRand'])assert.equal(room[key](),copy.room[key]())
  const snap=room.snapshot()
  for(const peer of snap.players)assert.ok(!('market' in peer))
})

test('shop transactions are atomic, capped, confirmed, paid once and revalidated on each phase and zone',()=>{
  const {room,p,shop,act}=create()
  const [heal,curse,,,gun,coupon]=shop().items
  const buy=(item,extra={})=>act('buy',{id:item.id,...extra})
  reject(room,p,()=>buy(heal))
  p.hp=32;p.sh=0
  assert.equal(buy(heal,{hp:999,price:-50}),true)
  assert.equal(p.hp,77);assert.equal(p.sh,30)
  reject(room,p,()=>buy(heal))
  reject(room,p,()=>buy(curse))
  reject(room,p,()=>buy(curse,{confirm:1}))
  p.options=[curse.boon]
  const rev=p.offerRev
  assert.equal(buy(curse,{confirm:true}),true)
  assert.equal(p.mods[curse.boon],1);assert.ok(p.hp<=lifeMax(p)&&p.sh<=shieldMax(p))
  assert.ok(!p.options.includes(curse.boon));assert.ok(p.offerRev>rev)
  reject(room,p,()=>buy(curse,{confirm:true}))
  reject(room,p,()=>buy(gun,{slot:'0'}))
  const prior={...p.gear[0]},kit=p.kit
  assert.equal(buy(gun,{slot:0,gun:99,rarity:0,affix:999,price:1}),true)
  assert.equal(p.loadout[0],gun.gun);assert.equal(p.gear[0].affix,gun.affix)
  assert.equal(p.kit,kit+1);assert.equal(p.offers[0].gun,prior.gun)
  assert.equal(p.offers[0].dropped,true)
  const {x,z}=p.offers[0].ground
  assert.ok(Math.abs(Math.hypot(p.x-x,p.z-z)-1.15)<1e-6)
  assert.equal(salvagePrice(p.offers[0]),0)
  reject(room,p,()=>buy(gun,{slot:0}))
  assert.equal(buy(coupon,{slot:0}),true)
  assert.equal(p.gear[0].level,gun.level+1);assert.equal(lootState(p).mastery[gun.gun],gun.level+1)
  assert.equal(p.coins,200-heal.price-curse.price-gun.price-coupon.price)
  assert.ok(shop().items.filter(i=>i.sold).length===4)
  const unused=shop().items[3]
  room.phase='play';reject(room,p,()=>buy(unused,{slot:0}))
  room.phase='forge'
  for(const key of ['paused','wait']){
    room[key]=true;reject(room,p,()=>buy(unused,{slot:0}));room[key]=false
  }
  room.choose(p,p.options[0])
  assert.equal(p.campReady,true)
  assert.equal(buy(unused,{slot:0}),true)
  reject(room,p,()=>buy(unused,{slot:0}))
  const stale=shop().items[2]
  assert.equal(stale.sold,false)
  room.act++;reject(room,p,()=>buy(stale,{confirm:true}))
  beginLootZone(room,p);reject(room,p,()=>buy(stale,{confirm:true}))
})

test('recast quotes show an exact alternate, support keeping the old, survive refresh and follow swapped slot',()=>{
  const {room,p,shop,act}=create()
  assert.equal(act('buy',{id:shop().items[3].id,slot:0}),true)
  const old={...p.gear[0]},price=smithPrice(p,'recast',0),start=p.coins
  assert.equal(act('recast',{slot:0}),true)
  const first=shop().recast
  assert.notEqual(first.affix,old.affix)
  assert.equal(p.coins,start-price)
  assert.deepEqual(p.gear[0],old)
  reject(room,p,()=>act('recast',{slot:0}))
  reject(room,p,()=>act('accept',{id:first.id+1}))
  assert.equal(act('keep',{id:first.id}),true);assert.deepEqual(p.gear[0],old)
  reject(room,p,()=>act('accept',{id:first.id}))
  assert.equal(act('recast',{slot:0}),true)
  const quote=shop().recast
  assert.ok(affixPool(old.gun,old.rarity).includes(quote.affix))
  const reroll=shop()
  assert.equal(act('refresh',{rev:reroll.rev}),true)
  assert.deepEqual(shop().recast,quote)
  assert.equal(act('swap',{slot:0,other:1}),true);assert.equal(shop().recast.slot,1)
  assert.equal(act('accept',{id:quote.id,affix:99}),true)
  assert.equal(shop().recast,null)
  assert.deepEqual(p.gear[1],{...old,affix:quote.affix})
  assert.equal(p.coins,start-2*price-reroll.price)
  assert.equal(act('recast',{slot:1}),true)
  const stale=shop().recast
  assert.equal(act('buy',{id:shop().items[3].id,slot:1}),true)
  assert.equal(shop().recast,null)
  reject(room,p,()=>act('accept',{id:stale.id}))
})

test('a marked pickup has one winner, never erases private rewards and cannot also be salvaged',()=>{
  const {room,p,q,act}=create(4)
  room.phase='play'
  const [,gift]=giveOffers(room,p,'encounter',marker(room))
  const privateOffers=[...giveOffers(room,q,'encounter',marker(room)),...giveOffers(room,q,'guardian',marker(room))]
  at(p,gift);at(q,gift)
  assert.equal(act('share',{id:gift.id}),true)
  reject(room,p,()=>act('share',{id:gift.id}))
  for(const seat of room.players)assert.equal(seat.offers.find(o=>o.id===gift.id).sharedBy,p.id)
  assert.deepEqual(q.offers.slice(0,4),privateOffers)
  assert.equal(room.events.at(-1).type,'lootMark')
  assert.equal(claimOffer(room,q,gift.id,0),true)
  assert.equal(q.loadout[0],gift.gun)
  reject(room,p,()=>act('salvage',{id:gift.id}))
  for(const seat of room.players)assert.ok(seat.offers.every(o=>o.id!==gift.id))
  const [newGift]=giveOffers(room,p,'bounty',marker(room))
  assert.equal(newGift.rarity,3)
  assert.ok(affixPool(newGift.gun,3).includes(newGift.affix))
  assert.equal(act('share',{id:newGift.id}),true)
  q.x+=20
  reject(room,q,()=>act('salvage',{id:newGift.id},q))
  at(q,newGift)
  const coins=q.coins
  assert.equal(act('salvage',{id:newGift.id,coins:999},q),true)
  assert.equal(q.coins,coins+salvagePrice(newGift))
  assert.deepEqual(room.events.at(-1),{type:'salvage',by:q.id,pos:newGift.ground,coins:salvagePrice(newGift)})
  reject(room,p,()=>act('salvage',{id:newGift.id}))
  reject(room,q,()=>act('salvage',{id:newGift.id},q))
})

test('donated and re-equipped weapons carry exact ammunition and continuation cooldown through repeated handoffs',()=>{
  const {room,p,q,shop,act}=create()
  const weapon=shop().items[4]
  assert.equal(act('buy',{id:weapon.id,slot:0}),true)
  p.ammo[0]=1;p.ammoRescue[0]=2.9
  room.phase='play'
  assert.equal(act('donate',{slot:0}),true)
  assert.equal(p.ammo[0],0)
  reject(room,p,()=>act('donate',{slot:0}))
  const gift=q.offers.find(o=>o.sharedBy===p.id)
  at(q,gift);assert.equal(claimOffer(room,q,gift.id,0),true)
  assert.equal(q.ammo[0],1);assert.equal(q.ammoRescue[0],2.9)
  assert.equal(act('donate',{slot:0},q),true)
  const back=p.offers.find(o=>o.sharedBy===q.id)
  at(p,back);assert.equal(claimOffer(room,p,back.id,0),true)
  assert.equal(p.ammo[0],1)
  assert.equal(p.ammoRescue[0],2.9)
  assert.ok(p.offers.every(o=>salvagePrice(o)===0))
  reject(room,p,()=>act('salvage',{id:p.offers.at(-1).id}))
  assert.equal(p.coins,200-weapon.price)
})

test('slot reorder follows the equipped weapon, preserves timers, ammo and resonance',()=>{
  const {room,p,shop,act}=create()
  for(const slot of [0,1])assert.equal(act('buy',{id:shop().items[3+slot].id,slot}),true)
  assert.equal(smith(room,p,'reload',0,1),true)
  p.ammo=[1,0,0];p.backgroundReload=[1.3,2,0];p.backgroundSpan=[1.5,2,0];p.ammoRescue=[2.4,1,0]
  p.reload=1.3;p.gun=0
  room.phase='play'
  reject(room,p,()=>act('swap',{slot:1,other:1}))
  reject(room,p,()=>act('swap',{slot:0,other:3}))
  const weapon=p.gear[0],kit=p.kit
  assert.equal(act('swap',{slot:0,other:2}),true)
  assert.equal(p.gun,2);assert.deepEqual(p.gear[2],weapon)
  assert.deepEqual(p.resonance.slots,[1,2])
  assert.deepEqual(p.ammo,[0,0,1]);assert.equal(p.reload,1.3)
  assert.deepEqual(p.backgroundReload,[0,2,1.3])
  assert.deepEqual(p.backgroundSpan,[0,2,1.5])
  assert.deepEqual(p.ammoRescue,[0,1,2.4])
  assert.equal(p.kit,kit+1)
})

test('melt cannot exceed cap or replay, self-funded transactions reject invalid balances',()=>{
  const {room,p,shop,act}=create(1)
  for(const n of [0,-1,Infinity,1.1,'1',201])reject(room,p,()=>spendCoins(p,n))
  assert.equal(spendCoins(p,200),true)
  reject(room,p,()=>act('refresh',{rev:shop().rev}))
  reject(room,p,()=>act('buy',{id:shop().items[3].id,slot:0}))
  const [o]=giveOffers(room,p,'bounty',marker(room))
  assert.equal(p.coins,12)
  at(p,o)
  p.coins=lootTuning.coinCap
  reject(room,p,()=>act('salvage',{id:o.id}))
  reject(room,p,()=>act('share',{id:o.id}))
  p.coins--
  assert.equal(act('salvage',{id:o.id}),true)
  assert.equal(p.coins,lootTuning.coinCap);assert.equal(room.events.at(-1).coins,1)
  const [,drop]=giveOffers(room,p,'encounter',marker(room))
  room.time=drop.expires
  reject(room,p,()=>act('salvage',{id:drop.id}))
  assert.equal(expireOffers(room,p),2)
})

test('a full incoming shelf evicts only older shares; a paid contract and private drops remain intact',()=>{
  const {room,p,q,act}=create(4)
  assert.equal(smith(room,q,'risk'),true)
  const paid=q.offers[0]
  giveOffers(room,q,'encounter',marker(room))
  giveOffers(room,q,'guardian',marker(room))
  const privateIds=q.offers.map(o=>o.id)
  assert.equal(privateIds.length,4)
  assert.ok(privateIds.includes(paid.id))
  const incoming=[]
  for(let i=0;i<6;i++){
    const [gift]=giveOffers(room,p,'bounty',marker(room))
    at(p,gift)
    assert.equal(act('share',{id:gift.id}),true)
    incoming.push(gift.id)
    assert.deepEqual(q.offers.map(o=>o.id),[...privateIds,...incoming.slice(-2)])
  }
  const old=incoming[0]
  at(q,q.offers.at(-1))
  reject(room,q,()=>act('salvage',{id:old},q))
  reject(room,q,()=>act('salvage',{id:paid.id},q))
  reject(room,q,()=>act('share',{id:paid.id},q))
  assert.equal(q.offers.filter(o=>o.sharedBy===p.id).length,2)
  room.time=75
  assert.equal(expireOffers(room,q),5);assert.deepEqual(q.offers,[paid])
})

test('a seat cannot spend from a reserved, dead or foreign shop, and a new run rejects prior tickets',()=>{
  const {room,p,shop,act}=create(),foreign=create()
  const item=shop().items[3]
  const buy=()=>act('buy',{id:item.id,slot:0})
  const life=p.hp
  p.online=false;reject(room,p,buy);p.online=true
  p.hp=0;reject(room,p,buy);p.hp=life
  reject(room,p,()=>marketAction(foreign.room,p,{action:'buy',id:item.id,slot:0}))
  room.start()
  room.forge(false)
  grantCoins(p,200)
  assert.ok(!shop().items.some(i=>i.id===item.id))
  reject(room,p,buy)
  assert.equal(act('buy',{id:shop().items[3].id,slot:0}),true)
})

test('all six discovery weapons can be bought and recast in both shop tiers without repetition',()=>{
  const tiers=[new Set(),new Set()]
  for(let seed=0;seed<32;seed++){
    const {p,shop,act}=create(1,seed)
    grantCoins(p,999)
    const owned=new Set()
    for(let i=0;i<6;i++){
      if(i)assert.equal(act('refresh',{rev:shop().rev}),true)
      const offer=shop().items.find(o=>o.kind==='gun'&&o.gun>=12)
      assert.equal(offer.rarity,2+i%2)
      assert.equal(owned.has(offer.gun),false)
      owned.add(offer.gun);tiers[i%2].add(offer.gun)
      assert.equal(act('buy',{id:offer.id,slot:0}),true)
      assert.equal(p.loadout[0],offer.gun)
      assert.equal(act('recast',{slot:0}),true)
      const next=shop().recast
      assert.notEqual(next.affix,offer.affix)
      assert.ok(affixPool(offer.gun,offer.rarity).includes(next.affix))
      assert.equal(act('accept',{id:next.id}),true)
      assert.equal(p.gear[0].affix,next.affix)
    }
  }
  for(const eligible of tiers)assert.deepEqual([...eligible].sort(),[12,13,14,15,16,17])
})

test('a shelf can fund an elemental pair and a blood contract excludes already displayed models',()=>{
  const {room,p,shop,act}=create(1)
  const [a,b]=shop().items.filter(i=>i.kind==='gun')
  const ground=giveOffers(room,p,'encounter',marker(room))
  assert.ok(smith(room,p,'risk'))
  const contract=p.offers.at(-1)
  assert.equal([a,b,...ground].some(item=>item.gun===contract.gun),false)
  assert.ok(act('buy',{id:a.id,slot:0}))
  assert.ok(act('buy',{id:b.id,slot:1}))
  assert.equal(smith(room,p,'element',0,1),true)
  assert.deepEqual(p.resonance,{mode:'element',slots:[0,1]})
  assert.ok(p.offers.some(o=>o.id===contract.id))
})

test('mixed starter squads can keep changing weapons across four areas without stranding a discovery',()=>{
  const kits=[[0,1,2],[13,12,16],[15,14,17],[3,11,9]]
  for(let seed=0;seed<16;seed++){
    const room=new Run('ROTATION',false,seed)
    for(const [i,kit] of kits.entries())room.join('slot'+i,i%3,kit)
    room.start()
    const seen=kits.map(()=>new Set())
    let swaps=0
    for(let act=0;act<4;act++){
      if(act){room.act=act;room.begin()}
      for(const [i,p] of room.players.entries()){
        const shelf=()=>lootState(p).market.items.filter(item=>item.kind==='gun')
        const inspect=o=>{
          assert.ok(affixPool(o.gun,o.rarity).includes(o.affix))
          if(o.gun>=12)seen[i].add(o.gun)
        }
        shelf().forEach(inspect)
        for(const source of ['elite','encounter','hunt','encounter','guardian']){
          const offers=giveOffers(room,p,source,marker(room))
          assert.equal(offers.length,source==='elite'?1:2)
          offers.forEach(inspect)
          const drop=offers.at(-1)
          assert.ok(!p.loadout.includes(drop.gun))
          at(p,drop)
          assert.ok(claimOffer(room,p,drop.id,(i+act+swaps)%2))
          swaps++
        }
        room.phase='forge';grantCoins(p,200)
        assert.ok(marketAction(room,p,{action:'refresh',rev:lootState(p).market.rev}))
        const stock=shelf()
        stock.forEach(inspect)
        assert.ok(stock.every(o=>!p.loadout.includes(o.gun)))
        assert.ok(marketAction(room,p,{action:'buy',slot:i%2,id:stock[1].id}))
        room.phase='play'
      }
    }
    for(const discoveries of seen)assert.equal(discoveries.size,6)
  }
})
