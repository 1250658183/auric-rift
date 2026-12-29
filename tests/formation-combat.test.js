import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {prepare,stepEnemy,stepThreats} from '../server/ai.js'
import {harm} from '../server/arsenal.js'
import {DT,EYE,IDLE,angle,dist,moves,point} from '../shared/rules.js'
import {moveRate} from '../shared/guardians.js'
import {weak} from '../shared/target.js'
import {factions} from '../shared/factions.js'

const patterns={
  banner:['lane'],kestrel:['lane','lane','lane'],jackal:['lane'],
  angler:['lane'],crab:['lane','lane'],jelly:['ring'],
  bellows:['lane'],kiln:['disc','ring'],wheelhound:['lane','lane'],
  prismid:['lane'],dial:['disc','disc'],warden:['lane']
}
const combos={
  banner:[['lane',.26]],angler:[['disc',.56]],
  bellows:[['disc',.27],['disc',.57]],prismid:[['lane',.31]]
}
const frames=seconds=>Math.ceil(seconds/DT-1e-8)
const right={f:0,r:1},back={f:-1,r:0}
const close=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<=epsilon,a+' vs '+b)

// Replace the arena geometry, not the actors or their damage rules. Advance
// player motion, enemy phases and hazard collision in authority order. A
// recovering partner stays in place without introducing unrelated attacks.
function duel(role,{seats=1,hard=false}={}){
  const zone=factions.findIndex(f=>f.roles.includes(role))
  const r=new Run('CAST',seats===1,67)
  for(let i=0;i<seats;i++)r.join('hunter'+i,i%3)
  r.start(hard?1:0)
  r.act=zone;r.begin()
  Object.defineProperty(r,'map',{value:{w:70,d:70,blocks:[],pads:[]}})
  Object.assign(r,{queue:[],enemies:[],events:[],danger:[],projectiles:[],drops:[],next:999,hitRand:()=>1})
  const [p]=r.players
  for(const q of r.players)Object.assign(q,{x:15*q.slot,y:0,z:0,vx:0,vz:0,yaw:0,inv:0})
  const e=r.spawn(role,false,{x:0,z:-8})
  Object.assign(e,{phase:'move',yaw:angle(e,p),cool:0})
  const partner=(key=factions[zone].roles[2],x=8,z=-8)=>{
    const f=r.spawn(key,false,{x,z})
    return Object.assign(f,{phase:'recover',duration:5})
  }
  const cast=()=>prepare(e,p,role,r)
  const tick=(n=1,input=IDLE)=>{
    for(let i=0;i<n;i++){
      r.t++;r.time+=DT
      for(const q of r.players)r.control(q,q===p?input:IDLE)
      for(const enemy of r.enemies)stepEnemy(enemy,r)
      stepThreats(r)
    }
  }
  const interrupt=target=>{
    // Fire the starter rifle at the live weak point until a real hit
    // causes a stagger. The partner need not be winding its own attack.
    const before=p.breaks
    for(let n=0;n<16&&target.phase!=='stun';n++){
      const q=weak(target),pitch=Math.atan2(q.y-p.y-EYE,dist(p,q))
      tick(1,{...IDLE,n:r.t+1,at:r.t,fire:true,held:true,ads:true,yaw:angle(p,q),pitch})
    }
    assert.equal(p.breaks,before+1)
    assert.ok(r.events.some(h=>h.type==='hit'&&h.mob===target.id&&h.crit&&h.stun))
    assert.equal(target.phase,'stun');assert.ok(target.hp>0)
  }
  const fields=()=>r.danger.filter(h=>h.type==='formation'&&h.owner===e.id)
  const hits=()=>r.events.filter(h=>h.type==='hurt')
  const wall=(x,z,w=.1,d=1)=>r.map.blocks.push({x,z,w,d,h:8})
  return {r,p,e,cast,tick,fields,hits,partner,wall,interrupt}
}

function checkTell({r,p,e}){
  const role=e.role
  const s=JSON.parse(JSON.stringify(r.snapshot()))
  const m=s.mobs.find(m=>m.id===e.id)
  assert.equal(m.role,role);assert.equal(m.action,role);assert.equal(m.phase,'wind')
  const marks=s.hazards.filter(h=>h.type==='formation'&&h.owner===e.id)
  assert.deepEqual(marks.map(h=>h.shape),patterns[role])
  assert.equal(new Set(marks.map(h=>h.id)).size,marks.length)
  for(const h of marks){
    assert.equal(h.role,role);assert.equal(h.to,p.id);assert.equal(h.partner,undefined)
    assert.ok(h.r>0&&h.span>=.5&&h.life>0&&h.life<=h.span)
    assert.ok([h.id,h.x,h.y,h.z,h.r,h.span,h.life].every(Number.isFinite))
    if(h.shape==='lane'){
      assert.ok([h.end.x,h.end.y,h.end.z].every(Number.isFinite))
      assert.ok(dist(h,h.end)>1)
    }
    if(h.shape==='ring')assert.ok(h.inner>0&&h.inner<h.r)
  }
  return marks
}

for(const role of Object.keys(patterns)){
  test(role+' selects its own move, warns before impact and can be avoided with ordinary movement',()=>{
    for(const dodge of [false,true]){
      const a=duel(role),{tick,e,p,hits,fields}=a
      const hurt=a.r.hurt
      a.r.hurt=function(target,dmg,source){
        assert.equal(source.action,role)
        hurt.call(this,target,dmg,source)
      }
      tick()
      const marks=checkTell(a)
      const first=frames(Math.min(...marks.map(h=>h.life)))
      const last=frames(Math.max(...marks.map(h=>h.life)))
      const before=p.hp+p.sh
      if(role==='jelly'){
        // Stop in the dangerous annulus. Its empty centre is a safe response.
        tick(28,dodge?IDLE:right)
        tick(first-29)
      }else tick(first-1,dodge?role==='crab'?back:right:IDLE)
      assert.equal(hits().length,0,'no invisible early damage')
      tick()
      if(!dodge)assert.equal(hits()[0]?.amount,moves[role].dmg)
      tick(last-first+1)
      assert.equal(fields().length,0)
      assert.equal(hits().length===0,dodge)
      assert.equal(before-p.hp-p.sh,hits().reduce((total,h)=>total+h.amount,0))
      assert.equal(e.pattern,1)
    }
  })
  test(role+' loses its pending attack to a weak-point break',()=>{
    const {e,cast,tick,hits,fields,interrupt}=duel(role)
    cast();tick(10)
    assert.ok(fields().length>0)
    const pending=frames(Math.max(...fields().map(h=>h.life)))
    interrupt(e)
    assert.equal(fields().length,0)
    tick(pending)
    assert.equal(hits().length,0)
  })
}

for(const [zone,{roles,combo}] of factions.entries()){
  const leader=roles[1]
  test(combo+' can enlist each of its three regional allies and resolves after the first hit',()=>{
    for(const mate of roles.filter(role=>role!==leader)){
      const {r,p,e,partner,cast,fields,hits,tick}=duel(leader)
      const f=partner(mate)
      cast()
      const [main,...extra]=JSON.parse(JSON.stringify(r.snapshot())).hazards
      assert.equal(main.role,leader);assert.equal(main.partner,undefined)
      assert.deepEqual(extra.map(h=>h.shape),combos[leader].map(c=>c[0]))
      for(const [i,h] of extra.entries()){
        assert.equal(h.partner,f.id);assert.equal(h.owner,e.id);assert.equal(h.to,p.id)
        assert.equal(h.type,'formation');assert.equal(h.role,leader)
        close(h.span-main.span,combos[leader][i][1],DT)
      }
      tick(frames(main.life))
      assert.equal(hits().length,1)
      assert.equal(fields().length,extra.length)
      tick(frames(extra.at(-1).life-main.life)+1)
      assert.equal(fields().length,0)
      assert.ok(hits().length>=2,mate+' must create a real second threat')
    }
  })
  test(combo+' rejects unavailable allies, other factions, support units and blocked links',()=>{
    for(const reason of ['foreign','support','duplicate','distance','spawn','stun','dead','post','bounty','link','blocked','blind']){
      const {partner,cast,fields,wall}=duel(leader)
      const key=({foreign:factions[(zone+1)%4].roles[2],support:factions[zone].support[0],duplicate:leader})[reason]
      const f=partner(key,reason==='distance'?20.1:8)
      if(reason==='spawn'||reason==='stun')f.phase=reason
      if(reason==='dead')f.hp=0
      if(['post','bounty','link'].includes(reason))f[reason]=1
      if(reason==='blocked')wall(4,-8)
      if(reason==='blind')wall(4,-4)
      cast()
      assert.deepEqual(fields().map(h=>h.partner),[undefined],reason)
    }
  })
  test(combo+' is cancelled by killing or breaking either endpoint, without erasing a surviving primary',()=>{
    for(const endpoint of ['leader','ally'])for(const kill of [false,true]){
      const {r,p,e,partner,cast,tick,fields,hits,interrupt}=duel(leader)
      const f=partner()
      cast()
      const pending=frames(Math.max(...fields().map(h=>h.life)))
      assert.ok(fields().some(h=>h.partner===f.id))
      const target=endpoint==='leader'?e:f
      if(kill){
        harm(r,p,target,1e5)
        assert.equal(target.phase,'dead')
        tick()
      }else interrupt(target)
      assert.equal(fields().length,endpoint==='leader'?0:1)
      assert.ok(!fields().some(h=>h.partner))
      tick(pending)
      assert.equal(hits().length,endpoint==='leader'?0:1)
    }
  })
}

test('angler pulls the rider into the marked ambush and leaves a full movement window for escape',()=>{
  for(const evade of [false,true]){
    const {p,e,partner,cast,tick,fields,hits}=duel('angler')
    partner();cast()
    const [line,trap]=fields()
    const start=dist(e,p),landing=point(trap)
    tick(frames(line.life))
    assert.equal(hits().length,1)
    close(start-dist(e,p),2.4,.05)
    assert.ok(dist(p,landing)<.1)
    tick(frames(trap.life)+1,evade?right:IDLE)
    assert.equal(hits().length,evade?1:2)
    if(evade)assert.ok(dist(p,landing)>trap.r)
  }
})

test('jelly has a safe core and outer edge, but everyone in the annulus is hit once',()=>{
  const {r,p,cast,tick,fields,hits}=duel('jelly',{seats:4})
  const [,a,b,c]=r.players
  a.x=3;b.x=-4;c.x=6
  cast()
  const [ring]=fields()
  assert.equal(ring.to,p.id)
  close(ring.inner,2.2);close(ring.r,5.5)
  tick(frames(ring.life)+2)
  assert.deepEqual(hits().map(h=>h.id).sort(),[a.id,b.id].sort())
})

test('the second kiln ring is live outside the original blast, not a second hit on its centre',()=>{
  const {r,p,cast,tick,fields,hits}=duel('kiln',{seats:2})
  cast()
  const [centre,ring]=fields(),q=r.players[1]
  close(ring.span-centre.span,.52,DT)
  q.x=(Math.max(centre.r,ring.inner)+ring.r)/2
  assert.ok(q.x>centre.r&&q.x<ring.r)
  tick(frames(centre.life))
  assert.deepEqual(hits().map(h=>h.id),[p.id])
  tick(frames(ring.life)+1)
  assert.deepEqual(hits().map(h=>h.id),[p.id,q.id])
})

test('dial echoes stay on the old position, hitting a late return but not a sustained strafe',()=>{
  for(const returnEarly of [false,true]){
    const {p,cast,tick,fields,hits}=duel('dial')
    cast()
    const [first,echo]=fields()
    close(echo.span-first.span,.72,DT)
    close(dist(first,echo),0)
    tick(frames(first.life))
    assert.equal(hits().length,1)
    tick(20,right)
    tick(frames(echo.life)+1,returnEarly?{r:-1,f:0}:right)
    assert.equal(hits().length,returnEarly?2:1)
    if(!returnEarly)assert.ok(dist(p,echo)>echo.r)
  }
})

for(const role of ['jackal','wheelhound']){
  test(role+' crosses the locked lane, respects cover and cannot drag the line after a moving player',()=>{
    for(const blocked of [false,true]){
      const {e,p,cast,tick,wall,fields,hits}=duel(role)
      cast()
      const [charge,trail]=fields()
      if(role==='wheelhound')close(trail.span-charge.span,.48,DT)
      const origin=point(e),end=point(charge.end)
      if(blocked)wall(0,-4,4,.1)
      tick(frames(charge.life)+3,blocked?IDLE:right)
      assert.equal(hits().length,0)
      if(blocked)assert.ok(e.z<-4)
      else{
        assert.ok(dist(origin,e)>6)
        assert.ok(p.x>4)
        close(e.x,0,.1)
        close(dist(charge.end,end),0)
      }
    }
  })
}

test('a warden predicts a running target but cannot steer an existing sword mark through a reversal',()=>{
  const {p,cast,tick,fields,hits}=duel('warden')
  p.vx=7.35
  cast()
  const [mark]=fields(),end=point(mark.end)
  assert.ok(end.x>1)
  tick(frames(mark.life)+1,{f:0,r:-1})
  assert.equal(hits().length,0)
  assert.ok(p.x<-3)
  close(dist(mark.end,end),0)
})

test('two of four riders in a lane take difficulty-scaled damage simultaneously; bare ground beside it stays safe',()=>{
  for(const hard of [false,true]){
    const {r,p,cast,tick,fields,hits}=duel('banner',{seats:4,hard})
    const [,ally,side,other]=r.players
    ally.x=0;ally.z=-3
    side.x=4;other.x=-5
    cast()
    const [mark]=fields()
    tick(frames(mark.life)+1)
    assert.deepEqual(hits().map(h=>h.id).sort(),[p.id,ally.id].sort())
    assert.ok(hits().every(h=>h.amount===Math.round(moves.banner.dmg*(hard?1.28:1))))
  }
})

test('jumping clears six low strikes, while head-height projectiles still hit an airborne rider',()=>{
  const low=['jackal','crab','jelly','bellows','kiln','wheelhound']
  for(const role of [...low,'banner','kestrel','prismid']){
    const {p,cast,tick,fields,hits}=duel(role)
    cast()
    const ticks=frames(fields()[0].life)
    if(role==='jelly')tick(28,right)
    tick(ticks-15-(role==='jelly'?28:0))
    tick(1,{...IDLE,jump:true})
    tick(14)
    assert.ok(p.air&&p.y>1)
    assert.equal(hits().length,low.includes(role)?0:1,role)
  }
})

test('kestrel can hit three distinct firing lines and leave an open gap between projectiles',()=>{
  const {r,p,cast,tick,fields,hits}=duel('kestrel',{seats:4})
  const [,a,b,c]=r.players
  a.x=-1.66;b.x=1.66;c.x=.83
  cast()
  const [left,middle,right]=fields().map(h=>h.end.x).sort((a,b)=>a-b)
  assert.ok(left<-2&&right>2);close(middle,0)
  tick(frames(fields()[0].life))
  assert.deepEqual(hits().map(h=>h.id).sort(),[p.id,a.id,b.id].sort())
})

test('crab sweeps a second parallel line behind the selected player, not the same area twice',()=>{
  const {r,p,cast,tick,fields,hits}=duel('crab',{seats:2})
  const q=r.players[1]
  q.x=2.5;q.z=2.42
  cast()
  const [a,b]=fields()
  close(b.span-a.span,.4,DT)
  tick(frames(a.life))
  assert.deepEqual(hits().map(h=>h.id),[p.id])
  tick(frames(b.life))
  assert.deepEqual(hits().map(h=>h.id),[p.id,q.id])
})

test('bellows links one supporter for two separate impacts; severing it stops the last blast',()=>{
  for(const kill of [false,true]){
    const {r,p,cast,partner,fields,tick,hits}=duel('bellows',{seats:2})
    const f=partner()
    cast()
    const [,first,last]=fields(),q=r.players[1]
    q.x=last.x;q.z=last.z
    assert.ok(dist(first,last)>first.r)
    tick(frames(first.life))
    assert.deepEqual(hits().map(h=>h.id),[p.id,p.id])
    if(kill)harm(r,p,f,1e5)
    tick(frames(last.life)+1)
    assert.equal(hits().some(h=>h.id===q.id),!kill)
    const events=r.events.filter(h=>h.type==='formation'&&h.partner===f.id)
    assert.deepEqual(events.map(h=>h.intent),['link','impact',kill?'cancel':'impact'])
    assert.equal(events.at(-1).id,last.id)
  }
})

test('an ally cannot relay two leaders at once, or take over a committed strike on a lost link',()=>{
  const {r,p,e,partner,cast,tick,fields,hits,wall}=duel('banner')
  const f=partner('jackal',8),second=partner('banner',-2)
  cast()
  assert.ok(fields().some(h=>h.partner===f.id))
  prepare(second,p,'banner',r)
  assert.equal(r.danger.filter(h=>h.partner===f.id).length,1)
  partner('kestrel',-6)
  wall(4,-8)
  tick()
  assert.ok(r.danger.every(h=>!h.partner))
  assert.ok(r.events.some(h=>h.type==='formation'&&h.partner===f.id&&h.owner===e.id&&h.intent==='cancel'))
  tick(100)
  assert.equal(hits().length,1,'the two main hits share the ordinary player invulnerability window')
})

test('wheelhound leaves a damaging second trace after the charge, with a window to leave its path',()=>{
  for(const evade of [false,true]){
    const {cast,tick,fields,hits}=duel('wheelhound')
    cast()
    const [charge,trail]=fields()
    tick(frames(charge.life))
    assert.equal(hits().length,1)
    tick(frames(trail.life),evade?right:IDLE)
    assert.equal(hits().length,evade?1:2)
    if(!evade)assert.equal(hits()[1].amount,15)
  }
})

test('a narrow passage keeps the crab sweep inside its walls and still shields adjacent rooms',()=>{
  const {r,p,tick,cast,fields,wall,hits}=duel('crab',{seats:2})
  const q=r.players[1]
  q.x=1.08
  wall(.54,0,.06,1);wall(-.54,0,.06,1)
  cast()
  const [mark]=fields()
  assert.ok(dist(q,mark)<mark.r)
  assert.ok(Math.abs(mark.x)<.48&&Math.abs(mark.end.x)<.48)
  tick(frames(mark.life))
  assert.deepEqual(hits().map(h=>h.id),[p.id])
})

test('a solid pillar beside the player clips a charge before contact, even in a narrow approach',()=>{
  for(const role of ['jackal','wheelhound']){
    const {e,cast,tick,fields,wall,hits}=duel(role)
    wall(.49,-3,.08,.05)
    cast()
    const [mark]=fields()
    assert.ok(mark.end.z<-3)
    tick(frames(mark.life)+2)
    assert.ok(e.z<-3)
    assert.equal(hits().length,0)
  }
})

test('disc and ring cannot reach the other floor of the same bridge or pass through a closing wall',()=>{
  for(const mode of ['bridge','wall']){
    const {r,p,tick,cast,hits,fields,wall}=duel('kiln',{seats:3})
    const [,inner,outer]=r.players
    inner.x=1.5;outer.x=3.5
    if(mode==='bridge'){
      r.map.bridge={x:2.5,w:1.3,lo:-2,hi:3,y:4.1}
      inner.y=outer.y=4.1
    }
    cast()
    if(mode==='wall')wall(.73,0,.05,2)
    tick(frames(fields()[1].span)+2)
    assert.deepEqual(hits().map(h=>h.id),[p.id])
  }
})

test('the first contact never prevents a real follow-up rifle break on a surviving partner',()=>{
  for(const role of Object.keys(combos)){
    const {partner,cast,fields,tick,hits,interrupt}=duel(role)
    const f=partner()
    cast()
    const [main,...rest]=fields()
    tick(frames(main.span))
    assert.equal(hits().length,1)
    interrupt(f)
    assert.equal(fields().length,0)
    tick(frames(rest.at(-1).span-main.span))
    assert.equal(hits().length,1)
  }
})

test('weak-point shots on the caster can still stop each remaining impact during the strike phase',()=>{
  for(const role of [...Object.keys(combos),'dial','kiln','wheelhound','crab']){
    const {r,e,cast,tick,partner,fields,hits,interrupt}=duel(role)
    if(combos[role])partner()
    cast()
    const [main,...rest]=fields()
    tick(frames(main.span))
    assert.equal(e.phase,'strike',role)
    assert.equal(hits().length,1,role)
    interrupt(e)
    assert.equal(fields().length,0,role)
    tick(frames(rest.at(-1).span-main.span))
    assert.equal(hits().length,1,role)
    const cancelled=r.events.filter(h=>h.type==='formation'&&h.intent==='cancel')
    assert.deepEqual(cancelled.map(h=>h.id),rest.map(h=>h.id),role)
  }
})

test('a wall behind a stationary target clips the lane extension without removing a clear hit',()=>{
  for(const [role,d] of [['kestrel',3.6],['prismid',3.7],['angler',10]]){
    const {p,e,tick,fields,wall,hits}=duel(role)
    e.z=-d
    wall(0,.48,5,.1)
    tick()
    const lane=fields().find(h=>Math.abs(h.end.x)<.01)
    assert.ok(lane.end.z<.38&&dist(lane.end,p)<=lane.r,role+' should reach the player before the wall')
    tick(frames(lane.life))
    assert.equal(hits().length,1,role)
  }
})

test('a broken charge can wind up again without reviving the original lane or spending its hit twice',()=>{
  for(const role of ['jackal','wheelhound']){
    const {r,e,p,tick,fields,hits,interrupt}=duel(role)
    tick()
    const old=fields().map(h=>h.id)
    interrupt(e)
    for(let i=0;i<180&&!fields().length;i++)tick()
    assert.equal(e.pattern,2,role)
    assert.equal(fields().length,old.length)
    assert.ok(fields().every(h=>!old.includes(h.id)))
    assert.equal(hits().length,0)
    tick(frames(fields()[0].life))
    assert.equal(hits().length,1)
    assert.ok(r.events.filter(h=>h.type==='formation'&&old.includes(h.id)).every(h=>h.intent==='cancel'))
    assert.ok(p.hp>0)
  }
})

test('the second claw and dial impacts follow the animated pose at both speeds',()=>{
  for(const [role,pose] of [['crab',.62],['dial',.73]])for(const hard of [false,true]){
    const {cast,fields,tick,r,e}=duel(role,{hard})
    cast()
    const [,second]=fields()
    const dt=DT*moveRate(false,r.hard)/moves[role].strike
    tick(frames(second.span)-1)
    assert.equal(e.phase,'strike')
    assert.ok(Math.abs(e.progress-pose)<=dt+1e-6,role+' '+e.progress+' vs '+pose)
    tick()
    assert.equal(fields().length,0)
  }
})
