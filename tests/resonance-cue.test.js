import test from 'node:test'
import assert from 'node:assert/strict'
import {pairCue} from '../src/resonance-cue.js'
import {Delivery} from '../src/delivery.js'
import {boons,cycle,SWAP} from '../shared/rules.js'
import {gearCap} from '../shared/loot.js'
import {initKit,smith} from '../server/loot.js'

const hit={type:'hit',by:1,resonated:true}
function scene(mode='reload',loadout=[0,1,2]){
  const p=initKit({id:1,online:true,hp:100,swap:0,reload:0,refire:0,mods:boons.map(()=>0)},loadout)
  p.gear.forEach(item=>item.rarity=2)
  p.coins=30
  assert.ok(smith({phase:'forge'},p,mode,0,1))
  const s={phase:'play',t:10,events:[],run:1,epoch:1},game={state:s}
  return {p,s,cue:(now=0)=>pairCue(game,p,now)?.text}
}

test('only an accepted personal bonus hit flashes, even when the projectile lands after switching guns',()=>{
  const {p,s,cue}=scene('element')
  s.events=[{type:'hit',by:1,reaction:'overload'},{...hit,by:2},{...hit,type:'shot'},{...hit,resonated:1}]
  assert.equal(cue(),undefined)
  p.gun=2;s.t++;s.events=[{...hit,gun:0}]
  assert.equal(cue(20),'共鸣 +16%')
  s.t++;s.events=[]
  assert.equal(cue(750),'共鸣 +16%')
  assert.equal(cue(830),undefined)
})

test('pellets, replayed snapshots and automatic fire never extend the pulse',()=>{
  const {s,cue}=scene('element')
  s.events=[hit,hit,hit]
  assert.equal(cue(),'共鸣 +16%')
  assert.equal(cue(1200),undefined)
  s.events=[{...hit}]
  assert.equal(cue(1300),undefined)
  for(let ms=0;ms<=1100;ms+=50){
    s.t++;s.events=[{...hit}]
    assert.equal(cue(1400+ms),ms<800?'共鸣 +16%':undefined)
  }
  s.t++;s.events=[hit]
  assert.equal(cue(2600),'共鸣 +16%')
})

test('combat boundaries clear both prompts and hits without replaying inactive input',()=>{
  for(const blocked of [{phase:'forge'},{paused:true},{wait:true},{phase:'won'}]){
    const {p,s,cue}=scene()
    p.ammo[0]=0
    Object.assign(s,blocked,{events:[hit]})
    assert.equal(cue(),undefined)
    Object.assign(s,{phase:'play',wait:false,paused:false})
    assert.equal(cue(200),'切枪补弹')
    s.t++;s.events=[hit]
    assert.equal(cue(300),'共鸣 +16%')
    p.hp=0
    assert.equal(cue(400),undefined)
  }
  for(const scope of ['run','epoch']){
    const {s,cue}=scene('element')
    s.events=[hit]
    assert.equal(cue(),'共鸣 +16%')
    s[scope]++;s.events=[]
    assert.equal(cue(50),undefined)
  }
})

test('linked slots only prompt when low, using the modified capacity and current private kit',()=>{
  const {p,cue}=scene()
  assert.equal(cue(),undefined)
  p.gear[0].affix=2
  assert.equal(gearCap(p),36)
  p.ammo[0]=13
  assert.equal(cue(),undefined)
  p.ammo[0]=12
  assert.equal(cue(),'切枪补弹')
  p.gun=2;p.ammo[2]=0
  assert.equal(cue(),undefined)
  p.gun=0;p.swap=.1
  assert.equal(cue(),undefined)
  p.swap=0;p.gear[1].rarity=1
  assert.equal(cue(),undefined)
  delete p.gear
  assert.equal(cue(),undefined)
})

test('actual swaps to the third gun show both linked reloads in completion order, then go quiet',()=>{
  const {p,cue}=scene('reload',[1,0,2])
  p.ammo[0]=0
  assert.ok(cycle(p,{gun:1})&SWAP)
  assert.match(cue(),/^熔脉装填 1\.9s$/)
  for(let i=0;i<15;i++)cycle(p,{})
  p.ammo[1]=1
  assert.ok(cycle(p,{gun:2})&SWAP)
  assert.ok(p.backgroundReload[0]>p.backgroundReload[1])
  assert.match(cue(),/^风隼装填 1\.2s$/)
  for(let i=0;i<80;i++)cycle(p,{})
  assert.equal(p.ammo[1],gearCap(p,1))
  assert.match(cue(),/^熔脉装填 0\.[1-9]s$/)
  for(let i=0;i<30;i++)cycle(p,{})
  assert.equal(p.ammo[0],gearCap(p,0))
  assert.equal(cue(),undefined)
})

test('early return uses the foreground reload UI and a full magazine cancels stale countdowns',()=>{
  const {p,cue}=scene()
  p.ammo[0]=0
  assert.ok(cycle(p,{gun:2})&SWAP)
  assert.match(cue(),/^风隼装填 /)
  for(let i=0;i<15;i++)cycle(p,{})
  assert.ok(cycle(p,{gun:0})&SWAP)
  for(let i=0;i<15;i++)cycle(p,{})
  assert.ok(p.reload>0)
  assert.equal(cue(),undefined)
  p.gun=1;p.ammo[0]=gearCap(p,0)
  assert.equal(cue(),undefined)
})

test('a delayed frame carries a recent personal boost once without replaying damage',()=>{
  for(const [id,age,show] of [[1,3,true],[1,12,true],[1,15,false],[2,3,false]]){
    const {p,s,cue}=scene('element')
    const received=[]
    const buffer=new Delivery(state=>received.push(state))
    buffer.push({...s,t:1},0,p.id)
    buffer.push({...s,t:4,events:[{...hit,by:id}]},500,p.id)
    for(let n=3;n<=age;n+=3)buffer.push({...s,t:4+n,events:[]},500+n/10,p.id)
    buffer.flush()
    assert.equal(received.length,2)
    Object.assign(s,received[1])
    assert.deepEqual(s.events,[])
    assert.equal(cue(),show?'共鸣 +16%':undefined)
    assert.equal(cue(1200),undefined)
  }
})
