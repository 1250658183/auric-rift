import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {affixPool,affixes,gearDamage,gearCap,gearReload,gearAltAmmo,lootTuning,validateLoadout,
  smithPrice,upgradeLimit,resonanceElement,resonanceDamage,resonanceMate} from '../shared/loot.js'
import {maps,ground} from '../shared/maps.js'
import {EYE,RADIUS,DT,SWAP,cycle,free,line,point,rescueTarget} from '../shared/rules.js'
import {deck,onBridge} from '../shared/terrain.js'
import {groundPosition,canClaimGround} from '../shared/ground-loot.js'
import {Run} from '../server/run.js'
import {initKit,beginLootZone,giveOffers,claimOffer,smith,marketAction,grantCoins,lootState,lootRevision,expireOffers} from '../server/loot.js'

const t=lootTuning
let seatId=0
const seat=(wanted,props)=>initKit({id:++seatId,hp:105,sh:55,online:true,x:0,y:0,z:0,...props},wanted)
const origin=room=>room.map.points[0]
const atGround=(p,offer)=>Object.assign(p,offer.ground)
function scene(sample=()=>0,phase='play'){
  return {phase,run:1,zone:0,act:0,time:0,players:[],draws:0,get map(){return maps[this.zone]},
    lootRand(){this.draws++;return sample()},
    rand(){assert.fail('encounter RNG must remain independent')},
    hitRand(){assert.fail('hit RNG must remain independent')},
    uid(){assert.fail('offers must not consume entity IDs')}
  }
}
function rejected(room,p,call){
  const old=structuredClone(p),frame=lootState(p),draws=room.draws,revision=lootRevision(p)
  assert.equal(call(),false)
  assert.deepEqual(p,old)
  assert.deepEqual(lootState(p),frame)
  assert.equal(room.draws,draws)
  assert.equal(lootRevision(p),revision)
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`)

test('kits validate three ordered catalog IDs and old players retain base stats',()=>{
  for(const invalid of [null,[0,0,2],[0,1],[0,1,2,3],Array(3),[0,'1',2],[1.5,3,4],[0,1,guns.length],[-1,0,1],[0,1,Infinity]]){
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
          const draws=room.draws,balance=p.coins,offers=giveOffers(room,p,source,origin(room))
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
            assert.ok(affixPool(o.gun,o.rarity).includes(o.affix))
            assert.deepEqual(o.ground,groundPosition(room.map,origin(room)))
            assert.equal(o.expires,room.time+75)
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
    for(let j=0;j<4;j++)assert.equal(giveOffers(r,p,'encounter',origin(r)).length,2)
    assert.equal(p.offers.length,t.maxOffers)
    assert.equal(new Set(p.offers.map(o=>o.id)).size,t.maxOffers)
    assert.ok(p.offers.every(o=>guns[o.gun]&&affixPool(o.gun,o.rarity).includes(o.affix)))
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
  const [same,newGun]=giveOffers(r,p,'encounter',origin(r))
  atGround(p,same)
  assert.equal(canClaimGround(r,p,same),true)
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
  atGround(p,newGun)
  assert.equal(claimOffer(r,p,newGun.id,1),true)
  assert.ok(newGun.gun>=12)
  assert.deepEqual(p.loadout,[0,newGun.gun,2])
  assert.deepEqual(p.ammo,[5,guns[newGun.gun].mag,1])
  assert.equal(p.reload,.7,'off-slot equip must not clear the current reload')
  assert.equal(p.refire,.4)
  assert.equal(p.kit,frame.kit+1)
  rejected(r,p,()=>claimOffer(r,p,newGun.id,2))

  const [unused]=giveOffers(r,p,'elite',origin(r))
  r.act++;r.zone=2
  rejected(r,p,()=>claimOffer(r,p,unused.id,0)) // stale even before explicit cleanup
  beginLootZone(r,p)
  assert.deepEqual(p.offers,[])
  assert.equal(p.coins,8)
  const [later]=giveOffers(r,p,'encounter',origin(r))
  assert.ok(later.id>unused.id)
  rejected(r,p,()=>claimOffer(r,p,unused.id,0))
  r.phase='forge'
  atGround(p,later)
  assert.equal(claimOffer(r,p,later.id,p.loadout.indexOf(later.gun)),true)
  const [oldRun]=p.offers
  r.run++
  rejected(r,p,()=>claimOffer(r,p,oldRun.id,1))
  initKit(p,p.loadout);beginLootZone(r,p)
  assert.ok(giveOffers(r,p,'elite',origin(r))[0].id>oldRun.id)
})

test('upgrades train the catalog model across gear changes, not the slot',()=>{
  const p=seat(undefined,{gun:0}),r=scene(undefined,'forge')
  const [familiar,other]=giveOffers(r,p,'encounter',origin(r))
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
  atGround(p,other)
  assert.equal(claimOffer(r,p,other.id,0),true)
  assert.equal(p.gear[0].level,0)
  atGround(p,familiar)
  assert.equal(claimOffer(r,p,familiar.id,1),true)
  assert.deepEqual(p.gear[1],{gun:0,level:2,rarity:0,affix:0})
  near(gearDamage(p,1),guns[0].dmg*1.12)
  assert.equal(lootState(p).mastery[0],2)
  assert.equal(lootState(p).mastery[other.gun],0)
})

test('smithing has no partial failure; a recast rolls a different applicable affix',()=>{
  const p=seat(undefined,{gun:2}),r=scene(()=>.74,'forge')
  r.players=[p];beginLootZone(r,p)
  const request=()=>marketAction(r,p,{action:'recast',slot:2})
  rejected(r,p,()=>smith(r,p,'upgrade',2))
  grantCoins(p,20)
  rejected(r,p,()=>smith(r,p,'upgrade',-1))
  rejected(r,p,request) // common item
  rejected(r,p,()=>smith(r,p,'toString',2))
  const [offer]=giveOffers(r,p,'encounter',origin(r))
  const pool=affixPool(2,1),rolled=pool[Math.floor(.74*pool.length)]
  assert.deepEqual([offer.gun,offer.level,offer.rarity,offer.affix],[2,1,1,rolled])
  Object.assign(p,{ammo:[5,1,0],reload:.7,refire:.9,focus:.4,charge:.8,charging:true,weaponCharge:.8,weaponHeld:true,ads:true})
  atGround(p,offer)
  assert.equal(claimOffer(r,p,offer.id,2),true)
  assert.deepEqual(p.ammo,[5,1,guns[2].mag])
  assert.equal(p.reload,0)
  assert.equal(p.weaponCharge,0)
  assert.equal(p.charging,false)
  assert.equal(p.weaponHeld,false)
  assert.equal(p.ads,false)
  assert.equal(p.refire,.9,'replacing the active model must not bypass existing recovery')
  near(gearReload(p),guns[2].reload*(affixes[rolled].reload??1))
  r.phase='play'
  rejected(r,p,request)
  rejected(r,p,()=>smith(r,p,'upgrade',2))
  r.phase='forge';p.coins=11
  rejected(r,p,request)
  p.coins=12
  const kit=p.kit,draws=r.draws
  rejected(r,p,()=>smith(r,p,'recast',2)) // instant, blind overwrite removed
  assert.equal(request(),true)
  assert.equal(p.gear[2].affix,rolled)
  assert.equal(p.kit,kit)
  const quote=lootState(p).market.recast
  assert.equal(marketAction(r,p,{action:'accept',id:quote.id}),true)
  assert.equal(r.draws-draws,1)
  const alternatives=pool.filter(a=>a!==rolled),recast=alternatives[Math.floor(.74*alternatives.length)]
  assert.notEqual(recast,rolled)
  assert.deepEqual(p.gear[2],{gun:2,level:1,rarity:1,affix:recast})
  const capacity=guns[2].mag+Math.ceil(guns[2].mag*(affixes[recast].mag??0))
  assert.equal(gearCap(p),capacity)
  assert.equal(p.ammo[2],capacity)
  assert.equal(p.kit,kit+1)
  assert.equal(p.coins,0)
})

test('risk pays life and coins once per seat/zone and guarantees an applicable higher tier',()=>{
  let sample=1
  const p=seat(),r=scene(()=>sample,'forge')
  rejected(r,p,()=>smith(r,p,'risk'))
  grantCoins(p,200)
  const [normal]=giveOffers(r,p,'encounter',origin(r))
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
  for(let i=0;i<5;i++)giveOffers(r,p,'encounter',origin(r))
  assert.ok(p.offers.some(o=>o.id===reward.id),'regular drops cannot crowd out a paid reward')
  const spare=seat();grantCoins(spare,99)
  assert.equal(smith(r,spare,'risk'),true)

  r.act=3;r.zone=3;beginLootZone(r,p)
  assert.equal(lootState(p).riskUsed,false)
  rejected(r,p,()=>claimOffer(r,p,reward.id,0))
  sample=0
  assert.equal(smith(r,p,'risk'),true)
  const legendary=p.offers[0]
  const pool=affixPool(0,3)
  assert.deepEqual([legendary.gun,legendary.level,legendary.rarity,legendary.affix],[0,5,3,pool[0]])
  assert.ok(![4,5].includes(legendary.affix),'legendary uses the curated gun pool')
  assert.equal(claimOffer(r,p,legendary.id,0),true)
  assert.equal(gearCap(p,0),guns[0].mag+Math.ceil(guns[0].mag*(affixes[pool[0]].mag??0)))
  assert.equal(gearAltAmmo(p,0),Math.max(1,guns[0].alt.ammo-(affixes[pool[0]].altSave??0)))
  r.players=[p]
  assert.equal(marketAction(r,p,{action:'recast',slot:0}),true)
  assert.equal(p.gear[0].affix,legendary.affix)
  assert.equal(marketAction(r,p,{action:'accept',id:lootState(p).market.recast.id}),true)
  const recast=pool.find(a=>a!==legendary.affix)
  assert.notEqual(recast,legendary.affix)
  assert.equal(p.gear[0].affix,recast)
  assert.equal(legendary.trait,1,'zero sample rolls the heavy frame')
  assert.equal(p.gear[0].trait,legendary.trait)
  near(gearDamage(p,0),guns[0].dmg*1.75*(affixes[recast].damage??1)*1.08)
  near(gearReload(p,0),guns[0].reload*(affixes[recast].reload??1)*1.10)
  const capped=seat();grantCoins(capped,99)
  capped.gear=capped.gear.map(g=>({...g,level:5,rarity:3,affix:affixPool(g.gun,3)[0]}))
  rejected(r,capped,()=>smith(r,capped,'risk'))
})

test('paid resonance pairs distinct rare slots and its effects are scoped to those slots',()=>{
  const r=scene(undefined,'forge'),p=seat([0,4,2],{mods:{7:2,2:0}})
  p.gear[0]={...p.gear[0],rarity:2,affix:2}
  p.gear[1]={...p.gear[1],rarity:2,affix:1}
  rejected(r,p,()=>smith(r,p,'reload',0,1)) // price
  grantCoins(p,99)
  rejected(r,p,()=>smith(r,p,'element',0,2)) // only one is rare
  rejected(r,p,()=>smith(r,p,'element',0,1)) // same element
  rejected(r,p,()=>smith(r,p,'reload',0,0))
  rejected(r,p,()=>smith(r,p,'reload','0',1))
  rejected(r,p,()=>smith(r,p,'resonance',0,2,'wrong'))
  const legendaryAffix=affixPool(p.loadout[2],3)[0]
  p.gear[2]={...p.gear[2],rarity:3,affix:legendaryAffix}
  assert.equal(gearAltAmmo(p,2),Math.max(1,guns[2].alt.ammo-(affixes[legendaryAffix].altSave??0)))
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
  assert.equal(resonanceMate(p,'reload',0),1)
  assert.equal(resonanceMate(p,'reload',1),0)
  assert.equal(resonanceMate(p,'reload',2),-1)
  Object.assign(p,{ammo:[1,0,0],gun:0,refire:0,swap:0,reload:0})
  assert.equal(cycle(p,{gun:1},DT),SWAP)
  assert.deepEqual(p.ammo,[1,0,0],'switching does not grant free ammunition')
  near(p.backgroundReload[0],gearReload({...p,gun:0})*.82)
  assert.equal(p.backgroundReload[1],0)
  assert.equal(p.backgroundReload[2],0)
  assert.equal(resonanceDamage(p,0,'frost'),1)

  const [offer]=giveOffers(r,p,'encounter',origin(r)),before=lootState(p),frame=lootState(p)
  frame.loadout[0]=11;frame.gear[0].level=5;frame.offers[0].level=5
  frame.resonance.slots[0]=2;frame.mastery[0]=5
  offer.level=4 // reward return also cannot mutate authority
  assert.deepEqual(lootState(p),before)
  atGround(p,offer)
  assert.equal(claimOffer(r,p,offer.id,0),true)
  assert.equal(p.gear[0].level,0)
  assert.equal(p.resonance,null,'a no-longer-rare linked slot drops the paid configuration')
  assert.equal(resonanceMate(p,'reload',0),-1)
  assert.deepEqual(p.backgroundReload,[0,0,0])
  assert.deepEqual(p.backgroundSpan,[0,0,0])
})

for(const map of maps)test(map.name+' places loot on real terrain or the correct bridge layer',()=>{
  const start=origin({map}),b=map.bridge,z=(b.lo+b.hi)/2
  assert.deepEqual(groundPosition(map,start),{x:start.x,y:ground(map,start.x,start.z),z:start.z})
  const high={x:b.x,y:b.y,z},low={x:b.x,y:ground(map,b.x,z),z}
  assert.ok(high.y-low.y>5)
  assert.deepEqual(groundPosition(map,high),high)
  assert.deepEqual(groundPosition(map,low),low)
  assert.deepEqual(groundPosition(map,{...high,y:high.y+20}),high,'airborne drops fall onto actual deck support')
  assert.deepEqual(groundPosition(map,{...low,y:low.y+1}),low,'below-deck origins cannot teleport upstairs')
  assert.equal(groundPosition(map,{...high,y:b.y-.2}),null,'a source inside the bridge slab cannot pass through it')
  for(const q of [high,low]){
    assert.equal(q.y,deck(map,q.x,q.z,q.y))
    assert.ok(free(q.x,q.z,RADIUS+.08,map,q.y))
    const r=scene(),p=seat()
    Object.assign(r,{zone:map.index,players:[p]})
    const [,offer]=giveOffers(r,p,'encounter',q)
    atGround(p,offer)
    assert.equal(canClaimGround(r,p,offer),true)
    p.y=q===high?low.y:high.y
    assert.equal(canClaimGround(r,p,offer),false)
    rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  }
})

test('placement is bounded, deterministic, collision-aware and consumes no extra RNG',()=>{
  const map=maps[0],start=origin({map})
  for(const bad of [undefined,null,{}, {...start,x:NaN},{...start,y:Infinity},{...start,z:'0'},
    {...start,x:map.w+1},{...start,z:-map.d-1}])assert.equal(groundPosition(map,bad),null)
  assert.equal(groundPosition(null,start),null)
  const edge={x:map.w-.1,y:ground(map,map.w-.1,start.z)+2,z:start.z}
  const edgeDrop=groundPosition(map,edge)
  assert.ok(edgeDrop&&free(edgeDrop.x,edgeDrop.z,RADIUS+.08,map,edgeDrop.y),'bounds require an inward supported candidate')
  const block={x:start.x+.6,z:start.z,w:.2,d:2,h:4,base:start.y,top:start.y+4}
  const obstructed={...map,blocks:[...map.blocks,block]}
  assert.equal(free(start.x,start.z,RADIUS+.08,obstructed,start.y),false)
  const moved=groundPosition(obstructed,start)
  assert.ok(moved&&Math.hypot(moved.x-start.x,moved.z-start.z)<=2.6)
  assert.notDeepEqual(moved,start)
  assert.deepEqual(groundPosition(obstructed,start),moved)
  assert.ok(free(moved.x,moved.z,RADIUS+.08,obstructed,moved.y))
  assert.ok(line(point(start,.25),point(moved,.25),obstructed))
  const sealed={...map,blocks:[{...block,x:start.x,w:4,d:4}]}
  assert.equal(groundPosition(sealed,start),null)
  const r=scene(()=>.74),control=scene(()=>.74),p=seat(),q=seat()
  Object.defineProperty(r,'map',{value:sealed,configurable:true})
  assert.deepEqual(giveOffers(r,p,'guardian',start),[])
  const expected=giveOffers(control,q,'guardian',start)
  assert.equal(expected.length,2)
  assert.equal(r.draws,control.draws)
  assert.equal(p.coins,q.coins)
  assert.deepEqual(p.offers,[])
  Object.defineProperty(r,'map',{value:map})
  assert.equal(giveOffers(r,p,'guardian',start)[0].id,1,'unusable placement does not allocate offer IDs')
})

test('ground claims enforce exact range, height, LOS, rescue and live room gates, including forge',()=>{
  const r=scene(),p=seat(),ally=seat(undefined,{hp:0,down:0})
  r.players=[p,ally]
  const [,offer]=giveOffers(r,p,'encounter',origin(r))
  atGround(p,offer);Object.assign(ally,{x:p.x+20,y:p.y,z:p.z})
  assert.equal(canClaimGround(r,p,offer),true)
  p.x+=2.6
  assert.equal(canClaimGround(r,p,offer),true)
  p.x+=.00001
  assert.equal(canClaimGround(r,p,offer),false)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  atGround(p,offer);p.y+=1.1
  assert.equal(canClaimGround(r,p,offer),true)
  p.y+=.00001
  assert.equal(canClaimGround(r,p,offer),false)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  atGround(p,offer)
  for(const change of [{hp:0},{hp:-1},{hp:NaN},{hp:Infinity},{online:false},{x:NaN},{y:Infinity},{z:undefined}]){
    const before={...p};Object.assign(p,change)
    assert.equal(canClaimGround(r,p,offer),false)
    rejected(r,p,()=>claimOffer(r,p,offer.id,0));Object.assign(p,before)
  }
  for(const change of [{paused:true},{wait:true},{phase:'lobby'},{phase:'lost'},{phase:'won'}]){
    const before={...r};Object.assign(r,change)
    assert.equal(canClaimGround(r,p,offer),false)
    rejected(r,p,()=>claimOffer(r,p,offer.id,0));Object.assign(r,{phase:before.phase,paused:before.paused,wait:before.wait})
  }
  Object.assign(ally,{x:p.x+1,y:p.y,z:p.z})
  assert.equal(rescueTarget(p,r.players,r.map),ally,'even a spent auto-revive timer has first refusal')
  assert.equal(canClaimGround(r,p,offer),false)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  ally.online=false
  assert.equal(canClaimGround(r,p,offer),true)
  const map=r.map,g=offer.ground
  const cover={...map,blocks:[...map.blocks,{x:g.x+1.2,z:g.z,w:.15,d:1,h:6,top:g.y+6}]}
  Object.defineProperty(r,'map',{value:cover,configurable:true})
  p.x=g.x+2.4
  assert.ok(free(p.x,p.z,RADIUS,cover,p.y))
  assert.equal(line(point(p,EYE),point(g,.25),cover),false)
  assert.equal(canClaimGround(r,p,offer),false)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  Object.defineProperty(r,'map',{value:map})
  for(const ground of [{...g,x:NaN},{...g,y:Infinity},{...g,z:'0'},{...g,x:map.w},
    {...g,y:g.y+5}])assert.equal(canClaimGround(r,p,{...offer,ground}),false)
  for(const expires of [undefined,NaN,Infinity,r.time])assert.equal(canClaimGround(r,p,{...offer,expires}),false)
  assert.equal(canClaimGround(r,p,{...offer,ground:null}),false)
  r.phase='forge';p.x=g.x+3
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  atGround(p,offer)
  const publicRoom={phase:r.phase,time:r.time,players:r.players.map(q=>({...q})),map:r.map}
  assert.equal(canClaimGround(publicRoom,{...p},structuredClone(offer)),true,'UI uses the same physical gate')
  assert.equal(claimOffer(r,p,offer.id,0),true)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
})

test('expiry prunes only matching private scope, revises once, and never removes paid risk',()=>{
  const r=scene(undefined,'forge'),p=seat(),stranger=scene()
  r.players=[p];grantCoins(p,200)
  const offers=giveOffers(r,p,'encounter',origin(r))
  assert.equal(smith(r,p,'risk'),true)
  const risk=p.offers.at(-1)
  assert.equal(Object.hasOwn(risk,'ground'),false)
  assert.equal(Object.hasOwn(risk,'expires'),false)
  const frame=lootState(p),rev=lootRevision(p)
  for(const phase of ['forge','play'])for(const paused of [true,false])for(const online of [false,true]){
    Object.assign(r,{phase,paused});p.online=online
    assert.equal(expireOffers(r,p),0)
    assert.deepEqual(lootState(p),frame)
    assert.equal(lootRevision(p),rev)
  }
  Object.assign(r,{phase:'play',paused:false,time:offers[0].expires-.00001});p.online=true
  atGround(p,offers[1]);assert.equal(canClaimGround(r,p,offers[1]),true)
  r.time=offers[0].expires
  assert.equal(canClaimGround(r,p,offers[1]),false)
  rejected(r,p,()=>claimOffer(r,p,offers[1].id,0))
  stranger.time=r.time
  assert.equal(expireOffers(stranger,p),0,'matching numbers in another room do not authorize pruning')
  r.run++
  assert.equal(expireOffers(r,p),0)
  r.run--;r.zone++
  assert.equal(expireOffers(r,p),0)
  r.zone--;r.act++
  assert.equal(expireOffers(r,p),0)
  r.act--
  assert.equal(expireOffers(r,p),2)
  assert.deepEqual(p.offers,[risk])
  assert.equal(lootRevision(p),rev+1)
  assert.equal(expireOffers(r,p),0)
  assert.equal(lootRevision(p),rev+1)
  r.time+=500
  assert.equal(expireOffers(r,p),0)
  const slot=Math.max(0,p.loadout.indexOf(risk.gun))
  rejected(r,p,()=>claimOffer(r,p,risk.id,slot))
  r.phase='forge';Object.assign(p,{x:-30,z:40,y:20})
  assert.equal(claimOffer(r,p,risk.id,slot),true,'the paid reward is forge-only, not a ground pickup')
  assert.equal(lootState(p).riskUsed,true)
  beginLootZone(r,p)
  assert.equal(lootRevision(p),rev+2,'repeated entry neither clears nor reopens risk')
  r.zone=2
  beginLootZone(r,p)
  assert.equal(lootRevision(p),rev+3)
  assert.equal(lootState(p).riskUsed,false)
  beginLootZone(r,p)
  assert.equal(lootRevision(p),rev+3)
})

test('protected paid rewards coexist with FIFO combat eviction and cannot be replayed',()=>{
  const r=scene(undefined,'forge'),p=seat();r.players=[p]
  grantCoins(p,200);assert.equal(smith(r,p,'risk'),true)
  const risk=p.offers[0],combat=[]
  for(let i=0;i<5;i++)combat.push(...giveOffers(r,p,'encounter',origin(r)))
  assert.deepEqual(p.offers.map(o=>o.id),[risk.id,...combat.slice(-3).map(o=>o.id)])
  assert.equal(p.offers.length,t.maxOffers)
  atGround(p,combat[0]);rejected(r,p,()=>claimOffer(r,p,combat[0].id,0))
  r.phase='play';rejected(r,p,()=>claimOffer(r,p,risk.id,0))
  r.phase='forge';assert.equal(claimOffer(r,p,risk.id,0),true)
  rejected(r,p,()=>claimOffer(r,p,risk.id,0))
  rejected(r,p,()=>smith(r,p,'risk'))
  r.time=75
  assert.equal(p.offers.filter(o=>o.dropped).length,1,'the paid replacement returned the previous weapon')
  assert.equal(expireOffers(r,p),4)
  assert.equal(lootState(p).riskUsed,true)
})

test('replacing a resonance partner preserves the unchanged legendary exhaustion cooldown',()=>{
  const r=new Run('COOLDOWN',true,31),p=r.join('owner',0)
  r.start();r.lootRand=()=>.31
  p.gear[0]={gun:0,level:0,rarity:3,affix:10}
  p.gear[1]={gun:1,level:0,rarity:2,affix:0}
  p.resonance={mode:'reload',slots:[0,1]}
  p.ammo[0]=1;cycle(p,{fire:true})
  const cooldown=p.ammoRescue[0]
  assert.equal(cooldown,3)
  const [offer]=giveOffers(r,p,'elite',origin(r))
  assert.equal(offer.rarity,0);assert.equal(p.loadout.includes(offer.gun),false)
  atGround(p,offer)
  p.backgroundReload=[0,1,0];p.backgroundSpan=[0,2,0]
  assert.equal(claimOffer(r,p,offer.id,1),true)
  assert.equal(p.resonance,null)
  assert.deepEqual(p.backgroundReload,[0,0,0])
  assert.equal(p.ammoRescue[0],cooldown)
  p.refire=0;p.ammo[0]=1
  cycle(p,{fire:true})
  assert.equal(p.ammo[0],0)
  assert.ok(p.ammoRescue[0]>0)
})

test('same-catalog upgrades and resonance changes do not reset exhaustion cooldown',()=>{
  const r=new Run('FORGECOOL',true,32),p=r.join('owner',0)
  r.start();r.phase='forge';grantCoins(p,999)
  p.gear[0]={gun:0,level:0,rarity:3,affix:10}
  p.gear[1]={gun:1,level:0,rarity:2,affix:0}
  p.ammoRescue=[2.5,0,0]
  assert.equal(smith(r,p,'upgrade',0),true)
  assert.equal(p.ammoRescue[0],2.5)
  assert.equal(smith(r,p,'reload',0,1),true)
  assert.equal(p.ammoRescue[0],2.5)
  assert.equal(smith(r,p,'element',0,1),true)
  assert.equal(p.ammoRescue[0],2.5)
})

test('four seats keep offers private, globally distinct and free of mutable nested references',()=>{
  const r=new Run('PRIVATE',false,17),players=[0,1,2,0].map((hero,i)=>r.join('seat'+i,hero))
  r.start();r.time=12
  players[3].online=false
  const returns=players.map(p=>giveOffers(r,p,'encounter',origin(r))),frames=players.map(lootState)
  const authoritative=players.map(p=>p.offers.slice())
  assert.equal(new Set(returns.flat().map(o=>o.id)).size,8)
  const snapshot=r.snapshot()
  assert.equal(Object.hasOwn(snapshot,'offers'),false)
  for(const p of snapshot.players)for(const key of ['coins','gear','offers','mastery','resonance','riskUsed','lootRevision'])
    assert.equal(Object.hasOwn(p,key),false,key+' must not be public')
  for(let i=0;i<players.length;i++){
    const p=players[i],before=lootState(p),frame=frames[i],returned=returns[i]
    for(const offer of frame.offers){
      assert.deepEqual(Object.keys(offer).sort(),['affix','expires','ground','gun','id','level','rarity'])
      assert.notEqual(offer.ground,p.offers.find(o=>o.id===offer.id).ground)
      offer.ground.x=999;offer.ground.y=999;offer.level=5
    }
    assert.notEqual(p.offers[0].ground,p.offers[1].ground)
    returned[0].ground.z=999;returned[1].ground.y=999
    frame.gear[0].level=5;frame.mastery[0]=5;frame.loadout[0]=11
    assert.deepEqual(lootState(p),before)
    const foreign=authoritative[(i+1)%4][1]
    atGround(p,foreign)
    rejected(r,p,()=>claimOffer(r,p,foreign.id,0))
    if(p.online){atGround(p,p.offers[1]);assert.equal(claimOffer(r,p,p.offers[1].id,0),true)}
  }
})

test('equipment changes clear slot continuations and invalidate resonance without erasing other recovery',()=>{
  const r=scene(undefined,'forge'),p=seat(undefined,{gun:0,ammoRescue:[1,2,3],backgroundReload:[.5,.6,.7],backgroundSpan:[4,5,6]})
  assert.deepEqual(p.ammoRescue,[0,0,0]);assert.deepEqual(p.backgroundReload,[0,0,0]);assert.deepEqual(p.backgroundSpan,[0,0,0])
  p.ammoRescue=[1,2,3];p.backgroundReload=[.5,.6,.7];p.backgroundSpan=[4,5,6]
  const [familiar,other]=giveOffers(r,p,'encounter',origin(r))
  Object.assign(p,{reload:.7,swap:.6,refire:.9})
  atGround(p,other);assert.equal(claimOffer(r,p,other.id,1),true)
  assert.deepEqual(p.ammoRescue,[1,0,3]);assert.deepEqual(p.backgroundReload,[.5,0,.7]);assert.deepEqual(p.backgroundSpan,[4,0,6])
  assert.deepEqual([p.reload,p.swap,p.refire],[.7,.6,.9])
  p.gear[0]={...p.gear[0],rarity:2,affix:affixPool(p.loadout[0],2)[0]}
  p.gear[1]={...p.gear[1],rarity:2,affix:affixPool(p.loadout[1],2)[0]}
  grantCoins(p,100)
  assert.equal(smith(r,p,'reload',0,1),true)
  assert.deepEqual(p.ammoRescue,[1,0,3]);assert.deepEqual(p.backgroundReload,[0,0,0]);assert.deepEqual(p.backgroundSpan,[0,0,0])
  p.ammoRescue=[1,2,3];p.backgroundReload=[.5,.6,.7];p.backgroundSpan=[4,5,6]
  // Reuse the queued model instead of relying on a second, duplicate roll.
  atGround(p,familiar);assert.equal(claimOffer(r,p,familiar.id,0),true)
  assert.equal(p.resonance,null)
  assert.deepEqual(p.ammoRescue,[1,2,3]);assert.deepEqual(p.backgroundReload,[0,0,0]);assert.deepEqual(p.backgroundSpan,[0,0,0])
  assert.deepEqual([p.reload,p.swap,p.refire],[0,.6,.9])
  p.ammoRescue=[1,2,3];p.backgroundReload=[.5,.6,.7];p.backgroundSpan=[4,5,6]
  initKit(p,p.loadout)
  assert.deepEqual(p.ammoRescue,[0,0,0]);assert.deepEqual(p.backgroundReload,[0,0,0]);assert.deepEqual(p.backgroundSpan,[0,0,0])
})

test('reconnect preserves current scope while expiry uses only unfrozen simulation time',()=>{
  const r=new Run('RESUME',true,44),p=r.join('owner',0)
  r.start()
  const [,offer]=giveOffers(r,p,'encounter',origin(r))
  const saved=lootState(p),revision=lootRevision(p),time=r.time
  r.paused=true
  r.step(new Map());assert.equal(r.time,time)
  r.paused=false;r.wait=true
  // main's readiness branch does not dispatch Run.step while loading.
  assert.equal(expireOffers(r,p),0);assert.equal(r.time,time)
  assert.equal(canClaimGround(r,p,offer),false)
  r.wait=false;r.phase='forge'
  r.step(new Map());assert.equal(r.time,time)
  r.phase='play';p.online=false
  r.step(new Map());assert.equal(r.time,time)
  beginLootZone(r,p)
  assert.deepEqual(lootState(p),saved)
  assert.equal(lootRevision(p),revision)
  p.online=true;beginLootZone(r,p);atGround(p,offer)
  assert.equal(canClaimGround(r,p,offer),true)
  assert.equal(claimOffer(r,p,offer.id,0),true)
  rejected(r,p,()=>claimOffer(r,p,offer.id,0))
  const [,stale]=giveOffers(r,p,'encounter',origin(r)),beforeExpiry=lootRevision(p)
  p.online=false;r.time=stale.expires
  assert.equal(p.offers.filter(o=>o.dropped).length,1)
  assert.equal(expireOffers(r,p),4,'offline recipients and exchanged guns age on the same simulation clock')
  assert.equal(lootRevision(p),beforeExpiry+1)
  p.online=true;beginLootZone(r,p);atGround(p,stale)
  rejected(r,p,()=>claimOffer(r,p,stale.id,0))
  const [,oldScope]=giveOffers(r,p,'encounter',origin(r))
  r.zone=2;r.act=1
  const oldFrame=lootState(p),oldRevision=lootRevision(p)
  rejected(r,p,()=>claimOffer(r,p,oldScope.id,0))
  assert.equal(expireOffers(r,p),0)
  assert.deepEqual(lootState(p),oldFrame)
  beginLootZone(r,p)
  assert.deepEqual(p.offers,[])
  assert.equal(lootRevision(p),oldRevision+1)
  beginLootZone(r,p)
  assert.equal(lootRevision(p),oldRevision+1)
  const [,newScope]=giveOffers(r,p,'encounter',origin(r))
  assert.ok(newScope.id>oldScope.id)
  atGround(p,newScope);assert.equal(claimOffer(r,p,newScope.id,0),true)
  rejected(r,p,()=>claimOffer(r,p,oldScope.id,0))
})

test('quality scaling is six percent per level with discrete rarity bonuses and curated legendary pools',()=>{
  const p=seat(),bonuses=[0,.15,.30,.45]
  const expectedPools=[[6,9,10],[7,10],[9,10],[9,10],[6,9,10],[7,10],
    [7,10],[9,10],[6,10],[8,10],[7,10],[11,10],
    [6,9,10],[7,10],[9,10],[6,10],[7,9,10],[6,7,10]]
  assert.equal(t.levelDamage,.06)
  for(const gun of guns){
    const legendary=affixPool(gun.id,3)
    assert.deepEqual(legendary,expectedPools[gun.id],'legendary pool is curated to the actual gun mechanism')
    assert.ok(legendary.length>=2,'recast must have a different curated choice')
    assert.ok(legendary.every(a=>a!==0&&a!==4&&a!==5&&affixes[a]),'no generic legendary affix 4/5')
    p.loadout[0]=gun.id
    for(let rarity=0;rarity<4;rarity++)for(let level=0;level<=5;level++){
      const affix=affixPool(gun.id,rarity)[0]
      p.gear[0]={gun:gun.id,rarity,level,affix}
      near(gearDamage(p,0),gun.dmg*(1+level*.06+bonuses[rarity])*(affixes[affix].damage??1))
    }
  }
})

test('all 816 three-model starting kits retain a fresh discovery and complementary stock after refresh',()=>{
  let kits=0
  assert.equal(guns.length,18)
  for(let a=0;a<16;a++)for(let b=a+1;b<17;b++)for(let c=b+1;c<18;c++){
    const wanted=[a,b,c],r=scene(()=>0,'forge'),p=seat(wanted)
    r.players=[p]
    beginLootZone(r,p);grantCoins(p,100)
    assert.deepEqual(p.loadout,wanted)
    const previous=new Set()
    for(let round=0;round<2;round++){
      const {market}=lootState(p)
      const stock=market.items.filter(i=>i.kind==='gun')
      assert.equal(stock.length,2)
      assert.notEqual(guns[stock[0].gun].element,guns[stock[1].gun].element)
      assert.equal(stock[round].gun>=12,true)
      assert.equal(stock[1-round].gun<12,true)
      for(const item of stock){
        assert.ok(!wanted.includes(item.gun)&&!previous.has(item.gun))
        assert.ok(affixPool(item.gun,item.rarity).includes(item.affix))
        previous.add(item.gun)
      }
      if(!round)assert.ok(marketAction(r,p,{action:'refresh',rev:market.rev}))
    }
    const [familiar,showcase]=giveOffers(r,p,'encounter',origin(r))
    assert.ok(wanted.includes(familiar.gun))
    assert.ok(showcase.gun>=12&&!wanted.includes(showcase.gun))
    assert.ok(!lootState(p).market.items.some(item=>item.gun===showcase.gun))
    kits++
  }
  assert.equal(kits,816)
})

test('four seats with legacy starting kits see six discoveries across their first drops and shelves',()=>{
  for(let seed=0;seed<64;seed++){
    const room=new Run('SCOUT',false,seed)
    const team=[0,1,2,0].map((hero,i)=>room.join('seat'+i,hero,[0,1,2]))
    room.start()
    const shelf=team.map(p=>lootState(p).market.items.find(i=>i.kind==='gun'&&i.gun>=12).gun)
    const field=team.map(p=>giveOffers(room,p,'encounter',origin(room))[1].gun)
    assert.ok(field.every((id,i)=>id>=12&&id!==shelf[i]))
    assert.equal(new Set(shelf).size,4)
    assert.equal(new Set(field).size,4)
    assert.deepEqual([...new Set(shelf.concat(field))].sort(),[12,13,14,15,16,17])
  }
})

test('a solo player sees all six discoveries in two areas, with no replacement before exhaustion',()=>{
  for(let seed=0;seed<64;seed++){
    const room=new Run('SURVEY',true,seed),p=room.join('solo',0,[0,1,2])
    room.start()
    const seen=[]
    for(let act=0;act<2;act++){
      if(act){room.act++;room.begin()}
      const item=lootState(p).market.items.find(i=>i.kind==='gun'&&i.gun>=12)
      seen.push(item.gun)
      for(let i=0;i<3;i++){
        const [,drop]=giveOffers(room,p,'encounter',origin(room))
        assert.equal(drop.gun>=12,i%2===0)
        if(i!==1)seen.push(drop.gun)
        beginLootZone(room,p) // reconnect cannot reset discovery cadence
      }
    }
    assert.deepEqual(seen.sort(),[12,13,14,15,16,17])
  }
})
