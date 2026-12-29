// CHRONICLES=1 plays through the first camp. Add FULL=1 to take these
// weapons through all acts. Plain FULL=1 keeps its normal loadouts but
// checks the same story and regional enemy timeline on every socket.
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {mission} from '../shared/chronicle.js'

// Each hero starts on the slot matching its index. The archer changes to
// the fan and the engineer to the brand after their alternate succeeds.
export const armaments=[[12,17,16],[15,14,12],[16,12,13],[17,15,14]]
export const ballot=act=>act===1?1:2
const regional=['sapper','conch','smith','oracle']
const effects=['sting','sentry','frost-wire','bulwark','brand','twin']

export function fight(c,q){
  const {me:p,state:s}=q,seen=q.campaign.own
  if((p.hero===1&&seen.has('volley'))||(p.hero===2&&seen.has('scuttle')))c.gun=0
  const gun=guns[p.loadout[c.gun]],mode=gun.primary
  const marked=s.traces.some(f=>f.by===p.id&&f.mode===mode)
  // A press sent before the mark or sentry is replicated can be rejected.
  // Only rotate once we have actually seen the alternate on the wire.
  if(!seen.has(gun.alt.mode)&&p.ammo[c.gun]>=gun.alt.ammo){
    if(mode==='sentry')c.alt=marked&&seen.has('turret-hit')
    if(mode==='longbow')c.alt=seen.has('frost-wire')&&c.fire
    if(mode==='fan')c.alt=seen.has('fan')&&c.fire
    if(mode==='brand')c.alt=marked
    if(mode==='sting'||mode==='twin')c.alt=marked&&c.fire
  }
  if(mode==='longbow'){
    // Keep drawing through aim corrections. Release on an actual target.
    c.release=!c.alt&&p.weaponCharge===1&&c.fire
    if(p.charging)c.fire=true
  }
  if(c.alt||c.release)c.fire=c.reload=false
  c.held=c.fire
}

function recordWeapons(a,s,id){
  for(const e of s.events){
    if(e.type==='bolt'&&e.mode==='sentry'&&e.by===id)a.own.add('turret-hit')
    if(e.type!=='shot')continue
    const actor=s.players.find(p=>p.id===e.by)
    assert.equal(actor.loadout[e.gun],e.weapon)
    a.shots.push([s.t,e])
    // A direct hit on scenery (a bell, lens or seeker) takes precedence
    // over primary fire. It does not count toward firing a distinct mode.
    if(!e.mode&&!e.alt)continue
    const gun=guns[e.weapon]
    assert.equal(e.alt?gun.alt.mode:gun.primary,e.mode)
    if(e.mode==='twin')assert.equal(e.hand,e.serial%2?1:-1)
    if(e.mode==='fan'||e.mode==='volley')assert.equal(e.pellets.length,4)
    if(e.by===id)a.own.add(e.mode)
  }
  for(const f of s.traces){
    const i=effects.indexOf(f.mode)
    if(i<0)continue
    assert.equal(f.gun,12+i)
    assert.ok(s.players.some(p=>p.id===f.by&&p.loadout.includes(f.gun)))
    assert.ok([f.x,f.y,f.z,f.life].every(Number.isFinite)&&f.life>=0&&f.life<=1)
    if(f.mode==='frost-wire')assert.ok([f.to.x,f.to.y,f.to.z].every(Number.isFinite))
    if(f.mode==='sting'||f.mode==='twin')assert.ok(f.r>=1&&f.r<=6)
    if(f.mode==='bulwark')assert.ok(f.r>0&&Number.isFinite(f.yaw))
    if(f.by===id)a.own.add(f.mode)
    if(!a.effects.has(f.id))a.effects.set(f.id,[s.t,f])
  }
}

function recordStory(a,s){
  const {story,act,zone}=s
  assert.ok(story,'missing campaign state')
  assert.ok([0,1,2].includes(story.id))
  assert.equal(story.choices.length,act)
  assert.equal(story.won&story.done,story.won)
  if(story.mark){
    assert.equal(s.group,2)
    assert.ok(!(story.done&1<<zone))
    assert.ok(s.mobs.some(m=>m.id===story.mark&&!m.bounty),'marked target not visible')
    const objective=mission(story.id,zone)
    assert.equal(story.until>0,!!objective.seconds)
    assert.ok(story.progress>=0&&story.progress<=(objective.guards??0))
  }
  for(const e of s.events)if(e.type==='letter'||e.type==='aid')a.messages.push([s.t,zone,e])
  const last=a.story.at(-1)
  if(!last||last[1]!==zone||JSON.stringify(last[2])!==JSON.stringify(story))a.story.push([s.t,zone,story])
}

export function record(q,s,armed){
  const a=q.campaign??={own:new Set(),shots:[],effects:new Map(),mobs:new Map(),hazards:new Map(),events:[],story:[],messages:[]}
  if(armed)recordWeapons(a,s,q.id)
  recordStory(a,s)
  for(const m of s.mobs)if(regional.includes(m.role)){
    assert.equal(m.role,regional[s.zone])
    assert.equal(m.biome,s.zone)
    assert.equal(m.kind,enemyRoles[m.role].family)
    if(!a.mobs.has(m.id))a.mobs.set(m.id,[s.t,m])
  }
  for(const h of s.hazards)if(h.type==='regional'){
    assert.equal(h.role,a.mobs.get(h.owner)?.[1].role)
    assert.ok(h.r>0&&h.life>=0&&h.life<=h.span)
    if(!a.hazards.has(h.id))a.hazards.set(h.id,[s.t,h])
  }
  for(const e of s.events)if(e.type==='regional'){
    assert.equal(e.role,a.mobs.get(e.owner)?.[1].role)
    a.events.push([s.t,e])
  }
}

export function verify(group,armed){
  const {campaign:a,state:s}=group[0]
  const full=s.phase==='won'
  if(armed){
    const fired=new Set(a.shots.map(([,e])=>e.mode).filter(Boolean))
    const seen=new Set([...a.effects.values()].map(([,f])=>f.mode))
    console.log('Party weapons',a.shots.length,'shots',...fired,'effects',...seen)
    for(const [i,q] of group.entries()){
      assert.deepEqual(q.me.loadout,armaments[i])
      assert.ok(q.me.damage>0&&q.me.hits>0)
      assert.deepEqual(q.campaign.shots,a.shots)
      assert.deepEqual(q.campaign.effects,a.effects)
    }
    for(const gun of guns.slice(12,18)){
      assert.ok(fired.has(gun.primary),gun.primary+' shot missing')
      assert.ok(fired.has(gun.alt.mode),gun.alt.mode+' shot missing')
    }
    for(const mode of effects)assert.ok(seen.has(mode),mode+' trace missing')
    assert.ok(a.shots.some(([,e])=>e.mode==='longbow'&&e.charge===1))
    assert.equal(new Set(a.shots.filter(([,e])=>e.mode==='twin').map(([,e])=>e.hand)).size,2)
  }
  const roles=new Set([...a.mobs.values()].map(([,m])=>m.role))
  console.log('Regional enemies',a.mobs.size,...roles,'telegraphs',a.hazards.size,'resolved',a.events.length)
  assert.deepEqual(roles,new Set(full?regional:regional.slice(0,1)))
  for(const q of group){
    for(const key of ['mobs','hazards','events','messages','story'])assert.deepEqual(q.campaign[key],a[key])
    assert.deepEqual(q.state.story,s.story)
  }
  const zones=full?[0,2,1,3]:[0],choices=full?[2,armed?1:2,2]:[]
  const letters=a.messages.filter(([,,e])=>e.type==='letter').map(([,zone,e])=>[zone,e.state])
  assert.deepEqual(letters,zones.flatMap(z=>[[z,'mark'],[z,s.story.won&1<<z?'won':'lost']]))
  assert.equal(s.story.done,full?15:1)
  assert.equal(s.story.mark,0)
  assert.equal(s.story.until,0)
  assert.deepEqual(s.story.choices,choices)
  const marked=new Set()
  for(const [,z,v] of a.story){
    if(v.mark)marked.add(z)
    assert.equal(v.id,s.story.id)
    assert.deepEqual(v.choices,choices.slice(0,zones.indexOf(z)))
  }
  assert.deepEqual([...marked],zones)
  const aid=new Set(a.messages.filter(([,,e])=>e.type==='aid').map(([,,e])=>e.effect))
  if(full){
    assert.ok(aid.has('sabotage'),'final choice did not affect the guardian')
    assert.equal(aid.has('ambush'),choices[1]===2)
  }
  console.log('Synchronized story',s.story,'aid',...aid)
}
