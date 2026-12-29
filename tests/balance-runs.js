// node tests/balance-runs.js [number of seeds per configuration, default 6] [--links]
// Pure server simulation. No real players, sockets, loading or menu time.
import {mkdirSync,writeFileSync} from 'node:fs'
import {Run} from '../server/run.js'
import {HZ,EYE,point,line,dist,beasts} from '../shared/rules.js'
import {Player,lag,profiles} from './balance-player.js'
import {observeCombat,summarizeCombat} from './combat-log.js'

const out='/private/tmp/auric-balance'
mkdirSync(out,{recursive:true})
const round=x=>Math.round(x*10)/10
const pct=(a,b)=>round(100*a/Math.max(1,b))
const sum=(xs,key)=>xs.reduce((n,x)=>n+x[key],0)
const median=xs=>{
  if(!xs.length)return null
  xs.sort((a,b)=>a-b)
  return round((xs[Math.floor((xs.length-1)/2)]+xs[Math.floor(xs.length/2)])/2)
}
const seedCount=+(process.argv.slice(2).find(x=>!x.startsWith('--'))||6)
if(!Number.isInteger(seedCount)||seedCount<1)throw Error('Expected a positive seed count')
const parties=(process.env.PARTIES||'1,2,4').split(',').map(Number)
if(!parties.every(n=>Number.isInteger(n)&&n>0&&n<=4))throw Error('Expect 1 to 4 players')
const focusLinks=process.argv.includes('--links')
const hard=process.argv.includes('--hard')
const logs=process.argv.includes('--detail')
const selected=process.env.SIM_PROFILE?[process.env.SIM_PROFILE]:Object.keys(profiles)
if(!selected.every(k=>Object.hasOwn(profiles,k)))throw Error('Unknown SIM_PROFILE')
function play(n,profile,seed){
  const room=new Run('SIM',n===1,seed)
  const pilots=new Map()
  for(let i=0;i<n;i++){
    const p=room.join('P'+i,(i+seed)%3)
    pilots.set(p.id,new Player(seed,p.id,profile,focusLinks))
  }
  room.start(hard)
  const log=logs?observeCombat(room):null
  const waves=[],frames=[],downs=new Map(),guns=[0,1,2].map(()=>({shots:0,hits:0})),quiet=[]
  let last=0,waiting=0,maxWait=0,bossId=null,stage=0,bossBreaks=0,bossWinds=0,bossStrikes=0
  let longestDown=0,expired=0
  let ward=0,linkKills=0,unbound=0,wrongWard=0,exposed=0
  const delay=lag+profiles[profile].reaction
  while(['play','forge'].includes(room.phase)&&room.t<900*HZ){
    if(room.phase==='forge'){
      for(const p of room.players){
        room.choose(p,pilots.get(p.id).choose(p),seed%2+1)
        if(p.choice===null)throw Error(`Unresolved camp choice: seed ${seed}, profile ${profile}, options ${p.options}`)
      }
      room.step(new Map())
      continue
    }
    const t=room.t
    const fresh=waves.at(-1)?.act!==room.act||waves.at(-1)?.group!==room.group
    if(fresh){
      if(room.group===1||room.group===3){
        for(const pilot of pilots.values())pilot.reset()
        frames.length=0
      }
      waves.push({act:room.act,zone:room.zone,group:room.group,at:t/HZ,damageTaken:0,downs:0,hits:0,shots:0,kills:0,maxPause:0})
      last=t
    }
    const wave=waves.at(-1)
    if(!(t%3)){
      room.remember()
      const s=room.snapshot()
      frames.push({t,zone:s.zone,travel:s.travel,shots:s.shots.map(e=>({...e})),mobs:s.mobs.filter(e=>e.hp&&!e.post),players:s.players.map(({x,y,z,hp,id})=>({x,y,z,hp,id})),
        drops:s.drops.map(d=>({...d})),hazards:s.hazards.map(a=>a.grace?{...a,grace:a.grace.slice()}:{...a})})
      while(frames[1]?.t<=t-delay)frames.shift()
    }
    const frame=frames[0]?.t<=t-delay?frames[0]:null
    const commands=new Map()
    for(const p of room.players){
      if(p.hp)commands.set(p.id,pilots.get(p.id).command(t,p,frame,room.map))
      if(!Number.isFinite(p.x+p.z+p.hp+p.damage))throw Error('invalid state')
    }
    const boss=room.enemies.find(e=>e.kind==='titan')
    if(boss){
      bossId=boss.id;stage=Math.max(stage,room.bossStage)
      if(boss.phase==='strike'&&!boss.progress)bossStrikes++
      if(boss.hp){
        const links=room.enemies.filter(e=>e.link&&e.hp).length
        if(boss.ward)ward++
        if((boss.ward||0)!==links)wrongWard++
        if(!boss.ward&&links)exposed++
      }
    }
    log?.before()
    room.step(commands)
    log?.after()
    for(const e of room.events){
      if(e.type==='hit'||e.type==='hurt')last=t
      if(e.type==='hit'&&e.kill)wave.kills++
      if(e.type==='hit'&&e.kill&&boss&&room.enemies.some(m=>m.id===e.mob&&m.link))linkKills++
      if(e.type==='unbound')unbound++
      if(e.type==='wind'&&e.action==='wheel')wave.wheel=room.t
      if(e.type==='wheel')wave.release=room.t
      if(e.type==='quenched')wave.quench=room.t
      if(e.type==='mirrors')wave.mirrors=e.count
      if(e.type==='shatter')wave.broken=(wave.broken||0)+1
      if(e.type==='sunline'){
        wave.cuts=(wave.cuts||0)+1
        wave.caught=(wave.caught||0)+e.hit.length
      }
      if(e.type==='hurt'&&e.hazard==='wheel')wave.burns=(wave.burns||0)+1
      if(e.type==='hit'&&e.mob===bossId&&e.stun)bossBreaks++
      if(e.type==='wind'&&e.mob===bossId)bossWinds++
      if(e.type==='shot'){
        guns[e.gun].shots++;wave.shots++
        if(e.hit){guns[e.gun].hits++;wave.hits++}
      }
      if(e.type==='hurt')wave.damageTaken+=e.amount
      if(e.type==='down'){wave.downs++;downs.set(e.id,t)}
      if(e.type==='revive')downs.delete(e.id)
    }
    room.events=[]
    for(const start of downs.values()){
      longestDown=Math.max(longestDown,t-start)
      if(t-start>12*HZ)expired++
    }
    const pause=room.travel.length?0:t-last
    wave.maxPause=Math.max(wave.maxPause,pause/HZ)
    if(pause>5*HZ){
      waiting++
      if(pause%HZ===0){
        const persons=room.alive.map(p=>({x:round(p.x),z:round(p.z),yaw:round(p.yaw),
          gun:p.gun,ammo:p.ammo[p.gun],target:pilots.get(p.id).focus,reload:round(p.reload)}))
        const foes=room.enemies.filter(e=>e.hp&&!e.post).map(e=>({id:e.id,kind:e.kind,phase:e.phase,
          x:round(e.x),z:round(e.z),hp:e.hp,visible:room.alive.some(p=>line(point(p,EYE),point(e,beasts[e.kind].h*.6),room.map)),
          nearest:round(Math.min(...room.alive.map(p=>dist(p,e))))}))
        quiet.push({t:round(room.time),pause:pause/HZ,persons,foes})
      }
    }
    maxWait=Math.max(maxWait,pause)
    wave.seconds=room.time-wave.at
  }
  for(const wave of waves)for(const k of ['at','seconds','maxPause'])wave[k]=round(wave[k])
  const players=room.players.map(({hero,shots,hits,crits,casts,kills,damage,rank,mods,saves})=>
    ({hero,shots,hits,crits,casts,kills,damage,rank,mods,saves}))
  const fight=waves.find(w=>w.zone===3&&w.group===5)
  return {n,profile,seed,phase:room.phase,last:[room.act,room.zone,room.group],seconds:round(room.time),
    hits:sum(guns,'hits'),shots:sum(guns,'shots'),downs:sum(waves,'downs'),longestDown:round(longestDown/HZ),
    expired:round(expired/HZ),waiting:round(waiting/HZ),maxWait:round(maxWait/HZ),
    boss:fight&&{seconds:fight.seconds,stage,bossWinds,bossBreaks,bossStrikes,damageTaken:fight.damageTaken,
      linkKills,unbound,ward:round(ward/HZ),wrongWard:wrongWard/HZ,exposed:exposed/HZ},
    guns,players,waves,quiet,log:log?.acts}
}
const results=[]
for(const profile of selected)for(const n of parties){
  const runs=Array.from({length:seedCount},(_,i)=>play(n,profile,9123+i))
  results.push(...runs)
  if(logs)summarizeCombat(runs)
  const wins=runs.filter(r=>r.phase==='won'),boss=wins.map(r=>r.boss)
  const guns=[0,1,2].map(g=>runs.map(r=>r.guns[g]))
  console.log({profile,n,wins:wins.length+'/'+runs.length,losses:runs.filter(r=>r.phase!=='won').map(r=>r.last.join('/')),
    hitPct:guns.map(g=>pct(sum(g,'hits'),sum(g,'shots'))),downs:sum(runs,'downs'),manual:sum(runs.flatMap(r=>r.players),'saves'),
    medianWin:median(wins.map(r=>r.seconds)),maxWait:Math.max(...runs.map(r=>r.maxWait)),
    medianBoss:median(boss.map(b=>b.seconds)),bossStrikes:sum(boss,'bossStrikes'),bossBreaks:sum(boss,'bossBreaks'),
    linkKills:sum(boss,'linkKills'),medianWard:median(boss.map(b=>b.ward)),wrongWard:boss.filter(b=>b.wrongWard>0).length})
}
writeFileSync(out+(logs?'/detail':'/runs')+(focusLinks?'-links':'')+(hard?'-hard':'')+'.json',JSON.stringify({profiles,lag,focusLinks,hard,results},null,2)+'\n')
if(results.some(r=>r.boss?.wrongWard||!['won','lost'].includes(r.phase)))process.exitCode=1
