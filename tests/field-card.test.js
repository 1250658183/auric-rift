import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps} from '../shared/maps.js'
import {boons,EYE} from '../shared/rules.js'
import {groundPosition} from '../shared/ground-loot.js'
import {comparison,FieldCard,focusLoot} from '../src/field-card.js'
import {GroundLoot,toss} from '../src/ground-loot.js'

function sample(d=2) {
  const map=maps[0],from=map.spawns[0]
  const p={...from,id:'owner',online:true,hp:100,mods:boons.map(()=>0),loadout:[0,1,2],kit:3,gun:0,
    gear:[0,1,2].map(gun=>({gun,rarity:0,level:0,affix:0})),choice:null}
  const ground=groundPosition(map,{...p,y:p.y+.5,z:p.z-d})
  const offer={ground,id:1,rarity:1,level:1,affix:3,gun:4,expires:80}
  const data={run:1,epoch:2}
  const s={...data,code:'sample',time:5,zone:0,phase:'play',players:[p],drops:[]}
  const inv={...data,kit:p.kit,offers:[offer]}
  const sent=[],cam=new T.PerspectiveCamera(70,16/9,.05,280)
  const g={me:p,state:s,online:true,menu:{mode:''},inventory:inv,view:{cam},send:m=>sent.push(m)}
  const pin=new T.Vector3(ground.x,ground.y+.32,ground.z)
  const aim=()=>{
    cam.position.set(p.x,p.y+EYE,p.z);cam.lookAt(pin);cam.updateMatrixWorld()
  }
  aim()
  return {p,g,s,inv,cam,aim,offer,pin,sent,pins:[{item:offer,pin}]}
}

test('preview is aim- and visibility-gated up to six metres, interactions stay physically local',()=>{
  const env=sample(5),{g,pins,p,cam,s}=env
  const t=focusLoot(g,pins)
  assert.ok(t.d>4.9&&t.d<5.1);assert.equal(t.ready,false)
  assert.ok(Math.abs(t.x-.5)<.001&&Math.abs(t.y-.5)<.001)
  cam.rotateY(Math.PI);cam.updateMatrixWorld()
  assert.equal(focusLoot(g,pins),null)
  p.z+=1.2;env.aim();assert.equal(focusLoot(g,pins),null)
  p.z-=4;env.aim();assert.equal(focusLoot(g,pins).ready,true)
  s.players.push({...p,id:'revive',hp:0})
  assert.equal(focusLoot(g,pins),null,'nearby revive must always win')
  s.players.pop()
  for(const k of ['paused','wait']){
    s[k]=true;assert.equal(focusLoot(g,pins),null);s[k]=false
  }
  g.inventory.kit++;assert.equal(focusLoot(g,pins),null)
})

test('card computes signed deltas for the selected slot, lower reload time being better',()=>{
  const {p,offer}=sample()
  p.gun=1
  const before=JSON.stringify(p)
  const [damage,mag,reload]=comparison(p,offer)
  assert.equal(damage.value,'89.54')
  assert.equal(mag.diff,7)
  assert.ok(reload.diff<0&&reload.trend===1)
  assert.equal(JSON.stringify(p),before)
})

test('E, G, Q route one authoritative item request, refusing stale or hidden offers',()=>{
  for(const [phase,choice,campReady] of [['play',null,false],['forge',null,false],['forge',0,false],['forge',-2,true]]){
    for(const action of ['take','salvage','share']){
      const {g,pins,s,inv,sent}=sample()
      s.phase=phase;Object.assign(g.me,{choice,campReady})
      const view=new FieldCard()
      view.present(g,100,pins)
      g.menu.mode='smithy';assert.equal(view.interact(g,action,105),false)
      g.menu.mode=''
      assert.equal(view.interact(g,action,120),true)
      assert.equal(view.interact(g,action,140),true)
      assert.equal(sent.length,1)
      assert.deepEqual(sent[0],{id:1,kit:3,epoch:2,run:1,...(action==='take'?{type:'claim',slot:0}:{type:'market',action})})
      inv.offers.length=0
      assert.equal(view.interact(g,action,600),false)
      view.dispose()
    }
  }
})

test('a sealed scroll requires a second E on the same object within 3.5s; a donor cannot reclaim',()=>{
  const {g,pin,offer,s,sent}=sample()
  const view=new FieldCard(),item={...offer.ground,id:4,kind:'relic',boon:16,life:45}
  s.drops.push(item)
  const pins=[{item,pin}]
  view.present(g,100,pins)
  assert.equal(view.interact(g,'salvage',101),false)
  assert.equal(view.interact(g,'take',120),true);assert.equal(sent.length,0)
  view.present(g,200,[]);view.present(g,210,pins)
  view.interact(g,'take',220);assert.equal(sent.length,0)
  view.interact(g,'take',4000);assert.equal(sent.length,0)
  view.interact(g,'take',4070)
  assert.deepEqual(sent,[{type:'relic',id:4,boon:16,confirm:true,run:1,epoch:2,kit:3}])
  item.id++;item.boon=3;item.donor=g.me.id
  view.present(g,5000,pins);view.interact(g,'take',5050)
  assert.equal(sent.length,1)
  item.donor='ally';view.present(g,5100,pins);view.interact(g,'take',5150)
  assert.equal(sent.length,2)
  view.dispose()
})

test('toss and rebound finish while forge time is frozen, originals stay authoritative and the model lands once',()=>{
  const scene=new T.Scene(),view=new GroundLoot(scene)
  const {g,offer}=sample()
  g.state.phase='forge';offer.dropped=true
  const calls=[]
  g.audio={action:k=>calls.push(k)}
  view.present(g,0)
  const heights=[]
  for(const now of [0,.1,.47,.55,.66,1]){
    view.update([offer],5,true,[],now);view.present(g,now*1000)
    const model=scene.getObjectByName('ground-weapon')
    heights.push(model.position.y)
    assert.deepEqual(scene.children[0].position.toArray(),Object.values(offer.ground))
  }
  assert.deepEqual(calls,['step'])
  assert.ok(heights[1]>heights[0]&&heights[0]>heights[2])
  assert.ok(heights[3]>heights[2]&&heights[3]<heights[0])
  assert.equal(heights[4],heights[5]);assert.equal(toss(3),0)
  view.dispose()
})

test('paired drops are visibly separated; two squad items coexist with four local drops, folios retire cleanly',()=>{
  const {offer}=sample()
  const scene=new T.Scene(),view=new GroundLoot(scene)
  const offers=Array.from({length:6},(_,i)=>({...offer,id:i+1,sharedBy:i>=4?'ally':undefined}))
  const items=[{...offer.ground,id:42,kind:'relic',boon:1,life:8},{...offer.ground,id:43,kind:'relic',boon:16,life:8}]
  view.update(offers,5,true,items)
  assert.equal(scene.children.length,8)
  assert.equal(new Set(scene.children.filter(o=>o.name==='ground-loot').map(o=>o.position.toArray().join())).size,6)
  const red=scene.getObjectByName('cursed-folio'),blue=scene.getObjectByName('blessing-folio')
  assert.ok(red&&blue);assert.notEqual(red.geometry,blue.geometry)
  let disposed=0;red.geometry.addEventListener('dispose',()=>disposed++)
  view.update([],6,true,[]);assert.equal(scene.children.length,0)
  view.dispose();view.dispose();assert.equal(disposed,1)
})

test('a projected weapon routed from Q to another seat can be claimed exactly once across both clients',async()=>{
  const {initKit,beginLootZone,giveOffers,lootState,claimOffer,marketAction}=await import('../server/loot.js')
  const {s,g,p,offer}=sample(),ally={...p,id:'ally'}
  p.yaw=ally.yaw=0
  Object.assign(s,{map:maps[0],lootRand:()=>.45,marketRand:()=>.23,players:[p,ally]})
  for(const seat of s.players){
    initKit(seat,[0,1,2]);beginLootZone(s,seat)
  }
  const [drop]=giveOffers(s,p,'elite',offer.ground)
  assert.ok(drop.gun>2)
  const request=(seat,action)=>{
    const inventory={...lootState(seat),run:s.run,epoch:s.epoch}
    const scene=new T.Scene(),view=new GroundLoot(scene),sent=[]
    const user={...g,me:seat,inventory,send:m=>sent.push(m)}
    view.update(inventory.offers,s.time)
    view.present(user,0)
    assert.equal(view.target.id,drop.id)
    assert.equal(view.interact(user,action),true)
    assert.equal(sent.length,1)
    view.dispose()
    assert.equal(sent[0].kit,seat.kit)
    return sent[0]
  }
  assert.equal(marketAction(s,p,request(p,'share')),true)
  const take=request(ally,'take')
  assert.equal(take.slot,ally.gun)
  assert.equal(claimOffer(s,ally,take.id,take.slot),true)
  assert.equal(ally.loadout[0],drop.gun)
  assert.equal(claimOffer(s,p,take.id,take.slot),false)
  assert.equal(p.offers.length,0)
  assert.ok(ally.offers[0].dropped)
})

test('fixed traits distinguish same-model pickups, including tradeoffs and missing legacy values',()=>{
  const {g,p,pins,offer,sent}=sample()
  const gun={gun:0,level:1,rarity:3,affix:6}
  p.gear[0]={...gun}
  Object.assign(offer,gun,{trait:0})
  const card=new FieldCard()
  for(const trait of [0,undefined,999]){
    offer.trait=trait
    assert.equal(focusLoot(g,pins).blocked,'装备相同')
  }
  p.gear[0].trait=1;offer.trait=1
  assert.equal(focusLoot(g,pins).blocked,'装备相同')
  offer.trait=5
  assert.equal(focusLoot(g,pins).blocked,'')
  const [damage,capacity,reload]=comparison(p,offer)
  assert.ok(damage.trend>0&&capacity.trend<0&&reload.trend>0)
  card.present(g,100,pins)
  card.interact(g,'take',120)
  assert.deepEqual(sent,[{type:'claim',id:offer.id,kit:p.kit,slot:0,run:1,epoch:2}])
  card.dispose()
})
