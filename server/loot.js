import {guns} from '../shared/weapons.js'
import {cancelTrigger} from '../shared/rules.js'
import {affixPools,lootAct,lootTuning,upgradeLimit,isSlot,validateLoadout,gearItem,gearCap,
  canResonate,validResonance,smithPrice} from '../shared/loot.js'

const t=lootTuning,MAX=Number.MAX_SAFE_INTEGER,ids=guns.map(g=>g.id)
const seats=new WeakMap(),serials=new WeakMap()
const kitOf=p=>Number.isSafeInteger(p?.kit)&&p.kit>=0?p.kit:0
const coinsOf=p=>Number.isSafeInteger(p?.coins)&&p.coins>=0?Math.min(t.coinCap,p.coins):0
const actOf=room=>lootAct(room.act??room.zone)
const scope=room=>`${room.run??0}:${room.act??0}:${room.zone??0}`
const inZone=(state,room)=>state.room===room&&state.scope===scope(room)
const active=room=>room?.phase==='play'||room?.phase==='forge'
export const lootRevision=p=>seats.get(p)?.rev??0
const touch=p=>{const state=seats.get(p);if(state)state.rev++}

export function initKit(p,wanted){
  p.loadout=validateLoadout(wanted)
  p.gear=p.loadout.map(gun=>({gun,level:0,rarity:0,affix:0}))
  p.gun=isSlot(p.gun)?p.gun:0
  p.ammo=p.loadout.map((_,slot)=>gearCap(p,slot))
  p.kit=Math.min(MAX,kitOf(p)+1)
  p.coins=0;p.offers=[];p.resonance=null
  seats.set(p,{mastery:ids.map(()=>0),riskId:0,rev:0})
  return p
}

// Run.begin calls this for every initialized seat, including reserved seats.
// Re-entering the same scope is harmless and does not reopen the risk action.
export function beginLootZone(room,p){
  const state=seats.get(p)
  if(!room||!state||inZone(state,room))return
  state.room=room;state.scope=scope(room);state.riskId=0
  p.offers=[];touch(p)
}

export function grantCoins(p,n){
  const balance=coinsOf(p)
  if(p&&Number.isSafeInteger(n)&&n>0&&balance<t.coinCap){p.coins=Math.min(t.coinCap,balance+n);touch(p)}
  return coinsOf(p)
}

// Only this injected stream is used. Clamp endpoint/bad samples without
// rejection sampling; every pool has a bounded number of draws.
function roll(room){
  const n=typeof room.lootRand==='function'?room.lootRand():0
  return Number.isFinite(n)?Math.max(0,Math.min(1-Number.EPSILON,n)):0
}
const pick=(room,pool)=>pool[Math.floor(roll(room)*pool.length)]
const serial=room=>serials.get(room)??0
function addOffers(room,p,state,items){
  const start=serial(room),added=items.map((item,i)=>({id:start+i+1,...item}))
  serials.set(room,start+items.length)
  const queue=[...p.offers,...added]
  while(queue.length>t.maxOffers)queue.splice(queue.findIndex(o=>o.id!==state.riskId),1)
  p.offers=queue;touch(p)
  return added.map(o=>({...o}))
}

const rewards={
  kill:{coins:1,count:0,quality:0},elite:{coins:3,count:1,quality:.12},
  encounter:{coins:5,count:2,quality:0},guardian:{coins:8,count:2,quality:.18},
  hunt:{coins:8,count:2,quality:.28}
}
const maxRarity=[1,2,2,3]
function rewardItem(room,state,pool,act,quality){
  const gun=pick(room,pool),level=Math.max(state.mastery[gun],act+Number(roll(room)>=.58-quality))
  const score=roll(room)+act*.13+quality
  const rarity=Math.min(maxRarity[act],score>=1.34?3:score>=.92?2:score>=.53?1:0)
  const affix=rarity?pick(room,affixPools[rarity]):0
  return {gun,level,rarity,affix}
}

// Invoke once per earned reward, on each recipient seat as appropriate.
// 'kill'/'elite' are alternatives; 'encounter', 'guardian', 'hunt' pay completion.
// A two-offer reward shows one familiar model and one not currently equipped.
export function giveOffers(room,p,source){
  const state=seats.get(p)
  if(!active(room)||!state||typeof source!=='string'||!Object.hasOwn(rewards,source))return []
  const {coins,count,quality}=rewards[source]
  beginLootZone(room,p)
  grantCoins(p,coins)
  if(!count||serial(room)>MAX-count)return []
  const act=actOf(room),pools=count===1?[ids]:[p.loadout,ids.filter(gun=>!p.loadout.includes(gun))]
  return addOffers(room,p,state,pools.map(pool=>rewardItem(room,state,pool,act,quality)))
}

function install(p,slot,item){
  p.loadout[slot]=item.gun;p.gear[slot]=item
  p.ammo[slot]=gearCap(p,slot)
  if(p.resonance&&!validResonance(p))p.resonance=null
  if(slot!==p.gun)return
  // Abort the old weapon's in-hand actions without skipping existing recovery.
  cancelTrigger(p)
  Object.assign(p,{reload:0,reloadSpan:0,ads:false,focus:0,charge:0,flash:0,
    prime:false,bursts:0,series:0,focusId:0,focusUntil:0})
  p.swap=Math.max(.225,Number.isFinite(p.swap)?p.swap:0)
  p.refire=Math.max(.176,Number.isFinite(p.refire)?p.refire:0)
}
export function claimOffer(room,p,id,slot){
  const state=seats.get(p)
  if(!active(room)||!state||!inZone(state,room)||!Number.isSafeInteger(id)||id<1||!isSlot(slot)||kitOf(p)===MAX)return false
  const offer=p.offers.find(o=>o.id===id)
  if(!offer||p.loadout.some((gun,i)=>gun===offer.gun&&i!==slot))return false
  const {gun,level,rarity,affix}=offer,old=p.gear[slot]
  if(old.gun===gun&&old.level===level&&old.rarity===rarity&&old.affix===affix)return false
  install(p,slot,{gun,level,rarity,affix})
  p.offers=p.offers.filter(o=>o.id!==id)
  p.kit=kitOf(p)+1
  return true
}

function risk(room,p,state,balance,act){
  if((inZone(state,room)&&state.riskId)||!Number.isFinite(p.hp)||p.hp-t.riskHP<t.minRiskHP||serial(room)===MAX)return false
  const floor=upgradeLimit(act),rarity=act===0?2:3
  const pool=ids.filter(gun=>{
    const own=p.loadout.indexOf(gun),level=Math.max(floor,state.mastery[gun])
    return p.gear.some((item,slot)=>(own<0||slot===own)&&level>=item.level&&rarity>=item.rarity&&
      (level>item.level||rarity>item.rarity))
  })
  if(!pool.length)return false
  const gun=pick(room,pool),level=Math.max(floor,state.mastery[gun]),affix=pick(room,affixPools[rarity])
  beginLootZone(room,p)
  const [offer]=addOffers(room,p,state,[{gun,level,rarity,affix}])
  state.riskId=offer.id;p.coins=balance;p.hp-=t.riskHP
  return true
}

// 'element'/'reload' take two slot indices. 'resonance' also accepts an
// explicit sixth argument for the mode (defaults to 'element').
export function smith(room,p,action,slot,other,mode='element'){
  const state=seats.get(p)
  if(room?.phase!=='forge'||!state)return false
  if(action==='resonance'){
    if(mode!=='element'&&mode!=='reload')return false
    action=mode
  }
  const act=actOf(room),price=smithPrice(p,action,slot,act),coins=coinsOf(p)
  if(price===null||coins<price)return false
  if(action==='risk')return risk(room,p,state,coins-price,act)
  if(kitOf(p)===MAX)return false
  if(action==='element'||action==='reload'){
    if(!canResonate(p,action,slot,other))return false
    const a=Math.min(slot,other),b=Math.max(slot,other)
    if(p.resonance?.mode===action&&p.resonance.slots?.[0]===a&&p.resonance.slots?.[1]===b)return false
    p.resonance={mode:action,slots:[a,b]}
  }else{
    const item={...p.gear[slot]}
    if(action==='upgrade'){
      item.level++
      state.mastery[item.gun]=item.level
      // Offer previews and actual claims agree even when a drop predates the imprint.
      p.offers=p.offers.map(o=>o.gun===item.gun&&o.level<item.level?{...o,level:item.level}:o)
    }else item.affix=pick(room,affixPools[item.rarity].filter(a=>a!==item.affix))
    install(p,slot,item)
  }
  p.coins=coins-price;p.kit=kitOf(p)+1
  return true
}

// The caller sends this only to the owning seat. No mutable references escape.
export function lootState(p){
  const state=seats.get(p),loadout=validateLoadout(p?.loadout)
  return {loadout,gear:loadout.map((gun,slot)=>{
    const item=gearItem(p,slot)
    return item?.gun===gun?{gun,level:item.level,rarity:item.rarity,affix:item.affix}:{gun,level:0,rarity:0,affix:0}
  }),kit:kitOf(p),coins:coinsOf(p),offers:state?p.offers.map(o=>({...o})):[],
  mastery:state?.mastery.slice()??ids.map(()=>0),riskUsed:!!state?.riskId,
  resonance:validResonance(p)?{mode:p.resonance.mode,slots:p.resonance.slots.slice()}:null}
}
