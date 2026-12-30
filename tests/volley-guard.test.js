import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ring} from '../server/hunt.js'
import {ability,fireWeapon} from '../server/arsenal.js'
import {angle,dist,DT,EYE,guns} from '../shared/rules.js'
import {ground} from '../shared/maps.js'
import {weak} from '../shared/target.js'

const bow=guns[14]
const total=e=>e.hp+e.ar+e.sh

// Keep the sightline fixed, using real hunt spawns, defense layers, weapon
// callbacks and damage. Isolate the leader from patrols and other victims.
function arena(kind,{hunt=true,stack=false,seats=1}={}){
  const king=kind==='titan'
  const room=new Run('VOLLEY',seats===1,912)
  for(let i=0;i<seats;i++)room.join('P'+i,2,[0,1,bow.id])
  const [p]=room.players
  room.start(0);weaponBench(room)
  if(king){room.act=3;room.begin()}
  room.resetScene()
  Object.assign(room,{time:1,t:60,site:king?4:1,bossStage:king?1:0,total:1,nextSpawn:Infinity,
    events:[],hitRand:()=>stack?0:.95})
  for(const q of room.players){
    Object.assign(q,{gun:2,over:2,prime:true,inv:0})
    q.mods[8]=1 // First shot after switching, during the 夜翳 dash buff.
    if(stack){
      q.rank=7;q.mods[4]=2;q.mods[10]=2
      q.gear[2]={gun:bow.id,rarity:3,level:5,affix:10}
    }
  }
  let enemy
  if(!king&&hunt){
    const trail=room.map.trails.find(t=>!!t.high===(kind==='ray'))
    p.x=trail.x;p.z=trail.bell.z+16;p.y=ground(room.map,p.x,p.z)
    assert.ok(ring(room,p,trail))
    enemy=room.enemies.find(e=>e.id===room.hunt.leader)
    assert.equal(enemy.kind,kind)
    room.enemies=[enemy]
  }else enemy=room.spawn(kind,!king,{x:0,z:112.2})
  const hover=enemy.y-enemy.base
  for(const [i,q] of room.players.entries())Object.assign(q,{x:i*.85,z:118,y:ground(room.map,i*.85,118)})
  enemy.x=0;enemy.z=112.2;enemy.base=ground(room.map,enemy.x,enemy.z)
  Object.assign(enemy,{y:enemy.base+hover,phase:'move',yaw:angle(enemy,p),cool:30})
  function fire(charge=1,shooter=p){
    const before=total(enemy),at=room.events.length
    const focus=weak(enemy)
    shooter.yaw=angle(shooter,focus)
    shooter.pitch=Math.atan2(focus.y-shooter.y-EYE,dist(shooter,focus))
    shooter.weaponCharge=charge
    const accepted=fireWeapon(room,shooter,{n:room.t,at:room.t},bow,false,()=>{
      shooter.shots++;shooter.ammo[shooter.gun]--;shooter.weaponCharge=0
    })
    assert.ok(accepted)
    const events=room.events.slice(at)
    assert.ok(events.some(e=>e.type==='shot'&&e.weapon===bow.id&&e.charge===charge))
    const hits=events.filter(e=>e.type==='hit'&&e.mob===enemy.id)
    assert.ok(hits.some(e=>e.crit&&e.weapon===bow.id))
    const dealt=before-total(enemy)
    assert.equal(hits.reduce((sum,h)=>sum+h.d,0),dealt)
    return dealt
  }
  return {room,p,enemy,fire}
}

for(const kind of ['guard','ray']){
  test(kind+' hunt leader takes full bow damage after the real shield and armor',()=>{
    const {room,p,enemy,fire}=arena(kind),life=total(enemy)
    const early=arena(kind).fire(DT/bow.primaryParams.chargeTime)
    // Isolate the classification: the control has identical HP and layers,
    // without elite/hunt status. Neither shooter has an anti-elite bonus.
    const control=arena(kind)
    control.enemy.elite=false
    control.room.hunt=null
    const full=fire()
    assert.equal(full,control.fire())
    assert.ok(full>early&&full>life*.7)
    assert.equal(p.damage,full)
    assert.equal(enemy.sh+enemy.ar,0)
    if(kind==='ray'){
      assert.equal(full,life)
      assert.equal(p.kills,1)
      assert.equal(room.drops.filter(d=>d.kind==='core'&&d.mob===enemy.id).length,1)
    }
  })
}

test('a single charged weak hit kills an ordinary elite and pays for the actual damage once',()=>{
  const {room,p,enemy,fire}=arena('guard',{hunt:false})
  const life=total(enemy)
  assert.equal(fire(),life)
  assert.equal(enemy.hp,0)
  assert.equal(p.kills,1)
  assert.equal(p.damage,life)
  assert.equal(room.drops.filter(d=>d.kind==='core'&&d.mob===enemy.id).length,1)
})

test('two F blades cannot consume the damage of a charged bow fired in the same tick',()=>{
  function sequence(delay){
    const {room,p,enemy,fire}=arena('ray')
    p.prime=false;p.mods[8]=0
    ability(room,p)
    room.time+=delay
    fire()
    const hits=room.events.filter(e=>e.type==='hit'&&e.mob===enemy.id)
    assert.deepEqual(hits.map(e=>e.source),['blade','blade','gun'])
    assert.equal(p.damage,hits.reduce((sum,h)=>sum+h.d,0))
    return hits.map(e=>e.d)
  }
  // Advance only the encounter clock. The attacker's buff state is fixed.
  const immediate=sequence(0)
  assert.deepEqual(immediate,sequence(8))
  assert.ok(immediate[2]>600)
})

// Full draw, first round, level-5 legendary, seven solar cores, two weak
// ranks, two elite ranks, dash, boss weak-point modifier, frost vs flesh.
const stacked=lucky=>Math.round(bow.dmg*bow.primaryParams.maxMult*2*1.75*1.665*
  bow.crit*2*1.9*1.4*1.09*.96*(lucky?1.55:1))

for(const lucky of [false,true])test('four archers in one tick each deal their own damage, lucky='+lucky,()=>{
  const {room,enemy,fire}=arena('titan',{stack:true,seats:4})
  room.hitRand=()=>lucky?0:.95
  let hp=enemy.hp
  for(const shooter of room.players){
    const expected=Math.min(hp,stacked(lucky))
    assert.equal(fire(1,shooter),expected)
    assert.equal(shooter.damage,expected)
    hp-=expected
    assert.equal(enemy.hp,hp)
    assert.equal(shooter.kills,hp===0?1:0)
  }
  assert.equal(room.events.filter(e=>e.type==='shot').length,4)
  assert.equal(room.events.filter(e=>e.type==='hit'&&e.kill).length,lucky?1:0)
})

test('one nonlethal arrow can cross both guardian thresholds with no deferred HP correction',()=>{
  const {room,enemy,fire}=arena('titan',{stack:true})
  room.hitRand=()=>.95
  assert.equal(fire(),stacked(false))
  const remaining=enemy.max-stacked(false)
  assert.ok(remaining>0&&remaining<enemy.max*.34)
  assert.equal(enemy.hp,remaining)
  const before=room.events.length
  room.step(new Map())
  // The real ice filament can strike the same enemy on the next tick.
  // Every point of the difference must be traced to another accepted hit.
  const later=room.events.slice(before)
  const damage=later.filter(e=>e.type==='hit'&&e.mob===enemy.id).reduce((n,h)=>n+h.health,0)
  assert.equal(enemy.hp,remaining-damage)
  assert.deepEqual(later.filter(e=>e.type==='enrage').map(e=>e.phase),[3])
  assert.equal(room.bossStage,3)
})

test('a lethal opening arrow skips both phases and the guardian pays out only once',()=>{
  const {room,p,enemy,fire}=arena('titan',{stack:true})
  assert.equal(enemy.aspect,3)
  assert.ok(stacked(true)>enemy.max)
  assert.equal(fire(),enemy.max)
  assert.equal(enemy.hp,0)
  assert.equal(p.damage,enemy.max)
  assert.equal(p.kills,1)
  assert.equal(room.events.filter(e=>e.type==='hit'&&e.lucky&&e.crit&&e.kill).length,1)
  for(let i=0;i<Math.ceil(2/DT);i++)room.step(new Map())
  assert.equal(room.guardianRewarded,true)
  assert.equal(room.events.filter(e=>e.type==='guardianLoot').length,1)
  assert.equal(room.events.some(e=>e.type==='enrage'),false)
  assert.equal(room.enemies.some(e=>e.link),false)
})
