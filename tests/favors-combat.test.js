import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {favors} from '../shared/favors.js'
import {DT,EYE,FIRE,SWAP,cap,cycle,guns,point,shieldMax} from '../shared/rules.js'
import {target,weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {Run} from '../server/run.js'
import {fireWeapon,harm} from '../server/arsenal.js'
import {stepWeaponActions} from '../server/weapon-actions.js'

function arena(favor,loadout=[0,1,2]){
  const r=new Run('STARS',false,310),p=r.join('shooter',0,loadout)
  r.start();weaponBench(r);r.resetScene()
  Object.defineProperty(r,'map',{value:{w:64,d:160,heart:10,blocks:[],pads:[]}})
  Object.assign(r,{events:[],group:2,time:1,t:60})
  Object.assign(p,{favor,x:0,y:0,z:0,yaw:0,pitch:0,gun:0,swap:0,reload:0,sh:0,skill:4,dash:2})
  r.hitRand=()=>1
  r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
  const add=(distance,props={})=>Object.assign(r.spawn('guard',false,{x:0,z:-distance}),
    {phase:'move',hp:5000,max:5000,sh:0,ar:0,...props})
  function fire(e,eye=false){
    p.refire=0
    if(e){
      const a=eye?weak(e):point(e,torsoHeight(e))
      p.yaw=Math.atan2(a.x-p.x,p.z-a.z)
      p.pitch=Math.atan2(a.y-p.y-EYE,Math.hypot(a.x-p.x,a.z-p.z))
    }
    assert.ok(cycle(p,{fire:true},DT,(g,alt,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},g,alt,commit))&FIRE)
  }
  const hits=()=>r.events.filter(e=>e.type==='hit')
  const cues=()=>r.events.filter(e=>e.type==='confluence')
  const step=n=>{while(n--){r.time=++r.t*DT;stepWeaponActions(r)}}
  return {r,p,add,fire,hits,cues,step}
}

test('six stable favor IDs and bounded card copy, null/invalid choices preserve ordinary damage',()=>{
  assert.equal(favors.length,6)
  assert.equal(new Set(favors.map(f=>f.name)).size,6)
  for(const f of favors){
    assert.match(f.name,/^[\p{Script=Han}]{2,4}$/u)
    assert.ok(f.short.length<=18&&!f.short.includes('\n')&&f.info.length<=45)
  }
  for(const id of [undefined,null,false,'3',-1,.1,6]){
    const {r,p,add,cues}=arena(id)
    assert.equal(harm(r,p,add(25),100),100)
    assert.equal(harm(r,p,add(5),100),100)
    assert.equal(p.sh,0);assert.equal(cues().length,0)
  }
})

test('破晓 uses actual critical and layer-break results, stacks with hero but not a double trigger',()=>{
  for(const id of [undefined,0]){
    const {r,p,add,fire,hits}=arena(id)
    const e=add(10,{ar:1})
    fire(e,true)
    assert.ok(hits()[0].crit&&hits()[0].broken)
    const left=4-.26-(id===0?.8:0)
    assert.equal(p.skill,left)
    harm(r,p,add(5,{sh:1}),100)
    assert.equal(p.skill,left)
    r.time+=1.5
    harm(r,p,add(5),100)
    assert.equal(p.skill,left)
    harm(r,p,add(5,{ar:1}),100)
    assert.equal(p.skill,left-(id===0?.8:0))
    p.skill=.4;r.time+=1.5
    harm(r,p,add(5,{sh:1}),100)
    assert.equal(p.skill,id===0?0:.4)
  }
})

test('潮垒 checks three-dimensional firing distance, respects shield cap and per-seat cooldown',()=>{
  const {r,p,add,cues}=arena(1),e=add(8)
  harm(r,p,e,100,false,'gun',{origin:{x:0,y:2,z:0}})
  assert.equal(p.sh,0)
  harm(r,p,e,0)
  assert.equal(p.sh,0)
  for(let n=0;n<40;n++)harm(r,p,e,10)
  assert.equal(p.sh,8)
  const q=r.join('ally',0)
  Object.assign(q,{favor:1,sh:0,x:0,y:0,z:0})
  harm(r,q,e,10)
  assert.equal(q.sh,8)
  p.online=false;r.time=2.4;harm(r,p,e,10)
  p.online=true;harm(r,p,e,10);assert.equal(p.sh,8)
  p.sh=shieldMax(p)-1;r.time=2.5;harm(r,p,e,10)
  assert.equal(p.sh,shieldMax(p))
  assert.deepEqual(cues().map(c=>c.by),[p.id,q.id])
  p.sh=0;r.run++;r.time=0;harm(r,p,e,10)
  assert.equal(p.sh,8)
})

test('潮垒 grants once for a six-pulse sentry, even after swapping and walking out of range',()=>{
  const {p,add,fire,step,hits}=arena(1,[13,0,2])
  add(7);fire()
  p.gun=1;p.x=20
  step(190)
  assert.equal(hits().length,6)
  assert.equal(new Set(hits().map(h=>h.activation)).size,1)
  assert.equal(p.sh,8)
})

test('潮垒 caps fractional shield recovery and never displays floating-point noise',()=>{
  const {r,p,add,cues}=arena(1)
  p.sh=shieldMax(p)-13*DT
  harm(r,p,add(7),100)
  assert.equal(p.sh,shieldMax(p))
  assert.equal(cues()[0].label,'潮垒 · 护盾回满')
})

test('归匣 credits one magazine after spending ammo, not one per penetrated enemy',()=>{
  for(const id of [undefined,2]){
    const {r,p,add,fire,hits}=arena(id,[2,1,0])
    p.ammo[0]=4
    const e=add(8,{hp:1});add(12,{hp:1})
    fire(e)
    assert.deepEqual(hits().map(e=>e.kill),[true,true])
    assert.equal(p.ammo[0],id===2?5:3)
    r.time+=1.2;p.gun=1;p.ammo[1]=1
    harm(r,p,add(9,{hp:1}),100)
    assert.equal(p.ammo[1],id===2?3:1)
    r.time+=1.2;p.ammo[1]=cap(p)-1
    harm(r,p,add(9,{hp:1}),100)
    assert.equal(p.ammo[1],cap(p)-(id===2?0:1))
  }
})

test('归匣 delayed kills refund the original gun after a swap, never a replacement or the active slot',()=>{
  for(const replaced of [false,true]){
    const {p,add,fire,step,hits}=arena(2,[13,0,2])
    add(10,{hp:1});p.ammo[0]=2;fire()
    p.gun=1;p.ammo[1]=2
    if(replaced)p.kit++
    step(33)
    assert.ok(hits()[0].kill)
    assert.deepEqual(p.ammo.slice(0,2),[replaced?1:2,2])
  }
})

test('长庚 uses launch position per hit, including the second target and vertical separation',()=>{
  const {r,p,add,cues}=arena(3),a=add(14.99),b=add(15)
  const shot={origin:point(p),activation:{serial:1}}
  p.z=-14
  assert.equal(harm(r,p,a,100,false,'gun',shot),100)
  assert.equal(harm(r,p,b,100,false,'gun',shot),112)
  assert.equal(harm(r,p,b,100,false,'gun',shot),112)
  assert.equal(harm(r,p,b,100),100)
  assert.equal(harm(r,p,add(14,{y:15}),100),112)
  assert.equal(cues().length,1)
})

test('双曜 requires a fresh, held gun and counts only the first contact of the follow-up',()=>{
  const {r,p,add}=arena(4),e=add(12)
  const strike=(serial,slot=p.gun)=>harm(r,p,e,100,false,'gun',{slot,kit:p.kit,weapon:p.loadout[slot],activation:{serial}})
  assert.equal(strike(1),100);assert.equal(strike(2),100)
  p.gun=2;r.time=4
  assert.equal(strike(3),130)
  assert.equal(strike(3),100)
  p.gun=0;r.time=5.49;assert.equal(strike(4),100)
  p.gun=2;r.time=5.5
  assert.equal(strike(3),100)
  assert.equal(strike(5,0),100)
  assert.equal(strike(6),130)
  p.gun=1;r.time=8.51;assert.equal(strike(7),100)
  p.gun=2;p.kit++;assert.equal(strike(8),100)
})

test('双曜 applies to the first target after a real swap, leaving the rail exit and ammo unchanged',()=>{
  function trial(id){
    const {p,add,fire,step,hits}=arena(id,[0,2,1])
    fire(add(14))
    assert.ok(cycle(p,{gun:1})&SWAP)
    for(let n=0;n<16;n++){step(1);cycle(p,{})}
    fire(add(9))
    assert.deepEqual(p.ammo.slice(0,2),[cap(p,0)-1,cap(p,1)-1])
    return hits().map(e=>e.d)
  }
  const normal=trial(null),boost=trial(4)
  assert.equal(normal.length,3)
  const flesh=guns[2].dmg*.96 // Frost affinity rounds after the favor multiplier.
  assert.equal(normal[1],Math.round(flesh))
  assert.deepEqual(boost,[normal[0],Math.round(flesh*1.3),normal[2]])
})

test('逐电 requires a resolved reaction, with no dash debt or cooldown banking',()=>{
  const {r,p,add,hits}=arena(5)
  function strike(element){
    const e=add(17,{status:{element:'frost',until:r.time+1,by:p.id}})
    harm(r,p,e,100,false,'gun',{element})
    return hits().find(h=>h.mob===e.id&&h.source==='gun').reaction
  }
  assert.equal(strike('frost'),undefined);assert.equal(p.dash,2)
  assert.equal(strike('shock'),'shatter');assert.equal(p.dash,1)
  r.time+=1.99;assert.equal(strike('ember'),'flashover');assert.equal(p.dash,1)
  r.time=3;p.dash=.2;strike('shock');assert.equal(p.dash,0)
  r.time=5;strike('shock');p.dash=2;strike('shock');assert.equal(p.dash,1)
})

test('derived, indirect, offline and downed hits cannot pay, amplify or prime the next shot',()=>{
  for(const id of [0,1,2,3,4,5])for(const reason of ['offline','down','arc','derivative']){
    const {r,p,add,cues}=arena(id)
    p.ammo[0]=1
    if(reason==='offline')p.online=false
    if(reason==='down')p.hp=0
    const e=add(id===3?20:6,id===0?{sh:1}:id===5?{status:{element:'frost',until:5,by:p.id}}:{})
    if(id===2)e.hp=1
    const dealt=harm(r,p,e,100,false,reason==='arc'?'arc':'gun',{derivative:reason==='derivative',element:id===5?'shock':undefined})
    if(id===3)assert.equal(dealt,100)
    assert.deepEqual([p.skill,p.sh,p.ammo[0],p.dash,cues().length],[4,0,1,2,0])
    if(id===4){
      p.online=true;p.hp=70;p.gun=1
      assert.equal(harm(r,p,e,100),100)
    }
  }
})
