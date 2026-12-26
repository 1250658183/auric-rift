import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {Run} from '../server/run.js'
import {seeker,separate,pulse,stepThreats} from '../server/fields.js'
import {shoot,harm} from '../server/arsenal.js'
import {stepEnemy} from '../server/ai.js'
import {guardians} from '../shared/guardians.js'
import {createMonster} from '../src/monsters.js'
import {ground,maps} from '../shared/maps.js'
import {cast,target} from '../shared/target.js'
import {dist,motor,moves,EYE,DT} from '../shared/rules.js'
import {Masonry} from '../src/scenery/craft.js'
import {districts} from '../src/scenery/districts.js'

function setup(zone=0,count=1){
  const r=new Run('FIELD',count===1,3701+zone)
  for(let i=0;i<count;i++)r.join('队员'+i,i%3)
  r.start()
  r.zone=zone;r.act=zone
  r.resetScene()
  const u=r.map.points[4]
  for(const [j,p] of r.players.entries()){
    p.x=u.x+j*1.17;p.z=u.z+13;p.y=ground(r.map,p.x,p.z);p.inv=0
  }
  r.group=4;r.wave(4)
  const [king]=r.enemies
  king.phase='move'
  return {r,king,p:r.players[0],team:r.players}
}
function health(p){return p.hp+p.sh}

test('either fork keeps the party in the same world through the first forge',()=>{
  for(const site of [1,2]){
    const r=new Run('JOURNEY',false,405)
    const a=r.join('一',0),b=r.join('二',1)
    r.start()
    const clear=()=>{r.enemies=[];r.queue=[];r.next=-1;r.step(new Map())}
    clear()
    assert.deepEqual(r.travel,[1,2])
    const z=b.z,x=b.x,goal=r.map.points[site]
    Object.assign(a,{x:goal.x,z:goal.z,y:goal.y})
    r.step(new Map())
    assert.equal(r.group,2);assert.equal(r.site,site)
    assert.equal(b.x,x);assert.equal(b.z,z)
    clear()
    assert.equal(r.phase,'forge')
    for(const p of r.players)r.choose(p,p.options[0],1)
    r.step(new Map())
    assert.equal(r.phase,'play')
    assert.deepEqual(r.travel,[3-site])
    assert.ok(dist(goal,a)<.001)
    assert.equal(b.x,x);assert.equal(b.z,z)
  }
})
test('shockwave harms a standing player once, while a timed jump and dash avoid it',()=>{
  const {r,king,team}=setup(0,4)
  const before=team.map(health)
  pulse(r,king)
  for(let i=0;i<92;i++){
    if(i===38)motor(team[1],{f:0,r:0,jump:true},r.map)
    else motor(team[1],{f:0,r:0},r.map)
    motor(team[2],{dash:i===44,f:i>=44?1:0,r:0},r.map)
    stepThreats(r)
    for(const p of team)if(p.inv)p.inv=Math.max(0,p.inv-DT)
  }
  assert.deepEqual(team.map((p,j)=>before[j]-health(p)),[moves.nova.dmg,0,0,moves.nova.dmg])
})
test('final enraged shockwave has a second independent front after an audible warning',()=>{
  const {r,king,p}=setup(3)
  r.bossStage=3
  pulse(r,king);assert.ok(r.danger.some(h=>h.type==='echo'))
  const before=health(p)
  for(let j=0;j<180;j++){stepThreats(r);p.inv=Math.max(0,p.inv-DT)}
  assert.equal(r.events.filter(e=>e.type==='pulse').length,2)
  assert.equal(before-health(p),moves.nova.dmg*2)
})
test('the mobile brand follows each target, ignores self and punishes clustering only',()=>{
  for(const spread of [false,true]){
    const {r,team}=setup(1,2)
    const before=team.map(health)
    separate(r)
    assert.equal(r.danger.length,2)
    for(let i=0;i<180;i++){
      if(spread&&i<60)team[1].x+=.114
      stepThreats(r)
    }
    assert.equal(r.danger.length,0)
    for(const [j,p] of team.entries())assert.equal(before[j]-health(p),spread?0:45)
  }
})
test('a homing shot steers, then commits, and can be intercepted by one accurate rifle shot',()=>{
  const {r,king,p}=setup(1)
  king.yaw=Math.PI
  seeker(r,king,p,0)
  const [orb]=r.projectiles
  const vx=orb.vx
  for(let j=0;j<25;j++)stepThreats(r)
  assert.ok(Math.abs(orb.vx-vx)>1)
  const d=dist(p,orb)
  p.yaw=Math.atan2(orb.x-p.x,p.z-orb.z)
  p.pitch=Math.atan2(orb.y-p.y-EYE,d)
  shoot(r,p,{n:1,at:r.t})
  assert.equal(r.projectiles.length,0)
  assert.equal(p.hits,1)
  assert.ok(r.events.some(e=>e.type==='intercept'&&e.by===p.id))
  seeker(r,king,p,1)
  const before=health(p)
  for(let i=0;i<180;i++)stepThreats(r)
  assert.equal(before-health(p),moves.seek.dmg)
})
test('finishing a guardian cancels pending threats before the next simulation tick',()=>{
  const {r,p,king}=setup(3)
  r.revives=0
  r.danger=[{type:'storm',x:p.x,y:p.y,z:p.z,r:3,life:DT*.2,dmg:999}]
  harm(r,p,king,1e6,true)
  for(let j=0;j<125;j++)r.step(new Map())
  assert.equal(r.phase,'won')
  assert.ok(p.hp>0)
  assert.equal(r.danger.length,0)
})
for(const [zone,guardian] of guardians.entries()){
  test(guardian.name+' opens with a field or tracking attack and the server lens stays inside its glowing joint',()=>{
    const {r,king}=setup(zone)
    for(let i=0;i<220&&king.phase!=='strike';i++){
      r.time+=DT;stepEnemy(king,r)
    }
    assert.ok(['nova','seek','storm','fissure'].includes(king.action))
    assert.equal(king.phase,'strike')
    const rig=createMonster('titan',zone),focus=rig.root.getObjectByName('focus')
    const actual=new Vector3(),expected=new Vector3()
    let clock=0
    for(const action of guardian.moves)for(const phase of ['wind','strike','recover']){
      for(let i=0;i<=24;i++){
        const e={...king,hp:.8,action,phase,progress:i/24,yaw:clock*1.2}
        rig.root.position.set(e.x,e.y,e.z);rig.root.rotation.y=-e.yaw
        rig.update(e,DT,clock);clock+=DT
        rig.root.updateMatrixWorld(true)
        const hit=target(e),w=hit.weak
        expected.set(w.x,w.y,w.z);focus.getWorldPosition(actual)
        assert.ok(actual.distanceTo(expected)<1e-6)
        const eye=new Vector3(e.x+7,e.base+EYE,e.z+13),dir=actual.clone().sub(eye).normalize()
        const shot=cast(eye,dir,{blocks:[]},[hit])
        assert.ok(shot.critical&&shot.id===e.id)
      }
    }
    rig.dispose()
  })
}
test('the suspended links and rooflines stay above player headroom over open ground',()=>{
  for(const map of maps){
    const b=new Masonry()
    districts(b,map)
    const v=b.coords
    assert.ok(v.length>900)
    for(let i=0;i<v.length;i+=3){
      const [x,y,z]=[v[i],v[i+1],v[i+2]]
      assert.ok(Number.isFinite(x+y+z))
      if(y-ground(map,x,z)>EYE+1.83)continue
      assert.ok(map.blocks.some(t=>Math.abs(t.x-x)<t.w+.17&&Math.abs(t.z-z)<t.d+.17),
        map.name+' headroom at '+[x,y,z])
    }
  }
})
