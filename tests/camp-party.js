// Opt-in exercise for four live WebSocket clients. All inventory writes go
// through ordinary player messages. No fixture, clock skip or admin endpoint.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {angle,dist} from '../shared/rules.js'
import {draftCost,skipCoins} from '../shared/buildcraft.js'
import {maps} from '../shared/maps.js'
import {canClaimGround} from '../shared/ground-loot.js'
import {salvagePrice} from '../shared/market.js'

const present=(q,id)=>q.inventory.offers.find(o=>o.id===id)
const issue=(q,type,fields)=>({type,run:q.state.run,kit:q.me.kit,epoch:q.state.epoch,...fields})
const market=(q,action,fields)=>issue(q,'market',{action,...fields})
const twice=(q,m)=>{q.send(m);q.send(m)}

export async function verifyCamp(group,client,until,approachCamp){
  await until(()=>group.every(q=>q.state.phase==='forge'&&q.inventory?.kit===q.me.kit))
  const {t,zone}=group[0].state
  const ids=new Set()
  for(const {state,me,inventory} of group){
    assert.equal(state.group,2)
    assert.equal(me.choice,null)
    assert.equal(me.options.length,3)
    assert.deepEqual(inventory.loadout,me.loadout)
    assert.equal(inventory.epoch,state.epoch)
    assert.equal(inventory.run,state.run)
    assert.ok(state.players.every(p=>!('market' in p||'offers' in p||'coins' in p)))
    const {items}=inventory.market
    assert.deepEqual(items.map(x=>x.kind).sort(),['gun','gun','heal','relic','relic','upgrade'])
    for(const item of items){
      assert.ok(!ids.has(item.id),'shelf quotes are private to the seat')
      ids.add(item.id)
    }
  }
  // Wait for airborne players to land. Every encounter grants a weapon
  // absent from the player's kit, but terrain can put a drop on another deck.
  await until(()=>group.every(q=>!q.me.air))
  const eligible=(q,o)=>canClaimGround({...q.state,map:maps[zone]},q.me,o)
  const buyers=group.filter(q=>q.inventory.offers.some(o=>!q.me.loadout.includes(o.gun)&&eligible(q,o)))
  assert.ok(buyers.length,'at least one fresh drop must be within reach')
  const q=buyers[0],slot=0,old=q.inventory.gear[slot],kit=q.me.kit
  const item=q.inventory.offers.find(o=>!q.me.loadout.includes(o.gun)&&eligible(q,o))
  assert.ok(group.every(u=>u===q||!present(u,item.id)))
  q.send(market(q,'share',{id:item.id}))
  await until(()=>group.every(u=>present(u,item.id)?.sharedBy===q.id))
  twice(q,issue(q,'claim',{id:item.id,slot}))
  await until(()=>q.me.kit!==kit&&group.every(u=>!present(u,item.id)))
  assert.equal(q.me.kit,kit+1)
  assert.equal(q.inventory.gear[slot].gun,item.gun)
  const dropped=q.inventory.offers.find(o=>o.dropped&&o.gun===old.gun)
  assert.ok(dropped?.ground&&dropped.reserve)
  assert.equal(salvagePrice(dropped),0)
  assert.equal(q.me.loadout[1],null)
  twice(q,issue(q,'claim',{id:dropped.id,slot:1}))
  await until(()=>q.me.loadout[1]===old.gun)
  assert.equal(q.me.stock[1],dropped.stock)
  assert.equal(q.me.loadout[2],18)
  const seller=group.find(u=>u.inventory.offers.some(o=>salvagePrice(o)>0&&eligible(u,o)))
  assert.ok(seller,'at least one eligible salvage pickup')
  const scrap=seller.inventory.offers.find(o=>salvagePrice(o)>0&&eligible(seller,o))
  const purse=seller.inventory.coins
  twice(seller,market(seller,'salvage',{id:scrap.id}))
  await until(()=>!present(seller,scrap.id))
  assert.equal(seller.inventory.coins,purse+salvagePrice(scrap))
  console.log('Private drop, public mark, single claim, displaced weapon and single salvage passed')

  // Leave the loot only after checking its real pickup range. Drive every
  // seat on each turn, including the one that will reconnect after shopping.
  const deadline=Date.now()+60000
  while(!group.map(approachCamp).every(Boolean)){
    assert.ok(Date.now()<deadline,'Failed to reach the market stalls')
    await delay(1000/30)
  }
  assert.equal(group[0].state.t,t,'walk to the market must not advance combat time')

  const richest=[...group].sort((a,b)=>b.inventory.coins-a.inventory.coins)[0]
  const shelf=richest.inventory.market,coins=richest.inventory.coins
  twice(richest,market(richest,'refresh',{rev:shelf.rev}))
  await until(()=>richest.inventory.market.rev!==shelf.rev)
  const fresh=richest.inventory.market
  assert.equal(richest.inventory.coins,coins-shelf.price)
  assert.ok(fresh.items.every(x=>!ids.has(x.id)))
  const upgrade=fresh.items.find(x=>x.kind==='upgrade'),before=richest.inventory.gear[0]
  assert.ok(richest.inventory.coins>=upgrade.price)
  const buy=market(richest,'buy',{id:upgrade.id,slot:0})
  twice(richest,buy)
  await until(()=>richest.inventory.market.items.some(x=>x.id===upgrade.id&&x.sold))
  assert.equal(richest.inventory.gear[0].level,before.level+1)
  assert.equal(richest.inventory.coins,coins-shelf.price-upgrade.price)
  const other=group.find(u=>u!==richest)
  const otherCoins=other.inventory.coins
  const foreign=group.find(u=>u!==richest&&u!==other).inventory.market.items.find(i=>i.kind==='upgrade')
  other.send(market(other,'buy',{id:foreign.id,slot:0}))
  const order=q.me.loadout
  twice(other,market(other,'swap',{slot:0,other:2}))
  other.send({type:'ping',t:2})
  await until(()=>other.marketAck)
  assert.equal(other.me.loadout[2],18)
  twice(q,market(q,'swap',{slot:0,other:1}))
  await until(()=>q.me.loadout[1]===order[0])
  assert.deepEqual(q.me.loadout,[order[1],order[0],18])
  assert.equal(other.inventory.coins,otherCoins)
  console.log('Six-item private shelves, refresh, purchase, stale packet and slot swap passed')

  // A named pact must not apply before explicit confirmation. The pong
  // acknowledges the preceding message on the same WebSocket.
  const scholar=[...group].sort((a,b)=>b.inventory.coins-a.inventory.coins)[0]
  const pact=scholar.inventory.market.items.find(i=>i.kind==='relic'&&!i.sold)
  const saved=scholar.me.mods.slice(),balance=scholar.inventory.coins,prior=scholar.me.kit
  assert.ok(pact&&pact.price<=balance)
  scholar.send(market(scholar,'buy',{id:pact.id}))
  scholar.marketAck=false;scholar.send({type:'ping',t:2})
  await until(()=>scholar.marketAck)
  assert.equal(scholar.me.kit,prior)
  assert.equal(scholar.inventory.coins,balance)
  assert.deepEqual(scholar.me.mods,saved)
  twice(scholar,market(scholar,'buy',{id:pact.id,confirm:true}))
  await until(()=>scholar.inventory.market.items.some(i=>i.id===pact.id&&i.sold))
  saved[pact.boon]++
  assert.equal(scholar.inventory.coins,balance-pact.price)
  assert.deepEqual(scholar.me.mods,saved)
  console.log('Named pact refused without consent and applied once after confirmation')

  // Walk and fire a non-charged starter. Peers must see the same shot counter.
  const walker=group.find(u=>u.me.loadout[u.me.gun]<3&&u.me.ammo[u.me.gun]>0)
  assert.ok(walker,'expected at least one accessible casket')
  const origin=walker.me,yaw=angle(origin,origin.stations.find(s=>s.kind==='blessing'))
  for(let batch=0;batch<12&&(batch<3||walker.me.shots===origin.shots);batch++){
    const cmd=Array.from({length:6},()=>({n:++walker.n,yaw,pitch:0,f:1,fire:true,gun:origin.gun}))
    walker.send(issue(walker,'commands',{cmd}))
    await until(()=>walker.me.ack>=walker.n)
  }
  assert.ok(dist(origin,walker.me)>.45)
  assert.ok(walker.me.shots>origin.shots)
  assert.equal(walker.state.t,t,'camp movement must not advance combat')
  await until(()=>group.every(u=>u.state.players.find(p=>p.id===walker.id).ack===walker.n))
  assert.ok(group.every(u=>u.state.players.find(p=>p.id===walker.id).shots===walker.me.shots))
  console.log('Authoritative camp movement and shared gunfire passed')

  // No free refresh on reconnect. Compare server-issued item IDs, price,
  // purchases and offered cards before accepting a new draft.
  richest.ws.close()
  await until(()=>!other.state.players.find(p=>p.id===richest.id).online)
  const resumed=await client({type:'resume',token:richest.token,code:richest.code})
  assert.equal(resumed.id,richest.id)
  assert.deepEqual(resumed.inventory.market,richest.inventory.market)
  assert.deepEqual(resumed.inventory.gear,richest.inventory.gear)
  assert.equal(resumed.inventory.coins,richest.inventory.coins)
  assert.deepEqual(resumed.me.options,richest.me.options)
  const seats=group.map(u=>u===richest?resumed:u)
  const chooser=seats.find(u=>u!==resumed&&u.inventory.coins>=draftCost)
  const base=chooser.inventory.coins
  for(const paid of [false,false,true]){
    const {offerRev:rev,rerolls,options}=chooser.me
    twice(chooser,issue(chooser,'reroll',{rev,paid}))
    await until(()=>chooser.me.offerRev!==rev)
    assert.equal(chooser.me.offerRev,rev+1)
    if(paid)assert.ok(chooser.me.options.some(i=>!options.includes(i)))
    assert.equal(chooser.me.rerolls,Math.max(0,rerolls-1))
    assert.equal(chooser.inventory.coins,base-(paid?draftCost:0))
  }
  const initial=seats.map(u=>u.me.mods.slice())
  twice(chooser,issue(chooser,'choice',{n:-2,skip:true,rev:chooser.me.offerRev}))
  await until(()=>chooser.me.choice!==null)
  const choices=seats.map(u=>u.me.options[0])
  seats.forEach((u,i)=>{
    if(u!==chooser)u.send(issue(u,'choice',{n:choices[i],rev:u.me.offerRev}))
  })
  await until(()=>seats.every(u=>u.state.phase==='play'&&u.state.t>t))
  assert.equal(chooser.inventory.coins,base-draftCost+skipCoins)
  seats.forEach((u,i)=>{
    if(u!==chooser)initial[i][choices[i]]++
    assert.deepEqual(u.me.mods,initial[i])
    assert.equal(u.me.stations,undefined)
    assert.ok(u.state.players.every(p=>p.online))
  })
  console.log('Camp reconnect, 2 free + 1 paid redraw, skip reward, 3 blessings and synchronized departure passed')
}
