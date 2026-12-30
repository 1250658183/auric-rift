import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DT,EYE,FIRE,cycle} from '../shared/rules.js'
import {guns,equippedGun} from '../shared/weapons.js'
import {target} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'
import {Run} from '../server/run.js'
import {fireWeapon} from '../server/arsenal.js'
import {stepWeaponActions} from '../server/weapon-actions.js'

function arena(id,runes){
  const r=new Run('RUNES',true,310),p=r.join('墨',0,[id,0,2])
  r.start();weaponBench(r)
  Object.defineProperty(r,'map',{value:{w:64,d:160,heart:10,blocks:[],pads:[]}})
  Object.assign(r,{events:[],enemies:[],danger:[],projectiles:[],group:2,time:1,t:60,hitRand:()=>1})
  Object.assign(p,{x:0,y:0,z:0,yaw:0,pitch:0,gun:0,rank:0,kit:0,runes,weaponHeld:true})
  r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{
    hp:5000,max:5000,sh:0,ar:0,phase:'move',...props})
  const fire=(alt=false)=>{
    const charge=!alt&&['charge','longbow'].includes(equippedGun(p).primary)
    if(charge){p.charging=true;p.weaponCharge=1}
    p.refire=0
    return cycle(p,alt?{alt:true}:charge?{release:true}:{fire:true},DT,
      (g,other,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},g,other,commit))
  }
  const step=n=>{while(n--){r.t++;r.time+=DT;stepWeaponActions(r)}}
  const hits=source=>r.events.filter(h=>h.type==='hit'&&(!source||h.source===source))
  return {r,p,mob,fire,step,hits}
}
function boosted(actual,base,factor){
  assert.ok(base>0&&Math.abs(actual-base*factor)<=1.2,base+' × '+factor+' ≈ '+actual)
}

for(const id of [4,7,11,12,15]){
  test(guns[id].name+' inherits electric shield damage independent of grip, with no unshielded bonus',()=>{
    const shot=(runes,sh)=>{
      const {mob,fire,hits}=arena(id,runes)
      mob(0,-8,{sh})
      assert.ok(fire()&FIRE)
      return hits('gun')[0].d
    }
    boosted(shot(2,2000),shot(0,2000),1.2)
    assert.equal(shot(62,0),shot(0,0))
  })
}

test('four tether activations count once each across pulses; arcs use exposed nearby targets, never posts',()=>{
  const {r,p,mob,fire,step,hits}=arena(11,1)
  const root=mob(0,-8),near=mob(3,-8),far=mob(10,-8),post=mob(1,-8,{post:2}),hidden=mob(-2,-8)
  r.map.blocks.push({x:-1,z:-8,w:.1,d:1,h:4})
  p.bursts=3;p.yaw=1;fire();step(40)
  assert.equal(p.arcHits,0)
  p.yaw=0
  for(let i=0;i<4;i++){
    fire();step(40)
    assert.equal(p.arcHits,(i+1)%4)
    assert.equal(hits('arc').length,i<3?0:2)
  }
  assert.equal(hits('gun').length,16)
  assert.deepEqual(hits('arc').map(h=>[h.mob,h.d]),[[near.id,44],[far.id,44]])
  assert.ok(hits('arc').every(h=>h.target===root.id&&h.activation===hits('gun').at(-1).activation))
  assert.equal(post.hp,5000);assert.equal(hidden.hp,5000)
  assert.equal(p.bursts,3)
  p.gun=1;fire()
  assert.equal(p.bursts,4);assert.equal(p.arcHits,0)
  p.arcHits=3;r.player(p);assert.equal(p.arcHits,0)
})

for(const id of [5,8,10,13,16]){
  test(guns[id].name+' snapshots fire ADS and triggers one local explosion per activation',()=>{
    const shot=(runes,ads)=>{
      const {p,mob,fire,step,hits}=arena(id,runes)
      mob(0,-6);mob(2,-6)
      p.ads=ads
      if(id===5||id===10)p.pitch=id===10?-.1:-.2
      assert.ok(fire()&FIRE)
      p.ads=!ads;p.runes=0
      step(145)
      return hits
    }
    const plain=shot(0,true),boost=shot(12,true)
    boosted(boost('gun')[0].d,plain('gun')[0].d,1.15)
    assert.equal(shot(8,false)('gun')[0].d,plain('gun')[0].d)
    assert.equal(boost('blast').length,1)
    assert.equal(boost('blast')[0].d,Math.round(55*1.16))
    assert.equal(boost('blast')[0].activation,boost('gun')[0].activation)
  })
}

test('sentry keeps launch origin, ADS, slot and runes when its owner moves and switches guns',()=>{
  const {p,mob,fire,step,hits}=arena(13,12)
  mob(0,-7);mob(3,-7)
  p.ads=true;fire()
  p.ads=false;p.runes=0;p.z=50;p.gun=1;p.kit++
  step(180)
  assert.equal(hits('gun').length,6)
  assert.ok(hits('gun').every(h=>h.d===Math.round(guns[13].dmg*1.15*1.16)&&h.weapon===13&&h.gun===0&&h.kit===0))
  assert.equal(hits('blast').length,1)
})

test('a fire burst that misses its opener can ignite once on a later valid round; walls shield neighbors',()=>{
  const {r,p,mob,fire,step,hits}=arena(8,4)
  mob(0,-7);const neighbor=mob(2,-7),covered=mob(-2,-7)
  r.map.blocks.push({x:-1,z:-7,w:.1,d:1,h:4})
  p.yaw=1;fire();assert.equal(hits().length,0)
  p.yaw=0;step(7)
  assert.equal(hits('gun').length,2)
  assert.deepEqual(hits('blast').map(h=>h.mob),[neighbor.id])
  assert.equal(covered.hp,5000)
})

for(const id of [3,6,9,14,17]){
  test(guns[id].name+' inherits distance on primary and one frost arc per successful alternate',()=>{
    const shot=(runes,alt,z)=>{
      const {p,mob,fire,step,hits}=arena(id,runes)
      mob(0,z);mob(3,z)
      p.edge=3
      fire(alt);step(60)
      return hits
    }
    const near=shot(48,false,-6),far=shot(48,false,-16)
    assert.equal(near('gun')[0].d,shot(0,false,-6)('gun')[0].d)
    boosted(far('gun')[0].d,shot(0,false,-16)('gun')[0].d,1.22)
    assert.equal(far('arc').length,0)
    const alt=shot(48,true,-6)
    assert.equal(alt('arc').length,1)
    assert.equal(alt('arc')[0].d,Math.round(65*.96))
    assert.equal(alt('arc')[0].activation,alt('gun')[0].activation)
  })
}

test('homing frost checks launch distance, not the shooter’s position when the projectile arrives',()=>{
  const {p,mob,fire,step,hits}=arena(6,32)
  mob(0,-20);fire();p.z=-18;p.gun=1;p.runes=0
  step(45)
  assert.equal(hits('gun')[0].d,Math.round(guns[6].dmg*1.22*.96))
})

test('chain weapon hops, legendary arcs and inscriptions have separate, nonrecursive budgets',()=>{
  const {p,mob,fire,hits}=arena(4,3)
  p.gear[0]={gun:4,level:0,rarity:3,affix:6}
  p.arcHits=3
  mob(0,-7,{sh:1000});mob(1,-7);mob(2,-7)
  fire()
  assert.equal(hits('gun').length,3)
  assert.equal(hits('arc').filter(h=>!h.mechanism).length,2)
  assert.equal(hits('arc').filter(h=>h.mechanism===6).length,2)
  assert.equal(new Set(hits().map(h=>h.activation)).size,1)
  assert.equal(p.arcHits,0)
})

test('10 m ignition is inclusive, frost requires strictly over 15 m, and explosions cap at four neighbors',()=>{
  const eye={y:EYE-torsoHeight({kind:'guard'})}
  const cast=(id,d)=>{
    const {mob,fire,hits}=arena(id,4|32)
    mob(0,-d,eye)
    for(let i=1;i<=5;i++)mob(i*.7,-d,eye)
    fire()
    return hits
  }
  assert.equal(cast(16,10)('blast').length,4)
  assert.equal(cast(16,10.01)('blast').length,0)
  boosted(cast(17,15.01)('gun')[0].d,cast(17,15)('gun')[0].d,1.22)
})

test('remote sigil detonation cannot spend the frost arc before the real alternate projectile lands',()=>{
  const {p,mob,fire,step,hits}=arena(6,16)
  const mark=mob(0,-7)
  fire();step(20)
  assert.ok(mark.inscriptions.has(p.id))
  mark.x=-5
  const target=mob(0,-10),neighbor=mob(4,-10)
  fire(true)
  assert.equal(hits('gun').at(-1).mob,mark.id)
  assert.equal(hits('arc').length,0)
  step(28)
  const [arc]=hits('arc')
  assert.equal(hits('arc').length,1)
  assert.equal(arc.target,target.id)
  assert.equal(arc.mob,neighbor.id)
})

test('secondary brand explosions do not inherit ADS damage or pay a second ignition',()=>{
  const {mob,p,fire,step,hits}=arena(16,12)
  p.ads=true;mob(0,-8);mob(3.5,-8)
  fire();step(100)
  assert.equal(hits('gun').length,2)
  assert.equal(hits('gun')[0].d,Math.round(guns[16].dmg*1.15*1.16))
  assert.equal(hits('gun')[1].d,Math.round(guns[16].dmg*.72*1.16))
  assert.equal(hits('blast').length,1)
})
