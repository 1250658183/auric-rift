// Offline observations only. Run at repository root with Node 22.
import assert from 'node:assert/strict'
import {Run} from '../../server/run.js'
import {Player,lag,profiles} from '../../tests/balance-player.js'
import {lootState} from '../../server/loot.js'
import {guns,HZ} from '../../shared/rules.js'
import {affixPool,smithPrice,canResonate} from '../../shared/loot.js'
import {canClaimGround} from '../../shared/ground-loot.js'
import {salvagePrice} from '../../shared/market.js'
import {replayArmory} from '../../src/quartermaster.js'
import {breakTarget} from '../../src/formation-cues.js'

// Evaluate only the observed HUD suggestion. No assertion about hitting the
// target, damage, secondary fire, or usefulness of a non-aimed weapon.
function catalog(){
  const mob={id:3,hp:180,max:190,x:0,y:0,z:-10,yaw:Math.PI,phase:'wind',
    action:'banner',role:'banner',kind:'guard',progress:.5,beat:0,bank:0,cruise:0}
  const map={w:80,d:80,blocks:[]},h={owner:3,life:.68}
  const cues=guns.map(g=>{
    const p={x:0,y:0,z:0,gun:0,loadout:[g.id],ammo:[g.mag],reload:0,swap:0,refire:0}
    const hint=breakTarget(h,{mobs:[mob]},p,map,()=>[100,100],100,100)
    return hint?.interrupt?'weak':hint?'focus':'none'
  })
  const codes=new Set(),trios=new Set(),weakSlots=[0,0,0,0],examples=[]
  for(let i=0;i<1e6;i++){
    const code=String(i).padStart(6,'0'),ids=replayArmory(code)
    assert.equal(new Set(ids).size,3)
    const name=ids.join('-')
    if(codes.has(name))continue
    codes.add(name)
    const trio=ids.slice().sort((a,b)=>a-b).join('-')
    if(trios.has(trio))continue
    trios.add(trio)
    const n=ids.filter(id=>cues[id]==='weak').length
    weakSlots[n]++
    if(!n&&examples.length<3)examples.push([code,ids.map(id=>guns[id].name)])
  }
  const pools=guns.map(g=>affixPool(g.id,3))
  return {ordered:codes.size,unordered:trios.size,weakSlots,examples,
    hints:Object.fromEntries(guns.map(g=>[g.name,cues[g.id]])),
    legendaryPools:new Set(pools.map(pool=>pool.slice().sort().join('-'))).size,
    exclusive:guns.filter(g=>pools[g.id].some(a=>pools.filter(p=>p.includes(a)).length===1)).map(g=>g.name)}
}

function run(seed,seats){
  const room=new Run('OBS',seats===1,seed),pilots=new Map(),frames=[]
  for(let i=0;i<seats;i++){
    const p=room.join('P'+i,(i+seed)%3)
    pilots.set(p.id,new Player(seed,p.id,'regular',true))
  }
  room.start(0)
  const queue=room.queue.slice()
  const delay=lag+profiles.regular.reaction,links=new Map()
  let first=null
  // Inspect both actors at the moment the server emits cancel. Retain only
  // their observed state, without changing the production event or simulation.
  const states=new Map(),emit=room.event
  room.event=function(type,body){
    if(type==='formation'&&body?.intent==='cancel'&&body.partner){
      const actors=[body.owner,body.partner].map(id=>this.enemies.find(m=>m.id===id))
      states.set(body.id,actors.some(m=>!m)?'absent':actors.some(m=>m.hp<=0)?'dead':
        actors.some(m=>m.phase==='stun')?'stunned':'bothAlive')
    }
    return emit.call(this,type,body)
  }
  // Use the same delayed snapshots and policy as tests/balance-runs.js.
  // Do not open shops, pick up weapons, share, or sell before arrival.
  while(room.phase==='play'&&room.t<180*HZ){
    const t=room.t
    if(t%3===0){
      room.remember()
      const s=room.snapshot()
      frames.push({t,zone:s.zone,travel:s.travel,shots:s.shots.map(e=>({...e})),mobs:s.mobs.filter(e=>e.hp&&!e.post),
        players:s.players.map(({x,y,z,hp,id})=>({x,y,z,hp,id})),drops:s.drops.map(d=>({...d})),
        hazards:s.hazards.map(a=>a.grace?{...a,grace:a.grace.slice()}:{...a})})
      while(frames[1]?.t<=t-delay)frames.shift()
    }
    const frame=frames[0]?.t<=t-delay?frames[0]:null
    const commands=new Map()
    for(const p of room.players)if(p.hp)commands.set(p.id,pilots.get(p.id).command(t,p,frame,room.map))
    room.step(commands)
    if(first===null&&room.players.some(p=>p.offers.some(o=>!p.loadout.includes(o.gun))))first=room.t
    // Count one link per initiating warning, never one per damage fragment.
    for(const e of room.events){
      if(e.type!=='formation')continue
      if(e.intent==='link'){
        assert.ok(!links.has(e.id))
        links.set(e.id,{result:'pending'})
      }else if(links.has(e.id)){
        const link=links.get(e.id)
        assert.equal(link.result,'pending')
        link.result=e.intent
        if(e.intent!=='cancel')continue
        // Same tick is an association only. Do not infer intent or credit.
        link.state=states.get(e.id)
        const hits=room.events.filter(v=>v.type==='hit'&&(v.mob===e.owner||v.mob===e.partner)&&(v.kill||v.stun))
        link.related=hits.length===1?(hits[0].by===e.to?'target':'other'):hits.length?'multiple':'none'
      }
    }
    room.events=[]
  }
  const camp=room.phase==='forge'
  const purses=camp?room.players.map(p=>{
    const {market,offers,coins,gear}=lootState(p),shelf=market.items.filter(i=>i.kind==='gun'&&!i.sold)
    assert.equal(shelf.length,2)
    const pair={loadout:shelf.map(o=>o.gun),gear:shelf}
    assert.ok(canResonate(pair,'element',0,1))
    const total=shelf[0].price+shelf[1].price+smithPrice(p,'element',0,0)
    const offKit=offers.filter(o=>!p.loadout.includes(o.gun))
    return {coins,offKit:offKit.length,affixed:offKit.filter(o=>o.affix).length,
      near:offKit.some(o=>canClaimGround(room,p,o)),legendary:coins>=shelf.find(o=>o.rarity===3).price,
      rareDrops:offers.filter(o=>o.rarity>=2).length,otherModel:offers.some(o=>!p.loadout.includes(o.gun)),
      equipped:gear.some((_,a)=>gear.some((_,b)=>canResonate(p,'element',a,b))),
      total,affordable:coins>=total,withSalvage:coins+offers.reduce((n,o)=>n+salvagePrice(o),0)>=total}
  }):[]
  return {phase:room.phase,queue,first,arrival:camp?room.t:null,purses,links:[...links.values()]}
}

function median(xs){
  const a=xs.filter(v=>v!==null).sort((x,y)=>x-y),n=a.length
  return n?(a[(n-1)>>1]+a[n>>1])/2:null
}
function summarize(seats,n){
  // A multiplicative stride prevents grouping adjacent first draws of Run.rng.
  const runs=Array.from({length:n},(_,i)=>run(Math.imul(i+1,0x9e3779b1)>>>0,seats))
  const arrivals=runs.filter(x=>x.phase==='forge')
  const links=runs.flatMap(x=>x.links),purses=runs.flatMap(x=>x.purses)
  const count=k=>purses.filter(p=>p[k]).length
  const freq=(rows,field)=>Object.fromEntries([...new Set(rows.map(o=>o[field]))].map(k=>[k,rows.filter(o=>o[field]===k).length]))
  return {seats,rooms:freq(runs,'phase'),
    openingPrefixes:[...new Set(runs.map(r=>r.queue.slice(0,7).join('/')))],
    openingOrders:new Set(runs.map(r=>r.queue.join('/'))).size,
    arrivalTicks:median(arrivals.map(r=>r.arrival)),
    firstOffKitTicks:median(arrivals.map(r=>r.first)),seatCount:purses.length,
    coinsMedian:median(purses.map(o=>o.coins)),shelfCost:[...new Set(purses.map(o=>o.total))],
    otherModel:count('otherModel'),near:count('near'),
    offKit:purses.reduce((s,p)=>s+p.offKit,0),affixed:purses.reduce((s,p)=>s+p.affixed,0),
    hasRareDrop:count('rareDrops'),canBuyLegendary:count('legendary'),
    equippedPair:count('equipped'),canBuyAndLinkBoth:count('affordable'),withSalvage:count('withSalvage'),
    combos:freq(links,'result'),onCancel:freq(links.filter(l=>l.result==='cancel'),'state'),
    sameTick:freq(links.filter(l=>l.result==='cancel'),'related')}
}
const n=Number(process.argv[2]??24)
assert.ok(Number.isInteger(n)&&n>0&&n<=1000)
console.log(JSON.stringify({hz:HZ,arms:catalog(),samples:[1,4].map(s=>summarize(s,n))},null,2))
