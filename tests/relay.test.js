import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {stepEnemy} from '../server/ai.js'
import {reply,stepThreats} from '../server/fields.js'
import {assistLabel} from '../src/formation-cues.js'
import {orderRelay} from '../server/relay.js'
import {exposedToRelay} from '../shared/factions.js'
import {DT} from '../shared/rules.js'

function arena(act=0,n=1){
  const r=new Run('MARK',n===1,429)
  for(let i=0;i<n;i++)r.join('P'+i,i%3)
  r.start(0);r.act=act;r.begin()
  Object.assign(r,{group:4,visited:15,enemies:[],queue:[],danger:[]})
  r.wave(4)
  const b=r.enemies[0]
  r.bossStage=2;r.protect(b)
  const [e,second]=r.enemies.filter(q=>q.link)
  Object.defineProperty(r,'map',{value:{w:64,d:128,blocks:[]}})
  const [p,q]=r.players
  r.players.forEach((m,i)=>Object.assign(m,{x:i*4,z:0,y:0,vx:0,vz:0,inv:0}))
  Object.assign(b,{phase:'move',x:-8,z:-10,y:0,victim:p.id})
  Object.assign(e,{phase:'move',x:0,z:-12,y:0})
  if(second)Object.assign(second,{phase:'move',x:2,z:-13,y:0})
  r.events=[];r.time=e.relayAt
  return {r,p,q,e,b,second}
}
const life=p=>p.hp+p.sh
const step=(r,n)=>{for(let i=0;i<n;i++){r.time+=DT;stepThreats(r)}}
const wall={x:0,z:-6,w:15,d:.1,h:9}

for(const [act,shape] of ['lane','ring','disc','lane'].entries()){
  test('guard '+act+' locks one readable '+shape+'; repositioning and server damage agree',()=>{
    for(const evade of [false,true]){
      const {r,p,e}=arena(act)
      if(act===3)p.vx=7
      stepEnemy(e,r)
      const [h]=r.danger
      assert.equal(h.shape,shape)
      assert.ok(h.span>=1.3)
      assert.equal(h.owner,e.id)
      assert.equal(h.to,p.id)
      assert.equal(r.snapshot().hazards[0].id,h.id)
      const before=life(p),locked=[h.x,h.z,h.end?.x,h.end?.z]
      if(act===0&&evade)p.x=2.1
      if(act===1&&!evade)p.x=3
      if(act===2&&evade)p.y=1.12
      if(act===3)p.x=evade?-1:2.94
      const ticks=Math.ceil(h.span/DT)
      step(r,ticks-1)
      assert.deepEqual([h.x,h.z,h.end?.x,h.end?.z],locked)
      assert.equal(life(p),before)
      assert.equal(exposedToRelay(h,p,r.map),!evade)
      step(r,2)
      assert.equal(life(p),before-(evade?0:30))
      assert.deepEqual(r.events.filter(ev=>ev.type==='relay').map(ev=>ev.intent),['start','impact'])
      assert.equal(r.danger.length,0)
      assert.equal(orderRelay(r,e),false)
    }
  })
}

test('direct weak hit, death or stun cuts a telegraph, ordinary damage does not',()=>{
  for(const reason of ['weak','kill','stun','king','body','wall']){
    const {r,e,p,b}=arena()
    assert.ok(orderRelay(r,e))
    const before=life(p)
    if(reason==='weak'||reason==='body'||reason==='kill')harm(r,p,e,reason==='kill'?1e5:1,reason==='weak')
    if(reason==='stun')e.phase='stun'
    if(reason==='king')b.hp=0
    if(reason==='wall')r.map.blocks.push(wall)
    if(reason==='weak'){
      assert.equal(e.phase,'stun')
      assert.equal(p.breaks,1)
    }
    step(r,110)
    assert.equal(life(p),before-(reason==='body'?30:0))
    assert.equal(r.events.filter(ev=>ev.type==='relay').at(-1).intent,['body','wall'].includes(reason)?'impact':'cancel')
    assert.equal(r.danger.length,0)
  }
})

test('an ally gets credit only if the interrupted order still exposes its target',()=>{
  for(const outcome of ['weak','death','self','moved','immune','wall','offline']){
    const {r,p,q,e}=arena(0,2)
    assert.ok(orderRelay(r,e))
    assert.equal(r.danger[0].to,q.id)
    if(outcome==='moved')q.x=-20
    if(outcome==='wall')r.map.blocks.push(wall)
    if(outcome==='immune')q.inv=3
    if(outcome==='offline')q.online=false
    const death=outcome==='death'
    harm(r,outcome==='self'?q:p,e,death?1e5:1,!death)
    step(r,3)
    const ev=r.events.filter(x=>x.type==='relay')
    assert.deepEqual(ev.map(x=>x.intent),['start','cancel'])
    const end=ev[1],credit=death||outcome==='weak'
    assert.equal(end.reason,death?'death':'weak')
    assert.equal(end.covered,credit?q.id:undefined,outcome)
    assert.equal(assistLabel(end,p.id,r.players),credit?'替 P1 打断追击':'')
    assert.equal(assistLabel(end,q.id,r.players),credit?'P0 替你打断追击':'')
    assert.equal(assistLabel(end,999,r.players),'')
  }
})

test('a killing volley clears each outstanding order once without an assist or late damage',()=>{
  for(const lost of [false,true]){
    const {r,b,e,p}=arena()
    assert.ok(orderRelay(r,e))
    if(lost){p.hp=0;r.revives=0}else b.hp=0
    const hp=life(p)
    r.step(new Map());r.step(new Map())
    const ev=r.events.filter(x=>x.type==='relay')
    assert.deepEqual(ev.map(x=>x.intent),['start','cancel'])
    assert.equal(ev[1].id,ev[0].id);assert.equal(ev[1].reason,'end')
    assert.equal(ev[1].covered,undefined)
    assert.equal(life(p),hp)
    assert.equal(r.danger.length,0)
  }
})

test('guards split from the guardian, stagger orders and cannot double-mark a player',()=>{
  const {r,p,b,e,second}=arena(1,4)
  assert.ok(orderRelay(r,e))
  assert.notEqual(r.danger[0].to,b.victim)
  second.relayAt=0
  assert.equal(orderRelay(r,second),false)
  step(r,57)
  for(const m of r.players)m.hide=m.id===r.danger[0].to?0:1
  assert.equal(orderRelay(r,second),false)
  p.hide=0
  step(r,14)
  assert.ok(orderRelay(r,second))
  assert.equal(r.danger[1].to,p.id)
})

test('orders yield to cover, stealth, revives, arena attacks, breaks and flight',()=>{
  for(const reason of ['wall','hide','flight','revive','wheel','prism','break','range']){
    const {r,p,b,e}=arena()
    if(reason==='wall')r.map.blocks.push(wall)
    if(reason==='hide'||reason==='flight')p[reason]=1
    if(reason==='revive')p.hp=0
    if(reason==='wheel'||reason==='prism')r.danger.push({type:reason})
    if(reason==='break')b.phase='stun'
    if(reason==='range')p.z=48
    assert.equal(orderRelay(r,e),false,reason)
  }
})

test('standing near the guardian draws one delayed patch, a strafe clears it; no opening tax',()=>{
  for(const move of [true,false]){
    const {r,p,b}=arena()
    const before=life(p)
    reply(r,b,p)
    r.time+=1.1;reply(r,b,p)
    assert.equal(r.danger.length,0)
    r.time+=.46;reply(r,b,p)
    const [h]=r.danger
    assert.equal(h.reply,3)
    assert.equal(h.span,1.35)
    if(move)p.x+=4
    step(r,80)
    assert.equal(life(p),before)
    step(r,5)
    assert.equal(life(p),before-(move?0:30))
    reply(r,b,p)
    assert.equal(r.danger.length,0)
  }
})

test('close response yields to movement, rescue, stagger, hidden targets and other warnings',()=>{
  for(const reason of ['relocate','revive','break','hide','wheel','relay','wall']){
    const {r,p,q,b}=arena(0,2)
    reply(r,b,p)
    r.time+=1.1;reply(r,b,p)
    if(reason==='relocate')p.x=2
    if(reason==='revive')q.hp=0
    if(reason==='break')b.phase='stun'
    if(reason==='hide')p.hide=1
    if(reason==='wall')r.map.blocks.push(wall)
    if(reason==='wheel'||reason==='relay')r.danger.push({type:reason})
    r.time+=.5;reply(r,b,p)
    assert.equal(r.danger.some(h=>h.reply),false,reason)
  }
})
