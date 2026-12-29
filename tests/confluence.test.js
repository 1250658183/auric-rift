import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm} from '../server/arsenal.js'
import {acceptBoon} from '../server/confluence.js'
import {grantCoins,lootRevision} from '../server/loot.js'
import {boons,cap,DT,IDLE,lifeMax,shieldMax} from '../shared/rules.js'
import {build,buildTag,buildLink,constellations as sets,pieceCount,draftCost,skipCoins} from '../shared/buildcraft.js'
import {expeditionPrompt,expeditionRegions} from '../shared/expedition.js'

function arena(count=1){
  const r=new Run('SPLIT',count===1,82)
  for(let i=0;i<count;i++)r.join('test'+i,0)
  r.start()
  Object.defineProperty(r,'map',{configurable:true,value:{w:64,d:128,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],queue:[],drops:[],danger:[],projectiles:[],time:2,t:120})
  for(const p of r.players)Object.assign(p,{x:0,y:0,z:0,yaw:0,pitch:0,inv:0,sh:0,hp:60})
  const [p,q]=r.players
  const set=(...cards)=>{for(const i of cards)p.mods[i]=1}
  const foe=(x=0,z=-6,a={})=>Object.assign(r.spawn('guard',false,{x,z}),
    {phase:'move',hp:1000,max:1000,ar:0,sh:0,post:0,elite:false,...a})
  const hits=()=>r.events.filter(e=>e.type==='hit'&&e.source==='confluence')
  const scroll=(boon,x=0)=>{const d={kind:'relic',boon,life:30,x,y:0,z:0,id:r.uid()};r.drops.push(d);return d}
  const tick=(command={},seconds=DT)=>{
    for(let i=0;i<Math.round(seconds/DT);i++){r.time+=DT;r.control(p,i?IDLE:{...IDLE,...command})}
  }
  return {r,p,q,set,foe,hits,scroll,tick}
}

test('first real kill creates one preview per wave without silently healing or choosing a curse',()=>{
  const {r,p,q,foe,tick}=arena(2)
  for(let group=1;group<=2;group++){
    r.group=group;r.fallen=0
    for(let j=0;j<2;j++)harm(r,p,foe(j,-9,{elite:true,hp:1}),2000)
    const drops=r.drops.filter(d=>d.kind==='relic')
    assert.equal(drops.length,1)
    const [d]=drops,n=d.boon
    assert.equal(boons[n].kind,group===1?'boon':'relic')
    Object.assign(p,{x:d.x,y:d.y,z:d.z,hp:40,sh:0})
    // Isolate this drop from separate healing cores.
    r.drops=[d]
    const before=p.mods.slice()
    tick({interact:true})
    assert.deepEqual(p.mods,before);assert.equal(p.hp,40);assert.ok(d.life>0)
    assert.equal(r.claimRelic(p,d.id,n+1,true),false)
    if(group===2)for(const confirm of [false,1,undefined,'yes'])assert.equal(r.claimRelic(p,d.id,n,confirm),false)
    assert.ok(r.claimRelic(p,d.id,n,group===2))
    assert.equal(p.mods[n],1);assert.equal(r.drops.length,0)
    assert.equal(r.claimRelic(p,d.id,n,true),false)
    Object.assign(q,{x:d.x,z:d.z})
    assert.equal(r.claimRelic(q,d.id,n,true),false)
  }
})

test('ground books respect seat, expiry, vertical support, cover, rescue, cap and pause',()=>{
  for(const mode of ['distance','elevation','expiry','wall','offline','down','rescue','other','cap','waiting','paused']){
    const {r,p,q,scroll}=arena(2),d=scroll(build.hawkeye,1.5)
    let seat=p
    if(mode==='distance')p.z=5
    if(mode==='elevation')p.y=2
    if(mode==='expiry')d.life=0
    if(mode==='wall')r.map.blocks.push({x:.8,z:0,h:4,d:3,w:.1})
    if(mode==='offline')p.online=false
    if(mode==='down')p.hp=0
    if(mode==='rescue')q.hp=0
    if(mode==='other')seat={...p}
    if(mode==='cap')p.mods[d.boon]=1
    if(mode==='waiting')r.wait=true
    if(mode==='paused')r.paused=true
    const before=structuredClone(p)
    assert.equal(r.claimRelic(seat,d.id,d.boon,true),false,mode)
    assert.deepEqual(p,before);assert.ok(r.drops.includes(d))
  }
})

test('claimed and ready seats can trade books without restoring a donated draft on departure',()=>{
  const {r,p,q,scroll}=arena(2)
  r.forge(false)
  const n=p.options[0]
  r.choose(p,n)
  assert.ok(p.campReady&&p.mods[n]===1)
  const d=scroll(build.hawkeye)
  assert.ok(r.claimRelic(p,d.id,d.boon,true))
  assert.ok(r.shareRelic(p,n,1))
  const gift=r.drops.find(item=>item.donor===p.id)
  assert.ok(r.claimRelic(q,gift.id,n,false))
  assert.equal(r.shareRelic(q,n,1),false)
  r.choose(q,-2,1,undefined,true)
  r.step(new Map())
  assert.equal(r.phase,'play')
  assert.equal(p.mods[n],0)
  assert.equal(q.mods[n],1)
  assert.equal(p.mods[d.boon],1)
})

test('mid-camp ground choice repairs just the exhausted card and clamps magazine and shield immediately',()=>{
  const {r,p,scroll}=arena()
  r.forge(false)
  p.options=[2,build.rail,build.chamber]
  const rev=p.offerRev
  p.sh=shieldMax(p)
  for(const n of [build.chamber,build.overdrive]){
    const d=scroll(n)
    assert.ok(r.claimRelic(p,d.id,n,true))
  }
  assert.equal(p.offerRev,rev+1);assert.deepEqual(p.options.slice(0,2),[2,build.rail])
  assert.equal(p.options.length,3);assert.ok(!p.options.includes(build.chamber))
  assert.equal(p.sh,shieldMax(p));assert.deepEqual(p.ammo,[0,1,2].map(i=>cap(p,i)))
})

test('earned ranks transfer exactly once, without printing healing, copied cards or cursed gifts',()=>{
  const {r,p,q,scroll}=arena(2),d=scroll(11)
  assert.ok(r.claimRelic(p,d.id,11,false));assert.equal(p.hp,lifeMax(p))
  assert.deepEqual(r.snapshot().players[0].shareable,[11])
  const late=r.join('late',0)
  assert.equal(late.mods[11],1);assert.equal(r.shareRelic(late,11,1),false)
  assert.equal(r.shareRelic(p,11,2),false)
  assert.ok(r.shareRelic(p,11,1));assert.equal(r.shareRelic(p,11,1),false)
  assert.equal(p.hp,lifeMax(p));assert.equal(p.mods[11],0)
  const book=r.drops[0]
  assert.equal(book.donor,p.id);assert.equal(r.claimRelic(p,book.id,11,true),false)
  assert.ok(r.claimRelic(q,book.id,11,false))
  assert.equal(q.hp,60);assert.equal(q.mods[11],1)
  assert.equal(r.shareRelic(q,11,1),false)
  assert.ok(acceptBoon(q,build.blood));assert.equal(r.shareRelic(q,build.blood,1),false)
  assert.ok(acceptBoon(p,4));delete r.map;r.start();assert.deepEqual(r.snapshot().players[0].shareable,[])
})

test('only explicit paid refresh after both free draws spends coins, skip pays once and timeout never grants a curse',()=>{
  const {r,p,q}=arena(2)
  grantCoins(p,draftCost-1);r.forge(false)
  assert.ok(r.reroll(p));assert.ok(r.reroll(p))
  assert.equal(r.reroll(p,true),false)
  grantCoins(p,1)
  const rev=lootRevision(p)
  assert.equal(r.reroll(p),false);assert.equal(lootRevision(p),rev)
  assert.equal(r.reroll(p,true),true);assert.equal(p.coins,0);assert.equal(lootRevision(p),rev+1)
  r.choose(p,-2,2,undefined,true);r.choose(p,-2,2,undefined,true)
  assert.equal(p.coins,skipCoins);assert.equal(p.choice,-2)
  q.options=[build.chamber,build.lightframe,build.heavy]
  r.advance()
  for(const seat of [p,q])assert.equal(seat.mods.reduce((a,b)=>a+b,0),0)
})

test('each card has one set and duplicate ranks do not count toward 2/4',()=>{
  const {p}=arena(),all=Object.values(sets).flatMap(set=>set.pieces)
  assert.deepEqual(all.sort((a,b)=>a-b),boons.map((_,i)=>i))
  assert.ok(boons.every((_,i)=>buildTag(i)))
  p.mods[2]=3
  assert.equal(pieceCount(p,sets.mirage),1)
  assert.match(buildLink(p,3),/激活2件/);assert.match(buildLink(p,2),/1\/2/)
  assert.match(buildLink(p,0),/风隼契合/)
})

test('weakpoint and reaction builds fork through visible enemies with distinct hit caps, duration and non-recursion',()=>{
  for(const family of ['storm','prism'])for(const count of [1,2,4]){
    const {r,p,foe,hits,set}=arena()
    const storm=family==='storm'
    set(...sets[family].pieces.slice(0,count))
    const root=foe(),side=[foe(1),foe(2),foe(3),foe(4),foe(5)],covered=foe(-2),post=foe(.2,-6,{post:1})
    r.map.blocks.push({x:-1,z:-6,h:5,w:.1,d:2})
    const fire=()=>{
      if(storm)root.status={element:'ember',until:r.time+2,by:p.id}
      harm(r,p,root,25,!storm,'gun',{element:'shock'})
    }
    fire()
    const expected=count===1?0:count===2?2:storm?5:3
    assert.equal(hits().length,expected)
    if(expected)assert.deepEqual(hits().slice(0,2).map(e=>e.mob),side.slice(0,2).map(e=>e.id))
    if(count===4)assert.equal(hits().at(-1).mob,root.id)
    assert.equal(covered.hp,1000);assert.equal(post.hp,1000)
    fire();assert.equal(hits().length,expected)
    r.time+=1.3;fire();assert.equal(hits().length,expected*2)
  }
})

test('hearth transfers shield only within sight and four pieces ignite the area',()=>{
  for(const count of [2,4]){
    const {r,p,q,set,foe,hits}=arena(2)
    set(...sets.hearth.pieces.slice(0,count))
    const side=foe(2),root=foe(0,-6,{hp:1})
    harm(r,p,root,20)
    assert.equal(q.sh,12)
    assert.equal(hits().length,count===2?0:1)
    if(count===4)assert.equal(side.status.element,'ember')
    q.x=25;r.time++;harm(r,p,foe(0,-6,{hp:1}),20)
    assert.equal(q.sh,12)
  }
})

test('dash firing originates at the abandoned position, not the moving shooter, and cancels on down',()=>{
  for(const count of [1,2,4]){
    const {r,p,set,foe,tick,hits}=arena()
    set(...sets.mirage.pieces.slice(0,count));foe()
    tick({dash:true,r:1},1)
    assert.ok(p.x>1);assert.equal(hits().length,count===1?0:count===2?1:3)
    for(const e of r.events.filter(e=>e.type==='bolt'))assert.equal(e.from.x,0)
    const previous=hits().length
    p.dash=0;tick({dash:true});p.hp=0;tick({},1)
    assert.equal(hits().length,previous)
  }
})

test('single pacts change projectile, weak kill, empty reload, armor and burning interactions',()=>{
  const {r,p,set,foe,tick,hits}=arena()
  set(build.heavy,build.lightframe)
  r.projectiles=[1,2,3,4,5].map(id=>({id,x:id*.3,y:1,z:0}))
  tick({dash:true})
  assert.equal(r.projectiles.length,4)
  set(build.chamber)
  p.reload=DT;p.ammo[0]=0
  foe()
  tick({},.65)
  assert.equal(r.projectiles.length,1);assert.equal(hits().length,2)
  set(build.breaker,build.hawkeye,build.pyre)
  p.sh=0;p.dash=3
  harm(r,p,foe(1,-6,{sh:10,hp:1}),100,true)
  assert.equal(p.dash,0);assert.equal(p.sh,10)
  const before=hits().length
  harm(r,p,foe(0,-7,{hp:1}),14,false,'burn')
  assert.equal(hits().length,before+1);assert.equal(hits().at(-1).element,'ember')
})

test('paid reroll prefers unseen choices and cannot spend on a saturated pool',()=>{
  const {p,r}=arena()
  r.forge(false);p.rerolls=0;grantCoins(p,10)
  const old=p.options
  assert.ok(r.reroll(p,true))
  assert.ok(p.options.every(i=>!old.includes(i)))
  p.mods=boons.map(b=>b.max);p.mods[0]=0;r.offer(p)
  assert.deepEqual(p.options,[0])
  assert.equal(r.reroll(p,true),false);assert.equal(p.coins,5)
})

test('shield loss counterstrikes and shatter shards do not self-trigger, hit sleepers or cross cover',()=>{
  const {r,p,set,foe,hits}=arena()
  set(build.overdrive)
  p.healWait=4
  const close=foe(1,-2),covered=foe(-1,-2),sleep=foe(2,-2,{post:1})
  r.map.blocks.push({x:-.5,z:-1,w:.15,d:.28,h:5})
  harm(r,p,close,40)
  assert.equal(hits().length,1);assert.equal(hits()[0].element,'shock')
  assert.equal(covered.hp,1000);assert.equal(sleep.hp,1000)
  harm(r,p,close,20);assert.equal(hits().length,1)
  r.time+=2;harm(r,p,close,20);assert.equal(hits().length,2)
  p.healWait=0;r.time+=2;set(build.crystal)
  const target=foe(1,-5,{status:{by:p.id,element:'shock',until:r.time+1}})
  harm(r,p,target,30,false,'gun',{element:'frost'})
  assert.equal(hits().length,3)
  assert.equal(hits().at(-1).element,'frost');assert.equal(hits().at(-1).mob,close.id)
})

test('momentum shot only on a real dash, interrupted empty reload cannot create a sentry',()=>{
  const {p,set,foe,tick,hits}=arena()
  set(build.momentum);foe()
  tick({dash:true});tick({dash:true});tick({dash:true})
  assert.equal(hits().length,1)
  set(build.chamber)
  p.reload=1;p.ammo[0]=0
  tick({gun:2},1.2)
  assert.equal(hits().length,1)
})

test('zone transitions clear dropped books and pending echo fire',()=>{
  const {r,p,set,foe,tick,hits,scroll}=arena()
  set(3,6);foe();scroll(9)
  tick({dash:true})
  delete r.map;r.act=1;r.begin()
  assert.equal(r.drops.some(d=>d.kind==='relic'),false)
  foe(p.x,p.z-2);tick({},1)
  assert.equal(hits().length,0)
})

test('the exact safe expedition reward and capped substitute are disclosed before pressing E',()=>{
  const {p}=arena()
  for(const region of expeditionRegions){
    const {boon}=region.reward,id=region.markers.at(-1)
    if(boon===undefined)continue
    assert.equal(boons[boon].kind,'boon')
    assert.ok(expeditionPrompt(id,p).includes(boons[boon].name))
    assert.ok(expeditionPrompt(id,p).includes(boons[boon].info))
    p.mods[boon]=boons[boon].max
    assert.match(expeditionPrompt(id,p),/5 铸币/)
  }
})

test('challenge II rewards sustained shots into a clustered formation, never a lone or foreign target',()=>{
  const {r,p,q,foe,hits}=arena(2)
  p.hero=1;p.mods[build.challenge]=2
  const a=foe(),b=foe(2),c=foe(-2),beyond=foe(8)
  r.control(p,{...IDLE,skill:true})
  assert.equal(a.forgeLink.by,p.id)
  harm(r,q,a,1);assert.equal(hits().length,0)
  for(let i=0;i<11;i++)harm(r,p,a,1)
  assert.deepEqual(hits().map(h=>h.mob).sort(),[b.id,c.id].sort())
  r.time+=.6
  b.x=-12;c.x=12
  harm(r,p,a,1);assert.equal(hits().length,2)
  c.x=2
  harm(r,p,a,1);assert.equal(hits().length,3)
  assert.equal(hits().at(-1).mob,c.id)
  assert.ok(beyond.hp>0)
  r.time+=4
  harm(r,p,a,1);assert.equal(hits().length,3)
})
