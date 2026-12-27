import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {affixPools,gearDamage,gearCap,gearReload,gearAltAmmo,lootTuning,validateLoadout,
  smithPrice,upgradeLimit,resonanceElement,resonanceDamage,resonanceReload} from '../shared/loot.js'
import {initKit,beginLootZone,giveOffers,claimOffer,smith,grantCoins,lootState} from '../server/loot.js'

const t=lootTuning
const seat=(wanted,props)=>initKit({hp:105,sh:55,online:true,...props},wanted)
function scene(sample=()=>0,phase='play'){
  return {phase,run:1,zone:0,act:0,draws:0,
    lootRand(){this.draws++;return sample()},
    rand(){assert.fail('encounter RNG must remain independent')},
    hitRand(){assert.fail('hit RNG must remain independent')},
    uid(){assert.fail('offers must not consume entity IDs')}
  }
}
function rejected(room,p,call){
  const old=structuredClone(p),frame=lootState(p),draws=room.draws
  assert.equal(call(),false)
  assert.deepEqual(p,old)
  assert.deepEqual(lootState(p),frame)
  assert.equal(room.draws,draws)
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`)

test('kits validate three ordered catalog IDs and old players retain base stats',()=>{
  for(const invalid of [null,[0,0,2],[0,1],[0,1,2,3],Array(3),[0,'1',2],[1.5,3,4],[0,1,12],[-1,0,1],[0,1,Infinity]]){
    assert.deepEqual(validateLoadout(invalid),[0,1,2])
  }
  const requested=[11,4,10],p=seat(requested,{kit:13,gun:2})
  assert.deepEqual(p.loadout,requested)
  assert.notEqual(p.loadout,requested)
  assert.equal(p.kit,14)
  assert.equal(p.gun,2)
  assert.deepEqual(p.gear,requested.map(gun=>({gun,level:0,rarity:0,affix:0})))
  assert.deepEqual(p.ammo,requested.map(i=>guns[i].mag))
  assert.equal(gearDamage(p),guns[10].dmg)
  assert.equal(gearAltAmmo(p),guns[10].alt.ammo)
  initKit(p,[11,11,2])
  assert.deepEqual(p.loadout,[0,1,2])
  assert.equal(p.kit,15)
  assert.equal(gearDamage(),guns[0].dmg)
  assert.equal(gearReload(null),guns[0].reload)
  assert.equal(gearCap({gun:1,mods:{7:2}}),Math.round(guns[1].mag*1.8))
  assert.equal(gearCap({gun:99,mods:{7:Infinity}}),guns[0].mag)
  p.gear[2]={gun:1,level:5,rarity:3,affix:5}
  assert.equal(gearDamage(p),guns[2].dmg,'gear from the wrong catalog ID must not apply')
})

test('rewards replay exactly, cost only loot RNG, and keep bounded seat queues',()=>{
  function trace(seed){
    const room=scene(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
    const seats=[seat([11,4,0]),seat([1,6,8],{online:false})],seen=new Set(),out=[]
    for(const [act,zone] of [0,2,1,3].entries()){
      Object.assign(room,{act,zone})
      for(const p of seats){
        beginLootZone(room,p)
        assert.deepEqual(p.offers,[])
        for(const [source,count,coins] of [['kill',0,1],['elite',1,3],['encounter',2,5],['guardian',2,8],['hunt',2,8]]){
          const draws=room.draws,balance=p.coins,offers=giveOffers(room,p,source)
          assert.equal(p.coins,balance+coins)
          assert.equal(offers.length,count)
          assert.ok(room.draws-draws>=count*3&&room.draws-draws<=count*4)
          assert.equal(new Set(offers.map(o=>o.gun)).size,count)
          if(count===2){
            assert.ok(p.loadout.includes(offers[0].gun))
            assert.ok(!p.loadout.includes(offers[1].gun))
          }
          for(const o of offers){
            assert.ok(Number.isSafeInteger(o.id)&&!seen.has(o.id))
            seen.add(o.id)
            assert.ok(Number.isInteger(o.gun)&&guns[o.gun])
            assert.ok(o.level===act||o.level===act+1)
            assert.ok(affixPools[o.rarity].includes(o.affix))
          }
          assert.ok(p.offers.length<=t.maxOffers)
          out.push(offers)
        }
      }
    }
    return [out,...seats.map(lootState)]
  }
  assert.deepEqual(trace(17),trace(17))
  assert.notDeepEqual(trace(17),trace(18))
  for(const sample of [0,1,-1,5,NaN,Infinity,'0.5',undefined]){
    const r=scene(()=>sample),p=seat()
    for(let j=0;j<4;j++)assert.equal(giveOffers(r,p,'encounter').length,2)
    assert.equal(p.offers.length,t.maxOffers)
    assert.equal(new Set(p.offers.map(o=>o.id)).size,t.maxOffers)
    assert.ok(p.offers.every(o=>guns[o.gun]&&affixPools[o.rarity].includes(o.affix)))
    assert.ok(r.draws<=32)
  }
  const r=scene(),p=seat()
  assert.deepEqual(giveOffers(r,p,'constructor'),[])
  for(const invalid of [0,-3,2.25,Infinity,NaN,'4'])assert.equal(grantCoins(p,invalid),0)
  assert.equal(grantCoins(p,Number.MAX_SAFE_INTEGER),t.coinCap)
  assert.equal(grantCoins(p,1),t.coinCap)
})

test('claims are one-shot, seat-scoped, phase-checked and expire at zone/run entry',()=>{
  const r=scene(),p=seat(undefined,{gun:0}),stranger=seat()
  const [same,newGun]=giveOffers(r,p,'encounter')
  rejected(r,p,()=>claimOffer(r,p,same.id,0)) // identical gear is not a swap
  rejected(r,p,()=>claimOffer(r,p,same.id,1)) // would duplicate a model
  rejected(r,p,()=>claimOffer(r,p,String(newGun.id),1))
  rejected(r,p,()=>claimOffer(r,p,newGun.id,3))
  rejected(r,stranger,()=>claimOffer(r,stranger,newGun.id,1))
  rejected(r,p,()=>claimOffer(scene(),p,newGun.id,1))
  r.phase='lobby'
  rejected(r,p,()=>claimOffer(r,p,newGun.id,1))
  r.phase='play'
  Object.assign(p,{ammo:[5,3,1],reload:.7,refire:.4})
  const frame=lootState(p)
  p.online=false;beginLootZone(r,p);p.online=true
  assert.deepEqual(lootState(p),frame,'resuming the same seat keeps its queue')
  assert.equal(claimOffer(r,p,newGun.id,1),true)
  assert.deepEqual(p.loadout,[0,3,2])
  assert.deepEqual(p.ammo,[5,guns[3].mag,1])
  assert.equal(p.reload,.7,'off-slot equip must not clear the current reload')
  assert.equal(p.refire,.4)
  assert.equal(p.kit,frame.kit+1)
  rejected(r,p,()=>claimOffer(r,p,newGun.id,2))

  const [unused]=giveOffers(r,p,'elite')
  r.act++;r.zone=2
  rejected(r,p,()=>claimOffer(r,p,unused.id,0)) // stale even before explicit cleanup
  beginLootZone(r,p)
  assert.deepEqual(p.offers,[])
  assert.equal(p.coins,8)
  const [later]=giveOffers(r,p,'encounter')
  assert.ok(later.id>unused.id)
  rejected(r,p,()=>claimOffer(r,p,unused.id,0))
  r.phase='forge'
  assert.equal(claimOffer(r,p,later.id,0),true)
  const [oldRun]=p.offers
  r.run++
  rejected(r,p,()=>claimOffer(r,p,oldRun.id,1))
  initKit(p,p.loadout);beginLootZone(r,p)
  assert.ok(giveOffers(r,p,'elite')[0].id>oldRun.id)
})

test('upgrades train the catalog model across gear changes, not the slot',()=>{
  const p=seat(undefined,{gun:0}),r=scene(undefined,'forge')
  const [familiar,other]=giveOffers(r,p,'encounter')
  assert.equal(familiar.level,0)
  assert.equal(smithPrice(p,'upgrade',0,r.act),12)
  grantCoins(p,100)
  const before=p.coins,oldKit=p.kit
  assert.equal(smith(r,p,'upgrade',0),true)
  assert.equal(smith(r,p,'upgrade',0),true)
  assert.equal(p.coins,before-12-20)
  assert.equal(p.kit,oldKit+2)
  assert.equal(p.gear[0].level,2)
  assert.equal(lootState(p).offers.find(o=>o.id===familiar.id).level,2)
  assert.deepEqual([0,1,2,3].map(upgradeLimit),[2,3,4,5])
  rejected(r,p,()=>smith(r,p,'upgrade',0))
  assert.equal(claimOffer(r,p,other.id,0),true)
  assert.equal(p.gear[0].level,0)
  assert.equal(claimOffer(r,p,familiar.id,1),true)
  assert.deepEqual(p.gear[1],{gun:0,level:2,rarity:0,affix:0})
  near(gearDamage(p,1),guns[0].dmg*1.10)
  assert.equal(lootState(p).mastery[0],2)
  assert.equal(lootState(p).mastery[other.gun],0)
})

test('smithing has no partial failure; a recast rolls a different applicable affix',()=>{
  const p=seat(undefined,{gun:2}),r=scene(()=>.74,'forge')
  rejected(r,p,()=>smith(r,p,'upgrade',2))
  grantCoins(p,20)
  rejected(r,p,()=>smith(r,p,'upgrade',-1))
  rejected(r,p,()=>smith(r,p,'recast',2)) // common item
  rejected(r,p,()=>smith(r,p,'toString',2))
  const [offer]=giveOffers(r,p,'encounter')
  assert.deepEqual([offer.gun,offer.level,offer.rarity,offer.affix],[2,1,1,3])
  Object.assign(p,{ammo:[5,1,0],reload:.7,refire:.9,focus:.4,charge:.8,charging:true,weaponCharge:.8,weaponHeld:true,ads:true})
  assert.equal(claimOffer(r,p,offer.id,2),true)
  assert.deepEqual(p.ammo,[5,1,guns[2].mag])
  assert.equal(p.reload,0)
  assert.equal(p.weaponCharge,0)
  assert.equal(p.charging,false)
  assert.equal(p.weaponHeld,false)
  assert.equal(p.ads,false)
  assert.equal(p.refire,.9,'replacing the active model must not bypass existing recovery')
  near(gearReload(p),guns[2].reload*.82)
  r.phase='play'
  rejected(r,p,()=>smith(r,p,'recast',2))
  rejected(r,p,()=>smith(r,p,'upgrade',2))
  r.phase='forge';p.coins=11
  rejected(r,p,()=>smith(r,p,'recast',2))
  p.coins=12
  const kit=p.kit,draws=r.draws
  assert.equal(smith(r,p,'recast',2),true)
  assert.equal(r.draws-draws,1)
  assert.deepEqual(p.gear[2],{gun:2,level:1,rarity:1,affix:2})
  assert.equal(gearCap(p),12)
  assert.equal(p.ammo[2],12)
  assert.equal(p.kit,kit+1)
  assert.equal(p.coins,0)
})

test('risk pays life and coins once per seat/zone and guarantees an applicable higher tier',()=>{
  let sample=1
  const p=seat(),r=scene(()=>sample,'forge')
  rejected(r,p,()=>smith(r,p,'risk'))
  grantCoins(p,200)
  const [normal]=giveOffers(r,p,'encounter')
  r.phase='play';rejected(r,p,()=>smith(r,p,'risk'));r.phase='forge'
  const threshold=t.minRiskHP+t.riskHP
  p.hp=threshold-1
  rejected(r,p,()=>smith(r,p,'risk'))
  p.hp=threshold
  const kits=p.kit,coins=p.coins,sh=p.sh,draws=r.draws
  assert.equal(smith(r,p,'risk'),true)
  const reward=p.offers.at(-1)
  assert.ok(reward.level>normal.level&&reward.rarity>normal.rarity)
  assert.deepEqual([reward.level,reward.rarity],[2,2])
  assert.equal(p.hp,t.minRiskHP)
  assert.equal(p.sh,sh)
  assert.equal(p.coins,coins-smithPrice(p,'risk',undefined,0))
  assert.equal(p.kit,kits)
  assert.equal(r.draws-draws,2)
  assert.equal(lootState(p).riskUsed,true)
  beginLootZone(r,p);p.hp=105
  rejected(r,p,()=>smith(r,p,'risk'))
  for(let i=0;i<5;i++)giveOffers(r,p,'encounter')
  assert.ok(p.offers.some(o=>o.id===reward.id),'regular drops cannot crowd out a paid reward')
  const spare=seat();grantCoins(spare,99)
  assert.equal(smith(r,spare,'risk'),true)

  r.act=3;r.zone=3;beginLootZone(r,p)
  assert.equal(lootState(p).riskUsed,false)
  rejected(r,p,()=>claimOffer(r,p,reward.id,0))
  sample=0
  assert.equal(smith(r,p,'risk'),true)
  const legendary=p.offers[0]
  assert.deepEqual([legendary.level,legendary.rarity,legendary.affix],[5,3,4])
  assert.equal(claimOffer(r,p,legendary.id,0),true)
  assert.equal(gearCap(p,0),39)
  assert.equal(gearAltAmmo(p,0),guns[0].alt.ammo-1)
  assert.equal(smith(r,p,'recast',0),true)
  assert.equal(p.gear[0].affix,5)
  near(gearDamage(p,0),guns[0].dmg*1.34*1.10)
  near(gearReload(p,0),guns[0].reload*.75)
  const capped=seat();grantCoins(capped,99)
  capped.gear=capped.gear.map(g=>({...g,level:5,rarity:3,affix:4}))
  rejected(r,capped,()=>smith(r,capped,'risk'))
})

test('paid resonance pairs distinct rare slots and its effects are scoped to those slots',()=>{
  const r=scene(undefined,'forge'),p=seat([0,4,2],{mods:{7:2}})
  p.gear[0]={...p.gear[0],rarity:2,affix:2}
  p.gear[1]={...p.gear[1],rarity:2,affix:1}
  rejected(r,p,()=>smith(r,p,'reload',0,1)) // price
  grantCoins(p,99)
  rejected(r,p,()=>smith(r,p,'element',0,2)) // only one is rare
  rejected(r,p,()=>smith(r,p,'element',0,1)) // same element
  rejected(r,p,()=>smith(r,p,'reload',0,0))
  rejected(r,p,()=>smith(r,p,'reload','0',1))
  rejected(r,p,()=>smith(r,p,'resonance',0,2,'wrong'))
  p.gear[2]={...p.gear[2],rarity:3,affix:4}
  assert.equal(gearAltAmmo(p,2),1)
  const oldKit=p.kit,coins=p.coins
  assert.equal(smith(r,p,'resonance',2,0,'element'),true)
  assert.deepEqual(p.resonance,{mode:'element',slots:[0,2]})
  assert.equal(p.kit,oldKit+1)
  assert.equal(p.coins,coins-smithPrice(p,'element'))
  assert.equal(resonanceElement(p,0),'frost')
  assert.equal(resonanceElement(p,1),null)
  assert.equal(resonanceDamage(p,0,'frost'),1.16)
  assert.equal(resonanceDamage(p,2,'shock'),1.16)
  assert.equal(resonanceDamage(p,0,'shock'),1)
  assert.equal(resonanceDamage(p,1,'frost'),1)
  rejected(r,p,()=>smith(r,p,'element',0,2))
  assert.equal(smith(r,p,'reload',1,0),true)
  p.ammo=[1,0,0]
  assert.equal(resonanceReload(p,0,1),Math.ceil(gearCap(p,1)*.30))
  assert.equal(p.ammo[1],0,'shared helper quotes a refill without mutating ammo')
  assert.equal(resonanceReload(p,1,0),0)
  assert.equal(resonanceReload(p,2,1),0)
  assert.equal(resonanceReload(p,0,2),0)
  assert.equal(resonanceDamage(p,0,'frost'),1)

  const [offer]=giveOffers(r,p,'encounter'),before=lootState(p),frame=lootState(p)
  frame.loadout[0]=11;frame.gear[0].level=5;frame.offers[0].level=5
  frame.resonance.slots[0]=2;frame.mastery[0]=5
  offer.level=4 // reward return also cannot mutate authority
  assert.deepEqual(lootState(p),before)
  assert.equal(claimOffer(r,p,offer.id,0),true)
  assert.equal(p.gear[0].level,0)
  assert.equal(p.resonance,null,'a no-longer-rare linked slot drops the paid configuration')
  assert.equal(resonanceReload(p,0,1),0)
})
