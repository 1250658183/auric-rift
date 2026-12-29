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
  room.start(0)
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
  function followUp(){
    // Aimed draw plus recovery. Pay a full reload on an empty magazine.
    const delay=1.1+(p.ammo[2]?0:bow.reload)
    room.time+=delay;room.t+=Math.round(delay/DT)
    p.over=Math.max(0,p.over-delay)
    if(!p.ammo[2])p.ammo[2]=bow.mag
    return fire()
  }
  return {room,p,enemy,fire,followUp}
}

for(const kind of ['guard','ray']){
  test(kind+' hunt leader survives a full draw, which still beats an early release',()=>{
    const {enemy,fire,followUp}=arena(kind),life=total(enemy)
    const early=arena(kind).fire(DT/bow.primaryParams.chargeTime)
    const full=fire()
    assert.ok(full>early&&full>life*.25,kind+' charge must matter')
    assert.ok(enemy.hp>=enemy.max*.61,'a single volley must leave a response window')
    for(let i=0;i<10&&enemy.hp;i++)assert.ok(followUp()>0)
    assert.equal(enemy.hp,0)
  })
}

test('one arrow cannot delete an ordinary elite, while a plain foe remains vulnerable',()=>{
  const {room,p,enemy,fire}=arena('guard',{hunt:false})
  fire()
  assert.ok(enemy.hp>=enemy.max*.37&&enemy.hp<enemy.max*.75)
  const ordinary=room.spawn('guard',false,enemy)
  ordinary.phase='move';room.enemies=[ordinary]
  p.prime=true;p.weaponCharge=1
  assert.ok(fireWeapon(room,p,{n:room.t,at:room.t},bow,false,()=>{p.shots++}))
  assert.equal(ordinary.hp,0)
})

test('two F blades and a charged bow in the same tick share the hunt damage window',()=>{
  const {room,p,enemy,fire,followUp}=arena('ray')
  p.prime=false;p.mods[8]=0
  ability(room,p)
  assert.equal(room.events.filter(e=>e.type==='hit'&&e.source==='blade').length,2)
  fire()
  assert.ok(enemy.hp>=enemy.max*.61)
  for(let i=0;i<10&&enemy.hp;i++)followUp()
  assert.equal(enemy.hp,0)
  assert.equal(room.events.filter(e=>e.type==='hit'&&e.kill&&e.mob===enemy.id).length,1)
})

test('four simultaneous archers draw from one guardian damage window',()=>{
  const {room,enemy,fire}=arena('titan',{stack:true,seats:4})
  const first=fire()
  for(const q of room.players.slice(1))fire(1,q)
  const loss=enemy.max-enemy.hp
  assert.ok(loss>first&&loss<=enemy.max*.161)
  assert.equal(room.events.filter(e=>e.type==='shot').length,4)
})

test('a lucky fully stacked bow cannot skip either guardian transition, sustained shots can win',()=>{
  const {room,enemy,fire,followUp}=arena('titan',{stack:true})
  assert.equal(enemy.aspect,3)
  const opening=fire()
  assert.ok(room.events.some(e=>e.type==='hit'&&e.lucky&&e.crit))
  assert.ok(opening>enemy.max*.08&&opening<=enemy.max*.17)
  // Resolve the authoritative phase checks after each volley. Advance game
  // time between releases rather than simulating movement or dodging here.
  for(let i=0;i<32&&enemy.hp;i++){
    const stage=room.bossStage
    room.step(new Map())
    if(room.bossStage!==stage){
      assert.equal(room.bossStage,stage+1)
      assert.equal(enemy.hp,Math.floor(enemy.max*(stage===1?.70:.34)))
    }
    followUp()
  }
  assert.equal(enemy.hp,0)
  assert.deepEqual(room.events.filter(e=>e.type==='enrage').map(e=>e.phase),[2,3])
  assert.equal(room.events.filter(e=>e.type==='hit'&&e.kill&&e.mob===enemy.id).length,1)
})
