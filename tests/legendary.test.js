import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DT,EYE,FIRE,cycle,point} from '../shared/rules.js'
import {guns,equippedGun} from '../shared/weapons.js'
import {gearDamage,gearMechanism,lootTuning} from '../shared/loot.js'
import {target,weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {fireWeapon,harm} from '../server/arsenal.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {Run} from '../server/run.js'

const stone=(x,z,w=2,d=.02,h=4)=>({x,z,w,d,h})
const center=e=>point(e,torsoHeight(e))
const round=n=>Math.round(n)
function aimAt(p,{x,y,z}){
  p.yaw=Math.atan2(x-p.x,p.z-z)
  p.pitch=Math.atan2(y-p.y-EYE,Math.hypot(x-p.x,z-p.z))
}
function arena(id,affix=0,map={}){
  const others=id<3?[0,1,2]:[0,2,1]
  const r=new Run('LEGEND',false,310),p=r.join('shooter',0,[id,...others.filter(g=>g!==id).slice(0,2)])
  r.start();weaponBench(r)
  Object.defineProperty(r,'map',{value:{w:64,d:160,heart:10,blocks:[],pads:[],...map}})
  Object.assign(r,{enemies:[],events:[],queue:[],drops:[],danger:[],projectiles:[],weaponEffects:[],group:2,time:1,t:60})
  Object.assign(p,{x:0,y:0,z:0,yaw:0,pitch:0,rank:0,mods:Array(p.mods.length).fill(0),runes:0,prime:false,
    gun:0,kit:0,swap:0,reload:0,refire:0,ult:0,weaponHeld:true,damage:0,hits:0,kills:0,crits:0})
  p.gear=p.loadout.map(gun=>({gun,level:0,rarity:3,affix:0}))
  p.gear[0].affix=affix
  const rewards=[],rolls={hit:0,drop:0}
  r.hitRand=()=>{rolls.hit++;return 1}
  r.rand=()=>{rolls.drop++;return 1}
  const reward=r.rewardKill.bind(r)
  r.rewardKill=(q,e)=>{rewards.push({by:q.id,id:e.id,ammo:q.ammo[q.gun],shots:q.shots});reward(q,e)}
  r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,sh:0,ar:0,...props})
  function fire(alt=false,q=p){
    q.refire=0
    const g=equippedGun(q),charged=!alt&&g.primary==='charge'
    if(charged){q.charging=true;q.weaponCharge=1}
    return cycle(q,alt?{alt:true}:charged?{release:true}:{fire:true},DT,
      (gun,isAlt,commit)=>fireWeapon(r,q,{at:r.t,n:q.shots+1},gun,isAlt,commit))
  }
  function at(time){r.time=time;r.t=round(time/DT)}
  function step(n=1){while(n--){r.t++;r.time+=DT;stepWeaponActions(r)}}
  const events=type=>r.events.filter(e=>e.type===type)
  const hits=()=>events('hit')
  const extras=()=>hits().filter(h=>h.source!=='gun'&&(h.mechanism===6||h.mechanism===7))
  const clean=e=>{e.status=null;e.tag=null;e.reactionAt=0;e.brittleUntil=0}
  function pair(a=0,b=1,q=p){
    q.gear=q.loadout.map(gun=>({gun,level:0,rarity:3,affix:0}))
    q.resonance={mode:'element',slots:[a,b]}
  }
  function ally(){
    const q=r.join('ally',0,p.loadout)
    weaponBench(r,[q])
    Object.assign(q,{x:0,y:0,z:0,yaw:0,pitch:0,rank:0,mods:Array(p.mods.length).fill(0),runes:0,prime:false,
      gun:0,kit:0,swap:0,reload:0,refire:0,ult:0,weaponHeld:true})
    q.gear=q.loadout.map(gun=>({gun,level:0,rarity:3,affix:0}))
    return q
  }
  return {r,p,mob,fire,step,at,events,hits,extras,rewards,rolls,clean,pair,ally}
}
function expectedCharge(hits){
  let ult=0
  for(const h of hits)if(h.source==='gun'){
    const gain=round((Math.min(420,h.d)*(h.crit?1.2:1)/2400+(h.stun?.095:0))*10000)/10000
    ult=Math.min(1,round((ult+gain)*10000)/10000)
  }
  return ult
}

test('chain adds two visible unvisited targets at 20% and 10%, without changing same-quality direct damage',()=>{
  const samples=[]
  for(const affix of [0,6]){
    const a=arena(0,affix,{blocks:[stone(0,-12,1,.2)]}),{p,mob,fire,hits,extras,events,rolls}=a
    const root=mob(0,-10),first=mob(2,-10),last=mob(4,-10)
    const idle=mob(.5,-10,{post:1}),covered=mob(0,-14),far=mob(7,-10),high=mob(0,-10,{y:7})
    aimAt(p,weak(root));const raw=gearDamage(p)
    assert.equal(fire()&FIRE,FIRE)
    samples.push(hits().find(h=>h.mob===root.id).d)
    assert.deepEqual(extras().map(h=>[h.mob,h.d,h.crit]),affix?[[first.id,round(raw*.2*.97),false],[last.id,round(raw*.1*.97),false]]:[])
    for(const e of [idle,covered,far,high])assert.equal(e.hp,5000)
    assert.equal(rolls.hit,1)
    const procs=events('bolt').filter(b=>b.mechanism===6)
    assert.equal(procs.length,affix?2:0)
    if(affix){
      assert.equal(new Set(procs.map(b=>b.activation)).size,1)
      assert.ok(procs.every(b=>b.target===root.id&&b.weapon===0&&b.serial===1&&b.mode==='chain'))
      assert.equal(p.ult,expectedCharge(hits()))
    }
  }
  assert.equal(samples[0],samples[1])
})

test('chain never walks back to its origin or outside six metres to find a second target',()=>{
  const {p,mob,fire,extras}=arena(0,6)
  const root=mob(0,-10),first=mob(5,-10),outside=mob(7,-10)
  aimAt(p,center(root));fire()
  assert.deepEqual(extras().map(h=>h.mob),[first.id])
  assert.equal(outside.hp,5000)
})

test('scatter shares one split budget using all possible pellets, not crit damage or per-target pellet shares',()=>{
  const direct=[]
  for(const affix of [0,7]){
    const {p,mob,fire,hits,extras,events}=arena(1,affix)
    const root=mob(0,-3),first=mob(1.5,-3),second=mob(2.5,-3),third=mob(2.9,-3)
    aimAt(p,weak(root));const raw=gearDamage(p)*guns[1].pellets
    fire();direct.push(hits().find(h=>h.mob===root.id).d)
    assert.deepEqual(extras().map(h=>[h.mob,h.d]),affix?[[first.id,round(raw*.2*1.16)],[second.id,round(raw*.1*1.16)]]:[])
    assert.equal(third.hp,5000)
    assert.equal(events('blast').filter(e=>e.mechanism===7).length,affix?1:0)
    assert.equal(new Set(hits().map(h=>h.activation)).size,1)
  }
  assert.equal(direct[0],direct[1])
})

test('scatter reserves every direct pellet target before split and the slug uses alt mult without inheriting pellets',()=>{
  const {p,mob,fire,hits,extras}=arena(1,7)
  const left=mob(-.3,-8),right=mob(.3,-8),extra=mob(2,-8),extra2=mob(2.6,-8)
  fire()
  const direct=new Set(hits().filter(h=>h.source==='gun').map(h=>h.mob))
  assert.ok(direct.has(left.id)&&direct.has(right.id))
  assert.deepEqual(extras().map(h=>h.mob),[extra.id,extra2.id])
  assert.ok(extras().every(h=>!direct.has(h.mob)))
  const b=arena(1,7),root=b.mob(0,-12),one=b.mob(1,-12),two=b.mob(2,-12)
  aimAt(b.p,weak(root));const raw=gearDamage(b.p)*guns[1].alt.mult
  b.fire(true)
  assert.deepEqual(b.extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
})

test('split splash is three-dimensional and cannot cross cover or activate an untouched sentry',()=>{
  const {p,mob,fire,extras}=arena(1,7,{blocks:[stone(1,-3,.02,2)]})
  const root=mob(0,-3),visible=mob(-2,-3),hidden=mob(2,-3),high=mob(0,-3,{y:4}),idle=mob(-1,-3,{post:1})
  aimAt(p,center(root));fire()
  assert.deepEqual(extras().map(h=>h.mob),[visible.id])
  for(const e of [hidden,high,idle])assert.equal(e.hp,5000)
})

test('one delayed AOE activation excludes all direct splash targets and does not multiply its split budget',()=>{
  const {p,mob,fire,step,hits,extras,events}=arena(5,7)
  const root=mob(2,-20),direct2=mob(2,-19),direct3=mob(2,-21),one=mob(4,-20),two=mob(4.7,-20)
  p.pitch=.3;const raw=gearDamage(p)
  fire();assert.equal(hits().length,0);step(51)
  assert.deepEqual(new Set(hits().filter(h=>h.source==='gun').map(h=>h.mob)),new Set([root.id,direct2.id,direct3.id]))
  assert.deepEqual(extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
  assert.equal(events('blast').filter(e=>e.mechanism===7).length,1)
  assert.equal(new Set(hits().map(h=>h.activation)).size,1)
  assert.equal(p.ult,expectedCharge(hits()))
})

test('three patch pulses share one capped split proc and keep launch gear after release and swap',()=>{
  const {r,p,mob,fire,step,hits,extras,events}=arena(5,7,{bridge:{x:0,w:4,lo:-20,hi:-5,y:3}})
  p.y=3;p.z=-6;aimAt(p,{x:0,y:3,z:-8})
  const root=mob(1.5,-8,{y:3}),one=mob(3.2,-8,{y:3}),two=mob(4.2,-8,{y:3})
  const raw=gearDamage(p)*guns[5].alt.mult*guns[5].alt.pulses
  assert.equal(fire(true)&FIRE,FIRE)
  p.weaponHeld=false;p.gun=1;p.kit=4;p.gear[0]={gun:5,level:5,rarity:3,affix:10}
  step(63)
  assert.equal(hits().filter(h=>h.source==='gun'&&h.mob===root.id).length,3)
  assert.deepEqual(extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
  assert.equal(events('blast').filter(e=>e.mechanism===7).length,1)
  assert.ok(hits().every(h=>h.weapon===5&&h.gun===0&&h.kit===0))
  assert.equal(r.weaponEffects.length,0)
})

test('manual mine detonation keeps the launched mine gear and proc ID instead of borrowing newly equipped gear',()=>{
  const {r,p,mob,fire,step,hits,extras,events}=arena(10,7)
  p.gear[0].level=1;p.pitch=-.3
  const raw=gearDamage(p)*guns[10].alt.mult
  fire();step(35)
  const mine=r.weaponEffects[0]
  assert.ok(mine.armAt<r.time)
  const root=mob(3.7,mine.pos.z),one=mob(5.5,mine.pos.z),two=mob(6.4,mine.pos.z)
  p.gear[0]={gun:10,level:5,rarity:3,affix:10};p.kit=7
  aimAt(p,mine.pos);assert.equal(fire(true)&FIRE,FIRE)
  assert.deepEqual(hits().filter(h=>h.source==='gun').map(h=>[h.mob,h.d]),[[root.id,round(raw*1.16)]])
  assert.deepEqual(extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
  assert.ok(hits().every(h=>h.weapon===10&&h.gun===0&&h.kit===0&&h.activation.endsWith(':1')))
  assert.equal(events('shot').length,2);assert.equal(r.weaponEffects.length,0)
  assert.equal(events('blast').find(e=>!e.mechanism).serial,2)
})

test('a missed burst opener still owns one proc budget shared by its subsequent rounds',()=>{
  const {p,mob,fire,step,hits,extras,events}=arena(8,6)
  const root=mob(0,-10),one=mob(2,-10),two=mob(4,-10)
  p.yaw=1;const raw=gearDamage(p)*guns[8].primaryParams.rounds
  fire();assert.equal(hits().length,0)
  aimAt(p,center(root));step(6)
  assert.equal(hits().filter(h=>h.source==='gun').length,2)
  assert.deepEqual(extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
  assert.equal(events('shot').length,1)
  assert.equal(new Set(hits().map(h=>h.activation)).size,1)
})

test('weapon chain hops, rune arcs, flashover, and kill blasts never start a new legendary proc',()=>{
  const a=arena(4,6),root=a.mob(0,-10),hop=a.mob(7,-10),last=a.mob(12,-10)
  aimAt(a.p,center(root));a.fire()
  assert.equal(a.extras().length,0)
  assert.ok(a.hits().some(h=>h.mob===hop.id)&&a.hits().some(h=>h.mob===last.id))
  const b=arena(0,6),origin=b.mob(0,-10),rune=b.mob(8,-10),other=b.mob(11,-10)
  b.p.runes=1;b.p.bursts=3;aimAt(b.p,center(origin));b.fire()
  assert.ok(b.hits().some(h=>h.source==='arc'&&h.mob===rune.id))
  assert.equal(b.events('bolt').filter(h=>h.mechanism===6).length,0)
  const c=arena(1,7),dead=c.mob(0,-3,{hp:1}),neighbor=c.mob(2,-3)
  c.p.mods[1]=1;dead.status={element:'frost',by:c.p.id,until:5}
  aimAt(c.p,center(dead));c.fire()
  assert.equal(c.events('blast').filter(e=>e.mechanism===7).length,1)
  assert.ok(c.hits().some(h=>h.source==='flashover'))
  assert.ok(c.hits().some(h=>h.source==='blast'&&!h.mechanism))
  assert.ok(neighbor.hp<5000&&other.hp<5000)
})

test('a launched split payload retains gear, quality, element, slot, kit, and its first impact through a swap',()=>{
  const {r,p,mob,fire,step,hits,extras}=arena(5,7)
  p.gear[0].level=2
  const root=mob(2,-20),one=mob(4,-20),two=mob(4.7,-20),raw=gearDamage(p)
  p.pitch=.3;fire()
  p.gear[0]={gun:5,level:5,rarity:3,affix:10};p.gun=1;p.kit=8;p.resonance=null
  step(51)
  assert.equal(hits().find(h=>h.mob===root.id&&h.source==='gun').d,round(raw*1.16))
  assert.deepEqual(extras().map(h=>[h.mob,h.d]),[[one.id,round(raw*.2*1.16)],[two.id,round(raw*.1*1.16)]])
  assert.ok(hits().every(h=>h.weapon===5&&h.gun===0&&h.kit===0&&h.element==='ember'&&h.target===root.id))
  assert.equal(r.weaponEffects.length,0)
})

test('launching without a legendary cannot gain it from equipment changed before impact',()=>{
  const {p,mob,fire,step,extras}=arena(5)
  mob(2,-20);const extra=mob(4,-20)
  p.pitch=.3;fire();p.gear[0].affix=7;step(51)
  assert.equal(extras().length,0);assert.equal(extra.hp,5000)
})

test('shield piercing conserves defended damage and diverts at most 20% of shield-bound points into flesh',()=>{
  for(const props of [{sh:1000,ar:400},{sh:30,ar:400},{sh:30,ar:5},{sh:0,ar:400},{sh:1000,ar:400,role:'bulwark'}]){
    const samples=[]
    for(const affix of [0,9]){
      const a=arena(2,affix),e=a.mob(0,-10,{yaw:Math.PI,...props})
      aimAt(a.p,center(e));a.fire();samples.push(a.hits()[0])
    }
    const [base,pierce]=samples,bound=base.shield||0,diverted=Math.floor(bound*.2)
    assert.equal(pierce.d,base.d)
    assert.equal(pierce.shield||0,bound-diverted)
    assert.equal(pierce.armor||0,base.armor||0)
    assert.equal(pierce.health,base.health+diverted)
    assert.equal(pierce.d,(pierce.shield||0)+(pierce.armor||0)+pierce.health)
    assert.ok(diverted<=bound*.2)
  }
})

test('shield diversion cannot duplicate damage on a dying target or bypass cover',()=>{
  const {p,mob,fire,hits,rewards}=arena(2,9),e=mob(0,-10,{hp:1,sh:1000,ar:1000})
  aimAt(p,center(e));fire()
  const h=hits()[0]
  assert.equal(h.health,1);assert.equal(h.kill,true)
  assert.equal(h.d,h.shield+1);assert.equal(rewards.length,1)
  assert.equal(p.ult,expectedCharge(hits()))
  const b=arena(2,9,{blocks:[stone(0,-5)]}),behind=b.mob(0,-10,{sh:1000})
  aimAt(b.p,center(behind));b.fire()
  assert.equal(b.hits().length,0);assert.equal(behind.sh,1000);assert.equal(behind.hp,5000)
})

test('abilities and existing gun derivatives do not gain shield piercing',()=>{
  for(const [source,derivative] of [['arc',false],['blast',false],['pulse',false],['gun',true]]){
    const {r,p,mob,hits}=arena(2,9),e=mob(0,-10,{sh:1000,ar:400})
    harm(r,p,e,100,false,source,{weapon:2,element:'frost',mechanism:9,derivative})
    assert.equal(hits()[0].health,0);assert.equal(e.hp,5000)
  }
})

test('a delayed direct shield-piercing hit captures the launch mechanism even after slot and kit changes',()=>{
  const {p,mob,fire,step,hits}=arena(0,9),e=mob(0,-4,{sh:1000,ar:400})
  const raw=gearDamage(p)*guns[0].alt.mult
  aimAt(p,center(e));fire(true)
  p.gear[0].affix=10;p.gun=1;p.kit=4
  step(20)
  const bound=round(raw*1.55),diverted=Math.floor(bound*.2)
  assert.deepEqual(hits().map(h=>[h.shield,h.health,h.weapon,h.gun,h.kit]),[[bound-diverted,diverted,0,0,0]])
})

test('return legend changes only the return leg from 0.8 to 1 and recall creates no new disc or ammo refund',()=>{
  const samples=[]
  for(const affix of [0,8]){
    const {r,p,mob,fire,step,hits,events}=arena(9,affix),e=mob(0,-3),ammo=p.ammo[0],raw=gearDamage(p)
    fire();const id=r.weaponEffects[0].id
    assert.equal(fire(),0);step(9)
    assert.equal(fire(true)&FIRE,FIRE);assert.equal(fire(true),0)
    assert.deepEqual(r.weaponEffects.map(f=>f.id),[id])
    step(25)
    samples.push(hits().map(h=>h.d))
    assert.deepEqual(hits().map(h=>[h.mob,h.d]),[[e.id,round(raw*.96)],[e.id,round(raw*(affix?1:.8)*.96)]])
    assert.equal(p.ammo[0],ammo-2);assert.equal(p.shots,2);assert.equal(events('shot').length,2)
    assert.equal(new Set(hits().map(h=>h.activation)).size,1);assert.equal(r.weaponEffects.length,0)
  }
  assert.equal(samples[0][0],samples[1][0]);assert.ok(samples[1][1]>samples[0][1])
})

test('return legend retains one hit per leg and its launch multiplier despite equipment changes',()=>{
  const {r,p,mob,fire,step,hits}=arena(9,8)
  const first=mob(0,-2),second=mob(0,-4),third=mob(0,-6),raw=gearDamage(p)
  fire();p.gear[0].affix=10;step(32)
  assert.deepEqual(hits().map(h=>h.mob),[first.id])
  p.gun=1;p.kit=9;step(40)
  assert.equal(hits().length,2)
  assert.ok(hits().every(h=>h.d===round(raw*.96)&&h.weapon===9&&h.gun===0&&h.kit===0))
  assert.ok([first.id,second.id,third.id].includes(hits()[1].mob))
  assert.equal(r.weaponEffects.length,0)
})

test('return legend never extends the 1.6 second launch TTL and still stops on return cover',()=>{
  const a=arena(9,8)
  a.fire();a.step(9);a.fire(true);a.p.z=120;a.step(86)
  assert.equal(a.r.weaponEffects.length,1);a.step();assert.equal(a.r.weaponEffects.length,0)
  const b=arena(9,8,{blocks:[stone(0,-5)]})
  const e=b.mob(0,-6)
  b.fire();b.step(9);b.p.z=-7;b.step()
  assert.equal(b.r.weaponEffects.length,0);assert.equal(e.hp,5000);assert.equal(b.hits().length,0)
})

test('tether legend ramps four real held pulses by 1, 1.08, 1.16, 1.24, not independent timers',()=>{
  const samples=[]
  for(const affix of [0,11]){
    const {r,p,mob,fire,step,hits,events,rolls}=arena(11,affix),e=mob(0,-10),raw=gearDamage(p)
    aimAt(p,weak(e));fire();p.yaw=2;step(27)
    samples.push(hits().map(h=>h.d))
    assert.deepEqual(hits().map(h=>[h.mob,h.d,h.crit]),[0,1,2,3].map(i=>[e.id,round(raw*(affix?1+.08*i:1)*.97*(i?1.09:1)),false]))
    assert.equal(events('shot').length,1);assert.equal(events('bolt').length,3)
    assert.equal(new Set(hits().map(h=>h.activation)).size,1);assert.equal(rolls.hit,1)
    assert.equal(p.ult,expectedCharge(hits()));assert.equal(r.weaponEffects.length,0)
    step(50);assert.equal(hits().length,4)
  }
  assert.equal(samples[0][0],samples[1][0])
  for(let i=1;i<4;i++)assert.ok(samples[1][i]>samples[0][i])
})

test('tether ramp resets on release, cover, range, target death/removal, reload, swap, kit, model, and player death',()=>{
  for(const reason of ['release','cover','range','target death','target removal','reload','swap','swap timer','kit','model','death']){
    const {r,p,mob,fire,step,hits,clean}=arena(11,11),e=mob(0,-10),other=mob(3,-10)
    aimAt(p,center(e));fire();step(9)
    const saved={...p},enemyHP=e.hp
    switch(reason){
      case 'release':p.weaponHeld=false;break
      case 'cover':r.map.blocks=[stone(0,-5)];break
      case 'range':e.z=-40;break
      case 'target death':e.hp=0;break
      case 'target removal':r.enemies=r.enemies.filter(f=>f!==e);break
      case 'reload':p.reload=1;break
      case 'swap':p.gun=1;break
      case 'swap timer':p.swap=.2;break
      case 'kit':p.kit=1;break
      case 'model':p.loadout=p.loadout.map((g,i)=>i?g:3);break
      case 'death':p.hp=0;break
    }
    step();Object.assign(p,saved);r.map.blocks=[];e.z=-10;e.hp=enemyHP
    if(!r.enemies.includes(e))r.enemies.push(e)
    step(40);assert.equal(hits().length,2,reason);assert.equal(r.weaponEffects.length,0,reason)
    clean(other);aimAt(p,center(other));fire()
    assert.equal(hits().at(-1).mob,other.id,reason)
    assert.equal(hits().at(-1).d,round(gearDamage(p)*.97),reason)
  }
})

test('alternate tether ring never ramps, even with affix eleven',()=>{
  const samples=[]
  for(const affix of [0,11]){
    const {p,mob,fire,hits,step}=arena(11,affix)
    mob(0,-1);mob(1,-2);mob(-1,-3)
    const raw=gearDamage(p)*guns[11].alt.mult
    fire(true);samples.push(hits().map(h=>h.d));step(40)
    assert.deepEqual(hits().map(h=>h.d),[round(raw*.97),round(raw*.97),round(raw*.97)])
    assert.equal(hits().length,3)
  }
  assert.deepEqual(samples[0],samples[1])
})

test('element pair borrows a mate mark on a direct hit, fuses through the real reaction seam, and retains the 16% bonus',()=>{
  const {p,mob,fire,hits,pair}=arena(0),e=mob(0,-10)
  pair();aimAt(p,center(e));const raw=gearDamage(p)
  fire()
  assert.deepEqual(hits().map(h=>[h.element,h.reaction,h.d]),[['shock','overload',round(raw*(1+lootTuning.elementDamage)*1.22*.97)]])
  assert.equal(e.status,null);assert.equal(e.resonanceCD.length,1)
})

test('existing weapon chain derivatives cannot borrow mate marks or consume a second resonance cooldown',()=>{
  const {p,mob,fire,hits,pair}=arena(4),root=mob(0,-10),hop=mob(5,-10),last=mob(10,-10)
  // Slot two is frost, so the real opener shatters; its two stock hops do not.
  pair(0,2);aimAt(p,center(root));fire()
  assert.deepEqual(hits().map(h=>[h.mob,h.reaction]),[[root.id,'shatter'],[hop.id,undefined],[last.id,undefined]])
  assert.equal(root.resonanceCD.length,1);assert.equal(hop.resonanceCD,undefined);assert.equal(last.resonanceCD,undefined)
})

test('reversing the active pair slot order does not reset its cooldown',()=>{
  const {p,mob,fire,pair,at,hits}=arena(0),e=mob(0,-10)
  pair();aimAt(p,center(e));fire()
  p.resonance.slots.reverse();at(1.9);fire()
  assert.equal(e.resonanceCD.length,1);assert.equal(hits().at(-1).reaction,undefined)
})

test('quality revisions and moving the same weapon pair to other slots cannot reset the element cooldown',()=>{
  const {p,mob,fire,pair,at,hits}=arena(0),e=mob(0,-10)
  pair();aimAt(p,center(e));fire()
  at(1.9);p.kit++;p.gear[0].level++;p.gear[1].level++
  const loadout=p.loadout.slice(),gear=p.gear.slice()
  p.loadout=[loadout[2],loadout[0],loadout[1]];p.gear=[gear[2],gear[0],gear[1]]
  p.resonance.slots=[1,2];p.gun=1;fire()
  assert.equal(hits().at(-1).reaction,undefined);assert.equal(e.resonanceCD.length,1)
  at(2.2);fire();assert.equal(hits().at(-1).reaction,'overload')
})
test('mate borrowing obeys a per-target/pair 1.2 second cooldown and does not consume newly set own marks repeatedly',()=>{
  const {p,mob,fire,hits,pair,at}=arena(0),e=mob(0,-10)
  pair();aimAt(p,center(e));fire()
  at(1.1);fire();assert.equal(e.status.element,'shock')
  at(1.9);fire()
  assert.deepEqual(hits().map(h=>h.reaction),['overload',undefined,undefined])
  assert.equal(e.status.element,'shock');assert.equal(e.resonanceCD.length,1)
  at(2.2);fire()
  assert.equal(hits().at(-1).reaction,'overload');assert.equal(e.status,null)
  assert.equal(e.resonanceCD.length,1)
})

test('element cooldowns are per target and per player pair, not shared globally between teammates',()=>{
  const {p,mob,fire,hits,pair,at,ally}=arena(0),one=mob(0,-10),two=mob(3,-10),q=ally()
  pair();pair(0,1,q);aimAt(p,center(one));fire()
  aimAt(p,center(two));fire()
  assert.deepEqual(hits().map(h=>h.reaction),['overload','overload'])
  at(1.9);aimAt(q,center(one));fire(false,q)
  assert.equal(hits().at(-1).reaction,'overload');assert.equal(one.resonanceCD.length,2)
  at(2.8);aimAt(p,center(one));fire()
  assert.equal(hits().at(-1).reaction,'overload')
})

test('launch-captured mate survives equipment/resonance changes; flashover derivatives never borrow another mate',()=>{
  const {p,mob,fire,step,hits,pair}=arena(5),root=mob(0,-20),neighbor=mob(3.5,-20)
  pair(0,2);p.pitch=.3;const raw=gearDamage(p)
  fire();p.resonance=null;p.gun=1;p.kit=6;p.gear[2]={gun:p.loadout[2],level:0,rarity:0,affix:0}
  step(51)
  const primary=hits().find(h=>h.source==='gun')
  assert.deepEqual([primary.mob,primary.element,primary.reaction,primary.d],
    [root.id,'ember','flashover',round(raw*(1+lootTuning.elementDamage)*1.24*1.16)])
  const derived=hits().filter(h=>h.source==='flashover')
  assert.equal(derived.length,1);assert.equal(derived[0].mob,neighbor.id)
  assert.equal(derived[0].reaction,undefined);assert.equal(neighbor.resonanceCD,undefined)
})

test('an existing foreign mark takes precedence and the old mate-mark damage bonus still works',()=>{
  const {p,mob,fire,hits,pair}=arena(0),e=mob(0,-10)
  pair();e.status={element:'frost',by:99,until:5};aimAt(p,center(e));const raw=gearDamage(p)
  fire();assert.deepEqual([hits()[0].reaction,hits()[0].d],['shatter',round(raw*1.19*.97)])
  const b=arena(0),f=b.mob(0,-10)
  b.pair();f.status={element:'ember',by:b.p.id,until:5};aimAt(b.p,center(f));b.fire()
  assert.equal(b.hits()[0].d,round(gearDamage(b.p)*(1+lootTuning.elementDamage)*1.22*.97))
})

test('pair cooldown storage stays bounded, expires naturally, and never evicts a live cooldown to permit another borrow',()=>{
  const {r,p,mob,fire,pair,hits,at,ally}=arena(0),e=mob(0,-10,{hp:100000,max:100000})
  for(const q of [p,ally(),ally(),ally()])for(const [a,b] of [[0,1],[0,2],[1,2]]){
    pair(a,b,q);q.gun=a;aimAt(q,center(e));e.reactionAt=0;e.status=null
    fire(false,q)
  }
  assert.equal(e.resonanceCD.length,12)
  assert.equal(hits().filter(h=>h.reaction).length,12)
  pair();p.gun=0;p.kit++;e.status=null;e.reactionAt=0;fire()
  assert.equal(e.resonanceCD.length,12);assert.equal(hits().at(-1).reaction,undefined)
  at(2.21);e.status=null;e.reactionAt=0;fire()
  assert.equal(e.resonanceCD.length,1);assert.equal(hits().at(-1).reaction,'overload')
  assert.ok(!Object.values(e).some(v=>v instanceof Map))
  assert.equal(r.weaponEffects.length,0)
})

test('real proc kills reward each enemy once, charge only real direct hits once, and commit ammo before rewards',()=>{
  const {r,p,mob,fire,hits,rewards,rolls}=arena(0,6)
  const root=mob(0,-10,{hp:1}),one=mob(2,-10,{hp:1}),two=mob(4,-10,{hp:1})
  const beforeDrops=rolls.drop
  p.ammo[0]=1;aimAt(p,center(root));fire()
  assert.equal(p.ammo[0],0);assert.equal(p.shots,1);assert.equal(p.hits,1)
  assert.equal(p.kills,3);assert.equal(r.fallen,3)
  assert.deepEqual(rewards.map(k=>k.id),[root.id,one.id,two.id])
  assert.ok(rewards.every(k=>k.ammo===0&&k.shots===1))
  assert.equal(p.ult,expectedCharge(hits()));assert.equal(p.ult,.0004)
  assert.equal(rolls.hit,1);assert.equal(rolls.drop-beforeDrops,3)
  for(const e of [root,one,two])harm(r,p,e,1000,false,'gun',{mechanism:6})
  assert.equal(rewards.length,3);assert.equal(hits().length,3);assert.equal(p.kills,3)
})

test('element pairs and procs are dead-target safe and cannot create a second kill or ultimate credit',()=>{
  const {r,p,mob,fire,hits,pair,rewards}=arena(0),e=mob(0,-10,{hp:1})
  pair();aimAt(p,center(e));fire()
  assert.equal(e.resonanceCD,undefined);assert.equal(p.kills,1);assert.equal(p.ult,.0004)
  const before=JSON.stringify(e)
  harm(r,p,e,999,false,'gun',{weapon:0,element:'shock',resonance:'ember',resonancePair:'dead',mechanism:6})
  assert.equal(JSON.stringify(e),before);assert.equal(hits().length,1);assert.equal(rewards.length,1)
})

test('quality tiers shorten the same elite encounter under real fire cadence without multiplying kill rewards',t=>{
  const rows=[]
  for(let rarity=0;rarity<4;rarity++){
    const {r,p,mob,rewards}=arena(0,rarity===3?10:0),e=mob(0,-10,{hp:600,max:600,sh:120,ar:80,elite:true})
    p.gear[0]={gun:0,level:2,rarity,affix:rarity?rarity===3?10:2:0}
    aimAt(p,center(e))
    let ticks=0
    for(;ticks<1200&&e.hp;ticks++){
      r.t++;r.time+=DT
      cycle(p,{fire:true,held:ticks>0},DT,(g,alt,commit)=>fireWeapon(r,p,{n:ticks+1,at:r.t},g,alt,commit))
    }
    assert.equal(e.hp,0);assert.equal(p.kills,1);assert.equal(rewards.length,1);assert.equal(p.damage,800)
    rows.push({rarity,raw:gearDamage(p),shots:p.shots,seconds:+(ticks*DT).toFixed(3),damage:p.damage})
  }
  for(let i=1;i<4;i++)assert.ok(rows[i].seconds<rows[i-1].seconds)
  t.diagnostic(JSON.stringify({controlledElite:{hp:600,shield:120,armor:80,range:10,level:2},rows}))
})
test('invalid or wrong-model mechanisms stay neutral at the production gear boundary',()=>{
  const {p}=arena(0,6)
  assert.equal(gearMechanism(p),6)
  for(const affix of [7,8,11,12,-1,6.5]){
    p.gear[0].affix=affix;assert.equal(gearMechanism(p),0)
  }
})
