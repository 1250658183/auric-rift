import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {prepare,stepThreats} from '../server/ai.js'
import {factions,exposedToFormation} from '../shared/factions.js'
import {dist,point,DT} from '../shared/rules.js'
import {formationSpot,arriveWave,planWave,breachTime} from '../server/director.js'

function squad(zone){
  const r=new Run('PAIR',false,141)
  for(let i=0;i<4;i++)r.join('hunter'+i,i%3)
  r.start(0);r.act=zone;r.begin()
  r.enemies=[];r.events=[];r.site=1;r.group=2
  const [p]=r.players
  for(const q of r.players)Object.assign(q,{x:0,y:0,z:0,inv:30,yaw:0,vx:0,vz:0})
  const at=(x,z)=>({x,y:0,z})
  Object.defineProperty(r,'map',{value:{w:60,d:60,points:[null,at(0,-20)],blocks:[],
    spawns:[at(0,-5),at(-7,-14),at(6,-15),at(0,14)]}})
  const [native,leader,side,last]=factions[zone].roles
  r.queue=[leader,side,native,last,'ray','wing','guard','hound','wing','hound']
  r.director=planWave(r)
  const spawn=()=>{
    const key=r.queue.shift(),spot=formationSpot(r,key)
    assert.ok(spot)
    const e=r.spawn(key,false,spot,true)
    const gap=arriveWave(r,e,0,0)
    assert.equal(e.duration,breachTime)
    assert.ok(dist(p,e)>=10)
    return {e,gap}
  }
  const {e,gap}=spawn(),{e:ally}=spawn()
  assert.equal(Math.ceil(gap/DT),2)
  assert.equal(e.aggro,ally.aggro)
  assert.ok(e.x*ally.x<0&&dist(e,ally)<=15)
  for(const f of [e,ally])f.phase='move'
  return {r,e,ally,p,leader}
}

test('coordinated entries choose mutually visible crossing lanes and freeze predictions before a reversal',()=>{
  for(const [zone] of factions.entries()){
    const {r,e,p,ally,leader}=squad(zone)
    p.vx=7.5
    prepare(e,p,leader,r)
    const fields=r.danger.filter(h=>h.type==='formation')
    assert.ok(fields.length>1)
    const [first,...relay]=fields
    assert.ok(relay.every(h=>h.partner===ally.id&&h.span>first.span+.24))
    const original=fields.map(h=>[point(h),h.end&&point(h.end)])
    p.x=-6;p.vx=-7.5
    assert.ok(fields.every(h=>!exposedToFormation(h,p,r.map)),leader)
    stepThreats(r)
    assert.deepEqual(fields.map(h=>[point(h),h.end&&point(h.end)]),original)
    ally.phase='stun'
    stepThreats(r)
    assert.deepEqual(r.danger.filter(h=>h.type==='formation'),[first])
    assert.ok(r.events.some(h=>h.type==='formation'&&h.intent==='cancel'))
  }
})

test('no close-range or duplicate linked follow-ups on one rider; another rider remains eligible',()=>{
  for(const [zone,f] of factions.entries()){
    const {r,e,p,ally,leader}=squad(zone)
    Object.assign(ally,{x:0,z:2})
    prepare(e,p,leader,r)
    assert.equal(r.danger.length,1)
    ally.x=7;ally.z=-14;e.x=-6;e.z=-14
    prepare(e,p,leader,r)
    const second=Object.assign(r.spawn(leader,false,{x:-4,z:-11}),{phase:'move'})
    Object.assign(r.spawn(f.roles[0],false,{x:4,z:-12}),{phase:'move'})
    prepare(second,p,leader,r)
    assert.ok(!r.danger.some(h=>h.owner===second.id&&h.partner))
    prepare(second,r.players[1],leader,r)
    assert.ok(r.danger.some(h=>h.owner===second.id&&h.partner&&h.to===r.players[1].id))
  }
})

test('only an unsupported multiplayer opening calls early reinforcements',()=>{
  function gap(seats,phases,{down=false,group=2,cover=false}={}){
    const members=Array.from({length:seats},()=>({hp:100}))
    if(down)members[0].hp=0
    const room={online:members,alive:members.filter(q=>q.hp),act:0,zone:0,group,
      enemies:phases.map(phase=>({hp:10,phase})),director:[{end:true,cover}],queue:[]}
    const e={kind:'guard',cool:0}
    const wait=arriveWave(room,e,0,0)
    assert.equal(e.duration,breachTime)
    return wait
  }
  const line=['move','spawn','spawn']
  assert.equal(gap(2,line),.66)
  assert.equal(gap(4,line),.44)
  assert.ok(gap(4,line,{down:true})>2)
  assert.ok(gap(1,line)>=.8)
  assert.ok(gap(4,line,{group:1})>=.8)
  assert.ok(gap(4,line,{cover:true})>=.8)
  assert.ok(gap(4,['spawn'])>=.8)
  for(const phase of ['wind','strike'])assert.ok(gap(4,[...line,phase])>=.8)
  assert.ok(gap(4,Array(10).fill('spawn'))>1.6)
})
