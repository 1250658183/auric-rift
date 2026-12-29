// node tests/pursuit-runs.js [--boss | --full] [--json]
// SEEDS=42,43,44,4021,2171 PARTIES=1,4 TIERS=2,3,4,5
// In-memory expedition. Use the same heroes and first offered favors at each
// tier. No gear edits, teleports, invulnerability, scripted hits or retries.
// opening = first wave clear; cleared = first camp unlocked; arrived = all
// players reached it on foot. --boss continues to the first guardian's camp.
// Damage is summed from hurt events (including shield hits); coinsEach is
// cumulative shared pursuit loot, excluding personal elite rewards.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {HZ,padAt} from '../shared/rules.js'
import {pilot,preferred} from './pilot.js'
import {campPilot,atCamp} from './camp-pilot.js'

const seeds=(process.env.SEEDS||'42,43,44,4021,2171').split(',').map(Number)
const parties=(process.env.PARTIES||'1,4').split(',').map(Number)
const tiers=(process.env.TIERS||'2,3,4,5').split(',').map(Number)
const full=process.argv.includes('--full'),boss=full||process.argv.includes('--boss'),json=process.argv.includes('--json')
assert.ok(seeds.every(Number.isSafeInteger))
assert.ok(parties.every(n=>[1,4].includes(n)))
assert.ok(tiers.every(n=>[2,3,4,5].includes(n)))
const seconds=t=>+(t/HZ).toFixed(2)
const bolt=h=>h.type==='storm'&&h.to!==undefined&&!h.reply

// Observe the ordinary reward callback before personal elite loot is added.
// The public notification alone cannot prove that every purse was credited.
class Trial extends Run{
  stats={hunters:0,hunterKills:0,coinsEach:0,eliteKills:0,marks:0,bossMarks:0,strikes:0,bossStrikes:0,lightningHurt:0,hurt:0,downs:0}
  rewardKill(p,e){
    if(e.elite)this.stats.eliteKills++
    if(e.hunter){
      this.before=this.players.map(q=>q.coins)
      this.stats.hunterKills++
    }
    super.rewardKill(p,e)
    assert.equal(this.before,undefined,'missing interception payout')
  }
  event(type,data){
    if(type==='pursuit'&&this.before){
      const delta=this.players.map((p,i)=>p.coins-this.before[i])
      const expected=[4,6,8][this.tier-3]
      assert.deepEqual(delta,this.players.map(()=>expected),'personal loot mixed into party reward')
      this.stats.coinsEach+=expected
      this.before=undefined
    }
    super.event(type,data)
  }
  hurt(p,amount,source){
    const start=this.events.length
    super.hurt(p,amount,source)
    if(bolt(source))for(const e of this.events.slice(start))if(e.type==='hurt')this.stats.lightningHurt+=e.amount
  }
}

function run(seed,n,tier){
  const r=new Trial('CHASE',n===1,seed)
  for(let i=0;i<n;i++)r.join('P'+i,((seed+i)%3+3)%3)
  r.start(tier)
  assert.equal(r.tier,tier)
  for(const p of r.players)assert.equal(r.chooseFavor(p),true)
  const gifts=r.players.map(p=>p.favor)
  let visits=0
  const stats=r.stats,seen=new Set(),bolts=new Set()
  let state,frame=0,walk=0,opening=null,cleared=null,arrived=null,result='timeout'
  while(frame<(full?1150:boss?300:150)*HZ){
    const camp=r.phase==='forge'
    // Snapshots at 20 Hz in combat, 15 Hz in camp. The server's combat
    // clock stops in camp; count walking inputs separately at the same 60 Hz.
    if(!state||state.phase!==r.phase||frame%(camp?4:3)===0){
      if(!camp)r.remember()
      state=r.snapshot()
    }
    if(camp&&state.players.every(p=>atCamp(state,p))){
      assert.ok(r.players.every(p=>r.visitedCamp(p)))
      arrived??=seconds(frame)
      visits++
      assert.deepEqual(r.players.map(p=>p.favor),gifts)
      if(!boss||r.cleared&&!full){result=r.cleared?'guardian':'camp';break}
      for(const p of r.players){
        r.choose(p,preferred(p)??-1,1,undefined,false,undefined,undefined,true)
        assert.ok(r.setCampReady(p,true))
      }
      r.step(new Map())
      assert.equal(r.phase,'play')
      continue
    }
    const cmd=new Map()
    for(const p of state.players)if(p.hp){
      const c=camp?campPilot(state,p,frame+1):pilot(state,p,frame+1)
      if(c.jump)c.pad=padAt(p,r.map)?.site??0
      cmd.set(p.id,c)
    }
    r.step(cmd)
    frame++
    if(camp)walk++
    if(r.phase==='forge')cleared??=seconds(r.t)
    for(const e of r.enemies)if(e.hunter&&!seen.has(e.id)){
      assert.ok(tier>=3&&r.group>=2&&r.site!==4&&e.elite)
      seen.add(e.id);stats.hunters++
    }
    for(const h of r.danger)if(bolt(h)&&!bolts.has(h.id)){
      assert.ok(tier>=4&&r.group>=2)
      if(r.site===4){assert.equal(tier,5);stats.bossMarks++}
      bolts.add(h.id);stats.marks++
    }
    for(const e of r.events){
      if(e.type==='travel'&&r.group===1)opening??=seconds(r.t)
      if(e.type==='meteor'&&bolts.has(e.id)){
        stats.strikes++
        if(r.site===4)stats.bossStrikes++
      }
      if(e.type==='hurt')stats.hurt+=e.amount
      if(e.type==='down')stats.downs++
    }
    r.events=[]
    if(r.phase==='won'){
      assert.equal(visits,7)
      assert.deepEqual(r.players.map(p=>p.favor),gifts)
      result='won';break
    }
    if(r.phase==='lost'){result='lost';break}
  }
  assert.ok(stats.hunterKills<=stats.hunters&&stats.strikes<=stats.marks)
  assert.ok(stats.lightningHurt<=stats.hurt)
  return {seed,n,tier,visits,act:r.act,opening,cleared,arrived,walk:seconds(walk),result,combat:seconds(r.t),
    ...stats,dealt:r.players.reduce((sum,p)=>sum+p.damage,0),omen:r.omen,favors:r.players.map(p=>p.favor).join(',')}
}

const rows=[]
for(const seed of seeds)for(const n of parties){
  let baseline
  for(const tier of tiers){
    const row=run(seed,n,tier)
    const start=[row.omen,row.favors,row.opening]
    baseline??=start
    assert.deepEqual(start,baseline,'difficulty changed the opening before pursuit')
    rows.push(row)
    if(json)console.log(JSON.stringify(row))
  }
}
if(!json)console.table(rows)
