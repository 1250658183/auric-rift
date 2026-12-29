import {boons,cap,line,lifeMax,point,rescueTarget,shieldMax} from '../shared/rules.js'
import {groundPosition,canClaimGround} from '../shared/ground-loot.js'
import {build,draftable,constellations as sets,pieceCount} from '../shared/buildcraft.js'
import {torsoHeight} from '../shared/guardians.js'

// Newly earned ordinary folios can travel once. Copied late-join ranks,
// cursed pacts and transferred books may never be printed again.
const trades=new WeakMap()
export function resetTrades(p){trades.delete(p)}
export function tradeIds(p){return [...(trades.get(p)?.keys()??[])]}
function clampVitals(p){
  p.hp=Math.min(p.hp,lifeMax(p))
  p.sh=Math.min(p.sh,shieldMax(p))
  p.ammo=p.ammo.map((v,i)=>Math.min(v,cap(p,i)))
}
export function acceptBoon(p,n,transfer=false){
  if(!draftable(p,n)||!(p.hp>0))return false
  p.mods[n]=(p.mods[n]??0)+1
  clampVitals(p)
  if(!transfer&&boons[n].kind==='boon'){
    if(n===5)p.sh=shieldMax(p)
    if(n===11)p.hp=lifeMax(p)
    if(!trades.has(p))trades.set(p,new Map())
    const inventory=trades.get(p)
    inventory.set(n,(inventory.get(n)||0)+1)
  }
  return true
}

// One hunt per map. Keep its receipt off the wire and reserve a separate
// ground slot so a crowded camp can't displace either source of loot.
const huntRewards=new WeakMap()
function spawn(room,origin,boon,donor,hunt=false){
  const at=groundPosition(room.map,origin)
  const bonus=huntRewards.get(room)?.book
  if(!at||!hunt&&room.drops.filter(d=>d.kind==='relic'&&d.life>0&&d.id!==bonus).length>=8)return false
  const book={...at,kind:'relic',boon,donor,id:room.uid(),life:85}
  room.drops.push(book)
  return book
}
function besideKill(room,e,boon,hunt=false){
  const origin={x:e.x,y:e.base??e.y,z:e.z}
  const side={...origin,x:origin.x+(hunt?-1.5:1.5)}
  return line(point(origin,.45),point(side,.45),room.map)&&spawn(room,side,boon,undefined,hunt)||
    spawn(room,origin,boon,undefined,hunt)
}
function huntBoon(room){
  // A missing set piece beats an upgrade. An immediate 2/4-piece bonus
  // beats any partial progress. Break ties by the number of eligible seats.
  const players=room.online,pool=[]
  let best=0
  for(const set of Object.values(sets))for(const i of set.pieces){
    if(boons[i].kind!=='boon')continue
    let progress=0,eligible=0
    for(const q of players){
      if(!draftable(q,i))continue
      eligible++
      if(q.mods[i])continue
      const n=pieceCount(q,set)
      progress=Math.max(progress,n===1||n===3?3:n===2?2:1)
    }
    const score=progress*(players.length+1)+eligible
    if(!eligible||score<best)continue
    if(score>best){pool.length=0;best=score}
    pool.push(i)
  }
  // Rotate equally good candidates without consuming any random stream.
  if(pool.length)return pool[room.hunt.leader%pool.length]
}

// Separate deterministic stream: inspecting or taking a book never advances
// enemy composition, weapon rarity or the blessing draw.
export function dropRelic(room,p,e){
  if(room.hunt&&e.id===room.hunt.leader){
    if(!e.elite||e.hp!==0||huntRewards.get(room)?.leader===e.id)return
    const boon=huntBoon(room)
    const book=boon!==undefined&&besideKill(room,e,boon,true)
    huntRewards.set(room,{leader:e.id,book:book?.id})
    if(book)room.event('pursuit',{label:'猎钟秘卷已掉落 · '+boons[boon].name})
  }
  if(!e.elite&&e.kind!=='titan'&&room.fallen!==1)return
  if(room.travel.length||room.relicGroup===room.group)return
  // Outposts 1/3 give safe folios. The more dangerous pushes offer pacts.
  const safe=room.group===1||room.group===3
  const pool=boons.flatMap((b,i)=>b.kind===(safe?'boon':'relic')&&draftable(p,i)?[i]:[])
  if(!pool.length)return
  const pick=pool[Math.floor(room.relicRand()*pool.length)]
  if(besideKill(room,e,pick))room.relicGroup=room.group
}
const allowed=(room,p)=>room.players.includes(p)&&p.online&&Number.isFinite(p.hp)&&p.hp>0&&
  !room.paused&&!room.wait&&(room.phase==='play'||room.phase==='forge')
export function claimBook(room,p,id,n,confirm){
  if(!allowed(room,p)||!Number.isSafeInteger(id)||!draftable(p,n))return false
  const d=room.drops.find(f=>f.kind==='relic'&&f.id===id&&f.boon===n&&f.life>0)
  if(!d||d.donor===p.id||boons[n].kind==='relic'&&confirm!==true)return false
  if(!canClaimGround(room,p,{ground:d,expires:room.time+d.life}))return false
  if(!acceptBoon(p,n,d.donor!==undefined))return false
  d.life=0
  room.drops=room.drops.filter(v=>v!==d)
  room.syncDraft(p)
  room.event('confluence',{by:p.id,label:'获得 · '+boons[n].name,pos:point(d,.55)})
  return true
}
export function shareBook(room,p,n,rank){
  const inventory=trades.get(p)
  if(!allowed(room,p)||room.solo||!inventory?.has(n)||rank!==p.mods[n]||!(rank>0)||
    rescueTarget(p,room.players,room.map)||!room.online.some(q=>q!==p&&draftable(q,n)))return false
  if(!spawn(room,p,n,p.id))return false
  if(inventory.get(n)===1)inventory.delete(n)
  else inventory.set(n,inventory.get(n)-1)
  p.mods[n]--
  clampVitals(p)
  room.event('confluence',{by:p.id,label:'分享 · '+boons[n].name,pos:point(p,.55)})
  return true
}

// Effects use the same server-side cover and damage ledger as gun impacts.
// Only direct weapon hits enter the set callbacks. No recursive procs from
// echoes / refractions / burn damage, no mark borrowing or ult refunds.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const center=e=>point(e,torsoHeight(e))
function nearby(room,origin,radius,skip){
  return room.enemies.filter(e=>e!==skip&&e.hp&&!e.post&&e.phase!=='spawn'&&
    distance(origin,center(e))<=radius&&line(origin,center(e),room.map))
    .sort((a,b)=>distance(center(a),origin)-distance(center(b),origin)||a.id-b.id)
}
const signal=(room,p,label,pos)=>room.event('confluence',{by:p.id,label,pos})
function lance(room,p,harm,origin,target,amount,element){
  room.event('bolt',{by:p.id,from:origin,to:center(target),hero:{shock:0,ember:1,frost:2}[element]})
  harm(room,p,target,amount,false,'confluence',{element,origin})
}
function shatterMissiles(room,p,o,count){
  const removable=room.projectiles.filter(b=>distance(o,b)<5&&line(o,b,room.map))
    .sort((a,b)=>distance(o,a)-distance(o,b)).slice(0,count)
  for(const b of removable){
    room.event('intercept',{by:p.id,pos:point(b)})
    room.projectiles.splice(room.projectiles.indexOf(b),1)
  }
}
const effects=new WeakMap()
function state(room,p){
  let v=effects.get(p)
  if(!v||v.run!==room.run||v.zone!==room.zone){
    v={run:room.run,zone:room.zone,storm:0,prism:0,hearth:0,overdrive:0,crystal:0}
    effects.set(p,v)
  }
  return v
}

export function dashEcho(room,p,o,harm){
  if(p.mods[build.lightframe])shatterMissiles(room,p,o,1)
  if(p.mods[build.momentum]){
    const [foe]=nearby(room,o,15)
    if(foe)lance(room,p,harm,o,foe,32,'frost')
  }
  const count=pieceCount(p,sets.mirage)
  if(count<2)return
  state(room,p).echo={o,left:count>=4?3:1,next:room.time+.18}
  room.event('blast',{by:p.id,pos:o,r:1.6})
  signal(room,p,'风影 · 留形',o)
}
export function reloadEcho(room,p,empty){
  const o=point(p,1.24)
  if(p.mods[build.heavy])shatterMissiles(room,p,o,3)
  if(empty&&p.mods[build.chamber]){
    state(room,p).sentry={o,left:2,next:room.time+.12}
    signal(room,p,'紧膛 · 回声',o)
  }
}
export function stepEcho(room,p,harm){
  const v=effects.get(p)
  if(!v)return
  if(!p.hp||v.run!==room.run||v.zone!==room.zone){effects.delete(p);return}
  if(!v.echo&&!v.sentry)return
  for(const key of ['echo','sentry']){
    const t=v[key]
    if(!t||t.next>room.time)continue
    if(room.time-t.next<.4){
      const [foe]=nearby(room,t.o,20)
      if(foe)lance(room,p,harm,t.o,foe,key==='echo'?62:35,key==='echo'?'frost':'shock')
    }
    t.next=room.time+.28
    if(!--t.left)v[key]=null
  }
}
function arc(room,p,e,harm,v,key,element,maxRange){
  const count=pieceCount(p,sets[key])
  if(count<2||room.time<v[key])return
  const o=center(e),storm=key==='storm'
  const adjacent=nearby(room,o,maxRange,e).slice(0,storm&&count>=4?4:2)
  if(!adjacent.length&&(count<4||!e.hp))return
  v[key]=room.time+(storm?.85:1.05)
  signal(room,p,storm?'雷织 · 连闪':'猎镜 · 折光',o)
  for(const f of adjacent)if(f.hp)lance(room,p,harm,o,f,storm?58:40,element)
  if(count>=4&&e.hp){
    const from=adjacent.length?center(adjacent[0]):point(e,torsoHeight(e)+.6)
    if(line(from,o,room.map))lance(room,p,harm,from,e,storm?78:65,element)
  }
}
function hearth(room,p,o,harm,v){
  const count=pieceCount(p,sets.hearth)
  if(count<2||v.hearth>room.time)return
  let aid=false
  for(const q of room.players){
    const to=point(q,1.16)
    if(!q.online||!q.hp||q.sh>=shieldMax(q)||distance(o,to)>16||!line(o,to,room.map))continue
    q.sh=Math.min(shieldMax(q),q.sh+12)
    room.event('bolt',{by:p.id,from:o,to,hero:1})
    aid=true
  }
  if(!aid&&count<4)return
  v.hearth=room.time+.8
  signal(room,p,'炉心 · 薪火',o)
  if(count>=4){
    room.event('blast',{by:p.id,pos:o,r:5})
    for(const f of nearby(room,o,5).slice(0,4))if(f.hp)lance(room,p,harm,o,f,60,'ember')
  }
}
export function onDirect(room,p,e,harm,weak,reaction,broken,kill){
  if(!p.hp||!p.online)return
  const v=state(room,p)
  // A challenge links survivors only. Shoot into the formation before it
  // disperses. One proc per shooter interval, not per shotgun pellet.
  const bound=f=>f.forgeLink?.by===p.id&&f.forgeLink.until>room.time
  if(bound(e)&&!(v.linkUntil>room.time)){
    const o=center(e),targets=nearby(room,o,7,e).filter(bound).slice(0,2)
    if(targets.length){
      v.linkUntil=room.time+.56
      room.event('blast',{by:p.id,pos:o,r:1.3})
      for(const target of targets)if(target.hp)lance(room,p,harm,o,target,128,'ember')
    }
  }
  if(p.mods[build.overdrive]&&!p.sh&&p.healWait>0&&v.overdrive<=room.time){
    v.overdrive=room.time+2
    const o=point(p,1.3)
    room.event('blast',{by:p.id,pos:o,r:6})
    for(const f of nearby(room,o,6).slice(0,3))if(f.hp)lance(room,p,harm,o,f,38,'shock')
  }
  if(broken&&p.mods[build.breaker]){
    p.sh=Math.min(shieldMax(p),p.sh+10)
    room.event('bolt',{by:p.id,from:center(e),to:point(p,1.2),hero:0})
  }
  if(weak&&kill&&p.mods[build.hawkeye])p.dash=0
  if(reaction==='shatter'&&p.mods[build.crystal]&&room.time>=v.crystal){
    const [foe]=nearby(room,center(e),10,e)
    if(foe){v.crystal=room.time+1;lance(room,p,harm,center(e),foe,55,'frost')}
  }
  if(weak)arc(room,p,e,harm,v,'prism','frost',10)
  if(reaction)arc(room,p,e,harm,v,'storm','shock',12)
  if(kill)hearth(room,p,center(e),harm,v)
}
export function spreadFire(room,p,e,harm){
  if(!p.hp||!p.online||!p.mods[build.pyre])return
  const [foe]=nearby(room,center(e),7,e)
  if(foe)lance(room,p,harm,center(e),foe,36,'ember')
}
