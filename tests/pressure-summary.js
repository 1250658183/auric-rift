// node tests/pressure-summary.js /tmp/base [/tmp/current] [--zones]
// Each prefix names pressure-bench --json files ending -main.jsonl,
// -hunt.jsonl (HUNT=both) and -hold.jsonl (same main pilots, HOLD=1).
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const args=process.argv.slice(2),prefixes=args.filter(a=>a!=='--zones')
assert.ok(prefixes.length,'supply the path prefix for the benchmark files')
const key=r=>[r.style,r.n,r.seed,r.hz,r.hunt].join('/')
const read=(prefix,label)=>{
  const runs=readFileSync(prefix+'-'+label+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s))
  assert.equal(new Set(runs.map(key)).size,runs.length,'duplicate '+label+' run')
  assert.ok(runs.every(r=>r.hold===(label==='hold')&&!!r.hunt===(label==='hunt')))
  return runs
}
const maps=runs=>runs.flatMap(r=>r.zones)
const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0)
const ratio=(n,d)=>d?+(n/d).toFixed(3):null
const wins=runs=>runs.filter(r=>r.result==='won').length+'/'+runs.length
function median(a){
  const sorted=a.filter(x=>x!=null).sort((a,b)=>a-b)
  const i=sorted.length/2
  return i?ratio(sorted[Math.ceil(i)-1]+sorted[Math.floor(i)],2):null
}
function cohort(rows,hz){
  const total=k=>sum(rows,k),released=total('released'),fighters=total('fighters')
  return {fighters,starts:total('started'),released,startRate:ratio(total('started'),fighters),
    releaseRate:ratio(released,fighters),meanFirstSec:ratio(total('firstReleaseTicks'),hz*released)}
}
function summary(zones,hz){
  const mobs=zones.map(z=>z.mobs),elites=zones.map(z=>z.elite),fields=zones.map(z=>z.field)
  const bosses=zones.map(z=>z.boss).filter(Boolean)
  const killed=bosses.filter(b=>b.seconds!=null),times=killed.map(b=>b.seconds)
  const seconds=sum(killed,'seconds')
  const releases=bosses.flatMap(b=>b.releases)
  function warnings(name){
    const marks=zones.map(z=>z[name])
    return {warnings:sum(marks,'warnings'),impacts:sum(marks,'impacts'),cancels:sum(marks,'cancels')}
  }
  return {mobs:cohort(mobs,hz),elites:{...cohort(elites,hz),strike:sum(elites,'attacked'),
    oneHit:sum(elites,'oneHit'),sameTick:sum(elites,'sameTick'),under1s:sum(elites,'under1s')},
    combos:warnings('combos'),relays:warnings('relays'),
    field:{hurt:sum(fields,'hurt'),downs:sum(fields,'downs')},
    boss:{seen:bosses.length,killed:times.length,medianSec:median(times),fastestSec:times.length?Math.min(...times):null,
      before3:killed.filter(b=>b.stages<3).length,winds:sum(bosses,'winds'),strikes:sum(bosses,'strikes'),
      releases:releases.length,actions:[...new Set(releases)].sort(),nearReplies:sum(bosses,'nearReplies'),
      killedWithoutRelease:killed.filter(b=>!b.releases.length).length,
      completed:{seconds:ratio(seconds,1),releasesPer10s:ratio(10*killed.flatMap(b=>b.releases).length,seconds),
        hurtPerSec:ratio(sum(killed,'hurt'),seconds)},
      hurt:sum(bosses,'hurt'),downs:sum(bosses,'downs'),peakHurt:Math.max(0,...bosses.map(b=>b.peakHurt)),
      peakHitTickSecPct:['singlePct','tickPct','secondPct'].map(k=>bosses.length?Math.max(...bosses.map(b=>b[k])):null)}}
}
function opening(runs,hold,hz){
  const auto=new Map(runs.map(r=>[key(r),r]))
  const moving=[],standing=[]
  for(const r of hold){
    const match=auto.get(key(r))
    assert.ok(match,'missing moving control '+key(r))
    // The same seed and pilots can diverge after an early death. Compare only
    // matched maps and expose actual time at risk, including interrupted fights.
    for(const z of r.zones){
      const b=match.zones.find(v=>v.act===z.act&&v.zone===z.zone)?.boss
      if(!b||!z.boss)continue
      moving.push(b.opening)
      standing.push(z.boss.opening)
    }
  }
  const stats=a=>({seconds:sum(a,'ticks')/hz,hurt:sum(a,'hurt'),downs:sum(a,'downs'),nearReplies:sum(a,'nearReplies')})
  return {pairs:moving.length,moving:stats(moving),hold:stats(standing)}
}

let expected
for(const prefix of prefixes){
  const runs=read(prefix,'main'),hunt=read(prefix,'hunt'),hold=read(prefix,'hold')
  const hz=runs[0].hz
  const signatures=[runs,hunt,hold].map(a=>a.map(key).sort())
  expected??=signatures
  assert.deepEqual(signatures,expected,'mismatched benchmark samples')
  assert.ok([...runs,...hunt,...hold].every(r=>r.hz===hz))
  const zones=maps(runs),focus=runs.filter(r=>r.style==='focus'&&r.n===4)
  console.log(prefix,'won main',wins(runs),'hunt',wins(hunt),'hold',wins(hold))
  console.log('main',JSON.stringify(summary(zones,hz)))
  if(focus.length)console.log('focus4',JSON.stringify(summary(maps(focus),hz)))
  console.log('opening',JSON.stringify(opening(runs,hold,hz)))
  for(const n of new Set(hunt.map(r=>r.n))){
    const trails=maps(hunt.filter(r=>r.n===n)),leaders=trails.map(z=>z.hunt)
    console.log('hunt'+n,JSON.stringify({seen:sum(leaders,'seen'),released:sum(leaders,'released'),
      leaderCounters:sum(leaders,'counters'),escortCounters:sum(trails.map(z=>z.mobs),'counters'),
      under1s:sum(leaders,'under1s'),medianSec:median(leaders.map(h=>h.combatSeconds))}))
  }
  if(args.includes('--zones'))for(const i of new Set(zones.map(z=>z.zone)))
    console.log('zone'+i,JSON.stringify(summary(zones.filter(z=>z.zone===i),hz)))
}
