import {SIDEARM} from '../shared/weapons.js'
import {boons,heroes,lifeMax,shieldMax,shotTime,loadTime,skillCD} from '../shared/rules.js'
import {build,buildTuning as t} from '../shared/buildcraft.js'
import {gearDamage,gearCap,weaponTrait} from '../shared/loot.js'
import {equippedGun} from '../shared/weapons.js'
import {dashStyle,tacticCD} from '../shared/disciplines.js'

// A replacement keeps neither the old instance nor its fixed bonus.
// Use the same explicit gain/loss wording on the ground and in the shop.
export function traitPreview(item,current){
  const next=weaponTrait(item),old=weaponTrait(current)
  if(!next&&!old)return null
  if(!next)return {label:'失去固定属性 · '+old.name,effect:old.short,lost:true}
  const change=old&&old.name!==next.name?old.name+' → ':''
  return {label:'固定 · '+change+next.name,effect:next.short,lost:false}
}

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
  // A full bow draw and a charged rail both start after recovery. The
  // sentry instead fires every half second once deployed; report one turret.
  const cycle=gun.primary==='sentry'?.5:shotTime(p)+(params.chargeTime??0)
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
 'M4 17L24 11H56L70 16L96 4L86 15L109 20L86 25L96 36L70 25L52 29H43L36 38H24L29 26H4Z',
 'M3 19L19 14H29L39 8H63L70 12H84L91 18L109 20L91 22L84 28H52L43 37H32L35 26H19L6 29ZM58 6L64 1H92L80 6ZM58 30H86L97 35H65Z',
 'M4 16L25 9H39L45 4H64L71 9H79V14H105V20H78L66 27H41L36 22H25L9 26ZM39 28L54 32L44 40L18 41ZM70 27L89 35L102 35L93 41L66 37L57 32Z',
 'M5 6Q25 2 43 13L54 11L44 4L69 12L60 15L102 18L111 21L102 24L60 27L69 30L44 38L54 31L43 29Q24 40 5 36L28 28L35 22H8L4 25V17L8 20H35L28 14Z',
 'M7 18L21 13H41L49 9L89 1L108 9L85 15L109 21L85 27L105 33L93 40L51 30H43L40 36H27L28 27L7 30Z',
 'M3 14L12 11H28L36 6H59L66 12H85L102 6L94 16L110 19L94 22L102 32L85 26H60L51 31H42L32 39H21L27 26H9Z',
 'M5 5H29L34 2H87L91 6H103L109 9L103 13H77L68 18H45L40 25H29L32 15H5ZM44 21H81L85 18H101V23H109V29H72L67 33H57L54 40H41L46 29H30L34 27H41Z'
]
const cutouts=[
 'M34 18L39 12H46L51 18L46 24H39ZM53 18L58 12H65L70 18L65 24H58ZM70 18L74 14H80L84 18L80 22H74Z',
 'M43 15L52 8L61 15L52 23ZM65 15H73V18H65ZM21 15H34V18H21Z',
 'M45 21L55 17L65 21L55 25ZM69 20H97V22H69Z',
 'M46 18L90 6L83 12ZM46 21L79 18L88 21L79 24ZM46 24L90 36L83 30Z',
 'M47 11L55 18L47 25L39 18ZM60 16L85 14V22L60 20ZM15 16H32V20H15Z',
 'M43 6H64V10H43ZM69 6H75V10H69ZM55 24H77V27H55ZM84 24H96V27H84Z'
]
export function gunGlyph(id){
  const shape=id===SIDEARM?'M23 7H84V10H91V20H58L51 27H40L36 39H21L28 20H20V10H23Z':silhouettes[id]??silhouettes[0],detail=cutouts[id-12]
  return '<svg viewBox="0 0 112 42" aria-hidden="true" class="qm-silhouette"><path d="'+shape+'" fill="currentColor"/>'+
    (detail?'<path d="'+detail+'" fill="#132333"/>':'<path d="M32 19H51M55 19H63M26 24H31" fill="none" stroke="#132333" stroke-width="2.8"/>')+'</svg>'
}
