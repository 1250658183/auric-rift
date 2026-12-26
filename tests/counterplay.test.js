import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {seeker,stepThreats} from '../server/fields.js'
import {shoot,harm} from '../server/arsenal.js'
import {stepEnemy} from '../server/ai.js'
import {ground} from '../shared/maps.js'
import {angle,dist,motor,moves,EYE,DT,IDLE,heroes} from '../shared/rules.js'
import {approaching} from '../src/dodge.js'

function trial(zone,{hero=0,direction=1,gap=12,hard=false,rage=false}={}){
  const r=new Run('ATTACK',true,5141+zone),p=r.join('旅人',hero)
  r.start(hard);r.act=zone;r.begin();r.resetScene()
  const base=r.map.points[4],x=base.x,z=base.z+gap
  Object.assign(p,{x,z,y:ground(r.map,x,z),vx:heroes[hero].speed*direction,vz:0,inv:0,yaw:0})
  r.group=4;r.wave(4);r.queue=[]
  if(rage)r.bossStage=3
  const e=r.enemies[0]
  Object.assign(e,{phase:'move',yaw:Math.PI,cool:0,pattern:zone===0?1:0})
  r.events=[]
  return {r,p,e}
}

test('the warning clears when a committed projectile is moving away',()=>{
  const {p}=trial(1)
  const q={x:p.x+4,y:p.y+1.08,z:p.z,vx:13,vy:0,vz:0}
  assert.ok(approaching(q,p),'a star with guidance can still return')
  q.spent=true
  assert.ok(!approaching(q,p))
  q.vx=-13
  assert.ok(approaching(q,p))
  p.boost=.14;p.dx=-1;p.dz=0
  assert.ok(!approaching(q,p),'player has dashed clear')
})

function exercise(zone,opt,action,delay){
  const {r,p,e}=trial(zone,opt)
  if(action==='idle')p.vx=0
  if(zone===1)seeker(r,e,p,1)
  let lock=-1,fixed
  for(let i=0;i<180;i++){
    const star=r.projectiles[0]
    if(zone===0?e.landing:star?.spent){
      const value=zone===0?e.landing:[star.vx,star.vy,star.vz]
      if(lock<0){
        lock=i;fixed=structuredClone(value)
        if(zone===0)assert.deepEqual(r.snapshot().mobs[0].landing,fixed)
      }
      assert.deepEqual(value,fixed,'no steering after lock')
    }
    const react=lock>=0&&i>=lock+delay
    const right=action==='idle'?0:opt.direction*(react&&action!=='run'?-1:1)
    motor(p,{...IDLE,r:right,dash:react&&action==='dash'},r.map)
    if(zone===0)stepEnemy(e,r)
    else stepThreats(r)
    if(zone===0?e.phase==='strike'&&e.contact>0:!r.projectiles.length){
      assert.ok(lock>=0)
      if(zone===0){
        assert.equal(r.events.filter(e=>e.type==='pinned').length,1)
        assert.equal(r.snapshot().mobs[0].landing,undefined)
        assert.ok(dist(e,fixed)<1e-5)
      }
      return {hit:r.events.some(e=>e.type==='hurt'),window:(i-lock)*DT}
    }
  }
  assert.fail('attack never resolved')
}

for(const [zone,name] of ['Fang leap','Lagoon cutoff star'].entries()){
  test(name+' anticipates steady strafes but cannot follow a late dodge',()=>{
    let hits=0,stationary=0
    for(const hard of [false,true])for(const rage of [false,true])for(const hero of [0,1,2])
      for(const gap of [10,11.5,13,16.4])for(const direction of [-1,1]){
        const opt={hero,gap,hard,rage,direction}
        const q=exercise(zone,opt,'run')
        if(q.hit){
          hits++
          assert.ok(q.window>=(zone===0?.8:.5),'warning window before contact')
        }
        if(exercise(zone,opt,'idle').hit)stationary++
        // End-to-end reaction after the tell, including input delivery.
        for(const delay of [12,21,29]){
          assert.equal(exercise(zone,opt,'dash',delay).hit,false)
          if(delay<=21)assert.equal(exercise(zone,opt,'reverse',delay).hit,false)
        }
      }
    assert.ok(hits>=80,'strafe contacts '+hits)
    assert.ok(stationary>=90,'stationary contacts '+stationary)
  })
}

test('leap stays at the marked point if fury starts during the jump',()=>{
  const {r,e,p}=trial(0,{gap:13})
  for(let i=0;i<65&&!e.landing;i++)stepEnemy(e,r)
  const locked=structuredClone(e.landing)
  assert.ok(locked)
  const yaw=e.yaw
  r.bossStage=3
  for(let i=0;i<90;i++){
    motor(p,{...IDLE,r:-1},r.map);stepEnemy(e,r)
    assert.equal(e.yaw,yaw)
    if(e.phase==='strike'&&e.contact)break
  }
  assert.ok(dist(e,locked)<1e-5)
  assert.equal(r.events.filter(e=>e.type==='swing').length,1)
  assert.ok(!r.events.some(e=>e.type==='hurt'))
})

test('a pillar clips the leap warning and prevents damage through cover',()=>{
  const {r,e,p}=trial(0,{gap:13})
  p.vx=0
  stepEnemy(e,r)
  assert.equal(e.action,'leap')
  const pillar={x:e.x,z:e.z+7,w:2,d:1,h:18,top:18}
  Object.defineProperty(r,'map',{value:{...r.map,blocks:[...r.map.blocks,pillar]}})
  for(let i=0;i<65&&!e.landing;i++)stepEnemy(e,r)
  assert.ok(e.landing.z<=pillar.z-pillar.d-1.49)
  const fixed=structuredClone(e.landing)
  for(let i=0;i<85&&!e.contact;i++)stepEnemy(e,r)
  assert.ok(dist(e,fixed)<1e-5)
  assert.ok(!r.events.some(e=>e.type==='hurt'))
})

test('a critical stagger cancels both the leap and its footprint',()=>{
  const {r,e,p}=trial(0)
  for(let i=0;i<65&&!e.landing;i++)stepEnemy(e,r)
  assert.ok(e.landing)
  harm(r,p,e,400,true)
  assert.equal(e.phase,'stun')
  assert.equal(r.snapshot().mobs[0].landing,undefined)
  for(let i=0;i<67;i++)stepEnemy(e,r)
  assert.equal(r.events.filter(e=>e.type==='swing'||e.type==='hurt').length,0)
})

test('only the middle lagoon orb cuts off movement and one shot clears it',()=>{
  for(const zone of [0,1,2,3]){
    const {r,e,p}=trial(zone,{gap:12})
    p.vx=0
    for(let i=0;i<3;i++)seeker(r,e,p,i)
    assert.deepEqual(r.projectiles.map(q=>!!q.cutoff),[false,zone===1,false])
    if(zone!==1)continue
    for(let i=0;i<18;i++)stepThreats(r)
    const star=r.projectiles.find(q=>q.cutoff)
    p.yaw=angle(p,star);p.pitch=Math.atan2(star.y-p.y-EYE,dist(p,star))
    shoot(r,p,{n:1,at:r.t})
    assert.equal(r.projectiles.length,2)
    assert.ok(!r.projectiles.some(b=>b.cutoff))
    assert.ok(r.events.some(q=>q.type==='intercept'&&q.by===p.id))
  }
})

test('cover in front of the primary target does not skip the opening volley for the rest of the party',()=>{
  const r=new Run('FAN',false,922)
  for(let i=0;i<4;i++)r.join('旅人'+i,i%3)
  r.start();r.act=1;r.begin();r.resetScene()
  const {x,z}=r.map.points[4]
  const shield={x,z:z+7.1,w:2.4,d:.83,h:16,top:16}
  Object.defineProperty(r,'map',{value:{...r.map,blocks:[...r.map.blocks,shield]}})
  for(const [i,p] of r.players.entries()){
    const dx=[0,-19,19,13][i],dz=[10,7,8,-12][i]
    Object.assign(p,{x:x+dx,z:z+dz,y:ground(r.map,x+dx,z+dz),inv:0})
  }
  r.group=4;r.wave(4)
  const e=r.enemies[0],leader=r.players[0]
  Object.assign(e,{phase:'move',cool:0,yaw:Math.PI,aggro:leader.id,until:10,target:leader.id})
  stepEnemy(e,r)
  assert.equal(e.victim,leader.id)
  assert.equal(e.action,'seek')
  for(let i=0;i<180&&e.phase!=='recover';i++)stepEnemy(e,r)
  assert.deepEqual(r.projectiles.filter(q=>q.cutoff).map(q=>q.seek),r.players.map(p=>p.id))
  const aimed=r.projectiles.find(q=>q.cutoff&&q.seek===leader.id)
  for(let i=0;i<120&&r.projectiles.includes(aimed);i++)stepThreats(r)
  assert.ok(!r.projectiles.includes(aimed))
  assert.ok(aimed.z<shield.z,'solid cover stops the star')
})
