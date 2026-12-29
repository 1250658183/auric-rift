import {bazaar} from './bazaar.js'
import {tidePalace} from './tide-palace.js'
import {foundry} from './foundry.js'
import {orrery} from './orrery.js'

// Build only the active region. Static silhouettes cast shadows at high
// quality. All hardware tiers share the same navigable openings.
const regions=[bazaar,tidePalace,foundry,orrery]
export function landmark(map){
  return regions[map.index](map)
}
