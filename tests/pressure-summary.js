// node tests/pressure-summary.js /tmp/base [/tmp/current] [--zones]
// node tests/pressure-summary.js --bazaar proof/west/CLIP.jsonl [proof/west/other.jsonl]
// node tests/pressure-summary.js --realms proof/realms/{baseline,final}-main.jsonl
// Each prefix names pressure-bench --json files ending -main.jsonl,
// -hunt.jsonl (HUNT=both) and -hold.jsonl (same main pilots, HOLD=1).
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const args=process.argv.slice(2),prefixes=args.filter(a=>!['--zones','--bazaar','--realms'].includes(a))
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

// Older samples retain outcomes but lack event IDs and cancellation reasons.
// The director queues the caller first. Compare ticks on the encounter clock.
function pairStats(entries){
  const casts=entries.flatMap(d=>{
    if(!d.casts)return d.links.map(outcome=>({outcome}))
    assert.equal(d.links.length,d.casts.length)
    for(const c of d.casts){
      const ids=d.members.filter(m=>m.pair===c.pair).map(m=>m.id)
      assert.ok(c.owner!==c.partner&&ids.includes(c.owner)&&ids.includes(c.partner),'unrelated pair')
    }
    return d.casts
  })
  const cancelled=casts.filter(c=>c.outcome==='cancel')
  const complete=entries.filter(d=>d.members.length===2)
  const missed=complete.filter(d=>!d.links.length)
  const silent=count(missed,({members:[a]})=>a.wind==null)
  const together=missed.filter(({members:[a,b]})=>a.wind!=null&&(b.death==null||b.spawn+b.death>a.spawn+a.wind))
  const views=together.map(d=>d.members[0].view).filter(Boolean)
  return {pairs:complete.length,fired:count(entries,d=>d.members.some(m=>m.release!=null)),
    noLeadWind:silent,mateLostByWind:missed.length-silent-together.length,unlinkedWithMate:together.length,
    view:views.length?{sample:views.length,flight:count(views,v=>v.flight),incoming:count(views,v=>v.incoming>0),
      far:count(views,v=>v.gap>20),pairBlocked:count(views,v=>v.pairVisible===false),
      targetBlocked:count(views,v=>v.targetVisible===false)}:undefined,
    linked:count(entries,d=>d.links.length),links:casts.length,
    impacts:count(casts,c=>c.outcome==='impact'),cancels:cancelled.length,
    reasons:totals(cancelled.map(c=>({[c.reason??'unknown']:1})))}
}

function realms(runs){
  const hz=runs[0].hz
  assert.ok(runs.every(r=>r.hz===hz))
  const medianSec=ticks=>ticks.length?ratio(median(ticks),hz):null
  function report(label,zones){
    const elites=zones.flatMap(z=>z.eliteTicks)
    const release=elites.filter(e=>e.release!=null)
    const missed=elites.filter(e=>e.death!=null&&e.release==null)
    const timing=k=>medianSec(elites.map(e=>e[k]).filter(Number.isFinite))
    const phases=totals(missed.map(e=>({[e.deathPhase??'unknown']:1})))
    const combos=zones.map(z=>z.combos)
    // Death and a nonlethal break are not mutually exclusive. Only count
    // actual transitions into stun from wind/strike before the first contact.
    console.log(label,JSON.stringify({seen:elites.length,wind:count(elites,e=>e.wind!=null),
      released:release.length,rate:ratio(release.length,elites.length),
      medianSec:{hit:timing('hit'),wind:timing('wind'),release:timing('release')},
      diedBeforeRelease:missed.length,phases,interrupted:count(elites,e=>e.interrupted),
      interruptedThenDied:count(missed,e=>e.interrupted),
      lunged:count(elites,e=>e.lunge),lungeReleased:count(elites,e=>e.lungeReleased),
      under1s:count(elites,e=>e.death-e.hit<hz),
      links:sum(combos,'warnings'),impacts:sum(combos,'impacts'),reasons:totals(combos.map(c=>c.reasons))}))
  }
  for(const [group,rs] of [['all',runs],['solo',runs.filter(r=>r.n===1)],
    ['multi',runs.filter(r=>r.n>1)],['four',runs.filter(r=>r.n===4)]]){
    const zones=maps(rs)
    if(!zones.length)continue
    report(group,zones)
    if(group==='all'||args.includes('--zones'))for(const i of new Set(zones.map(z=>z.zone)))
      report(group+'-'+i,zones.filter(z=>z.zone===i))
  }
  const sites=maps(runs).filter(z=>z.zone&&z.district)
  for(const i of new Set(sites.map(z=>z.zone))){
    const entries=sites.filter(z=>z.zone===i).map(z=>z.district)
    for(const layout of new Set(entries.map(d=>d.layout))){
      const encounters=entries.filter(d=>d.layout===layout)
      const members=encounters.flatMap(d=>d.members)
      const first=encounters.map(d=>Math.min(...d.members.map(e=>e.spawn+e.release).filter(Number.isFinite)))
      // Both fighters' times are relative to their own spawn. Restore the
      // shared encounter clock before comparing a kill with a cast.
      const death=d=>d.members.map(m=>m.spawn+m.death)
      const pairs=encounters.filter(d=>d.members.length===2&&death(d).every(Number.isFinite))
      const killedFirst=totals(pairs.map(d=>{
        const [a,b]=death(d)
        return {[a===b?'sameTick':d.members[a<b?0:1].role]:1}
      }))
      console.log('site1-'+i,layout??'ordinary',JSON.stringify({visits:encounters.length,
        roles:[...new Set(members.map(m=>m.role))],wind:count(members,m=>m.wind!=null),
        firstSec:medianSec(first.filter(Number.isFinite)),killedFirst,
        firedBeforeLoss:count(pairs,d=>d.members.some(m=>m.spawn+m.release<Math.min(...death(d)))),
        ...pairStats(encounters),
        hurt:sum(encounters,'hurt'),downs:sum(encounters,'downs'),medianSec:median(encounters.map(d=>d.cleared))}))
    }
  }
}

let expected
for(const prefix of prefixes){
  if(args.includes('--realms')){
    const runs=readFileSync(prefix,'utf8').trim().split('\n').map(s=>JSON.parse(s))
    const keys=runs.map(r=>key(r)+'/'+r.hold).sort()
    assert.equal(new Set(keys).size,keys.length,'duplicate pressure sample')
    expected??=keys
    assert.deepEqual(keys,expected,'mismatched pressure samples')
    console.log(prefix,'won',wins(runs))
    realms(runs)
    continue
  }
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
