import {weaponBench} from './weapon-bench.js'
// node --test tests/core-forks.test.js
// Same seed and gear on both sides. Every shot goes through Run.control,
// including its normal refire timer, ammo, rewind, crit and reward paths.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {coreForks} from '../shared/core-forks.js'
import {angle,DT,EYE,IDLE,point,shieldMax} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {guns} from '../shared/weapons.js'

function arena(gun,id,duo=false){
  const r=new Run('BRANCH',!duo,6),p=r.join('A',0),q=duo&&r.join('B',0)
  r.start();weaponBench(r);r.resetScene()
  Object.defineProperty(r,'map',{value:{w:64,d:64,blocks:[],pads:[]}})
  r.t=r.time=0;r.events=[]
  let rolls=0
  r.hitRand=()=>{rolls++;return 1}
  for(const actor of r.players)Object.assign(actor,{x:0,z:0,y:0,yaw:0,pitch:0,sh:0,healWait:99,
    gun,forks:id?{[gun]:id}:{}})
  const add=(x,z,props)=>Object.assign(r.spawn('guard',false,{x,z}),
    {hp:5000,max:5000,phase:'move',ar:0,sh:0,...props})
  const wall=(x,z,w,d,h=4)=>r.map.blocks.push({x,z,w,d,h})
  const events=type=>r.events.filter(e=>e.type===type)
  function fire(e,{actor=p,eye=false,ads=false,ticks=8,alt=false}={}){
    const a=actor,at=eye?weak(e):e?point(e,1.25):{x:0,y:3,z:20}
    const yaw=angle(a,at),pitch=Math.atan2(at.y-a.y-EYE,Math.hypot(at.x-a.x,at.z-a.z))
    const before=a.ammo[gun],n=events('fork').length
    for(let i=1;i<=ticks;i++){
      r.time=++r.t*DT
      r.control(a,{...IDLE,yaw,pitch,ads,alt:alt&&i===ticks,fire:!alt&&i===ticks,n:r.t,at:r.t})
    }
    if(!alt)assert.equal(a.ammo[gun],before-1)
    assert.ok(events('fork').length-n<=2)
    for(const f of events('fork').slice(n)){
      assert.equal(f.weapon,gun);assert.equal(f.by,a.id);assert.equal(f.branch,id)
      for(const pos of [f.pos,f.to].filter(Boolean)){
        assert.deepEqual(Object.keys(pos).sort(),['x','y','z'])
        assert.ok(Object.values(pos).every(Number.isFinite))
      }
    }
    return events('shot').at(-1)
  }
  return {p,q,r,add,fire,wall,events,rolls:()=>rolls}
}

test('six starter branches carry distinct keys and usable camp and HUD text',()=>{
  const all=Object.values(coreForks).flat()
  assert.deepEqual(Object.values(coreForks).map(a=>a.length),[2,2,2])
  assert.equal(new Set(all.map(a=>a.id)).size,6)
  for(const {id,tip,short,color} of all){
    assert.match(id,/^[a-z]+$/);assert.match(color,/^#[a-f\d]{6}$/i)
    assert.ok(tip.length>=26&&tip.length<=38)
    assert.ok(short.length>=6&&short.length<=10)
  }
})

test('rifle pairs reward alternating visible targets vs finishing three hits on the same weak point',()=>{
  function sample(id,split){
    const {p,fire,add,events,rolls}=arena(0,id)
    const a=add(-1.7,-9),b=add(1.7,-9)
    fire(a);fire(split?b:a);fire(a,{eye:true})
    assert.equal(rolls(),3)
    assert.equal(p.hits,3)
    assert.equal(events('shot').length,3)
    assert.equal(events('hit').filter(h=>h.source==='gun').length,3)
    assert.equal(p.damage,10000-a.hp-b.hp)
    return [p.damage,p.sh,events('fork').length]
  }
  for(const split of [false,true]){
    const base=sample(undefined,split),arc=sample('relay',split),cell=sample('battery',split)
    assert.deepEqual(split?cell:arc,base)
    const [damage,shield,marks]=split?arc:cell
    assert.ok(damage>base[0])
    assert.equal(shield,split?0:4)
    assert.equal(marks,split?2:1)
  }
})

test('relay loses the chain to death, a miss, cover, a stale weapon or a delayed switch',()=>{
  for(const mode of ['dead','miss','cover','slot','delay','distance','branch']){
    const {p,fire,add,events,wall}=arena(0,'relay')
    const a=add(-2,-10),b=add(mode==='distance'?7:2,-10)
    fire(a)
    if(mode==='dead')a.hp=0
    if(mode==='miss')fire()
    if(mode==='cover')wall(0,-10,.1,.5)
    if(mode==='slot')p.gear[0]={...p.gear[0]}
    if(mode==='branch')p.forks[0]='battery'
    fire(b,{ticks:mode==='delay'?45:8})
    assert.equal(events('fork').length,0,mode)
  }
})

test('each rifle has its own three-shot cadence with a capped shield reward and a one-second timeout',()=>{
  const {p,q,add,fire,events}=arena(0,'battery',true),a=add(0,-6)
  p.sh=shieldMax(p)-1
  fire(a);fire(a,{actor:q});fire(a,{eye:true})
  assert.equal(events('fork').length,0)
  fire(a,{eye:true})
  assert.equal(p.sh,shieldMax(p));assert.equal(q.sh,0)
  fire(a,{actor:q});fire(a,{actor:q,ticks:61,eye:true})
  assert.deepEqual(events('fork').map(f=>f.by),[p.id])
})

test('eleven horizontal pellets cover a five-wide rank at 10m but lose point damage, ADS preserves the original pattern',()=>{
  function sample(id,ads){
    const {add,fire,p,events}=arena(1,id)
    const [a]=[0,-1.35,1.35,-2.7,2.7].map(x=>add(x,-10))
    const shot=fire(a,{ads})
    assert.equal(shot.pellets.length,5)
    // Undo the shot's crit and the bare-flesh ember multiplier. A single
    // shot must still distribute no more than eleven pellets in total.
    const pellets=events('hit').reduce((n,h)=>n+Math.round(h.d/(guns[1].dmg*1.16*(h.crit?guns[1].crit:1))),0)
    assert.ok(pellets<=guns[1].pellets)
    return [events('hit').length,5000-a.hp,p.damage,events('fork').length]
  }
  const stock=sample(),flat=sample('broadside')
  assert.equal(flat[0],5);assert.ok(flat[0]>stock[0])
  assert.ok(flat[1]<stock[1]);assert.equal(flat[3],1)
  assert.deepEqual(sample('broadside',true),sample(undefined,true))
  assert.deepEqual(sample('relay'),stock)
})

test('a six-pellet grouping trades knockback for a bounded pull, never through cover or from an outpost',()=>{
  function sample(id,ads){
    const {add,fire,events,wall}=arena(1,id)
    const a=add(0,-5),b=add(4,-5),c=add(-4,-5),d=add(0,-8,{post:1})
    const hard=add(3,-7,{steadfast:true}),far=add(5.1,-5)
    wall(-2,-5,.18,1)
    fire(a,{ads})
    assert.equal(c.x,-4);assert.equal(d.z,-8);assert.equal(hard.x,3);assert.equal(far.x,5.1)
    return [a.z,b.x,events('fork').length]
  }
  const [z,x,marks]=sample('vortex',true)
  assert.equal(z,-5);assert.ok(x>1&&x<=1.61);assert.equal(marks,1)
  assert.ok(sample(undefined,true)[0]<-6)
  assert.deepEqual(sample('vortex',false),sample(undefined,false))
})

test('rail weak opener redirects one unused penetration only, preserving aligned shots and rejecting walls and posts',()=>{
  for(const mode of ['visible','wall','post','line','body','range']){
    const {add,fire,events,wall}=arena(2,'prismshot')
    const first=add(0,-10),side=add(mode==='range'?7:3,-10,{post:mode==='post'?1:0})
    if(mode==='wall')wall(1.5,-10,.3,.88)
    if(mode==='line')add(0,-13)
    fire(first,{eye:mode!=='body'})
    assert.equal(events('fork').length,+(mode==='visible'),mode)
    assert.equal(side.hp<5000,mode==='visible',mode)
    assert.equal(events('hit').length,['line','visible'].includes(mode)?2:1,mode)
  }
})

test('rail backstop requires a wall behind a sole target and never substitutes ground or an intervening body',()=>{
  for(const mode of ['near','far','open','floor','line','post','hidden']){
    const {add,fire,events,wall}=arena(2,'backstop')
    const a=add(0,-8)
    if(mode==='floor')wall(0,-10.4,2,1.6,1.17)
    else if(mode!=='open')wall(0,mode==='far'?-14:mode==='hidden'?-4:-11,2,.1)
    if(mode==='line'||mode==='post')add(0,-9.5,{post:mode==='post'?1:0})
    fire(a)
    assert.equal(events('fork').length,+(mode==='near'),mode)
    assert.equal(events('hit').filter(h=>h.source==='arc').length,+(mode==='near'),mode)
  }
})

test('starter alternate triggers do not consume primary fork procs or leak another catalogue entry',()=>{
  for(const [g,choices] of Object.entries(coreForks))for(const {id} of choices){
    const {add,fire,events}=arena(Number(g),id)
    fire(add(0,-9),{alt:true})
    assert.equal(events('fork').length,0)
    assert.equal(events('shot').length,1)
  }
})

test('one secondary hit shares the shot ledger without re-triggering a legendary chain or a lucky roll',()=>{
  const {p,fire,add,events,rolls}=arena(0,'battery')
  Object.assign(p.gear[0],{level:3,rarity:3,affix:6})
  const a=add(0,-8)
  add(1.85,-8);add(-2.1,-8);add(-3.5,-8)
  fire(a);fire(a)
  const before=events('hit').length,damage=p.damage
  fire(a,{eye:true})
  const hits=events('hit').slice(before)
  assert.equal(rolls(),3)
  assert.equal(p.hits,3)
  assert.equal(events('fork').length,1)
  assert.equal(hits.filter(e=>e.mechanism===6&&e.source!=='gun').length,2)
  assert.equal(hits.filter(e=>e.mob===a.id).length,2)
  assert.equal(new Set(hits.map(e=>e.activation)).size,1)
  assert.equal(hits.reduce((d,e)=>d+e.d,0),p.damage-damage)
})

test('a rail shot piercing a homing core cannot also spend its unused hit on a rebound',()=>{
  const {r,fire,add,wall,events}=arena(2,'backstop')
  const a=add(0,-8)
  wall(0,-10,4,.25)
  r.projectiles.push({seek:true,x:0,y:1.4,z:-4,vx:0,vy:0,vz:0})
  fire(a)
  assert.equal(events('intercept').length,1)
  assert.equal(events('fork').length,0)
  assert.equal(events('hit').length,1)
})

test('the catalogue key follows a relocated weapon and a spoofed command cannot supply an upgrade',()=>{
  const {p,r,add,events}=arena(1,'broadside')
  const target=add(0,-6)
  p.gun=0
  ;[p.loadout[0],p.loadout[1]]=[p.loadout[1],p.loadout[0]]
  ;[p.gear[0],p.gear[1]]=[p.gear[1],p.gear[0]]
  const input={...IDLE,yaw:angle(p,target),pitch:0,fire:true,forks:{1:'vortex'},fork:'vortex'}
  r.control(p,input)
  assert.equal(events('fork')[0].branch,'broadside')
  delete p.forks[1]
  p.refire=0
  r.control(p,input)
  assert.equal(events('shot').length,2)
  assert.equal(events('fork').length,1)
})

test('vortex tests pellet count before damage falloff and stops at five contacts',()=>{
  // Seed 6, first ADS pattern on a 1.06-m guard. Six pellets land at
  // 19 m and five at 21 m. Neither shot can deal six full pellets' damage.
  for(const range of [19,21]){
    const {add,fire,events}=arena(1,'vortex')
    const anchor=add(0,-range),neighbor=add(3,-range)
    fire(anchor,{ads:true})
    assert.equal(events('fork').length,+(range===19))
    assert.equal(neighbor.x<3,range===19)
  }
})

test('an interrupted rifle cadence never spends the old charge after a secondary shot',()=>{
  const {p,add,fire,events}=arena(0,'battery')
  const a=add(0,-9)
  fire(a);fire(a);fire(a,{alt:true});fire(a,{eye:true,ticks:31})
  assert.equal(p.sh,0)
  assert.equal(events('fork').length,0)
})

test('an upper limit of 0.7 seconds includes the 42nd tick and excludes the 43rd',()=>{
  for(const ticks of [42,43]){
    const {add,fire,events}=arena(0,'relay')
    const first=add(-1.5,-7),next=add(1.5,-7)
    fire(first);fire(next,{ticks})
    assert.equal(events('fork').length,+(ticks===42))
  }
})
