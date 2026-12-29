import {boons,heroes,lifeMax,shieldMax,shotTime,loadTime,skillCD} from '../shared/rules.js'
import {build,buildTuning as t} from '../shared/buildcraft.js'
import {gearDamage,gearCap} from '../shared/loot.js'
import {equippedGun} from '../shared/weapons.js'
import {dashStyle,tacticCD} from '../shared/disciplines.js'

// Reference target: one unmarked body at neutral range. No on-kill effects,
// target resistances, luck, split/return hits, or guesses at player accuracy.
export function loadoutSheet(player,slot){
  const p={...player,hero:heroes[player.hero]?player.hero:0,gun:slot,
    mods:boons.map((_,i)=>player.mods?.[i]??0)}
  const gun=equippedGun(p),params=gun.primaryParams,m=p.mods
  const factor=(key,value)=>m[build[key]]?value:1
  const scale=(1+.095*(p.rank||0))*(1+m[build.element]*t.elementPerRank)*
    factor('overdrive',t.overdriveDamage)*factor('chamber',t.chamberDamage)*
    factor('heavy',t.heavyDamage)*factor('breaker',t.breakerBare)*(p.hero===2&&p.over>0?1.4:1)
  const raw=gearDamage(p),damage=raw*scale
  const cycle=shotTime(p)+(gun.primary==='charge'?params.chargeTime:0)
  const volume=gun.pellets*(params.rounds??params.pulses??1)*(params.maxMult??1)
  return {
    raw,damage,dps:damage*volume/cycle,scale:damage/gun.dmg,
    weak:gun.crit>1?gun.crit*(1+.5*m[4])*factor('hawkeye',t.hawkeyeWeak):null,
    crits:p.crits??0,
    lucky:t.luckyBase+t.luckyPerRank*m[build.lucky],
    mark:2.8+t.markSecondsPerRank*m[build.element],
    life:lifeMax(p),shield:shieldMax(p),speed:heroes[p.hero].speed*(p.ads?.72:1),
    skill:skillCD(p),tactic:tacticCD(p),dash:dashStyle(p).cd,
    load:loadTime(p,true),cap:gearCap(p)
  }
}

// The projection is UI artwork, not collision geometry. All paths are static.
const silhouettes=[
 'M5 18H17L28 13H57L63 16H82V19H106V24H80L73 28H53L59 39H47L43 28H34L30 38H22L25 25L5 30ZM33 12V8H54V12Z',
 'M5 22L26 16H59L64 13H102V19H107V25H76V29H48V25H39L34 36H25L27 26L5 36Z',
 'M3 18H22L33 13H62V17H85V19H109V23H79V26H55L50 33H42V27H31L27 36H19L22 25L3 30ZM34 6H59V12H34Z',
 'M3 14H24L34 10H56L66 14L107 11L88 18H48L44 22H91L107 28L62 26H49L40 36H32V26H22L3 31Z',
 'M5 16H26L41 10H57L66 15L99 10L90 17L107 20L90 23L99 30L66 25L56 31L44 29L40 37H29L31 25H6Z',
 'M5 18H23L29 13H48V8H89V12H101V29H90V33H48V29H39L35 38H24L26 25H5Z',
 'M13 22L43 11L58 3L93 6L60 11L50 19L103 13L84 22L50 27L90 35L55 34L34 29Z',
 'M4 22L22 17L33 8H62L68 15H100L109 21L98 26H56L47 32H37L33 37H23L28 25L4 30Z',
 'M4 16H25V11H56V14H90V17H105V22H82V27H54L59 36H47L43 26H32L29 35H18L22 25H4Z',
 'M4 35L31 25L28 17L37 23Q65 18 107 3Q78 22 39 29L44 37L34 29L7 39Z',
 'M4 19L26 14H43L50 7H75L82 14H102V28H74L66 35H52L43 27H35L29 37H19L23 26L4 30Z',
 'M4 17L24 11H56L70 16L96 4L86 15L109 20L86 25L96 36L70 25L52 29H43L36 38H24L29 26H4Z'
]
export function gunGlyph(id){
  const shape=silhouettes[id]??silhouettes[0]
  return '<svg viewBox="0 0 112 42" aria-hidden="true" class="qm-silhouette"><path d="'+shape+'" fill="currentColor"/>'+
    '<path d="M32 19H51M55 19H63M26 24H31" fill="none" stroke="#132333" stroke-width="2.8"/></svg>'
}
