import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {round} from '../server/inputs.js'
import {ground} from '../shared/maps.js'
import {recordFactions} from './factions-party.js'

// Follow the four-player opener at the gateway's 20 Hz snapshot cadence.
function* westwind(seed){
  const r=new Run('WEST',false,seed)
  for(let i=0;i<4;i++)r.join('P'+i,i%3)
  r.start(0)
  for(const p of r.players){
    const x=-21+p.slot*.85,z=90+p.slot*.18
    Object.assign(p,{x,z,y:ground(r.map,x,z),inv:0})
  }
  r.wave(1)
  for(let i=0;i<70;i++){
    for(let j=0;j<3;j++)r.step(new Map())
    yield JSON.parse(JSON.stringify(r.snapshot(),round))
    r.events=[]
  }
}

for(const [seed,route,role,mate,shape] of [
  [0,'low','jackal','sapper','disc'],[1,'slope','banner','kestrel','lane']
])test('party audit follows the Westwind '+route+' link through impact',()=>{
  const q={}
  for(const s of westwind(seed)){
    recordFactions(q,s)
    const a=q.factions,link=[...a.links.values()][0]
    if(!link||!a.resolved.has(link.id))continue
    assert.equal(s.tempo.market,route)
    assert.equal(link.role,role)
    assert.equal(a.members.get(link.partner)[1].role,mate)
    assert.equal(a.warnings.get(link.id)[1].shape,shape)
    assert.equal(a.resolved.get(link.id).intent,'impact')
    return
  }
  assert.fail('missing Westwind opening combo')
})

test('party audit rejects a forged low-route pairing, location, caller or trap',()=>{
  const s=westwind(0).find(s=>s.hazards.some(h=>h.role==='jackal'&&h.partner))
  const h=s.hazards.find(h=>h.role==='jackal'&&h.partner)
  const bird=s.mobs.find(m=>m.role==='kestrel')
  const check=(state,attack)=>recordFactions({},{...s,...state,hazards:[{...h,...attack}],events:[]})
  check()
  for(const state of [{site:2},{group:1},{tempo:{market:'slope'}},{tempo:undefined}])
    assert.throws(()=>check(state),assert.AssertionError)
  for(const attack of [{partner:bird.id},{owner:bird.id,role:bird.role},{shape:'lane',end:h.origin}])
    assert.throws(()=>check({},attack),assert.AssertionError)
})
