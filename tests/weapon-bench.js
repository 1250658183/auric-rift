import assert from 'node:assert/strict'
import {initKit,beginLootZone,giveOffers,claimOffer} from '../server/loot.js'

// For isolated ballistics, permutations and old inventory compatibility only.
// Materialise all three catalogue entries being tested, even those no longer
// issued together. Run.start and network/browser tests use the real 2+1 kit.
export function weaponBench(room,seats=room.players){
  for(const p of seats){
    const {kit,coins}=p
    p.gun=p.hero
    initKit(p,p.startingKit)
    Object.assign(p,{kit,coins})
    beginLootZone(room,p)
  }
}

// Seed one specific drop before the local browser fixture opens the camp.
// Use the server's normal claim to initialise reserves, stats and auto-link.
export function seedSecond(room,p,gun,rarity=0){
  const coins=p.coins
  const [item]=giveOffers(room,p,'elite',p)
  const offer=p.offers.find(o=>o.id===item.id)
  Object.assign(offer,{gun,level:0,rarity,affix:0,trait:0})
  assert.ok(claimOffer(room,p,offer.id,1))
  p.coins=coins
}
