// node tests/pressure-summary.js /tmp/base [/tmp/current] [--zones]
// node tests/pressure-summary.js --bazaar proof/west/CLIP.jsonl [proof/west/other.jsonl]
// Each prefix names pressure-bench --json files ending -main.jsonl,
// -hunt.jsonl (HUNT=both) and -hold.jsonl (same main pilots, HOLD=1).
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const args=process.argv.slice(2),prefixes=args.filter(a=>a!=='--zones'&&a!=='--bazaar')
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
const count=(rows,f)=>rows.filter(f).length
function totals(dicts){
  const out={}
  for(const d of dicts)for(const [k,v] of Object.entries(d))out[k]=(out[k]||0)+v
  return out
}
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
    const warnings=sum(marks,'warnings'),impacts=sum(marks,'impacts'),cancels=sum(marks,'cancels')
    const reasons=marks.every(m=>m.reasons)?totals(marks.map(m=>m.reasons)):undefined
    const detail=reasons&&!reasons.unknown&&{
      credited:sum(marks,'credited'),assists:sum(marks,'assists'),covered:sum(marks,'covered')}
    return {warnings,impacts,cancels,pending:warnings-impacts-cancels,reasons,...detail}
  }
  const tempo=zones.map(z=>z.tempo).filter(Boolean)
  return {mobs:cohort(mobs,hz),elites:{...cohort(elites,hz),strike:sum(elites,'attacked'),
    oneHit:sum(elites,'oneHit'),sameTick:sum(elites,'sameTick'),under1s:sum(elites,'under1s')},
    combos:warnings('combos'),relays:warnings('relays'),tempo:tempo.length?{
      ticks:totals(tempo.map(t=>t.ticks)),focusTicks:sum(tempo,'focusTicks'),
      maxIncoming:Math.max(...tempo.map(t=>t.maxIncoming))}:undefined,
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
  const stats=a=>({seconds:ratio(sum(a,'ticks'),hz),hurt:sum(a,'hurt'),downs:sum(a,'downs'),
    hurtPerSec:ratio(sum(a,'hurt')*hz,sum(a,'ticks')),nearReplies:sum(a,'nearReplies')})
  return {pairs:moving.length,moving:stats(moving),hold:stats(standing)}
}

function bazaar(rows){
  const links=rows.flatMap(r=>r.links),cancel=links.filter(e=>e.outcome==='cancel')
  // Older versions did not attribute cancellations. Missing evidence is
  // different from a current sample with zero credited interruptions.
  const attribution=cancel.every(e=>e.reason)&&{
    credited:count(cancel,e=>e.by!=null),assists:count(cancel,e=>e.by!=null&&e.to!=null&&e.by!==e.to),
    covered:count(cancel,e=>e.covered!=null)}
  for(const e of links)if(e.covered!=null){
    assert.equal(e.outcome,'cancel')
    assert.equal(e.covered,e.to)
    assert.ok(e.by!=null&&e.by!==e.to,'unattributed ally cover')
  }
  const duo=rows.flatMap(r=>r.links.filter(e=>r.pair.some(p=>p.id===e.owner)&&r.pair.some(p=>p.id===e.partner)))
  const pairedTime=k=>median(rows.map(r=>r.pair.map(e=>e[k]).filter(Number.isFinite).sort((a,b)=>a-b)[0]))
  const clear=rows.filter(r=>r.result==='cleared')
  return {runs:rows.length,cleared:clear.length,seconds:median(clear.map(r=>r.seconds)),
    firstHit:median(rows.map(r=>r.first.hit?.at)),firstGarrisonHit:median(rows.map(r=>r.first.hitGarrison?.at)),
    firstWind:median(rows.map(r=>r.first.wind?.at)),firstRelease:median(rows.map(r=>r.first.release?.at)),
    released:count(rows,r=>r.first.release),hurt:sum(rows,'hurt'),downs:sum(rows,'downs'),
    pairs:count(rows,r=>r.pair.length===2),pairWind:pairedTime('wind'),pairRelease:pairedTime('release'),
    pairStarted:count(rows,r=>r.pair.some(e=>e.wind!=null)),pairFired:count(rows,r=>r.pair.some(e=>e.release!=null)),
    pairLinks:duo.length,pairImpacts:count(duo,e=>e.outcome==='impact'),
    links:links.length,impacts:count(links,e=>e.outcome==='impact'),cancel:cancel.length,
    reasons:totals(cancel.map(e=>({[e.reason??'unknown']:1}))),
    ...attribution,
    stop2s:count(rows,r=>r.longestStop>=2),mobStop2s:count(rows,r=>r.mobStop>=2),
    maxStop:Math.max(...rows.map(r=>r.longestStop)),maxMobStop:Math.max(...rows.map(r=>r.mobStop)),
    maxQuiet:Math.max(...rows.map(r=>r.quiet)),beats:totals(rows.map(r=>r.beats)),focusTicks:sum(rows,'focusTicks')}
}

let expected
for(const prefix of prefixes){
  if(args.includes('--bazaar')){
    const rows=readFileSync(prefix,'utf8').trim().split('\n').map(s=>JSON.parse(s))
    const keys=rows.map(r=>[r.seed,r.n,r.route,...r.heroes].join('/')).sort()
    assert.equal(new Set(keys).size,keys.length,'duplicate bazaar sample')
    expected??=keys
    assert.deepEqual(keys,expected,'mismatched bazaar samples')
    console.log(prefix,'all',JSON.stringify(bazaar(rows)))
    for(const field of ['route','layout'])for(const k of new Set(rows.map(r=>r[field])))
      if(k||rows.some(r=>r.layout))console.log(k??'unassigned',JSON.stringify(bazaar(rows.filter(r=>r[field]===k))))
    continue
  }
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
