// Four clients using ordinary movement, aim and trigger inputs. Capture
// weapon identity and wire effects at every receiver, including spectators
// of another player's trigger. No access to the authority's internal state.
import assert from 'node:assert/strict'
import {guns} from '../shared/rules.js'

// Group order is resumed scout, bulwark, assassin, second scout.
// Two four-seat runs cover all six distinct primary and trace families.
const extra=process.env.VOLLEY==='2'
export const armaments=extra?[[11,9,1],[0,1,2],[0,1,6],[9,6,2]]:[[11,9,1],[1,3,2],[6,0,5],[9,6,2]]
const expected=armaments.map((kit,i)=>kit[i%3])

export function volleyInput(c,s,p){
  c.gun=0
  const id=p.loadout[c.gun],release=id===3&&p.weaponCharge===1
  const vent=id===11&&p.ammo[c.gun]<=2
  // Let the grenade land within an opening lane. Keep the existing
  // tracking pilot for the other five modes.
  if(id===5)c.pitch=-.22
  if(id===9&&s.mobs.some(e=>e.hp&&!e.post)&&!c.use){
    // The blade's outbound range is 18m. Close the gap while tracking.
    c.f=.95;c.r=.2
  }
  c.skill=false
  c.reload=vent
  c.release=release
  c.fire=c.held=!release&&!vent
  c.at=s.t
}

export function recordVolley(q,s){
  const a=q.volleyReport??={shots:[],traces:new Set(),charge:false,pellets:false,well:false,overdrive:false,beam:false}
  for(const e of s.events){
    if(e.type==='shot'){
      a.shots.push([s.t,e.by,e.serial,e.weapon])
      assert.equal(s.players.find(p=>p.id===e.by).loadout[e.gun],e.weapon)
      if(e.weapon===3&&e.charge===1)a.charge=true
      if(e.weapon===1&&e.pellets?.length>1)a.pellets=true
      if(e.weapon===11&&e.vent)a.overdrive=true
    }
    if(e.type==='bolt'&&e.mode==='tether')a.beam=true
  }
  for(const trace of s.traces){
    a.traces.add(trace.mode)
    if(trace.mode==='lob'&&trace.well)a.well=true
  }
}

// Give the tracking pilot extra time on distant enemy spawn patterns.
export function demonstrated(group){
  return group.every(q=>q.state.time>=9&&q.me.damage>0&&q.volleyReport.beam&&q.volleyReport.overdrive)
}

export async function verifyVolley(group,until){
  // Stop issuing input before taking a common prefix across all receivers.
  const end=Math.max(...group.map(q=>q.state.t))
  await until(()=>group.every(q=>q.state.t>=end))
  const shots=q=>q.volleyReport.shots.filter(([t])=>t<=end)
  const timeline=shots(group[0])
  assert.deepEqual(new Set(timeline.map(x=>x[3])),new Set(expected))
  for(const [i,q] of group.entries()){
    assert.deepEqual(q.me.loadout,[expected[i],null,18])
    assert.deepEqual(shots(q),timeline)
    const report=q.volleyReport
    for(const flag of extra?['pellets','overdrive','beam']:['charge','well','overdrive','beam'])assert.ok(report[flag],flag+' event missing')
    for(const mode of [extra?'homing':'lob','return'])assert.ok(report.traces.has(mode),mode+' trace missing')
  }
  console.log('Matched four weapon timelines:',timeline.length,'shots from',
    [...new Set(timeline.map(x=>x[3]))].map(id=>guns[id].primary).join(', '))
  console.log(extra?'Scatter, homing, blade and vent passed':'Full charge, gravity well, blade and vent passed')
}
