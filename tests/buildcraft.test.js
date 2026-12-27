import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm,ailment,ability,shoot} from '../server/arsenal.js'
import {activeAwakening,build} from '../shared/buildcraft.js'
import {IDLE,EYE,cap,lifeMax,shieldMax,skillCD} from '../shared/rules.js'
import {weak} from '../shared/target.js'

class Arena extends Run{
  get map(){return {w:100,d:100,blocks:[],pads:[],bridge:{x:50,w:1,y:4,lo:50,hi:60},points:[{x:0,z:0}]}}
}
function room(...heroes){
  const r=new Arena('TESTER',heroes.length===1,413)
  for(const hero of heroes)r.join('行者',hero)
  r.start();r.queue=[];r.time=1
  for(const [i,p] of r.players.entries())Object.assign(p,{x:i*2,y:0,z:0,inv:0,yaw:0,pitch:0})
  return r
}
function foe(r,kind='hound',x=0,z=-6,attrs={}){
  return Object.assign(r.spawn(kind,false,{x,z}),{phase:'move',hp:1000,max:1000,sh:0,ar:0},attrs)
}
const hits=r=>r.events.filter(e=>e.type==='hit')
const hit=(r,p,e,amount,element)=>harm(r,p,e,amount,false,'arc',{element})

test('shield and armor spend raw force once, then pass overflow to flesh',()=>{
  const r=room(0),[p]=r.players,e=foe(r,'guard',0,-6,{sh:30,ar:20})
  harm(r,p,e,100,false,'arc')
  const h=hits(r).at(-1)
  assert.deepEqual([e.sh,e.ar,e.hp,p.damage,h.layer,h.broken,h.shield,h.armor,h.health],[0,0,950,100,'shield',true,30,20,50])
  e.sh=200;e.ar=200
  hit(r,p,e,100,'shock');assert.equal(e.sh,45);assert.equal(e.ar,200)
  e.sh=0;e.status=null
  hit(r,p,e,100,'frost');assert.equal(e.ar,48);assert.equal(e.hp,950)
})

test('hit direction is normalized from the retained launch origin without moving the target',()=>{
  const r=room(0),[p]=r.players,e=foe(r,'guard',2,-6),origin={x:-3,y:4,z:7}
  const before={x:e.x,y:e.y,z:e.z},hp=e.hp
  Object.assign(p,{x:70,y:18,z:30})
  harm(r,p,e,10,false,'arc',{origin})
  const h=hits(r).at(-1),length=Math.hypot(h.pos.x-origin.x,h.pos.y-origin.y,h.pos.z-origin.z)
  assert.ok(Math.abs(Math.hypot(h.direction.x,h.direction.y,h.direction.z)-1)<1e-12)
  for(const k of ['x','y','z'])assert.ok(Math.abs(h.direction[k]-(h.pos[k]-origin[k])/length)<1e-12)
  assert.deepEqual({x:e.x,y:e.y,z:e.z},before)
  assert.equal(e.hp,hp-10);assert.equal(p.damage,10)
})

test('all elemental pairs work both ways; cooldowns and old marks expire',()=>{
  for(const [a,b,name] of [['shock','ember','overload'],['frost','ember','flashover'],['shock','frost','shatter']])for(const [x,y] of [[a,b],[b,a]]){
    const r=room(0),[p]=r.players,e=foe(r,'guard',0,-6,{sh:400,ar:300})
    hit(r,p,e,10,x);assert.equal(e.status.element,x)
    hit(r,p,e,10,y);assert.equal(hits(r).at(-1).reaction,name)
    assert.equal(e.status,null)
    if(name==='shatter')assert.ok(e.brittleUntil>r.time)
    hit(r,p,e,10,x);hit(r,p,e,10,y);assert.equal(hits(r).at(-1).reaction,undefined)
    r.time+=5;ailment(r,e);assert.equal(e.status,null)
    hit(r,p,e,10,x);assert.equal(hits(r).at(-1).reaction,undefined)
  }
})

test('burn credits its owner and an ally can consume the mark for a reaction',()=>{
  const r=room(0,2),[p,q]=r.players,e=foe(r)
  p.mods[build.element]=2;q.mods[build.teamwork]=1
  hit(r,p,e,10,'ember');assert.ok(e.status.until>r.time+4)
  const hp=e.hp,damage=p.damage
  r.time+=.61;ailment(r,e)
  assert.equal(p.damage-damage,hp-e.hp);assert.equal(hits(r).at(-1).source,'burn')
  hit(r,q,e,10,'shock')
  const h=hits(r).at(-1)
  assert.equal(h.by,q.id);assert.equal(h.reaction,'overload');assert.equal(h.d,14);assert.equal(e.status,null)
})

test('recursive flashover and kill blast count a fallen actor exactly once',()=>{
  const r=room(0),[p]=r.players
  p.mods[1]=1
  const a=foe(r,'hound',0,-6,{hp:150,elite:true}),b=foe(r,'hound',1,-6,{hp:9})
  hit(r,p,a,2,'ember');hit(r,p,a,85,'frost')
  assert.equal(a.hp,0);assert.equal(b.hp,0)
  assert.equal(p.kills,2);assert.equal(r.fallen,2)
  assert.equal(hits(r).filter(e=>e.mob===a.id&&e.kill).length,1)
  assert.equal(r.drops.filter(d=>d.mob===a.id).length,1)
})

test('a shotgun hit rolls luck once without advancing the encounter stream',()=>{
  const r=room(0),[p]=r.players,e=foe(r,'guard',0,-5),w=weak(e)
  Object.assign(p,{gun:1,pitch:Math.atan2(w.y-EYE,5),yaw:0})
  let rolls=0
  r.hitRand=()=>{rolls++;return .2}
  const rand=r.rand;r.rand=()=>assert.fail('encounter RNG used for nonlethal shot')
  shoot(r,p,{n:1});assert.equal(rolls,1);assert.ok(hits(r).length);assert.equal(hits(r).at(-1).lucky,undefined)
  p.mods[build.lucky]=1
  shoot(r,p,{n:2});assert.equal(rolls,2);assert.equal(hits(r).at(-1).lucky,true)
  p.yaw=Math.PI;shoot(r,p,{n:3});assert.equal(rolls,2)
  r.rand=rand
})

test('two players landing weak hits in the same wind-up break the guardian together',()=>{
  const r=room(0,0),[p,q]=r.players,e=foe(r,'titan',0,-12,{hp:2000,max:2000,phase:'wind'})
  harm(r,p,e,20,true);assert.equal(e.phase,'wind')
  r.time+=.3;harm(r,q,e,20,true)
  assert.equal(e.phase,'stun');assert.equal(e.duration,1.61);assert.equal(q.breaks,1)
  assert.equal(hits(r).at(-1).teamBreak,true)
})

test('draft paths are exclusive by class, clamped relic caps apply before the zone ends',()=>{
  const r=room(0,1),[p,q]=r.players
  r.group=2;r.forge(false)
  const paths=p.options.filter(n=>[build.rail,build.relay].includes(n))
  const guards=q.options.filter(n=>[build.bulwark,build.challenge].includes(n))
  assert.equal(paths.length,1);assert.equal(guards.length,1)
  r.choose(p,build.challenge);assert.equal(p.choice,null)
  r.choose(p,paths[0]);r.choose(q,guards[0]);r.advance()
  assert.equal(p.mods[paths[0]],1);assert.equal(q.mods[guards[0]],1)
  r.forge(false)
  assert.ok(p.options.includes(paths[0]));assert.ok(q.options.includes(guards[0]))
  assert.ok(!p.options.includes(paths[0]===build.rail?build.relay:build.rail))
  p.options=[build.overdrive];q.options=[build.lightframe]
  r.choose(p,build.overdrive);r.choose(q,build.lightframe);r.advance()
  assert.equal(p.sh,shieldMax(p));assert.equal(q.hp,lifeMax(q))
  const late=r.join('行者',2)
  assert.equal(activeAwakening(late),undefined);assert.equal(late.mods[build.overdrive],1)
})

test('six available awakenings replace F with their own authoritative effects',()=>{
  for(const [path,hero] of [[build.rail,0],[build.relay,0],[build.bulwark,1],[build.challenge,1],[build.execute,2],[build.veil,2]]){
    const r=room(hero,0),[p,q]=r.players,e=foe(r,'guard',0,-6,{hp:path===build.execute?200:1000})
    const side=foe(r,'hound',-6,0)
    p.mods[path]=1;p.ammo=[1,1,1];q.ammo=[1,1,1];q.hp=50;q.sh=0;q.reload=1
    p.sh=0;p.dash=q.dash=2
    ability(r,p);ability(r,p)
    assert.equal(p.casts,1);assert.equal(p.skill,skillCD(p));assert.equal(r.events.filter(a=>a.type==='ability').length,1)
    if(path===build.rail){assert.ok(e.hp<1000);assert.equal(side.hp,1000);assert.equal(p.ammo[0],1)}
    if(path===build.relay){assert.equal(e.status.element,'shock');assert.equal(q.reload,0);assert.deepEqual(q.ammo,[0,1,2].map(i=>cap(q,i)))}
    if(path===build.bulwark){assert.equal(q.hp,76);assert.equal(q.sh,shieldMax(q));assert.equal(q.inv,.9);assert.equal(e.hp,1000)}
    if(path===build.challenge){assert.equal(e.taunt,p.id);assert.equal(e.tauntUntil,r.time+3);assert.equal(side.hp,1000);assert.ok(p.sh>0)}
    if(path===build.execute){assert.equal(e.hp,0);assert.equal(p.dash,0);assert.equal(p.hide,0)}
    if(path===build.veil){assert.equal(e.hp,1000);assert.equal(p.dash,0);assert.equal(q.dash,0);assert.ok(p.hide&&q.hide&&p.dz>0)}
  }
})

test('reload shockwave requires completion, not switching, an F refill or a spring',()=>{
  for(const cause of ['completion','background','swap','skill','spring','full']){
    const r=room(0),[p]=r.players,e=foe(r,'hound',0,-4)
    r.drops=[];p.mods[build.shockReload]=1;p.ammo[0]=3;p.reload=cause==='spring'?.4:.01
    if(cause==='spring')r.drops=[{...p,kind:'spring',life:30}]
    if(cause==='full')p.ammo[0]=cap(p)
    if(cause==='background'){
      p.reload=0;p.resonance={mode:'reload',slots:[0,1]}
      p.gear=p.loadout.map(gun=>({gun,level:0,rarity:2,affix:0}))
      p.backgroundReload=[.01,0,0];p.backgroundSpan=[1,0,0];p.gun=1
    }
    const control=cause==='swap'?{gun:1}:cause==='skill'?{skill:true}:{}
    r.control(p,{...IDLE,...control})
    const completed=cause==='completion'
    assert.equal(hits(r).filter(h=>h.source==='eject').length,completed?1:0,cause)
    if(completed)assert.equal(e.status.element,'shock')
  }
})
