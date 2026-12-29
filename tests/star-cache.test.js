import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {useExpedition,stepExpedition,expeditionState,expeditionEvent} from '../server/expedition.js'
import {cacheEligible,expeditionTuning as tuning,expeditionPrompt,storyLine,expeditionRegions} from '../shared/expedition.js'
import {IDLE,DT,EYE,angle,dist,free,line,point,boons} from '../shared/rules.js'

function stand(p,pos){
  Object.assign(p,{x:pos.x,y:pos.y,z:pos.z,vx:0,vy:0,vz:0,air:false,flight:0})
}
function field(count=1){
  const r=new Run('STAR',count===1,2026)
  for(let j=0;j<count;j++)r.join('队员'+j,1)
  r.start()
  r.act=3;r.begin()
  const [p,q]=r.players,read=()=>expeditionState(r)[0],latch=read()
  const story=intent=>r.events.filter(e=>e.type==='expedition'&&e.intent===intent)
  stand(p,latch)
  const start=()=>{
    r.group=3;r.wave(tuning.cacheSite)
    r.queue=[];r.total=1
    return r.spawn('guard',false,r.map.points[tuning.cacheSite])
  }
  const clear=()=>{
    harm(r,p,start(),1e8)
    for(let i=0;i<90&&!r.travel.includes(4);i++)r.step(new Map())
    assert.deepEqual(r.travel,[4])
    assert.ok(r.visited&(1<<tuning.cacheSite))
  }
  return {r,p,q,latch,read,story,start,clear}
}

test('after the summit is cleared the slowest hero can run both legs unaided, on the real map',()=>{
  const {r,p,latch,read,story,clear}=field()
  assert.equal(read().state,'locked')
  assert.equal(useExpedition(r,p),false)
  r.group=3;r.depart()
  assert.deepEqual(r.travel,[3])
  assert.equal(useExpedition(r,p),false)
  clear()
  assert.equal(read().relay,true)
  assert.equal(read().state,'ready')
  // Walking towards the cache can trigger the regular gate patrol.
  // Compare the same route with no E presses to isolate expedition effects.
  const baseline=field()
  baseline.r.group=3;baseline.r.depart();baseline.clear()
  const boons=p.mods.slice()
  const move=input=>{
    r.step(new Map([[p.id,input]]))
    baseline.r.step(new Map([[baseline.p.id,{...input,interact:false}]]))
  }
  const press=()=>move({...IDLE,interact:true})
  const walk=goal=>{
    assert.ok(free(goal.x,goal.z,1.3,r.map,goal.y))
    assert.ok(line(point(p,EYE),point(goal,1),r.map))
    for(let i=0;i<450&&dist(p,goal)>1.3;i++){
      move({...IDLE,yaw:angle(p,goal),f:1})
    }
    assert.ok(dist(p,goal)<tuning.reach)
  }
  press()
  const echo=read(),end=r.time+tuning.cacheTime
  assert.equal(echo.id,'star-echo');assert.equal(echo.by,p.id);assert.equal(echo.until,end)
  assert.equal(story('relay').length,1)
  assert.equal(useExpedition(r,p),false)
  assert.ok(dist(echo,latch)>tuning.reach*2)
  walk(echo);press()
  const cache=read()
  assert.equal(cache.id,'star-cache');assert.equal(cache.by,p.id);assert.equal(cache.until,end)
  assert.equal(story('primed').length,1)
  assert.ok(dist(echo,cache)>tuning.reach*2)
  assert.ok(!r.journal.includes('altar:lore'))
  walk(cache);press();press()
  assert.ok(r.time<end)
  assert.equal(read(),undefined)
  const accounting=room=>[room.counter,room.fallen,room.total,room.queue,room.enemies.map(e=>[e.id,e.hp,e.kind])]
  assert.deepEqual(accounting(r),accounting(baseline.r))
  assert.equal(r.rand(),baseline.r.rand())
  assert.equal(r.hitRand(),baseline.r.hitRand())
  assert.deepEqual(r.travel,[4])
  assert.equal(story('recorded').length,1)
  assert.equal(r.events.filter(e=>e.type==='expeditionGift').length,1)
  assert.equal(r.journal.filter(id=>id==='altar:lore').length,1)
  assert.equal(p.mods.reduce((sum,v,i)=>sum+v-boons[i],0),1)
})

test('the last kill routes the original runner to the echo only after the full wave is gone',()=>{
  const {r,p,q,read,start,story}=field(2)
  const guard=start()
  assert.ok(useExpedition(r,p))
  const end=read().until
  r.queue.push('guard')
  harm(r,q,guard,1e8)
  stepExpedition(r)
  assert.equal(read().state,'armed','pending spawns keep the kill route active')
  const last=r.spawn(r.queue.shift(),false,r.map.points[0])
  stepExpedition(r)
  assert.equal(read().state,'armed','a living distant enemy is still part of this wave')
  r.time+=2
  harm(r,p,last,1e8)
  stepExpedition(r);stepExpedition(r)
  const echo=read()
  assert.equal(echo.id,'star-echo');assert.equal(echo.by,p.id);assert.equal(echo.until,end)
  assert.equal(story('relay').length,1)
  assert.equal(story('primed').length,0)
  expeditionEvent(r,{type:'hit',by:p.id,kill:true,mob:guard.id})
  assert.deepEqual(read(),echo,'a stale hit cannot bypass the echo')
  stand(q,echo)
  assert.equal(useExpedition(r,q),false)
  stand(p,echo)
  assert.ok(useExpedition(r,p))
  const cache=read()
  assert.equal(cache.until,end)
  r.time+=1
  stand(q,cache);stand(p,cache)
  assert.equal(useExpedition(r,q),false)
  assert.ok(useExpedition(r,p))
  assert.equal(useExpedition(r,q),false)
  assert.equal(story('recorded').length,1)
  for(const name of ['armed','relay','primed']){
    const [event]=story(name)
    assert.match(storyLine(event,r.snapshot(),q).text,/队友/)
    assert.doesNotMatch(storyLine(event,r.snapshot(),p).text,/队友/)
  }
})

test('the qualifying kill still skips the echo, even on the last enemy and after a teammate starts the boss',()=>{
  const {r,p,q,start,story,read}=field(2)
  const foe=start()
  assert.ok(useExpedition(r,p))
  const end=read().until
  harm(r,p,foe,1e8)
  for(let i=0;i<90&&!r.travel.includes(4);i++)r.step(new Map())
  stand(q,r.map.points[4])
  r.step(new Map())
  assert.equal(r.site,4)
  assert.equal(story('relay').length,0)
  const cache=read()
  assert.equal(cache.id,'star-cache');assert.equal(cache.until,end)
  stand(p,cache)
  assert.ok(useExpedition(r,p))
  assert.equal(story('recorded').length,1)
})

for(const reason of ['timeout','offline','down'])test('an interrupted relay releases its owner after a short cooldown: '+reason,()=>{
  const {r,p,q,clear,latch,story,read}=field(2)
  clear()
  assert.ok(useExpedition(r,p))
  const echo=read()
  stand(p,echo)
  if(reason==='timeout')r.time=echo.until
  if(reason==='offline')p.online=false
  if(reason==='down')p.hp=0
  assert.equal(useExpedition(r,p),false)
  stepExpedition(r);stepExpedition(r)
  const [event]=story('failed')
  assert.equal(event.reason,reason)
  assert.equal(event.retryAt,r.time+tuning.cacheRetry)
  assert.match(storyLine(event,r.snapshot(),q).text,/重新接通/)
  assert.equal(story('failed').length,1)
  assert.equal(read(),undefined)
  stand(q,latch)
  r.time=event.retryAt-DT
  assert.equal(useExpedition(r,q),false)
  r.time=event.retryAt
  assert.ok(useExpedition(r,q))
  const next=read()
  assert.equal(next.by,q.id);assert.equal(next.until,r.time+tuning.cacheTime)
  p.hp=1;p.online=true
  r.time+=1
  assert.equal(useExpedition(r,p),false)
  stand(q,next);assert.ok(useExpedition(r,q))
  r.time+=2;stand(q,read())
  assert.ok(useExpedition(r,q))
  assert.equal(story('recorded').length,1)
  assert.equal(story('recorded')[0].by,q.id)
})

test('the relay checks range, floor, sight, interaction cooldown and rescue priority',()=>{
  const {r,p,q,clear,read}=field(2)
  clear()
  const map=r.map
  assert.ok(useExpedition(r,p))
  const echo=read()
  assert.match(expeditionPrompt(echo.id,p),/星火/)
  stand(p,echo)
  assert.equal(useExpedition(r,p),false)
  r.time+=1
  for(const change of [{y:echo.y+2},{air:true},{flight:1},{x:echo.x+3}]){
    stand(p,echo);Object.assign(p,change)
    assert.equal(useExpedition(r,p),false)
  }
  stand(p,{...echo,z:echo.z+1.9})
  const wall={x:echo.x,z:echo.z+.8,w:.7,d:.18,top:echo.y+4}
  Object.defineProperty(r,'map',{value:{...map,blocks:[...map.blocks,wall]},configurable:true})
  assert.equal(useExpedition(r,p),false)
  delete r.map
  stand(q,echo);q.hp=0
  assert.equal(useExpedition(r,p),false)
  q.hp=1
  assert.ok(useExpedition(r,p))
  assert.equal(read().id,'star-cache')
  const latch={x:0,y:10,z:0}
  assert.equal(cacheEligible({x:28,y:10,z:0},latch),false)
  assert.equal(cacheEligible({x:27,y:19,z:0},latch),false)
  assert.equal(cacheEligible({x:27,y:21,base:18,z:0},latch),true)
})

test('a late first attempt is allowed while a teammate fights the guardian but never after defeat',()=>{
  const {r,p,q,clear,read}=field(2)
  clear()
  stand(q,r.map.points[4]);r.step(new Map())
  assert.equal(read().relay,true)
  const king=r.enemies.find(m=>m.kind==='titan')
  r.bossStage=3;king.hp=1
  harm(r,q,king,1e6)
  assert.equal(read(),undefined)
  assert.equal(useExpedition(r,p),false)
})

test('simultaneous presses, an ally taking the last kill and a capped reward give exactly one conversion',()=>{
  const {r,p,q,start,latch,read,story}=field(4)
  const foe=start(),boon=expeditionRegions[3].reward.boon
  p.mods[boon]=boons[boon].max
  const pressTogether=pos=>{
    for(const rider of r.players)stand(rider,pos)
    r.step(new Map(r.players.map(rider=>[rider.id,{...IDLE,interact:true}]).reverse()))
  }
  pressTogether(latch)
  const armed=read()
  assert.equal(armed.by,p.id)
  assert.equal(story('armed').length,1)
  harm(r,q,foe,1e8)
  r.step(new Map())
  const echo=read()
  assert.equal(echo.id,'star-echo')
  assert.equal(echo.until,armed.until)
  assert.equal(story('relay').length,1)
  r.time+=.5
  pressTogether(echo)
  const cache=read()
  assert.equal(cache.id,'star-cache')
  assert.match(expeditionPrompt(cache.id,p),/5 铸币/)
  r.time+=.5
  const before=r.players.map(rider=>rider.coins)
  pressTogether(cache)
  pressTogether(cache)
  assert.deepEqual(r.players.map((rider,i)=>rider.coins-before[i]),[5,0,0,0])
  assert.equal(story('recorded').length,1)
  assert.equal(r.events.filter(e=>e.type==='expeditionGift').length,1)
})

test('the countdown follows simulation time and an expired claim must restart at the latch',()=>{
  const {r,p,read,clear,latch,story}=field()
  clear()
  assert.ok(useExpedition(r,p))
  const echo=read(),now=r.time
  stand(p,echo)
  r.paused=true
  for(let n=0;n<60;n++)r.step(new Map([[p.id,{...IDLE,interact:true}]]))
  assert.equal(r.time,now)
  assert.deepEqual(read(),echo)
  r.paused=false
  r.time+=1
  assert.ok(useExpedition(r,p))
  const cache=read()
  stand(p,cache)
  r.time=cache.until
  assert.equal(useExpedition(r,p),false)
  stepExpedition(r)
  r.time+=tuning.cacheRetry
  assert.equal(useExpedition(r,p),false)
  stand(p,latch)
  assert.ok(useExpedition(r,p))
  assert.equal(read().id,'star-echo')
  assert.equal(story('recorded').length,0)
  assert.equal(r.events.filter(e=>e.type==='expeditionGift').length,0)
})
