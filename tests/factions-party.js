// Public snapshots only. Match by persistent IDs even when a warning is
// interrupted or the two middle regions are visited in reverse order.
import assert from 'node:assert/strict'
import {enemyRoles} from '../shared/enemy-roles.js'
import {factions} from '../shared/factions.js'

const roles=new Set(factions.flatMap(f=>f.roles))
const attacks=new Set(factions.flatMap(f=>f.roles.slice(1)))
const point=p=>[p.x,p.y,p.z]
const geometry=h=>[h.role,h.owner,h.partner,h.to,h.shape,point(h.pos??h),h.r,h.end&&point(h.end),h.inner]

function checkSource(a,s,h){
  const actor=a.members.get(h.owner)?.[1]
  assert.ok(actor&&actor.role===h.role,'unknown attacker or role change')
  assert.equal(actor.biome,s.zone,'attacker from another region')
  assert.ok(Number.isFinite(h.r)&&h.r>0)
  assert.ok(point(h.pos??h).every(Number.isFinite))
  if(h.type==='regional'){
    assert.equal(h.role,factions[s.zone].roles[0])
    return
  }
  assert.ok(attacks.has(h.role))
  assert.ok(s.players.some(p=>p.id===h.to),'unknown attack target')
  assert.ok(['lane','disc','ring'].includes(h.shape))
  if(h.shape==='lane')assert.ok(point(h.end).every(Number.isFinite))
  if(h.shape==='ring')assert.ok(h.inner>0&&h.inner<h.r)
  if(h.partner){
    const partner=a.members.get(h.partner)?.[1]
    assert.equal(partner?.biome,s.zone,'missing or cross-region partner')
    assert.notEqual(partner.role,actor.role,'a combo needs two different roles')
    // Only Westwind's low route lets the jackal call a sapper trap.
    // Its own charge stays unpaired. Ordinary banners can still link here.
    if(h.role==='jackal'){
      assert.equal(s.zone,0)
      assert.equal(s.site,1)
      assert.ok(s.group>=2)
      assert.equal(s.tempo?.market,'low')
      assert.equal(partner.role,'sapper')
      assert.equal(h.shape,'disc')
    }else assert.equal(h.role,factions[s.zone].roles[1])
  }
}

export function recordFactions(q,s){
  const a=q.factions??={members:new Map(),warnings:new Map(),frames:[],events:[],links:new Map(),resolved:new Map()}
  for(const m of s.mobs){
    if(m.biome!==undefined){
      assert.equal(m.biome,s.zone)
      const local=factions[s.zone]
      assert.ok(local.roles.includes(m.role)||local.support.includes(m.role??m.kind),'foreign regional support')
    }
    if(attacks.has(m.action))assert.equal(m.action,m.role)
    if(!roles.has(m.role))continue
    assert.ok(factions[s.zone].roles.includes(m.role),m.role+' outside its region')
    assert.equal(m.biome,s.zone)
    assert.equal(m.kind,enemyRoles[m.role].family)
    if(!a.members.has(m.id))a.members.set(m.id,[s.t,m])
    else assert.equal(a.members.get(m.id)[1].role,m.role)
  }
  for(const h of s.hazards)if(h.type==='formation'||h.type==='regional'){
    checkSource(a,s,h)
    assert.ok(h.span>0&&h.life>=0&&h.life<=h.span)
    assert.ok(Number.isInteger(h.id)&&!a.resolved.has(h.id))
    if(!a.warnings.has(h.id))a.warnings.set(h.id,[s.t,h])
    else if(h.type==='formation')assert.deepEqual(geometry(h),geometry(a.warnings.get(h.id)[1]),'warning moved')
    a.frames.push([s.t,h])
  }
  for(const e of s.events)if(e.type==='formation'||e.type==='regional'){
    checkSource(a,s,e)
    a.events.push([s.t,e])
    if(e.type==='formation'){
      assert.ok(Number.isInteger(e.id)&&!a.resolved.has(e.id),'duplicate or invalid attack ID')
      if(e.intent==='link'){
        assert.ok(e.partner&&!a.links.has(e.id),'duplicate or unpaired link')
        a.links.set(e.id,e)
        continue
      }
      assert.ok(e.intent==='impact'||e.intent==='cancel')
      const warning=a.warnings.get(e.id)
      // A kill between broadcasts may cancel a wind-up before its first
      // visible frame. An actual impact must always have been telegraphed.
      if(e.intent==='impact')assert.ok(warning&&warning[0]<s.t,'impact without advance warning')
      if(warning)assert.deepEqual(geometry(e),geometry(warning[1]),'resolution moved off its warning')
      a.resolved.set(e.id,e)
    }
  }
}

export function verifyFactions(group,zones){
  const a=group[0].factions
  for(const q of group.slice(1)){
    assert.deepEqual(q.factions.members,a.members)
    assert.deepEqual(q.factions.events,a.events)
    assert.equal(q.factions.frames.length,a.frames.length)
    for(const [i,frame] of a.frames.entries())assert.deepEqual(q.factions.frames[i],frame)
  }
  const members=[...a.members.values()].map(([,m])=>m)
  const warnings=[...a.warnings.values()].map(([,h])=>h)
  const resolved=[...a.resolved.values()],links=[...a.links.values()]
  for(const h of warnings)if(h.type==='formation')assert.ok(a.resolved.has(h.id),'warning disappeared without resolution')
  for(const link of links){
    const e=a.resolved.get(link.id)
    assert.ok(e,'paired attack was not resolved')
    assert.deepEqual(geometry(link),geometry(e),'paired attack changed after link')
  }
  for(const z of zones){
    const local=members.filter(m=>m.biome===z)
    const nearby=h=>factions[z].roles.includes(h.role)
    const tells=warnings.filter(nearby),results=resolved.filter(nearby)
    // Link names the first paired warning. Count one combo per link, not
    // one per fragment of a multi-hit cast. Impact does not imply damage.
    const combos=links.filter(nearby)
    const completed=combos.filter(link=>a.resolved.get(link.id).intent==='impact').length
    const count=n=>combos.length?n+' ('+Math.round(100*n/combos.length)+'%)':'0'
    console.log('Faction',z,factions[z].name,local.length,'members',
      tells.filter(h=>h.type==='regional').length,'regional warnings',
      tells.filter(h=>h.type==='formation').length,'formation warnings',
      results.filter(e=>e.intent==='impact').length,'impacts',results.filter(e=>e.intent==='cancel').length,'interruptions')
    console.log('Combos',z,combos.length,'linked,',count(completed),'completed,',count(combos.length-completed),'cancelled',
      'warning shapes',...new Set(tells.filter(h=>h.type==='formation').map(h=>h.role+'/'+h.shape)))
    assert.deepEqual(new Set(local.map(m=>m.role)),new Set(factions[z].roles))
  }
  // Fast teams may kill a specialist before it acts. Require evidence
  // across a run, without forcing individual enemies to finish casting.
  if(zones.length>1){
    assert.ok(links.some(e=>a.warnings.has(e.id)),'no paired attack seen and resolved')
    assert.ok(resolved.some(e=>e.intent==='impact'),'no formation attacks landed')
  }
}
