import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ring} from '../server/hunt.js'
import {harm} from '../server/arsenal.js'
import {dropRelic} from '../server/confluence.js'
import {ground} from '../shared/maps.js'
import {boons} from '../shared/rules.js'
import {constellations as sets,pieceCount} from '../shared/buildcraft.js'

const books=r=>r.drops.filter(d=>d.kind==='relic'&&d.life>0)
const notices=r=>r.events.filter(e=>e.type==='pursuit')
const walk=(p,d)=>Object.assign(p,{x:d.x,y:d.y,z:d.z})
const claim=(r,p,d)=>r.claimRelic(p,d.id,d.boon,false)
function prepare(r,path=0){
  r.enemies=[];r.queue=[];r.visited=1;r.depart()
  const trail=r.map.trails[path],z=trail.bell.z+16
  for(const [i,p] of r.players.entries()){
    const x=trail.x+i*.45
    walk(p,{x,z,y:ground(r.map,x,z)})
  }
  assert.ok(ring(r,r.players[0],trail))
  return r.enemies.find(e=>e.id===r.hunt.leader)
}
function stage(count=2,path=0){
  const r=new Run('TRAIL',count===1,402)
  for(let i=0;i<count;i++)r.join('test'+i,i%3)
  r.start()
  const [p,q]=r.players
  return {r,p,q,e:prepare(r,path)}
}
const kill=({r,p,e})=>harm(r,p,e,1e8)
const capOrdinary=p=>boons.forEach((b,i)=>{if(b.kind==='boon')p.mods[i]=b.max})

test('both trails grant a real, reachable book in each region and collected ranks accumulate',()=>{
  for(const path of [0,1]){
    const a=stage(1,path),{r,p}=a
    for(let act=0;act<4;act++){
      if(act){r.act=act;r.begin();a.e=prepare(r,path)}
      assert.equal(books(r).length,0)
      const before=p.mods.slice()
      kill(a)
      const [d]=books(r)
      assert.equal(books(r).length,1)
      assert.equal(boons[d.boon].kind,'boon')
      assert.deepEqual(notices(r).at(-1),{type:'pursuit',label:'猎钟秘卷已掉落 · '+boons[d.boon].name})
      assert.deepEqual(p.mods,before)
      assert.equal(r.relicGroup,0)
      assert.equal(claim(r,p,d),false)
      walk(p,d)
      assert.ok(claim(r,p,d))
      assert.equal(p.mods.reduce((n,v)=>n+v,0),act+1)
    }
  }
})

test('identical hunts agree without touching combat, shop, wave or ordinary book random draws',()=>{
  const a=stage(),b=stage()
  const streams=['rand','hitRand','worldRand','directorRand','lootRand','marketRand','relicRand']
  const sample=r=>streams.map(field=>r[field]())
  const untouched=sample(stage().r)
  for(const t of [a,b]){
    t.e.hp=0
    dropRelic(t.r,t.p,t.e)
    assert.deepEqual(sample(t.r),untouched)
  }
  assert.deepEqual(books(a.r),books(b.r))
  assert.equal(books(a.r).length,1)
})

test('offline-only upgrades and invalid ground cannot pay out, even if the kill is replayed after reconnect',()=>{
  for(const reason of ['offline','unsupported']){
    const {r,p,q,e}=stage()
    const home=e.x
    if(reason==='offline'){
      capOrdinary(p)
      q.online=false
    }else e.x=r.map.w+10
    e.hp=0
    dropRelic(r,p,e)
    e.x=home;q.online=true
    dropRelic(r,q,e)
    assert.equal(books(r).length,0)
    assert.equal(notices(r).length,0)
  }
})

test('the hunt can coincide with or follow a wave book without changing its roll or consuming another',()=>{
  for(const early of [true,false]){
    const a=stage(),{r,p,e}=a,control=stage()
    r.wave(2);control.r.wave(2)
    const ordinary=t=>dropRelic(t.r,t.p,{...t.e,id:t.e.id+55,hp:0})
    ordinary(control)
    if(early)ordinary(a)
    kill(a)
    ordinary(a)
    const d=books(r).find(d=>boons[d.boon].kind==='relic')
    assert.equal(d.boon,books(control.r)[0].boon)
    assert.equal(r.relicRand(),control.r.relicRand())
    assert.equal(books(r).length,2)
    assert.equal(r.relicGroup,r.group)
    assert.equal(notices(r).length,1)
    assert.ok(books(r).some(d=>boons[d.boon].kind==='boon'))
    assert.ok(r.drops.some(d=>d.kind==='core'&&d.mob===e.id))
    walk(p,d)
    assert.equal(claim(r,p,d),false)
  }
})

test('use the online party’s missing second or fourth piece before an upgrade or an incomplete set',()=>{
  for(const pieces of [[4],[4,10,15]]){
    const a=stage(3),{r,p,q}=a,absent=r.players[2]
    absent.online=false;absent.mods[5]=1
    p.mods[0]=2;p.mods[9]=1
    for(const i of pieces)q.mods[i]=1
    kill(a)
    const [d]=books(r)
    assert.ok(sets.prism.pieces.includes(d.boon))
    assert.equal(q.mods[d.boon],0)
    walk(q,d)
    assert.ok(claim(r,q,d))
    assert.equal(pieceCount(q,sets.prism),pieces.length+1)
  }
})

test('a capped killer does not block a teammate, and exhausted parties get no phantom reward',()=>{
  for(const eligible of [true,false]){
    const a=stage(),{r,p,q}=a
    capOrdinary(p);capOrdinary(q)
    if(eligible)q.mods[7]--
    kill(a)
    assert.equal(notices(r).length,Number(eligible))
    assert.equal(books(r).length,Number(eligible))
    if(!eligible)continue
    const [d]=books(r)
    assert.equal(d.boon,7)
    walk(p,d);walk(q,d)
    assert.equal(claim(r,p,d),false)
    assert.ok(claim(r,q,d))
    assert.equal(q.mods[7],boons[7].max)
  }
})

test('rescue, reconnect and contested pickup preserve one claim and a single transfer',()=>{
  const a=stage(),{r,p,q,e}=a
  dropRelic(r,p,e)
  assert.equal(books(r).length,0)
  kill(a)
  const [d]=books(r)
  walk(p,d);walk(q,d)
  const hp=q.hp
  q.hp=0
  assert.equal(claim(r,p,d),false)
  q.hp=hp
  p.online=false
  assert.equal(claim(r,p,d),false)
  p.online=true
  assert.ok(claim(r,q,d))
  assert.equal(claim(r,p,d),false)
  dropRelic(r,p,{...e})
  assert.equal(notices(r).length,1)
  assert.equal(books(r).length,0)
  assert.ok(r.shareRelic(q,d.boon,1))
  const [gift]=books(r)
  assert.equal(claim(r,q,gift),false)
  assert.ok(claim(r,p,gift))
  assert.equal(r.shareRelic(p,gift.boon,1),false)
  assert.equal(p.mods[d.boon]+q.mods[d.boon],1)
})

test('collecting a hunt book at camp repairs only the exhausted offer and retains manual departure',()=>{
  const a=stage(),{r,p,q}=a
  kill(a)
  const [d]=books(r)
  r.forge(false)
  const rest=[0,1,2].filter(i=>i!==d.boon).slice(0,2)
  p.options=[d.boon,...rest];p.mods[d.boon]=boons[d.boon].max-1
  const rev=p.offerRev,other=q.options.slice()
  walk(p,d)
  assert.ok(claim(r,p,d))
  assert.equal(p.offerRev,rev+1)
  assert.deepEqual(p.options.slice(1),rest)
  assert.ok(!p.options.includes(d.boon))
  assert.deepEqual(q.options,other)
  assert.equal(p.choice,null)
  assert.equal(p.campReady,false)
})

test('the extra slot cannot crowd out the eighth normal book or replace an existing one',()=>{
  for(const n of [7,8]){
    const a=stage(),{r,p,e}=a
    for(let i=0;i<n;i++)r.drops.push({kind:'relic',id:r.uid(),boon:9,life:40})
    const initial=books(r)
    kill(a)
    assert.equal(books(r).length,n+1)
    r.wave(2)
    dropRelic(r,p,{...e,id:e.id+42})
    assert.equal(books(r).length,9)
    assert.ok(initial.every(d=>r.drops.includes(d)))
    assert.equal(r.relicGroup,n===7?r.group:0)
  }
})
