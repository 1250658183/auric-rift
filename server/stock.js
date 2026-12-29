import {guns,boons} from '../shared/rules.js'
import {draftable} from '../shared/buildcraft.js'
import {affixPool,lootAct} from '../shared/loot.js'

// A private quote number is valid for one seat and shelf only. Never take a
// price, level, affix or bonus from a network request. The shelf has its own
// entropy so browsing cannot alter combat, draft or ground reward rolls.
const serials=new WeakMap()
export function ticket(room){
  const n=(serials.get(room)??0)+1
  serials.set(room,n)
  return n
}

export function stock(room,p,state,refreshes=0){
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
  const models=guns.map(g=>g.id).filter(id=>!p.loadout.includes(id))
  for(const rarity of [2,3]){
    const gun=take(models),affix=take([...affixPool(gun,rarity)])
    add('gun',(rarity===2?16:25)+3*act,{gun,rarity,affix,level:Math.max(act+1,state.mastery[gun])})
  }
  add('upgrade',10+act*2)
  return {rev:ticket(room),price:Math.min(16,5+3*refreshes),refreshes,items,recast:state.market?.recast??null}
}

export function copyMarket(market){
  if(!market)return null
  return {rev:market.rev,price:market.price,items:market.items.map(item=>({...item})),
    recast:market.recast?{...market.recast}:null}
}
