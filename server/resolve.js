// Resolve is shared by all attackers of ONE target. Account for actual flesh
// lost after layers and affinities, including skill / periodic / opening hits.
// The first part is linear. Beyond it the remaining headroom decays
// exponentially, so splitting a volley across pellets cannot bypass it.
const guardian={free:.10,limit:.16,rate:.062}
const hunt={free:.25,limit:.38,rate:.16}
const elite={free:.47,limit:.62,rate:.42}

export function nextThreshold(stage,max){
  return stage===1?Math.floor(max*.70):stage===2?Math.floor(max*.34):0
}

export function resolveDamage(room,e,flesh){
  const boss=e.kind==='titan'
  if(!flesh||!boss&&!e.elite)return flesh
  const profile=boss?guardian:room.hunt?.leader===e.id?hunt:elite
  const now=room.time
  const load=Math.max(0,(e.strain||0)-(now-(e.strainAt??now))*profile.rate)
  const span=profile.limit-profile.free
  const raw=flesh/e.max,full=Math.max(0,profile.free-load)
  let damage=flesh
  if(raw>full){
    const space=Math.max(0,profile.limit-load-full)
    damage=Math.floor(e.max*(full-space*Math.expm1(-(raw-full)/span)))
  }
  // Enrage is resolved by Run after damage in the current tick. Preserve the
  // crossing and its linked guards even if a full party fires at once.
  if(boss)damage=Math.min(damage,Math.max(0,e.hp-nextThreshold(room.bossStage,e.max)))
  damage=Math.min(damage,e.hp)
  e.strain=load+damage/e.max
  e.strainAt=now
  if(damage<flesh)e.bracedUntil=now+.58
  return damage
}

// A real interrupt, or the last ward falling, creates another opening.
// Partial releases keep a new shot valuable without letting a burst skip a phase.
export function breakResolve(e){
  e.strain=Math.max(0,(e.strain||0)-(e.kind==='titan'?.075:.18))
  e.bracedUntil=0
}
