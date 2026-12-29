import test from 'node:test'
import assert from 'node:assert/strict'
import {ALT,DT,EYE,FIRE,IDLE,RADIUS,RELOAD,RELOADED,cap,cycle} from '../shared/rules.js'
import {target,weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {guns} from '../shared/weapons.js'
import {gearDamage,lootTuning} from '../shared/loot.js'
import {Run} from '../server/run.js'
import {weaponAction,stepWeaponActions,weaponTraces,sigils} from '../server/weapon-actions.js'

const close=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-6,`${value} ≈ ${expected}`)
const stone=(x,z,w=2,d=.02,h=4)=>({x,z,w,d,h})
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function aimAt(p,{x,y,z}){
  p.yaw=Math.atan2(x-p.x,p.z-z);p.pitch=Math.atan2(y-p.y-EYE,Math.hypot(x-p.x,z-p.z))
}
function arena(id,map={}){
  let uid=0
  const player=()=>({id:++uid,x:0,y:0,z:0,yaw:0,pitch:0,hp:100,online:true,hero:0,air:false,inv:0,
    gun:1,loadout:[1,id,2],shots:0,weaponHeld:true})
  const p=player(),samples=[],history=new Map(),hits=[],shots=[]
  const r={time:0,t:0,map:{w:64,d:160,blocks:[],...map},enemies:[],players:[p],projectiles:[],weaponEffects:[],events:[],
    uid:()=>++uid,event(type,body){this.events.push({type,...body})},
    targets(at){samples.push(at);return history.get(at)??this.enemies.filter(e=>e.hp).map(target)}}
  const mob=(x,z, props={})=>{
    const e={id:r.uid(),x,y:0,z,yaw:Math.PI,kind:'guard',phase:'move',hp:5000,...props}
    r.enemies.push(e);return e
  }
  function fire(alt=false,q=p,at=r.t){
    const g=guns[q.loadout?.[q.gun]??q.gun]
    let serial
    return weaponAction(r,q,{at},g,alt,{
      shot(from,to,contact,visual){serial=++q.shots;shots.push({from,to,contact,visual,serial})},
      hit(e,raw,crit,{allowPost}){
        hits.push({id:e.id,raw,crit,allowPost,serial,gun:g.id,t:r.t})
        if(allowPost)e.post=0
        e.hp=Math.max(0,e.hp-raw)
      }
    })
  }
  function step(n=1){while(n--){r.t++;r.time+=DT;stepWeaponActions(r)}}
  const fx=type=>r.events.filter(e=>e.type===type)
  const arms=()=>weaponTraces(r)
  return {r,p,mob,fire,step,fx,arms,hits,shots,history,samples,ally(){const q=player();r.players.push(q);return q}}
}

test('charge uses the command rewind, clamps charge, and opens on a centered primary',()=>{
  const {r,p,mob,fire,history,samples,hits,shots}=arena(3),g=guns[3]
  const e=mob(0,-85,{post:1})
  aimAt(p,weak(e));history.set(17,r.enemies.map(target));e.x=6
  p.weaponCharge=-.1
  assert.equal(fire(false,p,17),true)
  assert.deepEqual(samples,[17])
  assert.deepEqual(hits.map(h=>[h.id,h.crit,h.allowPost,h.serial]),[[e.id,true,true,1]])
  close(hits[0].raw,g.dmg*g.primaryParams.minMult)
  assert.equal(shots[0].visual.charge,0)
  aimAt(p,weak(e));p.weaponCharge=1.4
  assert.equal(fire(),true)
  close(hits[1].raw,g.dmg*g.primaryParams.maxMult)
  assert.equal(shots[1].visual.charge,1)
})

test('weak mark at long range is body-only and neither damages nor marks a sentry',()=>{
  const {r,p,mob,fire,step,hits,shots}=arena(3),k=guns[3].alt
  const e=mob(0,-60,{post:1})
  aimAt(p,weak(e));step(4)
  assert.equal(fire(true),true)
  assert.equal(hits.length,0);assert.equal(e.weaponMark,undefined)
  assert.equal(shots[0].contact,false)
  e.post=0
  assert.equal(fire(true),true)
  assert.deepEqual(hits.map(h=>[h.crit,h.allowPost,h.raw]),[[false,false,guns[3].dmg*k.mult]])
  assert.deepEqual(e.weaponMark,{until:r.time+k.markTime,bonus:k.markBonus,by:p.id})
  assert.equal(fire(),true)
  assert.equal(hits.at(-1).crit,true) // The parent damage path consumes the mark.
})

test('chain takes nearest visible hops, while feedback borrows a relay without hitting it',()=>{
  const {r,p,mob,fire,fx,hits,shots}=arena(4,{blocks:[stone(0,-12,1,.25)]}),g=guns[4]
  const root=mob(0,-10,{post:1}),first=mob(5,-10),last=mob(10,-10)
  const idle=mob(2,-10,{post:2}),covered=mob(0,-14)
  aimAt(p,weak(root))
  assert.equal(fire(),true)
  assert.deepEqual(hits.map(h=>[h.id,h.crit,h.allowPost]),[[root.id,true,true],[first.id,false,false],[last.id,false,false]])
  close(hits[1].raw,g.dmg*g.primaryParams.hopMult)
  close(hits[2].raw,g.dmg*g.primaryParams.hopMult**2)
  assert.deepEqual(fx('bolt').map(e=>e.serial),[1,1])
  assert.equal(shots.length,1)
  assert.equal(fire(true),true)
  assert.deepEqual(hits.slice(3).map(h=>[h.id,h.crit,h.raw]),[[root.id,false,g.dmg*g.alt.mult]])
  r.enemies=[root,idle,covered]
  assert.equal(fire(true),true)
  close(hits.at(-1).raw,g.dmg*g.alt.fallbackMult)
})

test('slug is an accurate single weak-point ray with a finite range',()=>{
  const {p,mob,fire,hits,shots}=arena(1),g=guns[1]
  const e=mob(0,-45)
  aimAt(p,weak(e))
  assert.equal(fire(true),true)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.crit,h.allowPost]),[[e.id,g.dmg*g.alt.mult,true,false]])
  e.z=-57;aimAt(p,weak(e))
  assert.equal(fire(true),true);assert.equal(hits.length,1)
  assert.equal(shots[1].contact,false);close(length(shots[1].from,shots[1].to),g.alt.range)
})

test('sweep stops at the first body in each lane and dedupes overlapping rays',()=>{
  const {r,mob,fire,hits,fx,shots}=arena(2),g=guns[2]
  const x=Math.tan(g.alt.halfAngle)*15
  const left=mob(-x,-15),right=mob(x,-15)
  mob(0,-15,{post:3});mob(-2*x,-30)
  assert.equal(fire(true),true)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.crit]),[[left.id,g.dmg*g.alt.mult,false],[right.id,g.dmg*g.alt.mult,false]])
  assert.equal(fx('bolt').length,2);assert.equal(shots.length,1)
  r.enemies=[];const broad=mob(0,-2)
  assert.equal(fire(true),true)
  assert.deepEqual(hits.slice(2).map(h=>h.id),[broad.id])
})

test('ricochet reflects a block side once and shares the range across both legs',()=>{
  const {r,p,mob,fire,fx,hits,shots}=arena(7,{blocks:[stone(5,-8,1,2)]}),g=guns[7]
  p.yaw=Math.atan2(1,2)
  const flank=mob(0,-16)
  assert.equal(fire(),true)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.crit,h.allowPost]),[[flank.id,g.dmg*g.primaryParams.bounceMult,false,false]])
  close(shots[0].to.x,4);close(shots[0].to.z,-8)
  assert.equal(fx('bolt').length,1);assert.ok(fx('bolt')[0].to.x<1)
  r.enemies=[];mob(-27,-70)
  assert.equal(fire(),true);assert.equal(hits.length,1)
  const second=fx('bolt')[1]
  close(length(shots[1].from,second.from)+length(second.from,second.to),g.primaryParams.range)
  const direct=mob(0,-20)
  aimAt(p,weak(direct));assert.equal(fire(),true)
  assert.deepEqual(hits.slice(1).map(h=>[h.id,h.crit,h.allowPost]),[[direct.id,true,true]])
  assert.equal(fx('bolt').length,2)
})

test('ricochet never reflects off a bridge side or horizontal roof',()=>{
  const {r,p,fire,fx,hits}=arena(7,{bridge:{x:4,w:1,lo:-12,hi:-3,y:2}})
  p.y=.2;p.yaw=Math.atan2(1,2)
  assert.equal(fire(),true)
  r.map.blocks.push(stone(0,-5,2,1,2));p.y=3;p.yaw=0;p.pitch=-.46
  assert.equal(fire(),true)
  assert.equal(fx('bolt').length,0);assert.equal(hits.length,0)
})

test('surface burst ignores bodies for placement but cannot splash through the first wall',()=>{
  const {r,mob,fire,hits,shots,fx}=arena(7,{blocks:[stone(0,-10)]}),k=guns[7].alt
  mob(0,-5) // A body along the aim ray is not a valid surface or a blocker.
  const front=mob(1,-9)
  mob(.3,-10.5);mob(-.6,-9,{post:1});mob(0,-9,{y:5,kind:'hawk'})
  assert.equal(fire(true),true)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.allowPost]),[[front.id,guns[7].dmg*k.mult,false]])
  close(shots[0].to.z,-9.98)
  assert.ok(fx('blast')[0].pos.z>shots[0].to.z)
  r.map.blocks=[stone(0,-k.range-1)]
  assert.equal(fire(true),false)
  r.map.blocks=[]
  assert.equal(fire(true),false)
  assert.equal(shots.length,1);assert.equal(r.events.length,1)
})

test('ember patch needs a walkable surface and emits only three capped pulses on its own layer',()=>{
  const {r,p,mob,fire,hits,shots,step,arms,fx}=arena(5,{blocks:[stone(0,-2)]}),k=guns[5].alt
  assert.equal(fire(true),false);assert.equal(shots.length,0)
  r.map.blocks=[];r.map.bridge={x:0,w:4,lo:-20,hi:-5,y:3}
  p.y=3;p.z=-6;aimAt(p,{x:0,y:3,z:-8})
  const top=[mob(0,-8,{y:3}),mob(1,-8,{y:3}),mob(-1.5,-8,{y:3})]
  mob(2,-8,{y:3});mob(0,-8,{y:1});mob(.2,-8,{y:3,post:1})
  assert.equal(fire(true),true);assert.equal(fire(true),false)
  const [patch]=arms()
  assert.deepEqual(Object.keys(patch).sort(),['gun','id','mode','r','x','y','z'])
  assert.equal(patch.mode,'ember-patch');assert.equal(patch.r,k.radius);assert.ok(patch.y>=3)
  patch.z=100
  step(20);assert.equal(hits.length,0)
  step();assert.deepEqual(hits.map(h=>h.id),top.map(e=>e.id))
  step(42);assert.equal(hits.length,9);assert.equal(fx('blast').length,3)
  assert.ok(hits.every(h=>!h.allowPost&&h.raw===guns[5].dmg*k.mult))
  assert.equal(arms().length,0);assert.equal(shots.length,1)
  assert.equal(fire(true),true)
})

test('cycle spends ammo only for accepted actions and delayed visuals keep the committed serial',()=>{
  const {r,p,step,fx}=arena(5),g=guns[5],serials=[]
  Object.assign(p,{mods:Array(32).fill(0),ammo:[1,g.mag,1],refire:0,reload:0,swap:0})
  const useAlt=()=>cycle(p,{alt:true},DT,(gun,alt)=>weaponAction(r,p,{at:r.t},gun,alt,{
    shot(){serials.push(p.shots+1)},hit(){assert.fail('no targets in the room')}
  }))
  assert.equal(useAlt(),0)
  assert.equal(p.shots,0);assert.equal(p.ammo[p.gun],g.mag)
  p.pitch=-.2
  assert.equal(useAlt(),FIRE|ALT)
  assert.equal(p.shots,1);assert.equal(p.ammo[p.gun],g.mag-g.alt.ammo)
  step(21)
  assert.deepEqual(fx('blast').map(e=>e.serial),serials)
})

test('lob clears low cover and bodies, then deals one timed payload',()=>{
  const {p,mob,fire,step,hits,shots,fx,arms}=arena(5,{blocks:[stone(0,-5,1,.2,2.2)]})
  p.pitch=.3
  mob(0,-8,{kind:'titan'})
  const target=mob(0,-20,{kind:'hound'})
  assert.equal(fire(),true);assert.equal(shots[0].visual.projectile,true)
  const [initial]=arms()
  step(25);assert.ok(arms()[0].z< -8);assert.equal(arms()[0].id,initial.id)
  step(25);assert.equal(fx('blast').length,0);assert.equal(hits.length,0)
  step();assert.equal(arms().length,0)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.allowPost,h.t]),[[target.id,guns[5].dmg,false,51]])
})

test('a lob resting against a thin wall keeps its fuse and cannot blast the far side',()=>{
  const {mob,fire,step,arms,hits,fx}=arena(5,{blocks:[stone(0,-5)]})
  const front=mob(0,-3)
  mob(0,-6)
  assert.equal(fire(),true)
  step(16);const resting=arms()[0]
  assert.ok(resting.z> -5)
  step(34);assert.deepEqual(arms(),[resting]);assert.equal(fx('blast').length,0)
  step();assert.deepEqual(hits.map(h=>h.id),[front.id]);assert.equal(fx('blast').length,1)
})

test('stagger bolt stops on first impact; only interruptible ordinary enemies flinch',()=>{
  for(const [props,flinch] of [[{phase:'wind'},true],[{phase:'stun'},false],[{elite:true},false],
    [{kind:'titan'},false],[{steadfast:true},false],[{post:1},false]]){
    const {p,mob,fire,step,arms,hits,shots}=arena(0),g=guns[0]
    const e=mob(0,-4,{duration:1,...props});mob(0,-8)
    aimAt(p,{...e,y:e.y+torsoHeight(e)})
    assert.equal(fire(true),true);assert.equal(shots[0].visual.projectile,true)
    p.gun=2;p.reload=1
    step(30);assert.equal(arms().length,0)
    assert.equal(e.phase,flinch?'stun':props.phase??'move')
    assert.equal(e.duration,flinch?g.alt.stagger:1)
    assert.deepEqual(hits.map(h=>[h.id,h.raw,h.crit,h.allowPost,h.gun,h.serial]),props.post?[]:[[e.id,g.dmg*g.alt.mult,false,false,0,1]])
  }
  const {mob,fire,step,hits,arms}=arena(0,{blocks:[stone(0,-3,1,.001)]})
  mob(0,-4);assert.equal(fire(true),true)
  step(10);assert.equal(hits.length,0);assert.equal(arms().length,0)
})

test('homing respects turn rate, tracks one live target, and never acquires a replacement',()=>{
  const {r,mob,fire,step,arms,hits}=arena(6),k=guns[6].primaryParams
  const e=mob(1.35,-10)
  assert.equal(fire(),true)
  const start=arms()[0];step();const moving=arms()[0]
  close(Math.acos((start.z-moving.z)/length(start,moving)),k.turnRate*DT)
  e.x=1.9;step(40)
  assert.deepEqual(hits.map(h=>h.id),[e.id]);assert.equal(arms().length,0)
  r.enemies=[]
  const locked=mob(.9,-8);mob(-1.15,-9)
  assert.equal(fire(),true)
  locked.hp=0;step(10)
  close(arms()[0].x,0)
  step(90);assert.equal(arms().length,0);assert.equal(hits.length,1)
})

test('flak intercepts only the triggering seeker, not other nearby seekers or ordinary bullets',()=>{
  for(const mobFirst of [false,true]){
    const {r,mob,fire,step,arms,hits,fx,shots}=arena(6),k=guns[6].alt
    const bullet={id:r.uid(),x:0,y:EYE,z:-1},orb={id:r.uid(),x:0,y:EYE,z:-4,seek:1}
    const other={...orb,id:r.uid(),z:-4.25}
    r.projectiles=[bullet,other,orb]
    const foe=mob(.4,mobFirst?-3:-4.65)
    assert.equal(fire(true),true)
    step(10);assert.equal(arms().length,0)
    assert.deepEqual(r.projectiles,mobFirst?[bullet,other,orb]:[bullet,other])
    assert.deepEqual(fx('intercept').map(e=>e.pos),mobFirst?[]:[{x:orb.x,y:orb.y,z:orb.z}])
    assert.deepEqual(hits.map(h=>[h.id,h.raw]),[[foe.id,guns[6].dmg*k.mult]])
    assert.equal(fx('blast').length,1);assert.equal(shots.length,1)
  }
})

test('flak does not activate on occluded seekers, walls, non-seekers, or idle sentries',()=>{
  const {r,mob,fire,step,fx,arms,hits}=arena(6,{blocks:[stone(0,-4)]})
  const orb={id:r.uid(),x:0,y:EYE,z:-4.3,seek:1},bullet={id:r.uid(),x:0,y:EYE,z:-1}
  r.projectiles.push(orb,bullet);mob(0,-2,{post:1});mob(0,-4.7)
  assert.equal(fire(true),true);step(12)
  assert.deepEqual(r.projectiles,[orb,bullet]);assert.equal(arms().length,0)
  assert.equal(fx('blast').length+fx('intercept').length+hits.length,0)
})

test('burst resamples current aim each round and keeps firing after release',()=>{
  const {p,mob,fire,step,hits,shots,samples,fx}=arena(8)
  const foes=[mob(0,-12),mob(3,-12),mob(-3,-12)]
  aimAt(p,weak(foes[0]));assert.equal(fire(false,p,21),true)
  p.weaponHeld=false;aimAt(p,weak(foes[1]));step(2)
  assert.equal(hits.length,1);step()
  aimAt(p,weak(foes[2]));step(3)
  assert.deepEqual(hits.map(h=>[h.id,h.t,h.crit,h.allowPost,h.serial]),foes.map((e,i)=>[e.id,i*3,true,!i,1]))
  assert.equal(shots.length,1);assert.deepEqual(samples,[21]);assert.equal(fx('bolt').length,2)
})

test('burst and tether cancel on swap, reload, kit change, or death',()=>{
  for(const id of [8,11])for(const change of [{gun:2},{reload:1},{kit:1},{hp:0}]){
    const {p,mob,fire,step,hits,shots,fx}=arena(id)
    mob(0,-10);assert.equal(fire(),true)
    const before={...p};Object.assign(p,change);step();Object.assign(p,before);step(40)
    assert.equal(hits.length,1);assert.equal(shots.length,1);assert.equal(fx('bolt').length,0)
  }
})

test('only the initial centered burst round may hit a sentry',()=>{
  const {p,mob,fire,step,hits,fx}=arena(8)
  const first=mob(0,-10,{post:1}),other=mob(3,-10,{post:2})
  aimAt(p,weak(first));assert.equal(fire(),true)
  aimAt(p,weak(other));step(6)
  assert.deepEqual(hits.map(h=>[h.id,h.allowPost]),[[first.id,true]])
  assert.equal(other.post,2);assert.equal(fx('bolt').length,2)
})

test('backstep is grounded-only, has a finite collision-aware movement, and does not grant invulnerability',()=>{
  for(const obstructed of [false,true]){
    const {p,mob,fire,step,hits,shots}=arena(8,{blocks:obstructed?[stone(0,1.5,2,.1)]:[]}),k=guns[8].alt
    const e=mob(0,-10);aimAt(p,weak(e))
    p.air=true;assert.equal(fire(true),false)
    p.air=false;p.flight=1;assert.equal(fire(true),false)
    assert.equal(shots.length+hits.length,0)
    p.flight=0;assert.equal(fire(true),true)
    step(20)
    close(p.z,obstructed?1.4-RADIUS:k.backstep)
    assert.equal(p.inv,0)
    assert.deepEqual(hits.map(h=>[h.raw,h.crit,h.allowPost]),[[guns[8].dmg*k.mult,true,false]])
  }
})

test('disc recalls only an aged owned outbound disc and can hit the same enemy once per leg',()=>{
  const {mob,fire,step,arms,hits,shots,ally}=arena(9),g=guns[9]
  const e=mob(0,-3),q=ally()
  assert.equal(fire(),true);assert.equal(fire(),false)
  const id=arms()[0].id
  step(8);assert.equal(fire(true),false)
  step();assert.equal(fire(true,q),false);assert.equal(fire(true),true)
  assert.equal(fire(true),false);assert.deepEqual(arms().map(f=>f.id),[id])
  step(25)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.serial]),[[e.id,g.dmg,1],[e.id,g.dmg*g.primaryParams.returnMult,1]])
  assert.equal(shots.length,2);assert.equal(arms().length,0)
  assert.equal(fire(),true)
})

test('disc turns at its range, returns toward the moving shooter, and recall never extends TTL',()=>{
  const {p,fire,step,arms}=arena(9),k=guns[9].primaryParams
  assert.equal(fire(),true);step(32)
  close(arms()[0].z,-k.range)
  p.x=6;step();assert.ok(arms()[0].x>0&&arms()[0].z> -k.range)
  assert.equal(fire(true),false);step(60);assert.equal(arms().length,0)
  p.x=0;assert.equal(fire(),true);step(16)
  assert.equal(fire(true),true);p.z=120
  step(79);assert.equal(arms().length,1)
  step();assert.equal(arms().length,0)
})

test('disc turns on swept cover and stops when the return path is obstructed',()=>{
  const {p,mob,fire,step,arms,hits}=arena(9,{blocks:[stone(0,-5)]})
  mob(0,-6)
  assert.equal(fire(),true);step(9)
  assert.ok(arms()[0].z> -5);assert.equal(fire(true),false)
  p.z=-7;step()
  assert.equal(arms().length,0);assert.equal(hits.length,0)
})

test('mines count in flight; detonate needs an aimed, owned, armed mine in sight',()=>{
  const {p,mob,fire,step,arms,shots,hits,fx,ally}=arena(10,{blocks:[stone(0,2)]}),g=guns[10]
  p.pitch=-.3
  assert.equal(fire(),true)
  p.yaw=.6;assert.equal(fire(),true);assert.equal(fire(),false)
  step(13)
  const [mine,other]=arms();assert.equal(mine.r,g.primaryParams.triggerRadius)
  aimAt(p,mine);assert.equal(fire(true),false) // landed, not armed
  step(21)
  const q=ally();aimAt(q,mine);assert.equal(fire(true,q),false)
  p.yaw=-Math.PI/2;assert.equal(fire(true),false)
  p.z=4;aimAt(p,mine);assert.equal(fire(true),false) // blocked even though aimed
  assert.equal(shots.length,2);assert.equal(fx('blast').length+hits.length,0)
  p.z=0;aimAt(p,mine)
  const e=mob(0,mine.z-3.5,{kind:'hound'})
  assert.equal(fire(true),true)
  assert.deepEqual(arms().map(f=>f.id),[other.id])
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.allowPost]),[[e.id,g.dmg*g.alt.mult,false]])
  assert.equal(fx('blast')[0].r,g.alt.radius)
})

test('landed mines trip only on clear close foes and otherwise expire; wall contact cannot arm one',()=>{
  const {r,p,mob,fire,step,arms,hits,fx}=arena(10,{blocks:[stone(0,-4.25)]}),g=guns[10]
  p.pitch=-.3;assert.equal(fire(),true);step(35)
  const [mine]=arms();assert.ok(mine.r)
  mob(0,mine.z-.9,{kind:'hound'});mob(-.4,mine.z+.3,{kind:'hound',post:1})
  step();assert.equal(fx('blast').length,0)
  const e=mob(.2,mine.z+.6,{kind:'hound'});step()
  assert.deepEqual(hits.map(h=>[h.id,h.raw]),[[e.id,g.dmg]])
  assert.equal(arms().length,0)
  r.enemies=[];assert.equal(fire(),true);step(13+360)
  assert.equal(arms().length,0);assert.equal(fx('blast').length,1)
  p.pitch=0;assert.equal(fire(),true);step(18)
  assert.equal(arms().length,0);assert.equal(fx('blast').length,1)
})

test('tether holds its original target and supplies four body pulses only while linked',()=>{
  const {p,mob,fire,step,fx,hits,shots}=arena(11)
  const e=mob(0,-10)
  aimAt(p,weak(e));assert.equal(fire(),true)
  p.yaw=2;step(27)
  assert.deepEqual(hits.map(h=>[h.id,h.t,h.crit,h.allowPost]),[0,9,18,27].map(t=>[e.id,t,false,!t]))
  assert.equal(shots.length,1);assert.deepEqual(fx('bolt').map(e=>e.serial),[1,1,1])
  step(10);assert.equal(hits.length,4)
})

test('releasing a tether or briefly occluding it breaks it before the next pulse',()=>{
  for(const hidden of [false,true]){
    const {p,mob,fire,step,hits,fx}=arena(11,{blocks:[stone(3,-4,1,.2)]})
    const e=mob(0,-8);assert.equal(fire(),true)
    if(hidden)e.x=6
    else p.weaponHeld=false
    step();e.x=0;p.weaponHeld=true;step(30)
    assert.equal(hits.length,1);assert.equal(fx('bolt').length,0)
  }
})

test('pulse ring selects nearest visible torsos in three dimensions and caps at three',()=>{
  const {mob,fire,hits,fx,shots}=arena(11,{blocks:[stone(2,0,.02,2)]}),g=guns[11]
  mob(0,-4);mob(3,0);mob(0,-1,{kind:'titan',y:5});mob(0,-.5,{y:4})
  const far=mob(0,-3),mid=mob(0,-2),close=mob(0,-1)
  mob(0,-.6,{post:1})
  assert.equal(fire(true),true)
  assert.deepEqual(hits.map(h=>[h.id,h.raw,h.crit,h.allowPost]),[close,mid,far].map(e=>[e.id,g.dmg*g.alt.mult,false,false]))
  assert.equal(fx('blast').length,1);assert.equal(shots.length,1)
})

function liveArmory(id){
  const r=new Run('ARMORY',true,310),p=r.join('行者',0,[id,1,2])
  r.start()
  const map={w:64,d:160,heart:10,blocks:[]}
  Object.defineProperty(r,'map',{value:map})
  Object.assign(r,{events:[],enemies:[],queue:[],drops:[],group:2,time:1,t:60,hitRand:()=>1})
  Object.assign(p,{x:20,y:0,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0})
  const command=(input={})=>r.control(p,{...IDLE,at:r.t,n:p.ack+1,...input})
  const step=(n)=>{while(n--){r.t++;r.time+=DT;command();stepWeaponActions(r)}}
  const events=type=>r.events.filter(e=>e.type===type)
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,sh:0,ar:0,...props})
  return {map,r,p,command,step,events,mob}
}

test('a denied contextual alternate wins that tick without firing the held primary',()=>{
  const {p,command,events,r}=liveArmory(10),ammo=p.ammo[0]
  command({fire:true,alt:true,pitch:-.3})
  assert.equal(p.weaponHeld,true)
  assert.equal(p.ammo[0],ammo);assert.equal(p.shots,0);assert.ok(p.refire<=0)
  assert.equal(r.weaponEffects.length+events('shot').length,0)
  command({fire:true})
  assert.equal(p.ammo[0],ammo-1)
  assert.deepEqual(events('shot').map(e=>[e.n,e.serial,e.weapon,e.alt]),[[2,1,10,false]])
})

test('a last round is committed before its kill refills the magazine',()=>{
  for(const id of [0,4]){
    const {r,p,command,events,mob}=liveArmory(id),e=mob(20,-8,{hp:1})
    p.ammo[0]=1;p.mods[7]=1;p.lastKill=r.time-1
    aimAt(p,weak(e));command({fire:true})
    assert.equal(p.ammo[0],cap(p));assert.equal(p.shots,1);assert.equal(p.kills,1)
    assert.deepEqual(events('shot').map(s=>[s.serial,s.gun,s.weapon]),[[1,0,id]])
    assert.deepEqual(events('hit').map(h=>[h.mob,h.kill]),[[e.id,true]])
  }
})

test('a delayed payload uses gear and elemental resonance captured before a slot swap',()=>{
  for(const resonant of [false,true]){
    const {r,p,command,step,events,mob}=liveArmory(5),e=mob(20,-20)
    p.gear[0]={gun:5,level:2,rarity:2,affix:1}
    p.gear[2]={gun:2,level:0,rarity:2,affix:2}
    p.resonance=resonant?{mode:'element',slots:[0,2]}:null
    e.status={element:'frost',by:p.id,until:8}
    const expected=Math.round(gearDamage(p)*(1+(resonant?lootTuning.elementDamage:0))*1.24*1.16)
    command({fire:true,pitch:.3})
    command({gun:1});assert.equal(p.gun,1)
    assert.equal(events('hit').length,0)
    step(51)
    assert.deepEqual(events('hit').map(h=>[h.mob,h.d,h.element,h.reaction]),[[e.id,expected,'ember','flashover']])
    assert.deepEqual(events('blast').map(b=>[b.gun,b.serial]),[[5,1]])
    assert.equal(e.tag.g,5);assert.equal(r.weaponEffects.length,0);assert.equal(p.shots,1)
  }
})

test('centered primary resolves the first reachable field target, and a denied bell does not eat the shot',()=>{
  for(const [scenario,lensZ,orbZ,want] of [
    ['open',-12,-14,'hunt'],['open',-12,-5,'intercept'],['open',-5,-13,'chip'],
    ['blocked ring',-12,-14,'chip'],['blocked ring',-16,-12,'intercept'],
    ['blocked ring',null,null,'hit'],['cover',-12,-14,null],['body',-12,-14,'hit']
  ]){
    const {map,r,p,command,events,mob}=liveArmory(4)
    map.trails=[{side:1,x:p.x,site:1,bell:{x:p.x,y:EYE,z:-8}}]
    if(scenario==='blocked ring')map.blocks=[stone(20,-23,7,19,.5),stone(20,23,7,19,.5)]
    if(scenario==='cover')map.blocks=[stone(20,-4)]
    const e=mob(20,scenario==='body'?-4:-21)
    const lens=lensZ&&{type:'prism',id:r.uid(),x:p.x,y:EYE,z:lensZ,facets:2,to:p.id}
    const orb=orbZ&&{id:r.uid(),x:p.x,y:EYE,z:orbZ,seek:p.id,vx:0,vy:0,vz:0}
    if(lens)r.danger.push(lens)
    if(orb)r.projectiles.push(orb)
    const before=p.ammo[0]
    command({fire:true})
    assert.deepEqual(r.events.map(e=>e.type).filter(type=>['hunt','chip','intercept','hit'].includes(type)),want?[want]:[],scenario)
    assert.equal(!!r.hunt,want==='hunt');assert.equal(e.hp<e.max,want==='hit')
    if(lens)assert.equal(lens.facets,want==='chip'?1:2)
    if(orb)assert.equal(r.projectiles.includes(orb),want!=='intercept')
    assert.deepEqual(events('shot').map(s=>[s.hit,s.serial,s.weapon]),[[!!want,1,4]])
    assert.equal(p.ammo[0],before-1);assert.equal(p.hits,want?1:0)
    if(scenario==='cover')close(events('shot')[0].to.z,-3.98)
  }
})

test('a missed burst opener still follows live aim, but follow-ups cannot wake a sentry',()=>{
  const {p,command,step,events,mob}=liveArmory(8)
  const active=mob(23,-12),sentry=mob(17,-12,{post:2}),ammo=p.ammo[0]
  command({fire:true})
  assert.deepEqual(events('shot').map(s=>[s.serial,s.hit]),[[1,false]])
  aimAt(p,weak(active));step(3)
  aimAt(p,weak(sentry));step(3)
  assert.deepEqual(events('hit').map(e=>e.mob),[active.id]);assert.equal(sentry.post,2);assert.equal(sentry.hp,sentry.max)
  assert.deepEqual(events('bolt').map(e=>e.serial),[1,1])
  assert.equal(p.hits,1);assert.equal(p.shots,1);assert.equal(p.ammo[0],ammo-1)
})

test('full charge pierces an entire column, bursts just once and shields untouched posts and cover',()=>{
  for(const charged of [false,true]){
    const {mob,p,hits,fire,fx}=arena(3,{blocks:[stone(0,-17)]})
    const front=mob(0,-8),middle=mob(0,-11),last=mob(0,-14),flank=mob(1.65,-8)
    mob(0,-19);mob(-1.5,-8,{post:1})
    p.weaponCharge=charged?1:.82
    aimAt(p,weak(front));fire()
    assert.equal(hits[0].crit,true)
    assert.deepEqual(hits.map(h=>h.id),charged?[front.id,middle.id,last.id,flank.id]:[front.id])
    assert.equal(fx('blast').length,Number(charged))
  }
})

test('gravity works on a planted lob before detonation but never pulls bosses, posts or through cover',()=>{
  const {p,mob,fire,step,arms,hits}=arena(5,{blocks:[stone(0,-5,6)]})
  const e=mob(4,-3),post=mob(-4,-3,{post:1}),boss=mob(3,-3,{kind:'titan'}),covered=mob(0,-6)
  p.pitch=-.46;fire();step(26)
  assert.equal(arms()[0].well,true);assert.equal(e.x,4)
  step(24);assert.ok(e.x<1.5);assert.equal(hits.length,0)
  assert.deepEqual([boss.x,post.x,covered.z],[3,-4,-6])
  step();assert.ok(hits.some(h=>h.id===e.id))
  assert.ok(!hits.some(h=>h.id===covered.id||h.id===post.id))
})

test('homing seals stack per caster, expire and detonate once on visible targets only',()=>{
  const {p,r,mob,fire,step,ally,fx}=arena(6),other=ally(),e=mob(0,-7)
  for(const q of [p,p,p,p,other]){fire(false,q);step(28)}
  assert.deepEqual(sigils(e,r.time),{[p.id]:3,[other.id]:1})
  r.map.blocks.push(stone(0,-3))
  fire(true);step(10)
  assert.equal(fx('blast').length,0)
  r.map.blocks=[];fire(true)
  assert.deepEqual(sigils(e,r.time),{[other.id]:1})
  fire(true)
  assert.equal(fx('blast').filter(b=>b.mode==='sigil').length,1)
  step(245);assert.equal(sigils(e,r.time),undefined)
  fire(true,other)
  assert.equal(fx('blast').filter(b=>b.mode==='sigil').length,1)
})

test('crescent cuts a firing lane, parries a seeker and spends three charges on visible foes',()=>{
  const {p,r,mob,fire,step,hits,fx}=arena(9,{blocks:[stone(0,-12,5)]})
  const foes=[mob(0,-5),mob(-1.35,-5),mob(1.35,-5),mob(0,-8)]
  mob(0,-14);mob(1,-6,{post:1})
  const orb={x:1.1,y:EYE,z:-2,seek:1},blocked={x:0,y:EYE,z:-12.35}
  r.projectiles.push(orb,blocked)
  fire();step(18)
  assert.deepEqual(new Set(hits.map(h=>h.id)),new Set(foes.map(e=>e.id)))
  assert.equal(p.edge,3);assert.equal(fx('intercept').length,1)
  assert.equal(fire(true),true);assert.equal(p.edge,0)
  assert.equal(fx('bolt').filter(b=>b.mode==='blade-rain').length,4)
  step(60);assert.deepEqual(r.projectiles,[blocked])
})

test('secondary after a hit by a holstered blade cannot borrow sword charge',()=>{
  const {p,mob,fire,step,hits}=arena(9)
  mob(0,-5);fire();p.gun=0;step(24)
  assert.equal(hits.length,1);assert.ok(!p.edge)
})

test('shell reload can fire with the first shell and only the full magazine grants reload credit',()=>{
  const {p}=liveArmory(9)
  p.gun=1;p.ammo[1]=0
  assert.equal(cycle(p,IDLE),RELOAD)
  let fired=false
  for(let i=0;i<25;i++){
    const flags=cycle(p,{fire:true})
    assert.equal(flags&RELOADED,0)
    if(flags&FIRE){fired=true;break}
  }
  assert.ok(fired);assert.equal(p.ammo[1],0);assert.equal(p.reload,0)
  let credits=0
  for(let i=0;i<220;i++)if(cycle(p,IDLE)&RELOADED)credits++
  assert.equal(credits,1);assert.equal(p.ammo[1],cap(p))
})

test('point blank scatter returns actual pellet contacts and pushes a live target up to cover',()=>{
  const {p,mob,map,events,command}=liveArmory(5)
  p.gun=1
  const e=mob(20,-3,{phase:'move',elite:false})
  map.blocks.push(stone(20,-4.3))
  command({fire:true})
  assert.ok(e.z< -3.3&&e.z> -4.3)
  const pellets=events('shot')[0].pellets
  assert.equal(pellets.length,5);assert.equal(new Set(pellets.map(v=>v.x)).size,5)
  for(const contact of pellets)assert.ok(contact.z>=-4.3)
})

test('beam locks heat up on completed repeated channels, reset on release and cool down passively',()=>{
  const {p,mob,command,r,events}=liveArmory(11)
  mob(20,-5)
  function frames(n,input){
    while(n--){r.time+=DT;r.t++;command(input);stepWeaponActions(r)}
  }
  frames(148,{fire:true,held:true})
  const shots=events('shot')
  assert.deepEqual(shots.map(s=>s.heat),[0,1/3,2/3,1,1])
  const first=events('hit')
  assert.ok(first[12].d>first[4].d)
  const energy=p.ammo[0]
  frames(64,{})
  assert.ok(p.ammo[0]>energy)
  frames(1,{fire:true})
  assert.equal(events('shot').at(-1).heat,0)
})

test('a completed manual vent on one or two cells empowers fire, unlike overflow or early reload',()=>{
  for(const cells of [0,1,2,3]){
    const {p,mob,events,command,step}=liveArmory(11)
    mob(20,-6);p.ammo[0]=cells
    command({reload:true})
    assert.equal(p.vent,0);assert.ok(p.reload)
    step(100);assert.equal(p.ammo[0],cap(p))
    command({fire:true})
    const perfect=cells===1||cells===2
    assert.equal(events('shot')[0].vent,perfect)
    assert.equal(events('hit')[0].d,Math.round(guns[11].dmg*.97*(perfect?1.35:1)))
    step(150);assert.equal(p.vent,0)
  }
})

test('fast beams complete four pulses in one cell without overlapping the next channel',()=>{
  const {p,mob,command,r,events}=liveArmory(11)
  p.mods[2]=3
  mob(20,-6)
  for(let n=0;n<115;n++){
    r.t++;r.time+=DT;command({fire:true,held:true});stepWeaponActions(r)
    assert.ok(r.weaponEffects.length<=1)
  }
  const first=events('hit')[0].activation
  assert.equal(events('hit').filter(e=>e.activation===first).length,4)
  assert.equal(events('shot')[3].heat,1)
})

test('interrupted vent, automatic empty vent and off-hand reload never confer the active bonus',()=>{
  for(const cause of ['empty','swap','supply']){
    const {p,mob,step,command}=liveArmory(11)
    mob(20,-6)
    p.ammo[0]=cause==='empty'?0:2
    command({reload:cause!=='empty'})
    assert.equal(p.venting,cause!=='empty')
    if(cause==='swap')command({gun:1})
    if(cause==='supply')p.ammo[0]=cap(p)
    if(cause==='empty')p.ammo[0]=1
    step(140)
    assert.equal(p.vent,0)
  }
})

test('complete shell reload remembers an empty start exactly once for reload relics',()=>{
  const {p,events,command,step,mob}=liveArmory(9)
  p.gun=1;p.mods[26]=1;p.ammo[1]=0
  mob(20,-6,{phase:'move'})
  command({reload:true});step(28);assert.ok(p.ammo[1]>0)
  assert.equal(events('confluence').length,0)
  step(180)
  assert.equal(events('confluence').filter(f=>f.label.includes('紧膛')).length,1)
  assert.equal(events('hit').filter(f=>f.source==='confluence').length,2)
})

test('holstering a partial shell reload transfers the remaining shells instead of granting a free magazine',()=>{
  const {p}=liveArmory(9)
  p.gun=1;p.ammo[1]=0
  for(const item of p.gear)item.rarity=2
  p.resonance={mode:'reload',slots:[0,1]}
  cycle(p,{reload:true})
  const shell=p.reload
  cycle(p,{gun:0})
  assert.ok(p.backgroundReload[1]>shell*6)
  for(let n=0;n<30;n++)cycle(p,IDLE)
  assert.equal(p.ammo[1],0)
  for(let n=0;n<130;n++)cycle(p,IDLE)
  assert.equal(p.ammo[1],cap(p,1))
})
