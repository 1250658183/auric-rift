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
import {dist,motor,moves,EYE,DT,IDLE,free,line,point} from '../shared/rules.js'
import {expeditionCollectibles,expeditionMarkers,expeditionTuning as world,nearbyExpedition,storyLine} from '../shared/expedition.js'
import {openExpedition,stepExpedition,useExpedition,expeditionState,expeditionEvent} from '../server/expedition.js'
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

// These tests start at the last hit and exercise the room's settlement.
function finishGuardian(r,p,king){
  r.bossStage=3
  king.hp=1
  harm(r,p,king,1e6,true)
}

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
  finishGuardian(r,p,king)
  for(let j=0;j<125;j++)r.step(new Map())
  assert.equal(r.phase,'play');assert.ok(r.snapshot().lootLeft>0)
  assert.ok(p.hp>0)
  assert.equal(r.danger.length,0)
  for(let j=0;j<500&&r.phase==='play';j++)r.step(new Map())
  assert.equal(r.phase,'won');assert.ok(p.hp>0)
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

function expedition(zone,n=1,offset=0){
  const r=new Run('P2',n===1,11791),rewards=[]
  for(let i=0;i<n;i++)r.join('队员'+i,i)
  r.start();if(zone){r.act=zone;r.begin()}
  r.worldRand=()=>offset
  r.grantExpedition=(p,reward)=>rewards.push({p,reward})
  openExpedition(r)
  const read=()=>expeditionState(r)[0],news=intent=>r.events.filter(e=>e.type==='expedition'&&e.intent===intent)
  return {r,p:r.players[0],q:r.players[1],read,news,rewards}
}
function stand(p,{x,y,z}){Object.assign(p,{x,y,z,air:false,flight:0,inv:0,vx:0,vy:0,vz:0})}
function clearAnchor(r,a){
  assert.ok(expeditionMarkers[a.id].label)
  assert.ok(free(a.x,a.z,1.3,r.map,a.y))
  assert.ok(r.map.pads.every(p=>dist(a,p)>4))
}

test('expedition opens deterministically and leaves RNG, navigation and wave accounting alone',()=>{
  assert.deepEqual(expeditionState(new Run('P2')),[])
  for(let zone=0;zone<4;zone++){
    const {r,p,read,rewards}=expedition(zone,1,.75),twin=expedition(zone,1,.75)
    assert.deepEqual(read(),twin.read())
    const baseline=[r.counter,r.enemies,r.total,r.fallen,r.map.blocks.length]
    openExpedition(r)
    stand(p,read())
    for(let i=0;i<1800;i++){
      r.time+=DT;twin.r.time+=DT
      stepExpedition(r);stepExpedition(twin.r)
    }
    assert.deepEqual(read(),twin.read())
    clearAnchor(r,read())
    assert.deepEqual([r.counter,r.enemies,r.total,r.fallen,r.map.blocks.length],baseline)
    assert.equal(r.rand(),twin.r.rand());assert.equal(r.hitRand(),twin.r.hitRand())
    assert.equal(rewards.length,0)
    r.run++;assert.deepEqual(expeditionState(r),[])
  }
})

test('bridge flags require deck height, a clear ray and two positions; rescue and gun input retain priority',()=>{
  const {r,p,q,read,news,rewards}=expedition(0,2),a=read()
  stand(p,{...a,y:ground(r.map,a.x,a.z)})
  assert.equal(nearbyExpedition(r.map,expeditionState(r),p),undefined)
  assert.equal(useExpedition(r,p),false)
  stand(p,{...a,z:a.z+1.9})
  const map=r.map,wall={x:a.x,z:a.z+.8,w:.7,d:.2,top:a.y+3}
  Object.defineProperty(r,'map',{value:{...map,blocks:[...map.blocks,wall]},configurable:true})
  assert.equal(useExpedition(r,p),false)
  delete r.map
  stand(p,a);stand(q,{...a,z:a.z+1});q.hp=0
  assert.equal(useExpedition(r,p),false)
  r.control(p,{...IDLE,interact:true,fire:true})
  assert.ok(q.revive>0);assert.equal(p.shots,0)
  for(let i=0;i<88;i++)r.control(p,{...IDLE,use:true})
  assert.ok(q.hp>0);assert.equal(read().id,'wind-vane','holding rescue cannot link the first flag')
  r.control(p,{...IDLE,interact:true,fire:true});assert.equal(p.shots,1)
  const b=read();clearAnchor(r,b)
  assert.equal(b.id,'wind-echo');assert.ok(dist(a,b)>world.reach*2)
  stand(p,b);assert.equal(useExpedition(r,p),false,'player cooldown')
  r.time+=world.cooldown
  stand(p,a);assert.equal(useExpedition(r,p),false,'cannot finish from the first flag')
  stand(p,b);p.flight=1;assert.equal(useExpedition(r,p),false)
  stand(p,b);assert.ok(useExpedition(r,p));assert.equal(useExpedition(r,p),false)
  assert.deepEqual(expeditionState(r),[])
  const [recorded]=news('recorded')
  assert.equal(recorded.collect,'rift:lore')
  assert.deepEqual(rewards,[{p,reward:{...recorded.reward,id:recorded.id}}])
  assert.equal(rewards[0].reward.kind,'relic');assert.equal(p.rank,0);assert.equal(p.runes,0)
})

test('mist exposes its next transition and a same-runner relay can recover from a missed window',()=>{
  const {r,p,q,read,news,rewards}=expedition(1,2,.75),a=read()
  assert.equal(a.state,'fog');stand(p,a);assert.equal(useExpedition(r,p),false)
  r.time=a.until
  const clear=read();assert.equal(clear.state,'ready');assert.equal(clear.until-r.time,world.clear)
  r.time=clear.until-1;assert.equal(read().state,'closing');assert.equal(useExpedition(r,p),false)
  r.time=clear.until;assert.equal(read().state,'fog')
  r.time=read().until;assert.ok(useExpedition(r,p))
  const b=read();clearAnchor(r,b);assert.equal(b.by,p.id);assert.ok(dist(a,b)>world.reach*2)
  r.time+=2;stand(q,b);assert.equal(useExpedition(r,q),false)
  r.time=b.until;stand(p,b);assert.equal(useExpedition(r,p),false)
  stepExpedition(r);stepExpedition(r)
  assert.equal(news('failed').length,1);assert.equal(rewards.length,0);assert.equal(read().state,'fog')
  r.time=read().until;stand(p,a);assert.ok(useExpedition(r,p))
  r.time+=2;stand(p,b);assert.ok(useExpedition(r,p))
  assert.equal(news('recorded')[0].collect,'lagoon:lore');assert.equal(rewards.length,1)
})

test('vent repays deliberate range or cover escapes, only burns the armer, and cancels after a guardian kill',()=>{
  for(const exit of ['still','range','cover','defeat']){
    const {r,p,q,read,news,rewards}=expedition(2,2),a=read()
    stand(p,a);stand(q,{...a,z:a.z+1})
    assert.equal(a.state,'locked');assert.equal(useExpedition(r,p),false)
    r.group=4;r.queue=[];r.depart()
    const hp=health(p),ally=health(q),actors=r.enemies.slice()
    assert.ok(useExpedition(r,p));const armed=read();assert.equal(armed.state,'armed');assert.equal(armed.by,p.id)
    stepExpedition(r);assert.equal(health(p),hp)
    if(exit==='range'){
      const z=a.z+7;stand(p,{...a,z,y:ground(r.map,a.x,z)})
    }else if(exit==='cover'){
      const pier=r.map.pass.routes[0].gate[1],x=pier.x+Math.sign(pier.x)*(pier.w+.55)
      stand(p,{...a,x,y:ground(r.map,x,a.z)})
      assert.ok(free(p.x,p.z,.37,r.map,p.y)&&dist(a,p)<world.blast&&Math.abs(p.y-a.y)<world.blastHeight)
      assert.ok(!line(point(a,1),point(p,1),r.map))
    }else if(exit==='defeat'){
      r.wave(4);finishGuardian(r,p,actors[0])
      assert.equal(actors[0].hp,0)
    }
    r.time=armed.until;stepExpedition(r);stepExpedition(r)
    assert.deepEqual(r.enemies,actors);assert.deepEqual(expeditionState(r),[])
    const won=exit==='range'||exit==='cover'
    assert.equal(news(won?'recorded':'failed').length,1)
    assert.equal(health(p),exit==='still'?hp-world.damage:hp);assert.equal(health(q),ally)
    assert.deepEqual(rewards.map(x=>[x.reward.kind,x.reward.amount]),won?[['coin',2]]:[])
  }
})

function cache(){
  const x=expedition(3,2),{r,p,read}=x,a=read()
  stand(p,a);assert.equal(a.state,'locked');assert.equal(useExpedition(r,p),false)
  r.group=3;r.wave(world.cacheSite);r.queue=[];r.total=3
  const near=()=>r.spawn('guard',false,r.map.points[world.cacheSite])
  const ally=near(),target=near(),far=r.spawn('guard',false,r.map.points[0])
  assert.ok(useExpedition(r,p));assert.equal(read().state,'armed')
  return {...x,a,ally,target,far}
}

test('timed cache records a nearby participant kill; real enemy deaths and counters stay vanilla',()=>{
  const {r,p,q,a,ally,target,far,read,news,rewards}=cache(),actors=r.enemies.slice()
  expeditionEvent(r,{type:'hit',by:p.id,mob:target.id,kill:true})
  harm(r,q,ally,1e8);harm(r,p,far,1e8)
  assert.equal(read().state,'armed');assert.equal(news('primed').length,0)
  harm(r,p,target,1e8)
  assert.equal(r.fallen,r.total);assert.deepEqual(r.enemies,actors)
  const b=read();clearAnchor(r,b)
  assert.ok(dist(a,b)>world.reach*2);assert.equal(b.id,'star-cache');assert.equal(b.until-r.time,world.cacheTime)
  for(let i=0;i<60;i++)r.step(new Map())
  assert.ok(!r.enemies.some(e=>actors.includes(e)),'ordinary dead actors are pruned by Run')
  stand(q,b);assert.equal(useExpedition(r,q),false)
  stand(p,a);assert.equal(useExpedition(r,p),false)
  stand(p,b);assert.ok(useExpedition(r,p));assert.equal(useExpedition(r,p),false)
  assert.equal(news('primed').length,1);assert.equal(news('recorded')[0].collect,'altar:lore')
  assert.equal(rewards.length,1)
})

test('cache deadline closes both kill and claim paths; losing the runner never changes the wave',()=>{
  for(const end of ['late kill','late claim','offline']){
    const {r,p,target,read,news,rewards}=cache(),deadline=read().until
    if(end==='late kill'){r.time=deadline;harm(r,p,target,1e8);assert.equal(news('primed').length,0)}
    else if(end==='late claim'){harm(r,p,target,1e8);stand(p,read());r.time=deadline;assert.equal(useExpedition(r,p),false)}
    else p.online=false
    const counts=[r.total,r.fallen,r.enemies.length]
    stepExpedition(r);stepExpedition(r)
    assert.deepEqual(expeditionState(r),[]);assert.equal(news('failed').length,1);assert.equal(rewards.length,0)
    assert.deepEqual([r.total,r.fallen,r.enemies.length],counts)
  }
})

test('route and finale intents require the real stage outcomes, dedupe, and survive a zone-changing frame',()=>{
  for(const map of maps){
    const {r,p,news,rewards}=expedition(map.index)
    const call=(type,site)=>expeditionEvent(r,{type,site})
    r.wave(2);call('route',2);assert.equal(news('route').length,0)
    r.queue=[];r.total=1
    harm(r,p,r.spawn('guard',false,map.points[2]),1e8)
    r.next=r.time+DT*.5;r.step(new Map())
    assert.equal(r.phase,'forge');assert.ok(r.visited&4)
    call('route',2);call('route',2);call('route',1)
    assert.equal(news('route').length,1)
    r.choose(p,p.options[0],1);r.step(new Map())
    r.wave(4);call('guardianClear');assert.equal(news('finale').length,0)
    const king=r.enemies.find(e=>e.kind==='titan');finishGuardian(r,p,king)
    call('guardianClear');assert.equal(news('finale').length,0)
    for(let i=0;i<100&&r.phase==='play';i++)r.step(new Map())
    assert.equal(r.enemies.length,0)
    if(map.index===3){
      assert.equal(r.phase,'play');assert.ok(r.snapshot().lootLeft>0)
      for(let i=0;i<500&&r.phase==='play';i++)r.step(new Map())
    }
    assert.equal(r.phase,map.index===3?'won':'forge')
    call('guardianClear');call('guardianClear');assert.equal(news('finale').length,1)
    assert.equal(rewards.length,0)
    for(const e of [news('route')[0],news('finale')[0]]){
      const bark=storyLine(e,{...r.snapshot(),zone:(map.index+1)%4},p)
      assert.equal(bark.id,e.id);assert.equal(bark.collectible,expeditionCollectibles[e.collect])
    }
  }
})

for(const [ending,fork,lore] of [
  ['tide',1,[0,1,2]],['forge',2,[0,3]],['atlas',2,[0,1,3]]
])test(`Run writes the ${ending} ending, with real archive rewards and route consequences`,()=>{
  const r=new Run('ARCHIVE',false,1099)
  const p=r.join('队长',0,[4,5,2],1),q=r.join('伙伴',1)
  r.start();r.worldRand=()=>0
  const marker=()=>r.snapshot().expedition.markers[0]
  const press=(pos=marker())=>{stand(p,pos);r.control(p,{...IDLE,interact:true})}
  const step=()=>r.step(new Map())
  const waitFor=phase=>{
    for(let i=0;i<(phase==='won'?700:160)&&r.phase!==phase;i++)step()
    assert.equal(r.phase,phase)
  }
  const vote=()=>{
    r.choose(p,p.options[0],fork);r.choose(q,q.options[0],3-fork)
    step();assert.equal(r.phase,'play')
  }
  const cleanWave=site=>{r.enemies=[];r.wave(site);r.queue=[]}
  const zones=fork===1?[0,1,2,3]:[0,2,1,3]
  for(const zone of zones){
    assert.equal(r.zone,zone)
    const key=['rift','lagoon','furnace','altar'][zone],id=key+':lore'
    if(lore.includes(zone)){
      const gifts=r.events.filter(e=>e.type==='expeditionGift').length
      if(zone===0||zone===1){
        const boon=zone===0?3:5,before=p.mods[boon],other=q.mods[boon]
        assert.equal(marker().state,'ready')
        press();r.time+=1
        if(zone===1){stand(q,marker());r.control(q,{...IDLE,interact:true});assert.ok(!r.journal.includes(id))}
        press()
        assert.equal(p.mods[boon],before+1);assert.equal(q.mods[boon],other)
      }else if(zone===2){
        r.group=4;r.depart()
        const before=p.coins,other=q.coins,pos=marker()
        press();r.time=marker().until
        stand(p,{...pos,z:pos.z+7,y:ground(r.map,pos.x,pos.z+7)})
        step()
        assert.equal(p.coins,before+2);assert.equal(q.coins,other)
      }else{
        const before=p.mods.slice(),other=q.mods.slice()
        cleanWave(world.cacheSite)
        const foe=r.spawn('hound',false,r.map.points[world.cacheSite])
        press();harm(r,p,foe,1e8)
        assert.equal(marker().id,'star-cache')
        r.time+=1;press()
        assert.equal(p.mods.reduce((a,v,i)=>a+v-before[i],0),1);assert.deepEqual(q.mods,other)
      }
      const recorded=r.snapshot().journal
      assert.equal(recorded.filter(n=>n===id).length,1)
      assert.equal(marker(),undefined)
      r.control(p,{...IDLE,interact:true})
      assert.equal(r.events.filter(e=>e.type==='expeditionGift').length,gifts+1)
    }
    if(!zone){
      cleanWave(2)
      const foe=r.spawn('hound',false,r.map.points[2]);r.total=1
      assert.ok(!r.journal.includes('rift:route:2'))
      harm(r,p,foe,1e8);waitFor('forge')
      assert.equal(r.journal.filter(id=>id==='rift:route:2').length,1)
      assert.ok(!r.journal.includes('rift:route:1'))
      vote();assert.deepEqual(r.travel,[1]);assert.equal(r.fork,0)
    }
    const ranks=r.players.map(p=>p.rank),revives=r.revives
    cleanWave(4)
    finishGuardian(r,p,r.enemies.find(e=>e.kind==='titan'))
    assert.ok(!r.journal.includes(key+':finale'),'a lethal hit alone is not a settled clear')
    waitFor(zone===3?'won':'forge')
    assert.equal(r.snapshot().journal.filter(id=>id===key+':finale').length,1)
    if(zone!==3)vote()
    if(!zone){
      assert.equal(r.fork,fork);assert.equal(r.zone,zones[1])
      assert.equal(r.revives,revives+Number(fork===1))
      assert.deepEqual(r.players.map(p=>p.rank),ranks.map(n=>n+Number(fork===2)))
    }
  }
  const done=r.snapshot()
  assert.equal(done.ending,ending)
  assert.equal(done.journal.filter(id=>id.endsWith(':lore')).length,lore.length)
  assert.equal(new Set(done.journal).size,done.journal.length)
  const kit=p.kit
  r.start(2)
  const restarted=r.snapshot()
  assert.deepEqual([restarted.run,restarted.zone,restarted.act,restarted.tier,restarted.fork], [done.run+1,0,0,2,0])
  assert.ok(restarted.hard&&typeof restarted.omen==='string')
  assert.deepEqual(restarted.journal,[]);assert.equal(restarted.ending,undefined)
  assert.equal(p.rank,0);assert.equal(p.coins,0);assert.equal(p.kit,kit+1)
  assert.deepEqual(p.loadout,[4,null,18]);assert.equal(p.tuning,1)
  assert.equal(marker().id,'wind-vane')
})

test('directional story uses catalog text and identities, not input names or unearned item claims',()=>{
  const {r,p,q}=expedition(3,2),s=r.snapshot()
  q.name='<img onerror=untrusted>'
  for(const event of [{type:'zone'},{type:'travel',goals:[4]},{type:'wave',site:4},{type:'enrage',phase:3},
    {type:'hunt',site:2},{type:'revive',id:p.id,by:q.id},{type:'shatter',to:p.id,by:q.id},
    {type:'hit',mob:27,by:q.id,teamBreak:true}]){
    const bark=storyLine({...event,text:'untrusted'},s,p)
    assert.ok(bark.speaker&&bark.text&&!JSON.stringify(bark).includes('untrusted'))
    assert.equal(bark.collectible,undefined)
  }
  assert.equal(storyLine({type:'expedition',intent:'recorded',collect:'rift:lore'},s,p),undefined)
})
