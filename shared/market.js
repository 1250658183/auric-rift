import {affixPool,weaponTraitPool} from './loot.js'

// The reserve sidearm, like the other unmodified weapons players bring into
// a run, has no resale value. This keeps leaving/rejoining out of the economy.
export function salvagePrice(offer){
  if(!offer?.ground || offer.reserve)return 0
  return [3,6,10,14][offer.rarity]??0
}

// Server callers provide one roll from their own stream. Subdivide each
// affix interval equally among valid traits to preserve existing seeded
// affixes and the exact draw count for the next item.
export function rollAttributes(gun,rarity,roll,rareDrop=false){
  const pool=affixPool(gun,rarity)
  const value=Number.isFinite(roll)?Math.max(0,Math.min(1-Number.EPSILON,roll)):0
  const n=value*pool.length,index=Math.floor(n),affix=pool[index]
  if(rarity!==3&&!rareDrop)return {affix}
  const fixed=weaponTraitPool(gun,rarity)
  return fixed.length?{affix,trait:fixed[Math.floor((n-index)*fixed.length)]}:{affix}
}
