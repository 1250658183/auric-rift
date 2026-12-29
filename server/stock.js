import {guns,boons} from '../shared/rules.js'
import {draftable} from '../shared/buildcraft.js'
import {lootAct} from '../shared/loot.js'
import {rollAttributes} from '../shared/market.js'

// A private quote number is valid for one seat and shelf only. Never take a
// price, level, affix or bonus from a network request. The shelf has its own
// entropy so browsing cannot alter combat, draft or ground reward rolls.
const serials=new WeakMap()
export function ticket(room){
  const n=(serials.get(room)??0)+1
  serials.set(room,n)
  return n
}

// Keep a seat-local, bounded discovery order across zone transitions. A
// reconnect must not reshuffle the shop or change the next encounter drop.
// The catalog is append-only: 0–11 are the original expedition weapons.
export const newModel=id=>id>=12
export function rememberModel(state,id){
  const old=state.seen.indexOf(id)
  if(old>=0)state.seen.splice(old,1)
  state.seen.push(id)
}
export function preferFresh(pool,avoid){
  const fresh=pool.filter(id=>!avoid.includes(id))
  return fresh.length?fresh:pool
}
export function candidates(state,pool,avoid){
  const eligible=preferFresh(pool,avoid)
  const unseen=eligible.filter(id=>!state.seen.includes(id))
  if(unseen.length)return unseen
  // Once the pool is exhausted, sample from the least recent third.
  return state.seen.filter(id=>eligible.includes(id)).slice(0,Math.ceil(eligible.length/3))
}

export function stock(room,p,state,allies=[],refreshes=0){
  const act=lootAct(room.act??room.zone)
  const take=pool=>{
    const value=room.marketRand?.()??0
    const index=Math.min(pool.length-1,Math.max(0,Math.floor(value*pool.length)||0))
    return pool.splice(index,1)[0]
  }
  const items=[],add=(kind,price,fields)=>items.push({id:ticket(room),kind,price,sold:false,...fields})
  add('heal',5,{hp:45,sh:30})
  const available=boons.map((_,i)=>i).filter(i=>boons[i].kind==='relic'&&draftable(p,i))
  const all=boons.map((_,i)=>i).filter(i=>boons[i].kind==='relic')
  for(let k=0;k<2;k++){
    const boon=take(available.length?available:all.filter(i=>!items.some(item=>item.boon===i)))
    add('relic',12+2*act,{boon,sold:!draftable(p,boon)})
  }
  // A collector's find and a classic with a complementary element. Alternate
  // price tiers across seats, acts and paid refreshes. Each purchase can
  // therefore form an elemental resonance with the other item on its shelf.
  const previous=state.market?.items.filter(i=>i.kind==='gun').map(i=>i.gun)??[]
  const models=guns.map(g=>g.id).filter(id=>!p.loadout.includes(id)&&!previous.includes(id))
  const nearby=p.offers.map(o=>o.gun)
  const choose=pool=>take(preferFresh(candidates(state,pool,nearby),allies))
  const discovery=choose(models.filter(newModel))
  const classic=choose(models.filter(id=>!newModel(id)&&guns[id].element!==guns[discovery].element))
  const pair=(act+refreshes+(p.slot??0))%2?[classic,discovery]:[discovery,classic]
  for(const [i,gun] of pair.entries()){
    const rarity=i+2,attributes=rollAttributes(gun,rarity,room.marketRand?.())
    add('gun',(rarity===2?16:25)+3*act,{gun,rarity,...attributes,level:Math.max(act+1,state.mastery[gun])})
    rememberModel(state,gun)
  }
  add('upgrade',10+act*2)
  return {rev:ticket(room),price:Math.min(16,5+3*refreshes),refreshes,items,recast:refreshes?state.market.recast:null}
}

export function copyMarket(market){
  if(!market)return null
  return {rev:market.rev,price:market.price,items:market.items.map(item=>({...item})),
    recast:market.recast?{...market.recast}:null}
}
