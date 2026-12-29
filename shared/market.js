// The reserve sidearm, like the other unmodified weapons players bring into
// a run, has no resale value. This keeps leaving/rejoining out of the economy.
export function salvagePrice(offer){
  if(!offer?.ground || offer.reserve)return 0
  return [3,6,10,14][offer.rarity]??0
}
