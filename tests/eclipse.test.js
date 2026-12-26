import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ground} from '../shared/maps.js'
import {weak} from '../shared/target.js'
import {EYE,angle,dist,free,moves,point,DT} from '../shared/rules.js'
import {channeling,covered,secondsLeft,shadows} from '../shared/eclipse.js'
import {harm} from '../server/arsenal.js'
import {createMonster} from '../src/monsters.js'
import {Vector3} from 'three'

function trial(n=1,hard=false,zone=3){
  const r=new Run('SUN',n===1,212)
  for(let i=0;i<n;i++)r.join('test'+i,2)
  r.start(hard);r.act=zone;r.begin()
  const a=r.map.points[4],pos=(p,x,z)=>Object.assign(p,{x,z,y:ground(r.map,x,z),inv:0})
  r.players.forEach((p,i)=>pos(p,a.x+i*1.65,a.z+12))
  r.group=4;r.wave(4)
  const b=r.enemies[0]
  r.queue=[];r.events=[];r.bossStage=2
  Object.assign(b,{cool:0,pattern:3,guardNext:true,phase:'move',hp:Math.round(b.max*.61)})
  const p=r.players[0]
  const step=c=>r.step(new Map([[p.id,c]]))
  return {r,b,p,pos,step}
}
const life=p=>p.hp+p.sh
for(const hard of [false,true]){
  test('standing under open sky takes a single '+(hard?'hard':'normal')+' eclipse while high cover and a well-timed dash work',()=>{
    const {r,b,p,pos,step}=trial(3,hard)
    step()
    assert.ok(channeling(b))
    assert.ok(!b.steadfast)
    const [,h,d]=r.players
    const shadow=shadows(r.map,b).find(q=>q.x>0&&Math.abs(q.z-b.z)<1)
    assert.ok(shadow)
    pos(h,shadow.x,shadow.z)
    assert.equal(covered(r.map,b,h),true)
    assert.equal(covered(r.map,b,p),false)
    const before=r.players.map(life),expected=secondsLeft(r,b)
    for(let i=0;i<360&&b.phase!=='recover';i++){
      const dash=!d.dash&&channeling(b)&&secondsLeft(r,b)<.11
      r.step(new Map([[d.id,{f:0,r:dash?1:0,dash}]]))
    }
    assert.equal(r.events.filter(q=>q.type==='sunburst').length,1)
    assert.equal(r.events.find(q=>q.type==='sunburst').beams.length,2)
    assert.ok(Math.abs(r.time-expected-moves.eclipse.strike/(hard?1.08:1))<.08)
    assert.deepEqual(r.players.map((p,i)=>before[i]-life(p)),[Math.round(moves.eclipse.dmg*(hard?1.28:1)),0,0])
    for(let i=0;i<180&&b.phase!=='wind';i++)step()
    assert.equal(b.phase,'wind')
    assert.notEqual(b.action,'eclipse')
  })
  test('aimed railgun fire interrupts the '+(hard?'hard':'normal')+' sun and the player keeps control',()=>{
    const {r,b,p,step}=trial(1,hard)
    step()
    const before=life(p)
    let peak=0
    for(let i=0;i<232&&channeling(b);i++){
      const w=weak(b),o=point(p,EYE)
      const q=r.snapshot().mobs[0]
      peak=Math.max(peak,q.disruption)
      step({f:0,r:0,n:i+1,yaw:angle(o,w),pitch:Math.atan2(w.y-o.y,dist(o,w)),fire:true,held:true,ads:true})
    }
    assert.ok(peak>0&&peak<1)
    assert.ok(p.crits>=3)
    assert.equal(p.breaks,1)
    assert.equal(b.phase,'stun')
    assert.equal(life(p),before)
    assert.equal(r.events.filter(e=>e.type==='eclipsed').length,1)
    assert.equal(r.events.filter(e=>e.type==='sunburst').length,0)
  })
}
test('ward, other bosses and the first phase cannot channel an eclipse',()=>{
  for(const zone of [0,1,2,3]){
    const {r,b,step}=trial(1,false,zone)
    b.ward=zone===3?1:0
    step()
    assert.equal(b.phase,'wind')
    assert.ok(!channeling(b))
    assert.ok(!b.eclipseUsed)
  }
  const {r,b,step}=trial()
  r.bossStage=1;b.hp=b.max
  step()
  assert.ok(!channeling(b))
})
test('a new ward cannot invalidate a displayed break window',()=>{
  const {r,b,p,step}=trial()
  step()
  assert.ok(channeling(b))
  b.hp=Math.ceil(b.max*.32)
  step()
  assert.equal(r.bossStage,2)
  assert.ok(!b.ward)
  harm(r,p,b,b.max*.05,true)
  assert.equal(b.phase,'stun')
  step()
  assert.equal(r.bossStage,3)
  assert.ok(b.ward)
})
test('shelters are physically reachable and offer cover behind real masonry',()=>{
  const {r,b,step}=trial()
  step()
  const spots=shadows(r.map,b)
  assert.ok(spots.length>=6)
  for(const q of spots){
    assert.ok(free(q.x,q.z,.56,r.map,q.y))
    assert.ok(covered(r.map,b,q))
  }
  const site=r.map.points[4]
  for(let x=site.x-36;x<=site.x+36;x+=2)for(let z=site.z-22;z<=r.map.pass.entry-14;z+=2){
    const q={x,z,y:ground(r.map,x,z)}
    if(!free(x,z,.4,r.map,q.y)||covered(r.map,b,q))continue
    assert.ok(spots.some(s=>dist(s,q)<24))
  }
})
test('the moving breastplate remains the authoritative target during the sun cast',()=>{
  const {b}=trial()
  const model=createMonster('titan',3),focus=model.root.getObjectByName('focus')
  const actual=new Vector3(),want=new Vector3()
  for(const phase of ['wind','strike','recover','stun'])for(let i=0;i<=60;i++){
    const e={...b,hp:.57,action:'eclipse',phase,progress:i/60,yaw:i*.17}
    model.root.position.set(e.x,e.y,e.z);model.root.rotation.y=-e.yaw
    model.update(e,DT,i*DT)
    model.root.updateMatrixWorld(true)
    focus.getWorldPosition(actual)
    const w=weak(e)
    assert.ok(actual.distanceTo(want.set(w.x,w.y,w.z))<1e-6)
  }
  model.dispose()
})
