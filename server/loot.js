import {guns,SIDEARM,expedition,combatSlot,stockMax,refillStock} from '../shared/weapons.js'
import {cancelTrigger,rescueTarget,lifeMax,shieldMax} from '../shared/rules.js'
import {rollAttributes,salvagePrice} from '../shared/market.js'
import {acceptBoon} from './confluence.js'
import {stock,copyMarket,ticket,newModel,rememberModel,candidates,preferFresh} from './stock.js'
import {groundPosition,canClaimGround} from '../shared/ground-loot.js'
import {affixPool,lootAct,lootTuning,upgradeLimit,isSlot,validateLoadout,gearItem,gearCap,
  canResonate,validResonance,smithPrice,weaponTrait} from '../shared/loot.js'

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
const cloneOffer=o=>({...o,...(o.ground?{ground:{...o.ground}}:{})})
function equipment(item){
  const {gun,level,rarity,affix}=item
  return {gun,level,rarity,affix,...(weaponTrait(item)?{trait:item.trait}:null)}
}
function clearReload(p,slot){
  for(const key of ['backgroundReload','backgroundSpan'])if(Array.isArray(p[key])){
    if(slot===undefined)p[key]=[0,0,0]
    else p[key][slot]=0
  }
}

// Live rooms supply one validated hero starter. Catalogue tools can still
// initialise three explicit models for isolated comparisons.
export function initKit(p,wanted){
  p.loadout=ids.includes(wanted)?[wanted,null,SIDEARM]:validateLoadout(wanted)
  if(expedition(p)){p.gun=0;refillStock(p)}
  else delete p.stock
  p.gear=p.loadout.map(gun=>({gun,level:0,rarity:0,affix:0}))
  p.gun=isSlot(p.gun)?p.gun:0
  p.ammo=p.loadout.map((_,slot)=>gearCap(p,slot))
  p.kit=Math.min(MAX,kitOf(p)+1)
  p.coins=0;p.offers=[];p.resonance=null;p.ammoRescue=[0,0,0]
  clearReload(p)
  seats.set(p,{mastery:ids.map(()=>0),seen:[],riskId:0,rev:0,reserve:[true,true,true]})
  return p
}

const displayed=state=>state.market.items.filter(i=>i.kind==='gun'&&!i.sold).map(i=>i.gun)
const offered=(p,state)=>[...p.offers.map(o=>o.gun),...displayed(state)]
function peerDisplays(room,p){
  return room.players.flatMap(q=>{
    const state=seats.get(q)
    return q!==p&&q.online&&state&&inZone(state,room)?displayed(state):[]
  })
}

// Run.begin calls this for every initialized seat, including reserved seats.
// Re-entering the same scope is harmless and does not reopen the risk action.
export function beginLootZone(room,p){
  const state=seats.get(p)
  if(!room||!state||inZone(state,room))return
  state.room=room;state.scope=scope(room);state.riskId=0
  p.offers=[]
  state.discovery=true
  state.market=stock(room,p,state,peerDisplays(room,p))
  touch(p)
}

// Only combat offers in the current private scope age on simulation time.
// The paid risk ID is protected even if a caller supplies expiry metadata.
export function expireOffers(room,p){
  const state=seats.get(p)
  if(!room||!state||!inZone(state,room)||!Number.isFinite(room.time))return 0
  const offers=p.offers.filter(o=>o.id===state.riskId||!o.ground||!Number.isFinite(o.expires)||o.expires>room.time)
  const removed=p.offers.length-offers.length
  if(removed){p.offers=offers;touch(p)}
  return removed
}

export function grantCoins(p,n){
  const balance=coinsOf(p)
  if(p&&Number.isSafeInteger(n)&&n>0&&balance<t.coinCap){p.coins=Math.min(t.coinCap,balance+n);touch(p)}
  return coinsOf(p)
}

export function spendCoins(p,n){
  if(!seats.has(p)||!Number.isSafeInteger(n)||n<=0||coinsOf(p)<n)return false
  p.coins-=n;touch(p)
  return true
}

// Only this injected stream is used. Clamp endpoint/bad samples without
// rejection sampling; every pool has a bounded number of draws.
function roll(room){
  const n=typeof room.lootRand==='function'?room.lootRand():0
  return Number.isFinite(n)?Math.max(0,Math.min(1-Number.EPSILON,n)):0
}
const pick=(room,pool)=>pool[Math.floor(roll(room)*pool.length)]
const serial=room=>serials.get(room)??0
// Two separate slots for incoming gifts prevent another player from
// displacing a teammate's private drops or their paid risk offer.
const incoming=(p,o)=>o.sharedBy!==undefined&&o.sharedBy!==p.id
function queueOffer(p,state,added){
  const queue=[...p.offers,...added]
  const personal=o=>!incoming(p,o)
  while(queue.filter(personal).length>t.maxOffers)
    queue.splice(queue.findIndex(o=>o.id!==state.riskId&&personal(o)),1)
  while(queue.filter(o=>incoming(p,o)).length>2)
    queue.splice(queue.findIndex(o=>incoming(p,o)),1)
  p.offers=queue
}
function addOffers(room,p,state,items){
  const start=serial(room),added=items.map((item,i)=>({id:start+i+1,...item}))
  serials.set(room,start+items.length)
  queueOffer(p,state,added);touch(p)
  return added.map(cloneOffer)
}

const rewards={
  kill:{coins:1,count:0,quality:0},elite:{coins:3,count:1,quality:.12},
  encounter:{coins:5,count:2,quality:0},guardian:{coins:8,count:2,quality:.18},
  hunt:{coins:8,count:2,quality:.28},bounty:{coins:12,count:1,quality:1}
}
const maxRarity=[1,2,2,3]
function rewardItem(room,state,pool,act,quality){
  const gun=pick(room,pool),level=Math.max(state.mastery[gun],act+Number(roll(room)>=.58-quality))
  const score=roll(room)+act*.13+quality
  const rarity=Math.min(maxRarity[act],score>=1.34?3:score>=.92?2:score>=.53?1:0)
  return {gun,level,rarity,...rollAttributes(gun,rarity,rarity?roll(room):0,act>0)}
}

// Invoke once per earned reward, on each recipient seat as appropriate.
// 'kill'/'elite' are alternatives; 'encounter', 'guardian', 'hunt' pay completion.
// A two-offer reward shows one familiar model and one not currently equipped.
export function giveOffers(room,p,source,origin){
  const state=seats.get(p)
  if(!active(room)||!state||typeof source!=='string'||!Object.hasOwn(rewards,source))return []
  const {coins,count,quality}=rewards[source]
  beginLootZone(room,p)
  grantCoins(p,coins)
  if(!count||serial(room)>MAX-count)return []
  const avoid=offered(p,state)
  const offKit=ids.filter(id=>!p.loadout.includes(id))
  // Prefer models the squad can actually trade. Personal discovery always
  // comes first, then avoid simultaneous duplicates, then allies' shelves.
  const nearby=room.players.flatMap(q=>q===p||!q.online?[]:q.offers?.map(o=>o.gun)??[])
  const pool=count===1?offKit:offKit.filter(id=>newModel(id)===state.discovery)
  const choice=preferFresh(preferFresh(candidates(state,pool,avoid),nearby),peerDisplays(room,p))
  // Every zone opens with a chance to change playstyle, irrespective of the
  // loadout. Alternate discoveries with classics; single drops don't advance
  // that cadence. The second item can always replace the weapon in hand.
  const act=actOf(room),pools=count===1?[choice]:[candidates(state,p.loadout.filter(id=>ids.includes(id)),avoid),choice]
  const items=pools.map(pool=>{
    if(source!=='bounty')return rewardItem(room,state,pool,act,quality)
    const gun=pick(room,pool)
    return {gun,level:Math.max(state.mastery[gun],act+1),rarity:3,...rollAttributes(gun,3,roll(room))}
  })
  const ground=groundPosition(room.map,origin),expires=room.time+75
  if(!ground||!Number.isFinite(room.time)||room.time<0||!Number.isFinite(expires))return []
  for(const item of items)rememberModel(state,item.gun)
  if(count===2)state.discovery=!state.discovery
  return addOffers(room,p,state,items.map(item=>({...item,ground:{...ground},expires})))
}

function syncPair(p){
  if(expedition(p)){
    const [first,second,pistol]=p.gear
    pistol.level=second.gun===null?first.level:Math.min(first.level,second.level)
    if(!p.resonance||!validResonance(p)){
      const mode=canResonate(p,'element',0,1)?'element':canResonate(p,'reload',0,1)?'reload':null
      if(p.resonance||mode)clearReload(p)
      p.resonance=mode?{mode,slots:[0,1]}:null
    }
  }else if(p.resonance&&!validResonance(p)){p.resonance=null;clearReload(p)}
}
function install(p,slot,item,fresh=false){
  if(p.loadout[slot]!==item.gun&&Array.isArray(p.ammoRescue))p.ammoRescue[slot]=0
  p.loadout[slot]=item.gun;p.gear[slot]=equipment(item)
  const capacity=gearCap(p,slot)
  p.ammo[slot]=fresh||!p.stock?capacity:Math.min(capacity,p.ammo[slot])
  if(fresh&&p.stock)p.stock[slot]=stockMax(p,slot)
  clearReload(p,slot)
  syncPair(p)
  if(slot!==p.gun)return
  // Abort the old weapon's in-hand actions without skipping existing recovery.
  cancelTrigger(p)
  Object.assign(p,{vent:0,venting:false,heatRest:0,edge:0,reload:0,reloadSpan:0,ads:false,focus:0,charge:0,flash:0,
    prime:false,bursts:0,series:0,focusId:0,focusUntil:0})
  p.swap=Math.max(.225,Number.isFinite(p.swap)?p.swap:0)
  p.refire=Math.max(.176,Number.isFinite(p.refire)?p.refire:0)
}
export function claimOffer(room,p,id,slot){
  const state=seats.get(p)
  if(!active(room)||!state||!inZone(state,room)||!Number.isSafeInteger(id)||id<1||!isSlot(slot)||kitOf(p)===MAX)return false
  const offer=p.offers.find(o=>o.id===id)
  if(!offer||p.loadout.some((gun,i)=>gun===offer.gun&&i!==slot))return false
  if(offer.ground){if(!canClaimGround(room,p,offer))return false}
  else if(id!==state.riskId||room.phase!=='forge'||!p.online||!Number.isFinite(p.hp)||p.hp<=0||
    room.paused||room.wait||!Array.isArray(room.players)||rescueTarget(p,room.players,room.map))return false
  const {gun,level,rarity,affix}=offer,old=p.gear[slot]
  if(old.gun===gun&&old.level===level&&old.rarity===rarity&&old.affix===affix&&weaponTrait(old)===weaponTrait(offer))return false
  return replace(room,p,state,slot,offer)
}

function risk(room,p,state,balance,act){
  if((inZone(state,room)&&state.riskId)||!Number.isFinite(p.hp)||p.hp-t.riskHP<t.minRiskHP||serial(room)===MAX)return false
  const floor=upgradeLimit(act),rarity=act===0?2:3
  const pool=ids.filter(gun=>{
    const own=p.loadout.indexOf(gun),level=Math.max(floor,state.mastery[gun])
    return p.gear.some((item,slot)=>(!expedition(p)||slot<2)&&(own<0||slot===own)&&level>=item.level&&rarity>=item.rarity&&
      (level>item.level||rarity>item.rarity))
  })
  if(!pool.length)return false
  beginLootZone(room,p)
  const gun=pick(room,preferFresh(pool,offered(p,state)))
  const level=Math.max(floor,state.mastery[gun])
  rememberModel(state,gun)
  const [offer]=addOffers(room,p,state,[{gun,level,rarity,...rollAttributes(gun,rarity,roll(room))}])
  state.riskId=offer.id;p.coins=balance;p.hp-=t.riskHP
  return true
}

// 'element'/'reload' take two slot indices. 'resonance' also accepts an
// explicit sixth argument for the mode (defaults to 'element').
export function smith(room,p,action,slot,other,mode='element'){
  const state=seats.get(p)
  // Recasts must go through marketAction's quote-and-confirm path.
  if(room?.phase!=='forge'||!state||action==='recast'||room.paused||room.wait||!p.online||
    !Number.isFinite(p.hp)||p.hp<=0||state.room&&!inZone(state,room))return false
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
    clearReload(p)
  }else if(action==='upgrade')upgrade(p,state,slot)
  else return false
  p.coins=coins-price;p.kit=kitOf(p)+1;touch(p)
  return true
}

// The caller sends this only to the owning seat. No mutable references escape.
export function lootState(p){
  const state=seats.get(p),loadout=expedition(p)?p.loadout.slice():validateLoadout(p?.loadout)
  return {loadout,gear:loadout.map((gun,slot)=>{
    const item=gearItem(p,slot)
    return item?.gun===gun?equipment(item):{gun,level:0,rarity:0,affix:0}
  }),kit:kitOf(p),coins:coinsOf(p),offers:state?p.offers.map(cloneOffer):[],
  market:copyMarket(state?.market),
  mastery:state?.mastery.slice()??ids.map(()=>0),riskUsed:!!state?.riskId,
  resonance:validResonance(p)?{mode:p.resonance.mode,slots:p.resonance.slots.slice()}:null}
}

// The receiver's mastery is a floor. A shared pickup can be above a giver's
// floor on one seat without silently altering the other seats' gear.
function upgrade(p,state,slot){
  const item={...p.gear[slot],level:p.gear[slot].level+1}
  state.mastery[item.gun]=Math.max(state.mastery[item.gun],item.level)
  const adjust=o=>o.gun===item.gun&&o.level<item.level?{...o,level:item.level}:o
  p.offers=p.offers.map(adjust)
  if(state.market)state.market.items=state.market.items.map(adjust)
  install(p,slot,item)
}
function withdraw(room,p,o){
  p.offers=p.offers.filter(item=>item.id!==o.id)
  if(o.sharedBy===undefined)return
  for(const q of room.players){
    if(q===p||!q.offers?.some(item=>item.id===o.id))continue
    q.offers=q.offers.filter(item=>item.id!==o.id)
    touch(q)
  }
}
function publish(room,p,o){
  const peers=room.players.filter(q=>q!==p&&q.online&&seats.has(q)&&inZone(seats.get(q),room))
  if(!peers.length||o.sharedBy!==undefined)return false
  o.sharedBy=p.id
  for(const q of peers){
    const state=seats.get(q)
    const view=cloneOffer(o)
    view.level=Math.max(view.level,state.mastery[view.gun])
    queueOffer(q,state,[view]);touch(q)
  }
  room.event?.('lootMark',{by:p.id,gun:o.gun,pos:{...o.ground}})
  return true
}

// Toss the old gun into the player's view without sending it through
// cover or down through a bridge. Prefer an immediately reachable point.
function dropPoint(room,p){
  if(Number.isFinite(p.yaw)){
    const front={x:p.x+1.15*Math.sin(p.yaw),y:p.y+.45,z:p.z-1.15*Math.cos(p.yaw)}
    const ground=groundPosition(room.map,front)
    if(ground&&canClaimGround(room,p,{ground,expires:room.time+75}))return ground
  }
  return groundPosition(room.map,p)
}

function replace(room,p,state,slot,item,donate=false){
  if(!isSlot(slot)||expedition(p)&&slot===2||serial(room)>=MAX||p.loadout.some((gun,i)=>gun===item.gun&&i!==slot))return false
  // Existing pickup or camp centre is a safe fallback for airborne exchanges.
  const ground=dropPoint(room,p)??item.ground??
    (room.phase==='forge'&&groundPosition(room.map,room.map.points?.[room.site??0]))
  if(!ground)return false
  const old={...equipment(p.gear[slot]),dropped:true,ground:{...ground},expires:room.time+75,
    reserve:state.reserve[slot],stock:p.stock?.[slot],ammo:p.ammo[slot],rescue:p.ammoRescue[slot]}
  if(!item.kind&&!donate)withdraw(room,p,item)
  install(p,slot,item,true)
  // Picking up an exchanged gun must not mint a full magazine or reset
  // its legendary continuation timer, even when it changes hands.
  if(item.dropped){
    if(p.stock)p.stock[slot]=Math.min(p.stock[slot],item.stock??0)
    p.ammo[slot]=Math.min(p.ammo[slot],item.ammo)
    p.ammoRescue[slot]=Math.max(p.ammoRescue[slot],item.rescue)
  }
  state.reserve[slot]=!!item.reserve
  if(state.market.recast?.slot===slot){
    state.market.recast=null
    state.market.rev=ticket(room)
  }
  if(old.gun!==null){
    old.id=serial(room)+1;serials.set(room,old.id)
    queueOffer(p,state,[old])
    if(donate)publish(room,p,old)
  }
  p.kit=kitOf(p)+1;touch(p)
  return true
}

function swap(p,state,a,b){
  if(!combatSlot(p,a)||!combatSlot(p,b)||a===b)return false
  for(const arr of [p.gear,p.loadout,p.ammo,p.stock,p.ammoRescue,p.backgroundReload,p.backgroundSpan,state.reserve]){
    if(!Array.isArray(arr))continue
    const tmp=arr[a];arr[a]=arr[b];arr[b]=tmp
  }
  // Preserve what is actually in hand, including any ongoing reload.
  const moved=i=>i===a?b:i===b?a:i
  p.gun=moved(p.gun)
  if(p.resonance)p.resonance.slots=p.resonance.slots.map(moved).sort()
  if(state.market.recast)state.market.recast.slot=moved(state.market.recast.slot)
  p.kit++;touch(p)
  return true
}

function purchase(room,p,state,m){
  const item=state.market.items.find(i=>i.id===m.id)
  if(!item||item.sold||coinsOf(p)<item.price)return false
  if(item.kind==='gun'){
    if(!replace(room,p,state,m.slot,item))return false
  }else if(item.kind==='relic'){
    if(m.confirm!==true||!acceptBoon(p,item.boon))return false
    // Do not leave a capped choice in the current draft.
    room.syncDraft(p)
  }else if(item.kind==='heal'){
    if(p.hp>=lifeMax(p)&&p.sh>=shieldMax(p))return false
    p.hp=Math.min(lifeMax(p),p.hp+item.hp)
    p.sh=Math.min(shieldMax(p),p.sh+item.sh)
  }else if(item.kind==='upgrade'){
    const old=gearItem(p,m.slot)
    if(!combatSlot(p,m.slot)||!old||old.level>=upgradeLimit(actOf(room)))return false
    upgrade(p,state,m.slot)
    p.kit++
  }else return false
  item.sold=true
  p.coins-=item.price
  state.market.rev=ticket(room)
  touch(p)
  return true
}

function recast(room,p,state,m){
  const shop=state.market,quote=shop.recast
  if(m.action==='recast'){
    const price=smithPrice(p,'recast',m.slot,actOf(room))
    if(quote||price===null||coinsOf(p)<price)return false
    const gear=p.gear[m.slot]
    const pool=affixPool(gear.gun,gear.rarity).filter(a=>a!==gear.affix)
    if(!pool.length)return false
    shop.recast={id:ticket(room),slot:m.slot,affix:pick(room,pool)}
    p.coins-=price
  }else{
    if(!quote||m.id!==quote.id)return false
    if(m.action==='accept'){
      const item={...p.gear[quote.slot],affix:quote.affix}
      install(p,quote.slot,item);p.kit++
    }
    shop.recast=null
  }
  shop.rev=ticket(room);touch(p)
  return true
}

// The socket checks epoch and kit before calling. Each economic transaction
// also consumes one specific offer, shelf revision or paid recast quote.
export function marketAction(room,p,m){
  const state=seats.get(p)
  if(!m||!state||!active(room)||!inZone(state,room)||room.wait||room.paused||
    !room.players.includes(p)||!p.online||!Number.isFinite(p.hp)||p.hp<=0||kitOf(p)>=MAX||
    rescueTarget(p,room.players,room.map))return false
  if((m.run!==undefined&&m.run!==room.run)||(m.epoch!==undefined&&m.epoch!==room.epoch)||
    (m.kit!==undefined&&m.kit!==p.kit)||(m.rev!==undefined&&m.rev!==state.market.rev))return false
  if(m.action==='swap')return swap(p,state,m.slot,m.other)
  if(m.action==='donate'){
    if(!isSlot(m.slot)||!room.players.some(q=>q!==p&&q.online&&seats.has(q)&&inZone(seats.get(q),room)))return false
    const old=p.gear[m.slot]
    if(old.gun<3&&!old.level&&!old.rarity)return false
    if(expedition(p)){
      if(!combatSlot(p,m.slot)||!combatSlot(p,1))return false
      if(!replace(room,p,state,m.slot,{gun:null,level:0,rarity:0,affix:0},true))return false
      if(m.slot===0){
        // Keep the remaining gun in slot 1, including its actual ammo.
        for(const a of [p.gear,p.loadout,p.ammo,p.stock,p.ammoRescue,state.reserve]){
          const first=a[0];a[0]=a[1];a[1]=first
        }
        if(state.market.recast?.slot===1)state.market.recast.slot=0
      }
      if(p.gun!==2)p.gun=0
      syncPair(p)
      return true
    }
    const gun=[0,1,2].find(i=>!p.loadout.includes(i))??old.gun
    return replace(room,p,state,m.slot,{gun,level:0,rarity:0,affix:0,reserve:true,dropped:true,ammo:0,rescue:0},true)
  }
  if(m.action==='share'||m.action==='salvage'){
    const o=p.offers.find(item=>item.id===m.id)
    if(!o||!canClaimGround(room,p,o))return false
    if(m.action==='share'){
      if(!publish(room,p,o))return false
      touch(p)
      return true
    }
    const coins=Math.min(t.coinCap-coinsOf(p),salvagePrice(o))
    if(coins<=0)return false
    withdraw(room,p,o);grantCoins(p,coins)
    room.event?.('salvage',{by:p.id,coins,pos:{...o.ground}})
    return true
  }
  if(room.phase!=='forge')return false
  if(m.action==='buy')return purchase(room,p,state,m)
  if(m.action==='refresh'){
    const shop=state.market
    if(m.rev!==shop.rev||!spendCoins(p,shop.price))return false
    state.market=stock(room,p,state,peerDisplays(room,p),shop.refreshes+1)
    return true
  }
  if(['recast','accept','keep'].includes(m.action))return recast(room,p,state,m)
  return false
}
