import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {harm,ability} from '../server/arsenal.js'
import {DT,IDLE,cycle,FIRE,cap,lifeMax,motor,rescueTarget,shieldMax,dist} from '../shared/rules.js'
import {stepEnemy} from '../server/ai.js'
import {Kick,Timeline} from '../src/motion.js'
import {pilot,preferred} from './pilot.js'
import {claimOffer,lootState} from '../server/loot.js'

function room(size=2){
  const r=new Run('TESTER',size===1,11791)
  for(let i=0;i<size;i++)r.join('行者'+i,i%3)
  r.start();r.queue=[];r.next=500
  return r
}
test('a teammate can rescue without an auto-revive, even across and beyond 12 seconds',()=>{
  for(const sec of [2,11,13,30]){
    const r=room(),[p,q]=r.players
    r.revives=0;p.inv=0;r.hurt(p,500,q)
    for(let i=0;i<sec*60;i++)r.step(new Map())
    assert.equal(p.hp,0)
    const cmd=new Map([[q.id,{...IDLE,use:true,fire:true}]])
    for(let i=0;i<81;i++)r.step(cmd)
    assert.ok(p.hp>0&&p.inv>0)
    assert.equal(q.saves,1)
    assert.equal(q.shots,0)
    assert.equal(r.revives,0)
  }
})
test('no revives through a wall, from out of reach, or on offline players',()=>{
  const r=room(3),[p,q,a]=r.players
  q.hp=a.hp=0
  const ally=()=>rescueTarget(p,r.players,r.map)
  assert.equal(ally(),q)
  q.online=false;assert.equal(ally(),a)
  const b=r.map.blocks[0]
  Object.assign(p,{x:b.x-b.w-.4,z:b.z})
  Object.assign(a,{x:b.x+b.w+.4,z:b.z})
  assert.ok(dist(p,a)<3.45)
  assert.equal(ally(),undefined)
  a.x=p.x+10;assert.equal(ally(),undefined)
})
test('squad wipes consume one shared revive, then end the run',()=>{
  const r=room(4)
  r.revives=1
  const wipe=()=>{for(const p of r.players){p.inv=0;r.hurt(p,999,p)}}
  wipe()
  for(let i=0;i<96;i++)r.step(new Map())
  assert.equal(r.alive.length,4);assert.equal(r.revives,0)
  wipe();r.step(new Map());assert.equal(r.phase,'lost')
  r.start(true);assert.equal(r.hard,true)
  assert.equal(r.revives,3);assert.equal(r.phase,'play')
  for(const p of r.players)assert.equal(p.hp,lifeMax(p))
})
test('cooperative blessings and route voting resolve deterministically with a host tie-break',()=>{
  const r=room(2),[p,q]=r.players
  r.forge(true)
  r.choose(p,-1,2);assert.equal(p.choice,null)
  r.choose(p,p.options[0],2);r.choose(p,p.options[1],1)
  r.choose(q,q.options[1],1)
  const picked=p.options[0]
  r.step(new Map())
  assert.equal(p.mods[picked],1);assert.equal(r.zone,2)
  assert.equal(r.zones.join(''),'0213')
  assert.equal(p.sh,shieldMax(p))
  assert.equal(p.ammo[0],cap(p,0))
})
test('guardian links across both boss transitions count living guards without reducing damage',()=>{
  const r=room(4),p=r.players[0]
  r.act=3;r.begin();r.wave(4)
  const king=r.enemies[0]
  king.hp=king.max*.66;r.step(new Map())
  assert.equal(king.ward,2)
  const hp=king.hp;harm(r,p,king,100)
  assert.equal(hp-king.hp,69)
  king.hp=king.max*.31;r.step(new Map())
  assert.equal(king.ward,4)
  for(const e of r.enemies.filter(e=>e.link)){
    harm(r,p,e,1e6)
    assert.equal(king.ward,r.enemies.filter(b=>b.link&&b.hp).length)
  }
  const then=king.hp;harm(r,p,king,100)
  assert.equal(then-king.hp,69)
  assert.equal(r.events.filter(e=>e.type==='unbound').length,1)
})
test('an enemy facing away must physically turn before starting an attack',()=>{
  const r=room(1),p=r.players[0],e=r.spawn('guard',false,{x:0,z:p.z-4})
  Object.assign(e,{phase:'move',yaw:0,cool:0})
  for(let i=0;i<70&&e.phase==='move';i++){
    const y=e.yaw;r.time+=DT;stepEnemy(e,r)
    assert.ok(Math.abs(e.yaw-y)<.168)
  }
  assert.equal(e.phase,'wind')
})
test('weak hits stop a wind-up without stun-locking the titan',()=>{
  const r=room(1),p=r.players[0]
  r.act=3;r.begin();r.wave(4)
  p.z=r.map.points[4].z+20;p.y=r.map.points[4].y
  const king=r.enemies[0]
  for(let i=0;i<200&&king.phase!=='wind';i++){r.time+=DT;stepEnemy(king,r)}
  assert.ok(king.steadfast)
  harm(r,p,king,920,true);assert.equal(king.phase,'wind')
  king.steadfast=false
  harm(r,p,king,920,true);assert.equal(king.phase,'stun')
  assert.equal(p.breaks,1)
  assert.equal(king.guardNext,true)
})
test('rounded snapshots retain expected rifle timing for held fire',()=>{
  const [p]=room().players
  let predicted=structuredClone(p)
  const fire={...IDLE,fire:true,held:true}
  for(let i=0;i<220;i++){
    if(i%3===0)predicted=JSON.parse(JSON.stringify(p,(_,v)=>typeof v==='number'?+v.toFixed(7):v))
    assert.equal(cycle(predicted,fire)&FIRE,cycle(p,fire)&FIRE)
  }
})
test('charged primary needs a genuine release, and a swap cancels it',()=>{
  const [p]=room().players
  p.loadout=[3,1,2];p.ammo[0]=cap(p)
  for(let i=0;i<22;i++)assert.equal(cycle(p,{...IDLE,fire:true,held:true})&FIRE,0)
  assert.ok(p.weaponCharge>.6&&p.weaponHeld)
  for(let i=0;i<4;i++)assert.equal(cycle(p,IDLE)&FIRE,0)
  assert.equal(p.ammo[0],6)
  assert.equal(cycle(p,{...IDLE,release:true})&FIRE,FIRE)
  assert.equal(p.shots,1)
  assert.equal(p.ammo[0],5)
  for(let i=0;i<26;i++)cycle(p,{...IDLE,fire:true,held:true})
  assert.ok(p.charging)
  cycle(p,{...IDLE,gun:1,release:true})
  assert.equal(p.shots,1)
  assert.equal(p.weaponCharge,0)
})
test('weapon action rejection spends nothing and tactical reload is shorter',()=>{
  const [p]=room().players
  const ammo=p.ammo[0]
  assert.equal(cycle(p,{...IDLE,alt:true},DT,()=>false),0)
  assert.equal(p.shots,0)
  assert.equal(p.ammo[0],ammo)
  assert.ok(p.refire<=0)
  assert.ok(cycle(p,{...IDLE,alt:true})&FIRE)
  assert.equal(p.ammo[0],ammo-3)
  cycle(p,{...IDLE,reload:true})
  const tactical=p.reload
  assert.ok(tactical>0)
  p.refire=p.reload=p.ammo[0]=0
  cycle(p,IDLE)
  assert.ok(p.reload>tactical)
})
test('eclipse tier has deterministic distinct affixes without affecting ordinary seeds',()=>{
  const a=room(),b=room(),seen=new Set()
  for(let i=0;i<12;i++){
    a.start(2);b.start(2)
    assert.equal(a.omen,b.omen)
    assert.equal(a.snapshot().tier,2)
    assert.equal(a.players[0].mods.reduce((x,y)=>x+y),1)
    seen.add(a.omen)
  }
  assert.equal(seen.size,3)
  a.start(false)
  assert.equal(a.omen,undefined)
  assert.equal(a.players[0].mods.reduce((x,y)=>x+y),0)
})
test('movement respects diagonal speed, airborne state, collision and dash immunity',()=>{
  const r=room(1),[p]=r.players
  for(let i=0;i<45;i++)motor(p,{f:1,r:1},r.map)
  assert.ok(Math.hypot(p.vx,p.vz)<=7.351)
  motor(p,{...IDLE,dash:true},r.map)
  assert.ok(p.inv>0&&p.boost>0&&p.dashMode===1)
  motor(p,{...IDLE,jump:true},r.map)
  assert.ok(p.air&&p.vy>0&&p.inv>0&&p.dash>0)
  assert.equal(p.boost,0);assert.equal(p.dashMode,0)
  assert.ok(Math.hypot(p.vx,p.vz)>7.35&&Math.hypot(p.vx,p.vz)<=12.5)
  for(let i=0;i<510;i++)motor(p,{f:1,r:0},r.map)
  assert.ok(!p.air&&p.z>=-r.map.d+.369)
})
test('aim recoil has frame-rate invariant recovery and reset clears credit',()=>{
  const height=hz=>{
    const k=new Kick()
    k.fire({gun:1,loadout:[0,1,2],shots:7,pitch:0})
    for(let i=0;i<hz;i++)k.update(1/hz)
    assert.ok(k.y>0)
    const y=k.y;k.reset();assert.equal(k.y,0)
    return y
  }
  assert.ok(Math.abs(height(30)-height(144))<1e-10)
})
test('remote actor clock is monotonic, bounded and smooth across jitter',()=>{
  const t=new Timeline()
  let k=0,last=-10,worst=0
  for(let ms=0;ms<9000;ms+=1000/120){
    while(ms>=k*50+[0,7,-6,4,-3,2][k%6]){
      t.push(k*3,ms);k++
    }
    const tick=t.at(ms,Math.max(0,(k-7)*3))
    if(ms>500)worst=Math.max(worst,tick-last)
    assert.ok(tick>=last&&tick<=3*(k-1))
    last=tick
  }
  assert.ok(worst<1,'avoid multiple simulation ticks in one 120 Hz frame')
})
test('invisibility never shortens the invincibility from a blessing',()=>{
  const r=room(3),p=r.players[2]
  p.mods[6]=1;ability(r,p)
  assert.ok(p.inv>=2&&p.hide>0)
})
test('two pilots defeat all four guardians with seven blessings and three inscriptions each',()=>{
  const r=room()
  r.start()
  for(let i=1;i<36000&&['forge','play'].includes(r.phase);i++){
    if(r.phase==='forge'){
      for(const p of r.players)r.choose(p,preferred(p),2)
      r.step(new Map())
    }else{
      const s=r.snapshot()
      r.step(new Map(r.players.map(p=>[p.id,pilot(s,p,i,true)])))
    }
    r.events=[]
  }
  assert.equal(r.phase,'won')
  for(const p of r.players){
    assert.equal(p.mods.reduce((a,b)=>a+b),7)
    assert.equal(p.runes.toString(2).split('1').length-1,3)
  }
})
test('guardian loot retains the defeated position and gives a bounded final claim window',()=>{
  const r=room(4)
  r.act=3;r.begin();r.wave(4);r.queue=[]
  const p=r.players[0],king=r.enemies.find(e=>e.kind==='titan')
  const origin={x:king.x,y:king.y,z:king.z}
  p.inv=1000
  r.bossStage=3;king.hp=1
  harm(r,p,king,1e9)
  assert.deepEqual(r.guardianDrop,origin)
  for(let i=0;i<150&&!r.guardianRewarded;i++)r.step(new Map())
  assert.equal(r.guardianRewarded,true);assert.equal(r.phase,'play')
  assert.equal(r.snapshot().lootLeft,8)
  for(const q of r.players)assert.equal(q.offers.length,2)
  const offer=p.offers[0],slot=Math.max(0,p.loadout.indexOf(offer.gun))
  assert.ok(Math.hypot(offer.ground.x-origin.x,offer.ground.z-origin.z)<=2.5)
  Object.assign(p,offer.ground)
  assert.equal(claimOffer(r,p,offer.id,slot),true)
  const coins=p.coins,deadline=r.finalLootUntil,clock=r.time
  r.paused=true
  for(let i=0;i<120;i++)r.step(new Map())
  assert.equal(r.time,clock);assert.equal(r.finalLootUntil,deadline)
  assert.equal(r.phase,'play')
  r.paused=false
  for(let i=0;i<500&&r.phase==='play';i++)r.step(new Map())
  assert.equal(r.phase,'won');assert.ok(r.time>=deadline)
  assert.equal(p.coins,coins);assert.equal(p.offers.filter(o=>!o.dropped).length,1)
  assert.equal(p.offers.filter(o=>o.dropped).length,1)
  assert.equal(r.events.filter(e=>e.type==='guardianLoot').length,1)
})
test('public snapshots omit private quality, claim offers, resonance and supply timers',()=>{
  const r=room(4),p=r.players[0]
  p.gear[0]={gun:0,level:5,rarity:3,affix:10}
  p.ammoRescue[0]=2;p.backgroundReload[0]=1;p.backgroundSpan[0]=1.42
  const publicSeat=r.snapshot().players.find(q=>q.id===p.id)
  for(const field of ['gear','offers','coins','resonance','ammoRescue','backgroundReload','backgroundSpan'])
    assert.equal(Object.hasOwn(publicSeat,field),false,field)
  assert.equal(lootState(p).gear[0].affix,10)
  assert.ok(publicSeat.ammo&&publicSeat.loadout)
})
