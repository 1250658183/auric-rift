import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {sigils,stepWeaponActions,weaponTraces} from '../server/weapon-actions.js'
import {DT,EYE,IDLE,angle,point} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {guns} from '../shared/weapons.js'
import {midForks} from '../shared/mid-forks.js'

const center=e=>point(e,torsoHeight(e))
const straight={x:0,y:EYE,z:-10},away={x:0,y:EYE,z:10}
const bank={x:4,y:EYE,z:-8}
const ids=hits=>hits.map(h=>h.mob)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' vs '+y)

// Issue real commands against an isolated flat test range. The shooter,
// weak spots, trigger costs, projectiles and secondary damage are authoritative.
function arena(id,branch){
  const r=new Run('MID',false,419)
  const p=r.join('first',0,[id,0,1]),q=r.join('second',0,[id,0,1])
  r.start()
  Object.defineProperty(r,'map',{value:{w:80,d:120,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],drops:[],group:2,time:1,t:60,hitRand:()=>1})
  for(const player of [p,q])Object.assign(player,{x:0,y:0,z:0,yaw:0,pitch:0,gun:0,forks:{[id]:branch}})
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,sh:0,ar:0,phase:'move',...props})
  const wall=(x,z,w=1,d=.05,h=5)=>r.map.blocks.push({x,z,w,d,h})
  function tick(n=1,who=p,input=IDLE){
    while(n--){
      r.t++;r.time+=DT
      for(const player of r.online)r.control(player,player===who?input:IDLE)
      stepWeaponActions(r)
    }
  }
  function fire(pos=straight,{who=p,draw=34,alt=false,pitch}={}){
    while(who.refire>DT)tick()
    const input={...IDLE,yaw:angle(who,pos),pitch:pitch??Math.atan2(pos.y-who.y-EYE,Math.hypot(pos.x-who.x,pos.z-who.z))}
    const charge=!alt&&id===3
    if(charge)tick(draw,who,{...input,fire:true,held:true})
    const shots=who.shots,ammo=who.ammo[0]
    r.control(who,{...input,n:who.ack+1,at:r.t,alt,release:charge,fire:!alt&&!charge})
    assert.equal(who.shots,shots+1)
    assert.equal(who.ammo[0],ammo-(alt?guns[id].alt.ammo:1))
  }
  const events=type=>r.events.filter(e=>e.type===type)
  const hits=()=>events('hit')
  const marks=e=>sigils(e,r.time)
  return {r,p,q,mob,wall,fire,tick,events,hits,marks}
}

test('lance first penetrates at half draw, caps a fully drawn column at two and trades away the frost explosion',()=>{
  for(const [draw,count] of [[16,1],[17,2],[34,2]]){
    const {mob,fire,hits,events}=arena(3,'lance')
    const line=[mob(0,-8),mob(0,-12),mob(0,-16)]
    for(const e of line)e.y+=EYE-weak(e).y
    const side=mob(2,-8)
    fire(weak(line[0]),{draw})
    assert.deepEqual(ids(hits()),line.slice(0,count).map(e=>e.id))
    assert.ok(hits().every(h=>h.crit))
    assert.equal(events('blast').length,0)
    assert.equal(side.hp,5000)
    assert.equal(events('shot')[0].charge>=.5,draw>16)
  }
})

test('lance stops before a wall or an untouched sentry, and its alternate still marks a body for a critical hit',()=>{
  for(const stop of ['solid','post']){
    const {mob,wall,fire,hits}=arena(3,'lance')
    const first=mob(0,-8),last=mob(0,-12)
    if(stop==='solid')wall(0,-10)
    else mob(0,-10,{post:2})
    fire(center(first),{alt:true})
    assert.ok(first.weaponMark)
    fire(weak(first))
    assert.equal(hits()[1].crit,true)
    assert.equal(first.weaponMark,null)
    assert.deepEqual(ids(hits()),[first.id,first.id])
    assert.equal(last.hp,5000)
  }
})

test('nova turns a full body hit into one 3.4 m blast and gives up the back rank; partial draw stays single',()=>{
  for(const [branch,draw] of [['nova',34],['nova',22],[undefined,34]]){
    const {mob,wall,fire,hits,events}=arena(3,branch)
    const front=mob(0,-10),back=mob(0,-18),side=mob(2,-10),covered=mob(-2,-10),idle=mob(1,-10,{post:1})
    wall(-1,-10,.05,1)
    fire(center(front),{draw})
    assert.equal(hits()[0].crit,false)
    assert.equal(back.hp<5000,!branch)
    assert.equal(side.hp<5000,branch==='nova'&&draw===34)
    assert.deepEqual(events('blast').map(e=>e.r),branch==='nova'&&draw===34?[3.4]:[])
    assert.equal(covered.hp,5000);assert.equal(idle.hp,5000)
  }
})

test('nova cannot pay twice for a weak-point opener or exceed the original three-target splash budget',()=>{
  const {mob,fire,hits,events}=arena(3,'nova')
  const first=mob(0,-10)
  for(let i=1;i<=5;i++)mob(1+.3*i,-10)
  fire(weak(first))
  assert.equal(hits()[0].crit,true)
  assert.equal(events('blast').length,1)
  assert.equal(new Set(ids(hits())).size,4)
  assert.equal(hits().length,4)
  assert.equal(new Set(hits().map(h=>h.activation)).size,1)
})

test('star branches three weaker arcs from the same critical opener, never chaining across a wall or beyond six metres',()=>{
  const {mob,wall,fire,events,hits}=arena(4,'star')
  const first=mob(0,-10),a=mob(2,-10),b=mob(-4,-10),c=mob(0,-15.95)
  const idle=mob(-1,-10,{post:2}),blocked=mob(1.8,-7.5),outside=mob(6.2,-10)
  wall(1,-8.8,.45,.05)
  fire(weak(first))
  const list=hits()
  assert.deepEqual(ids(list),[first.id,a.id,b.id,c.id])
  assert.ok(list[0].crit&&list.slice(1).every(h=>!h.crit&&h.d<Math.round(guns[4].dmg*.55*.97)))
  assert.equal(new Set(list.slice(1).map(h=>h.d)).size,1)
  for(const e of [idle,blocked,outside])assert.equal(e.hp,5000)
  for(const h of events('bolt'))close(distance(h.from,center(first)),0)
})

test('span makes exactly one twelve-metre hop, preserving the feedback alternate and its short relay requirement',()=>{
  for(const [distance,blocked] of [[12,false],[12.01,false],[8,true]]){
    const {mob,wall,fire,hits}=arena(4,'span')
    const first=mob(0,-10),second=mob(distance,-10),third=mob(distance+1,-10)
    if(blocked)wall(4,-10,.05,1)
    fire(center(first))
    assert.deepEqual(ids(hits()),!blocked&&distance<=12?[first.id,second.id]:[first.id])
    assert.equal(third.hp,5000)
  }
  for(const branch of ['star','span']){
    const {mob,fire,hits}=arena(4,branch)
    const first=mob(0,-10),second=mob(4,-10)
    fire(center(first),{alt:true})
    assert.deepEqual(ids(hits()),[first.id])
    assert.equal(hits()[0].d,Math.round(guns[4].dmg*guns[4].alt.mult*.97))
    assert.equal(second.hp,5000)
  }
})

test('sink pulls before ordinary gravity starts, reaches eight metres and trades away the outside blast margin',()=>{
  for(const branch of ['sink',undefined]){
    const {r,mob,wall,fire,tick,events}=arena(5,branch)
    const far=mob(7.35,-3),outside=mob(8.1,-3),rim=mob(2.55,-3,{steadfast:true})
    const post=mob(-4,-3,{post:2}),boss=mob(-3,-3,{kind:'titan'}),hidden=mob(0,-6)
    wall(0,-5,3)
    fire(straight,{pitch:-.46})
    tick(28)
    assert.ok(weaponTraces(r)[0].well)
    assert.equal(far.x<7.35,!!branch)
    tick(22);assert.equal(events('blast').length,0)
    tick()
    assert.deepEqual(events('blast').map(e=>e.r),[branch?2.5:3.15])
    assert.equal(rim.hp<5000,!branch)
    assert.deepEqual([outside.x,post.x,boss.x,hidden.z],[8.1,-4,-3,-6])
  }
})

test('impact bursts immediately at ground or the near side of a wall, with no pull or duplicate timed explosion',()=>{
  for(const ground of [false,true]){
    const {r,mob,wall,fire,tick,events}=arena(5,'impact')
    if(!ground)wall(0,-5,6)
    const flank=mob(3.5,ground?-3:-4.5),covered=mob(0,ground?-9:-6)
    fire(straight,{pitch:ground?-.46:0})
    tick(16)
    assert.deepEqual(events('blast').map(h=>h.r),[4])
    assert.equal(weaponTraces(r).length,0)
    assert.ok(flank.hp<5000);assert.equal(flank.x,3.5)
    assert.equal(covered.hp,5000)
    tick(60);assert.equal(events('blast').length,1)
  }
})

test('both lob branches retain the alternate three-pulse patch with one activation and no through-cover damage',()=>{
  for(const branch of ['sink','impact']){
    const {mob,wall,fire,tick,hits}=arena(5,branch)
    const first=mob(0,-6),hidden=mob(1.6,-6)
    wall(.8,-6,.05,1)
    fire({x:0,y:0,z:-6},{alt:true})
    tick(66)
    assert.deepEqual(ids(hits()),[first.id,first.id,first.id])
    assert.equal(hidden.hp,5000)
    assert.equal(new Set(hits().map(h=>h.activation)).size,1)
  }
})

test('cascade detonates two owned sigils, shares the neighbor exclusion set and keeps a second player’s mark',()=>{
  const {p,q,mob,fire,tick,marks,hits,events}=arena(6,'cascade')
  const a=mob(-3,-10),b=mob(3,-10)
  for(const [host,who] of [[a,p],[b,p],[a,q]]){
    fire(center(host),{who});tick(24)
  }
  const middle=mob(0,-10),left=mob(-5,-10),right=mob(5,-10),extra=mob(6.4,-10),far=mob(-6.6,-10)
  const before=hits().length
  fire(away,{alt:true})
  const payload=hits().slice(before)
  assert.equal(events('blast').filter(h=>h.mode==='sigil').length,2)
  assert.deepEqual(new Set(ids(payload)),new Set([a.id,b.id,middle.id,left.id,right.id,extra.id]))
  assert.equal(payload.length,6)
  assert.equal(far.hp,5000)
  assert.ok(payload.every(h=>h.by===p.id&&!h.crit))
  assert.equal(new Set(payload.map(h=>h.activation)).size,1)
  assert.equal(events('fork').length,2)
  assert.deepEqual(marks(a),{[q.id]:1});assert.equal(marks(b),undefined)
  fire(away,{alt:true});tick(20)
  assert.equal(hits().length,before+payload.length)
})

test('cascade sacrifices primary sigil power and cannot throw ice through cover or activate a post',()=>{
  const weighted=[]
  for(const branch of [undefined,'cascade']){
    const {mob,wall,fire,tick,hits}=arena(6,branch)
    const first=mob(0,-9)
    fire(center(first));tick(24)
    const covered=mob(2,-9),idle=mob(-1,-9,{post:2}),far=mob(-3.51,-9)
    wall(1,-9,.05,1)
    fire(away,{alt:true})
    assert.deepEqual(ids(hits()),[first.id,first.id])
    assert.deepEqual([covered.hp,idle.hp,far.hp],[5000,5000,5000])
    weighted.push(hits().at(-1).d)
  }
  assert.ok(weighted[1]>0&&weighted[1]<weighted[0])
})

test('adjacent marked hosts resolve once each, independent of insertion order',()=>{
  for(const reverse of [false,true]){
    const {r,mob,fire,tick,hits}=arena(6,'cascade')
    const a=mob(-1.3,-9),b=mob(1.3,-9)
    fire(center(a));tick(24);fire(center(b));tick(24)
    const next=mob(0,-11)
    if(reverse)r.enemies.reverse()
    fire(away,{alt:true})
    const payload=hits().slice(2)
    assert.deepEqual(ids(payload).sort(),[a.id,b.id,next.id].sort())
    assert.equal(payload.find(h=>h.mob===a.id).d,payload.find(h=>h.mob===b.id).d)
  }
})

test('quarry spends precisely the third mark on impact without stealing another player’s stack or recharging from the burst',()=>{
  const {p,q,fire,mob,tick,events,hits,marks}=arena(6,'quarry')
  const host=mob(0,-8)
  for(const who of [p,p,q]){fire(center(host),{who});tick(24)}
  assert.deepEqual(marks(host),{[p.id]:2,[q.id]:1})
  assert.equal(hits().length,3)
  fire(center(host));p.gun=1;tick(22)
  assert.equal(hits().length,5)
  assert.equal(hits()[3].activation,hits()[4].activation)
  assert.equal(hits()[4].weapon,6)
  assert.ok(hits()[4].d>hits()[3].d)
  assert.deepEqual(marks(host),{[q.id]:1})
  assert.equal(events('fork').length,1)
  p.gun=0;fire(away,{alt:true});tick(60)
  assert.equal(hits().length,5)
  assert.equal(events('blast').length,0)
})

test('quarry still allows early manual detonation while blocked or expired homing marks are never cashed twice',()=>{
  const {r,p,mob,wall,fire,tick,marks,hits}=arena(6,'quarry')
  const host=mob(0,-7)
  fire(center(host));tick(24)
  wall(0,-4);fire(away,{alt:true})
  assert.deepEqual(marks(host),{[p.id]:1})
  r.map.blocks.length=0
  fire(away,{alt:true})
  assert.equal(marks(host),undefined)
  assert.equal(hits().length,2)
  fire(center(host));tick(260)
  assert.equal(marks(host),undefined)
  fire(away,{alt:true})
  assert.equal(hits().length,3)
})

test('bank requires two actual wall faces for an otherwise unreachable target and shares a single range budget',()=>{
  for(const [branch,reach] of [['bank',true],['bank',false],[undefined,true]]){
    const {wall,mob,fire,hits,events}=arena(7,branch)
    wall(5,-8,1,2);wall(-5,-24,1,2)
    const behind=reach?mob(0,-32):mob(19,-70)
    fire(bank)
    const rays=events('bolt'),[shot]=events('shot')
    assert.equal(rays.length,branch?2:1)
    assert.equal(behind.hp<5000,!!branch&&reach)
    if(branch){
      close(rays[0].to.x,-4)
      assert.ok(distance(shot.from,shot.to)+rays.reduce((n,h)=>n+distance(h.from,h.to),0)<=74.001)
    }
    if(branch&&reach)assert.equal(hits()[0].crit,false)
  }
})

test('both ricochet forks trade away the first bounce multiplier; shards hit two neighbors only, with no chain or through-wall damage',()=>{
  for(const branch of ['bank','shards',undefined]){
    const {wall,mob,fire,hits,events}=arena(7,branch)
    wall(5,-8,1,2);wall(0,-16.9,.6,.05)
    const root=mob(0,-16),left=mob(-1.8,-16),right=mob(2,-16),third=mob(2.65,-16)
    const covered=mob(0,-17.3),post=mob(-.9,-16,{post:2})
    fire(bank)
    const list=hits()
    assert.equal(list[0].d,Math.round(guns[7].dmg*(branch?1:guns[7].primaryParams.bounceMult)*.97))
    assert.deepEqual(ids(list),branch==='shards'?[root.id,left.id,right.id]:[root.id])
    assert.ok(list.every(h=>!h.crit))
    assert.deepEqual([third.hp,covered.hp,post.hp],[5000,5000,5000])
    assert.equal(new Set(list.map(h=>h.activation)).size,1)
    assert.equal(events('fork').length,branch==='shards'?2:0)
  }
})

test('direct weak shots on either mirror path do not release shards; the alternate still detonates on the exposed wall face',()=>{
  for(const branch of ['bank','shards']){
    const {wall,mob,fire,hits,events}=arena(7,branch)
    wall(0,-10,3)
    const first=mob(0,-8),flank=mob(1.6,-9),hidden=mob(0,-11)
    fire(weak(first))
    assert.ok(hits()[0].crit)
    assert.equal(flank.hp,5000)
    fire(straight,{alt:true})
    assert.ok(flank.hp<5000);assert.equal(hidden.hp,5000)
    assert.equal(events('fork').length,0)
    assert.equal(events('blast')[0].r,2.8)
  }
})

test('a primed lucky star critical consumes one roll, one trigger and one legendary budget for all its arcs',()=>{
  const {r,p,mob,fire,hits,events}=arena(4,'star')
  const first=mob(0,-10)
  mob(2,-10);mob(4,-10);mob(5.8,-10);mob(7,-10)
  p.prime=true;p.gear[0]={gun:4,rarity:3,level:0,affix:6}
  let rolls=0
  r.hitRand=()=>{rolls++;return 0}
  fire(weak(first))
  const gunHits=hits().filter(h=>h.source==='gun')
  assert.equal(gunHits.length,4)
  assert.ok(gunHits.every(h=>h.lucky))
  assert.equal(gunHits.filter(h=>h.crit).length,1)
  assert.equal(hits().filter(h=>h.source==='arc'&&h.mechanism===6).length,2)
  assert.equal(new Set(gunHits.map(h=>h.activation)).size,1)
  assert.equal(rolls,1);assert.equal(p.shots,1);assert.equal(p.hits,1)
  assert.equal(p.prime,false)
  assert.equal(events('blast').filter(e=>e.r===4).length,1)
})

test('star never grows a fourth branch or uses a previous neighbor to reach outside its six-metre circle',()=>{
  for(const firstNeighbor of [2,5.9]){
    const {mob,fire,hits}=arena(4,'star')
    const opener=mob(0,-12),nearest=mob(firstNeighbor,-12),outside=mob(6.01,-12)
    if(firstNeighbor===2){mob(3,-12);mob(4,-12);mob(5,-12)}
    fire(center(opener))
    assert.equal(hits().length,firstNeighbor===2?4:2)
    assert.ok(nearest.hp<5000)
    assert.equal(outside.hp,5000)
  }
})

test('stock and impact lobs keep independent flight profiles after a slot swap',()=>{
  const {p,q,mob,wall,fire,tick,events,hits}=arena(5,'impact')
  delete q.forks[5]
  wall(0,-5,5)
  const front=mob(0,-4)
  fire();fire(straight,{who:q})
  p.gun=1;delete p.forks[5]
  tick(16)
  assert.deepEqual(events('blast').map(h=>[h.by,h.r]),[[p.id,4]])
  assert.equal(hits()[0].mob,front.id)
  assert.equal(hits()[0].gun,0)
  tick(35)
  assert.deepEqual(events('blast').map(h=>[h.by,h.r]),[[p.id,4],[q.id,3.15]])
  assert.equal(guns[5].primaryParams.radius,3.15)
})

test('an unrelated branch key cannot unlock an ability outside the equipped catalogue entry',()=>{
  for(const [id,foreign] of [[3,'star'],[4,'nova'],[7,'star']]){
    const {mob,fire,events}=arena(id,foreign)
    const first=mob(0,-10)
    mob(2,-10)
    fire(center(first))
    assert.equal(events('fork').length,0)
    assert.ok(!midForks[id].some(f=>f.id===foreign))
  }
})
