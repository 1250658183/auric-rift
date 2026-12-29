import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {eliteStep} from '../server/squad.js'
import {stepThreats} from '../server/fields.js'
import {resolveDamage,breakResolve} from '../server/resolve.js'
import {ring} from '../server/hunt.js'
import {ground} from '../shared/maps.js'
import {DT} from '../shared/rules.js'

test('flesh pressure is per target, covers a split shot, and decays on the game clock',()=>{
  const r={time:15},foe=()=>({kind:'titan',max:10000,hp:10000})
  const a=foe(),b=foe()
  assert.equal(resolveDamage(r,a,400),400)
  const volley=400+resolveDamage(r,a,1600)
  assert.equal(resolveDamage(r,b,2000),volley)
  assert.ok(volley>1000&&volley<1600)
  const follow=resolveDamage(r,a,900)
  assert.ok(follow<1600-volley)
  breakResolve(b)
  assert.equal(b.bracedUntil,0)
  assert.ok(resolveDamage(r,b,900)>follow)
  r.time+=3
  assert.equal(resolveDamage(r,a,900),900)
})

test('every lethal volley respects the threshold, even while a wheel is running; the weak point still interrupts',()=>{
  const r=new Run('FIRE',true,12),p=r.join('测试',0)
  r.start(0);r.act=2;r.begin();r.wave(4)
  r.bossStage=2
  const b=r.enemies[0],line=Math.floor(b.max*.34)
  Object.assign(b,{hp:line+10,phase:'strike',action:'wheel',progress:.14,duration:4,steadfast:false,stress:0})
  assert.equal(harm(r,p,b,1e6,false,'burn'),10)
  assert.equal(b.hp,line)
  assert.ok(r.snapshot().mobs.find(e=>e.id===b.id).braced)
  assert.equal(harm(r,p,b,2000,true),0)
  assert.equal(b.phase,'stun')
  assert.ok(r.events.some(e=>e.type==='quenched'))
  assert.equal(p.damage,10)
  r.step(new Map())
  assert.equal(r.bossStage,3)
  assert.ok(b.ward>0)
  assert.equal(r.events.filter(e=>e.type==='enrage').length,1)
})

test('the last link, not the first, opens a fresh burst',()=>{
  const r=new Run('LINK',false,21)
  for(let i=0;i<4;i++)r.join('P'+i,i%3)
  r.start(0);r.wave(4)
  const b=r.enemies[0],p=r.players[0]
  r.protect(b)
  const [first,last]=r.enemies.filter(e=>e.link)
  harm(r,p,b,1e7)
  const initial=b.strain
  harm(r,p,first,1e7)
  assert.equal(b.strain,initial)
  harm(r,p,last,1e7)
  assert.ok(b.strain<initial)
  assert.equal(b.ward,0)
  assert.equal(b.bracedUntil,0)
})

for(const dodge of [false,true])test('a hunter counters one burst with a visible, fixed landing point, dodge='+dodge,()=>{
  const r=new Run('BELL',true,402),p=r.join('测试',2)
  r.start(0);r.queue=[];r.enemies=[];r.visited=1;r.depart()
  const trail=r.map.trails[0]
  const x=trail.x,z=trail.bell.z+16
  Object.assign(p,{x,z,y:ground(r.map,x,z),inv:0})
  assert.ok(ring(r,p,trail))
  const boss=r.enemies.find(e=>e.id===r.hunt.leader)
  harm(r,p,boss,1e6)
  assert.ok(boss.hp)
  eliteStep(r,boss)
  assert.equal(r.danger.length,0)
  boss.phase='move'
  p.hide=1;eliteStep(r,boss)
  assert.equal(r.danger.length,0)
  p.hide=0
  for(let i=0;i<12;i++)eliteStep(r,boss)
  const h=r.danger.find(q=>q.type==='feather'&&q.owner===boss.id)
  assert.ok(h&&h.span>=1.3&&h.x===x&&h.z===z)
  assert.equal(r.events.filter(e=>e.beat==='counter').length,1)
  const life=p.hp+p.sh
  for(let i=0;i<70;i++)stepThreats(r)
  assert.equal(p.hp+p.sh,life)
  if(dodge){p.z+=5;p.y=ground(r.map,x,p.z)}
  while(r.danger.length){r.time+=DT;stepThreats(r)}
  assert.equal(life-p.hp-p.sh,dodge?0:h.dmg)
  eliteStep(r,boss)
  assert.equal(r.events.filter(e=>e.beat==='counter').length,1)
})
