import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ring} from '../server/hunt.js'
import {eliteStep,pursuitRate} from '../server/squad.js'
import {stepThreats} from '../server/fields.js'
import {factions} from '../shared/factions.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {shoot,harm} from '../server/arsenal.js'
import {dist,angle,diff,free,line,point,EYE,IDLE} from '../shared/rules.js'
import {ground,maps} from '../shared/maps.js'
import {nearbyBell,visibleBell,openHunt,huntCore} from '../shared/bells.js'

function stage(zone,which,count=1,sign=1,range=16,hard=false){
  const room=new Run('BELLS',count===1,402+zone)
  for(let i=0;i<count;i++)room.join('队员'+i,i%3)
  room.start(hard);room.act=zone;room.begin()
  room.queue=[];room.enemies=[];room.visited=1;room.depart()
  const t=room.map.trails[which],g=t.bell
  for(const [i,p] of room.players.entries()){
    const x=t.x+(i%2?1:-1)*i*.48,z=g.z+sign*range
    Object.assign(p,{x,y:ground(room.map,x,z),z,inv:0})
    p.yaw=angle(p,g)
    p.pitch=Math.atan2(g.y-p.y-EYE,dist(p,g))
  }
  room.events=[]
  return {room,t,g,p:room.players[0]}
}
for(const m of maps)for(const [which,route] of m.trails.entries()){
  test(route.name+' has a usable bell, one elite and a bounded ambush',()=>{
    for(const hard of [false,true])for(const count of [1,2,3,4])for(const dir of [-1,1])for(const range of [9,16,22,27]){
      const {room,t,g,p}=stage(m.index,which,count,dir,range,hard)
      assert.equal(nearbyBell(m,room,p),route)
      assert.equal(visibleBell(m,room,p),route)
      assert.ok(free(p.x,p.z,.37,m))
      assert.ok(line(point(p,EYE),g,m))
      const input=new Map(room.players.map(q=>[q.id,{...IDLE,n:1,fire:true,gun:q.gun,yaw:q.yaw,pitch:q.pitch}]))
      room.step(input)
      const s=room.snapshot()
      assert.ok(!openHunt(s))
      assert.equal(s.hunt.site,t.site)
      assert.equal(s.events.filter(e=>e.type==='hunt').length,1)
      const squad=room.enemies.filter(e=>e.squad===-s.hunt.leader)
      const ambush=s.mobs.filter(m=>squad.some(e=>e.id===m.id))
      const n=3+count+Number(hard),[,captain,...flanks]=factions[m.index].roles
      assert.equal(ambush.length,n)
      assert.ok(s.mobs.filter(e=>e.hp&&!e.post).length<=6+2*count)
      assert.equal(ambush.filter(e=>e.elite).length,1)
      assert.equal(ambush[2].role,captain)
      assert.ok(flanks.includes(ambush[1].role))
      assert.equal(enemyRoles[ambush[1].role].range<18,!!t.high)
      assert.ok(squad[1].pair<0&&squad[2].pair===squad[1].pair)
      assert.ok(s.events.some(e=>e.type==='encounter'&&e.label.startsWith(n+' 敌')&&e.label.includes(enemyRoles[captain].name)))
      assert.equal(ambush[0].id,s.hunt.leader)
      assert.equal(ambush[0].kind,t.high?'ray':'guard')
      assert.ok(ambush[0].elite)
      for(const [i,e] of ambush.entries()){
        const {roles,support}=factions[m.index]
        const local=i>0&&(roles.includes(e.role)||support.includes(e.role??e.kind))
        assert.equal(e.biome,local?m.index:undefined)
        assert.ok(free(e.x,e.z,1.2,m))
        assert.ok(Math.abs(diff(p.yaw,angle(p,e)))<Math.PI/2)
        assert.ok(dist(p,e)<=39)
        assert.ok(squad[i].duration>=1.2)
        if(i)assert.ok(squad[i].cool-squad[i-1].cool>=.6)
        assert.ok(room.alive.every(q=>dist(q,e)>=8.5))
        assert.ok(ambush.slice(i+1).every(q=>dist(q,e)>=3.5))
      }
      const other=m.trails[1-which]
      Object.assign(p,{x:other.x,z:other.bell.z+12,y:ground(m,other.x,other.bell.z+12)})
      assert.equal(nearbyBell(m,room,p),undefined)
    }
  })
}
test('the hunter enters the sightline through the gate from both directions',()=>{
  let cases=0
  for(const m of maps)for(const which of [0,1])for(const sign of [-1,1])
    for(const range of [9,12,16,19,22,25,27])for(const count of [1,2,4])for(const side of [-3,0,3]){
      const {room,t,p,g}=stage(m.index,which,count,sign,range,true)
      p.x+=side;p.y=ground(m,p.x,p.z)
      assert.ok(free(p.x,p.z,.37,m))
      p.yaw=angle(p,g);p.pitch=Math.atan2(g.y-p.y-EYE,dist(p,g))
      assert.equal(visibleBell(m,room,p),t)
      shoot(room,p,{n:1,at:0})
      const e=room.enemies[0]
      assert.equal(e.id,room.hunt.leader)
      assert.ok(Math.abs(diff(p.yaw,angle(p,e)))<Math.PI/12)
      assert.ok(line(point(p,EYE),point(e,which?1.3:.66),m))
      assert.ok(dist(p,e)>=10)
      cases++
    }
  assert.equal(cases,1008)
})

test('turning away, looking down and cover suppress the shooting hint',()=>{
  const {room,p,g,t}=stage(0,1)
  assert.equal(visibleBell(room.map,room,p),t)
  assert.equal(visibleBell(room.map,room,{...p,yaw:p.yaw+Math.PI}),undefined)
  assert.equal(visibleBell(room.map,room,{...p,pitch:-.7}),undefined)
  const wall={x:p.x,z:(p.z+g.z)*.5,w:2,d:1,h:40,top:40}
  assert.equal(visibleBell({...room.map,blocks:[...room.map.blocks,wall]},room,p),undefined)
})
test('a bell needs a central shot, an unobstructed path and an open fork',()=>{
  for(const condition of ['beyond range','other lane','flight','gate','guardian','miss','cover','foe']){
    const {room,p,g}=stage(0,0)
    if(condition==='beyond range')p.z=g.z+34
    if(condition==='flight')p.flight=1
    if(condition==='gate')room.travel=[]
    if(condition==='guardian')room.site=4
    if(condition==='other lane')p.x=-room.map.heart+3
    p.yaw=angle(p,g);p.pitch=Math.atan2(g.y-p.y-EYE,dist(p,g))
    if(condition==='miss')p.yaw+=.21
    if(condition==='cover'){
      const block={x:p.x,z:(p.z+g.z)*.5,w:2,d:1,h:40,top:40}
      Object.defineProperty(room,'map',{value:{...room.map,blocks:[...room.map.blocks,block]}})
    }
    if(condition==='foe'){
      const e=room.spawn('guard',false,{x:p.x,z:p.z-4})
      e.y=p.y+1;e.phase='move'
    }
    shoot(room,p,{n:1,at:0})
    assert.ok(!room.hunt,condition)
  }
})

test('a side hunt carries into a site, preserves the objective and rewards the whole team once',()=>{
  const {room,p}=stage(1,1,2)
  shoot(room,p,{n:1,at:0})
  const captured=room.snapshot(),leader=room.enemies.find(e=>e.id===room.hunt.leader)
  assert.deepEqual(captured.travel,[1,2])
  assert.equal(captured.group,1)
  const late=room.join('新队员',0)
  assert.deepEqual(room.snapshot().hunt,captured.hunt)
  const total=room.enemies.length
  room.wave(2)
  assert.equal(room.total,room.queue.length+total)
  harm(room,p,leader,1e8)
  for(const e of room.enemies)if(e!==leader)harm(room,p,e,1e8)
  assert.equal(room.drops.filter(d=>d.kind==='core').length,1)
  const core=room.drops.find(d=>d.kind==='core')
  assert.ok(core)
  assert.equal(core.mob,room.hunt.leader)
  room.drops.unshift({...core,x:core.x-8,mob:core.mob-1})
  assert.equal(huntCore(room.snapshot()),core)
  p.online=false
  Object.assign(late,{x:core.x,y:core.y,z:core.z})
  for(let i=0;i<3;i++)room.control(late,IDLE)
  p.online=true
  assert.equal(huntCore(room.snapshot()),undefined)
  assert.ok(room.players.every(p=>p.rank===1))
  assert.deepEqual(room.events.filter(e=>e.type==='loot'&&e.mob===leader.id).map(e=>e.id),[late.id])
  assert.equal(room.join('客人',1).rank,1)
  assert.ok(room.hunt)
  room.resetScene()
  assert.equal(room.hunt,null)
})

test('an extra fight can interrupt the short delay before a non-boss site closes',()=>{
  const {room,p}=stage(3,1,4)
  room.wave(2);room.queue=[];room.total=0;room.next=.01
  shoot(room,p,{n:1,at:0})
  assert.ok(room.hunt)
  assert.equal(room.total,room.enemies.length)
  assert.equal(room.next,0)
  assert.ok(room.total>0)
  for(let i=0;i<4;i++)room.step(new Map())
  assert.equal(room.phase,'play')
  assert.equal(room.site,2)
})

test('a crowded site keeps the bell open for a retry and charges only available slots',()=>{
  const {room,p,t}=stage(0,0)
  room.wave(2)
  const queue=room.queue.slice(),total=room.total
  for(let i=0;i<7;i++)room.spawn('guard',false,{x:0,z:i*4})
  for(let i=0;i<5;i++)assert.equal(ring(room,p,t),false)
  assert.equal(room.events.filter(e=>e.type==='encounter').length,1)
  assert.ok(openHunt(room))
  assert.equal(room.total,total)
  room.enemies[0].hp=room.enemies[1].hp=0
  assert.equal(ring(room,p,t),true)
  assert.equal(room.enemies.filter(e=>e.hp).length,8)
  assert.equal(room.total,total+3)
  assert.deepEqual(room.queue,queue)
  assert.equal(ring(room,p,t),false)
})

test('fallen allies keep a clear revive radius and no extra hard escorts',()=>{
  const {room,p,t}=stage(2,1,4,1,16,true)
  for(const [i,q] of room.players.slice(1).entries()){
    q.hp=0
    q.x=t.x;q.z=t.bell.z+4+i*2
  }
  assert.ok(ring(room,p,t))
  assert.equal(room.enemies.length,4)
  for(const e of room.enemies)assert.ok(room.online.every(q=>dist(e,q)>=8.5))
})

test('hunters reserve seats for a roaming pass patrol and the guardian',()=>{
  const {room,p,t}=stage(1,0,4,1,16,true)
  room.group=4;room.depart()
  assert.ok(ring(room,p,t))
  assert.equal(room.enemies.filter(e=>e.squad===-room.hunt.leader).length,7)
  assert.equal(room.enemies.filter(e=>e.post===4).length,1)
})

test('all eight ambushes telegraph their first attack and a weak hit cancels the linked follow-up',()=>{
  for(const m of maps)for(const which of [0,1]){
    const {room,p,t}=stage(m.index,which,1,1,16,true)
    room.wave(2);room.queue=[];room.total=0
    shoot(room,p,{n:1,at:0})
    const full=p.hp+p.sh
    let link
    for(let tick=1;tick<=186&&!link;tick++){
      room.step(new Map())
      if(tick<72)assert.ok(room.enemies.every(e=>e.phase==='spawn'))
      if(tick===72){
        assert.ok(room.enemies.slice(0,3).every(e=>e.phase==='move'))
        assert.ok(room.enemies.slice(3).every(e=>e.phase==='spawn'))
      }
      if(tick<=120)assert.equal(p.hp+p.sh,full,t.name)
      link=room.events.find(e=>e.type==='formation'&&e.intent==='link')
    }
    assert.ok(link,t.name)
    const captain=room.enemies.find(e=>e.id===link.owner)
    assert.equal(captain.role,factions[m.index].roles[1])
    assert.ok(room.enemies.some(e=>e.id===link.partner&&e.squad===captain.squad))
    const mark=room.danger.find(h=>h.type==='feather'&&h.owner===captain.id)
    if(!m.index)assert.ok(mark&&mark.life>0)
    harm(room,p,captain,captain.max*.24,true,'gun')
    assert.equal(captain.phase,'stun')
    room.step(new Map())
    assert.ok(room.events.some(e=>e.type==='formation'&&e.id===link.id&&e.intent==='cancel'))
    if(mark)assert.ok(!room.danger.includes(mark))
    assert.ok(p.hp>0)
  }
})

test('surviving captains fire once after losing the hunter; high ground flushes and the valley blocks retreat',()=>{
  for(const which of [0,1])for(const response of ['hold','step','kill','jump']){
    const {room,p,t}=stage(0,which)
    room.wave(2);room.queue=[];room.total=0
    assert.ok(ring(room,p,t))
    const [leader,,caller]=room.enemies
    harm(room,p,leader,1e8)
    assert.equal(leader.hp,0)
    for(let i=0;i<110;i++)room.step(new Map())
    const mark=room.danger.find(h=>h.type==='feather'&&h.owner===caller.id)
    assert.ok(mark&&mark.span>=1.36&&mark.life>1.24)
    assert.ok(Math.abs(dist(p,mark)-(t.high?0:3.55))<.001)
    assert.equal(room.events.filter(e=>e.beat==='counter').length,1)
    if(response==='kill'){
      harm(room,p,caller,1e7)
      assert.ok(!room.danger.includes(mark))
    }
    if(response==='step'){
      if(t.high)p.x+=4
      else{p.x=mark.x;p.z=mark.z}
      p.y=ground(room.map,p.x,p.z)
    }
    if(response==='jump')p.y+=1.5
    const hp=p.hp+p.sh
    for(let i=0;i<90;i++)stepThreats(room)
    const caught=t.high?response==='hold':response==='step'
    assert.equal(hp-p.hp-p.sh,caught?32:0)
    eliteStep(room,caller)
    assert.equal(room.events.filter(e=>e.beat==='counter').length,1)
  }
})

test('a captain skips the opening when denied sight, saving a teammate or dodging an existing formation',()=>{
  for(const block of ['cover','hide','flight','down','formation','stun']){
    const {room,p,t}=stage(1,0,2)
    assert.ok(ring(room,p,t))
    const caller=room.enemies[2]
    caller.phase='move';room.time=1.8
    if(block==='hide')p.hide=1
    if(block==='flight')p.flight=1
    if(block==='down')room.players[1].hp=0
    if(block==='formation')room.danger.push({type:'formation',to:p.id,life:1})
    if(block==='stun')caller.phase='stun'
    if(block==='cover'){
      const wall={x:(p.x+caller.x)/2,z:(p.z+caller.z)/2,w:4,d:1,h:50,top:50}
      Object.defineProperty(room,'map',{value:{...room.map,blocks:[...room.map.blocks,wall]}})
    }
    eliteStep(room,caller)
    assert.ok(!room.danger.some(h=>h.owner===caller.id),block)
    room.time=2.5;eliteStep(room,caller)
    assert.equal(caller.huntCall,undefined,block)
  }
})

test('ordinary elites close on exposed static players in short bursts and give way to movement or rescues',()=>{
  const {room,p}=stage(0,0,2)
  const e=room.spawn('guard',true,{x:p.x,z:p.z-13})
  e.phase='move';e.target=p.id
  assert.equal(pursuitRate(room,e),1)
  room.time=.4
  assert.ok(pursuitRate(room,e)>1)
  p.vx=4
  assert.equal(pursuitRate(room,e),1)
  p.vx=0
  assert.equal(pursuitRate(room,e),1)
  room.time=1
  assert.ok(pursuitRate(room,e)>1)
  room.players[1].hp=0
  assert.equal(pursuitRate(room,e),1)
  room.players[1].hp=10
  assert.equal(pursuitRate(room,e),1)
  room.time=3
  assert.equal(pursuitRate(room,e),1)
})

test('the ground scout can finish collecting the hunter core after another player crosses the site boundary',async()=>{
  const {withHunt}=await import('./trail-pilot.js')
  for(const map of maps)for(const which of [0,1]){
    const {room,p,t}=stage(map.index,which,4)
    assert.ok(ring(room,p,t))
    const leader=room.enemies.find(e=>e.id===room.hunt.leader)
    harm(room,p,leader,1e6)
    const scout=room.players[3],pilot=withHunt(which?'low':'high',true)
    room.wave(t.site)
    assert.equal(room.travel.length,0)
    assert.ok(huntCore(room.snapshot()))
    for(let n=1;n<600&&!scout.rank;n++){
      const s=room.snapshot()
      room.control(scout,{...pilot(s,s.players[3],n),fire:false,held:false,skill:false})
    }
    assert.ok(room.players.every(q=>q.rank===1),t.name)
    assert.deepEqual(room.events.filter(e=>e.type==='loot'&&e.mob===leader.id).map(e=>e.id),[scout.id])
  }
})
