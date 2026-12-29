import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {stepThreats} from '../server/fields.js'
import {stepWeaponActions,weaponTraces} from '../server/weapon-actions.js'
import {DT,EYE,IDLE,angle} from '../shared/rules.js'
import {guns} from '../shared/weapons.js'
import {specialForks} from '../shared/special-forks.js'
import {torsoHeight} from '../shared/guardians.js'

const sight=(x=0,z=-10)=>({x,y:EYE,z})
const center=e=>({x:e.x,y:e.y+torsoHeight(e),z:e.z})
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' vs '+y)

// Use ordinary held commands, cooldowns, clips, collision and damage. Keep
// enemies stationary so movement and sight lines are deliberate per trial.
function range(id,branch){
  const r=new Run('FORK',false,420)
  const p=r.join('first',0,[id,0,1]),q=r.join('second',0,[id,0,1])
  r.start()
  Object.defineProperty(r,'map',{value:{w:80,d:100,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],drops:[],group:2,time:1,t:60,hitRand:()=>1})
  for(const player of r.players)Object.assign(player,{x:0,y:0,z:0,yaw:0,pitch:0,gun:0,forks:{[id]:branch}})
  const wall=(x,z,w=.05,d=1)=>r.map.blocks.push({x,z,w,d,h:6})
  const mob=(x,z,props={})=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,ar:0,sh:0,phase:'move',...props})
  const aim=(who,pos)=>({yaw:angle(who,pos),pitch:Math.atan2(pos.y-who.y-EYE,Math.hypot(pos.x-who.x,pos.z-who.z))})
  function tick(n=1,input=IDLE,who=p){
    while(n--){
      r.t++;r.time+=DT
      for(const player of r.online)r.control(player,player===who?input:IDLE)
      stepWeaponActions(r);stepThreats(r)
    }
  }
  function fire(pos=sight(),{alt=false,ads=false,who=p,draw=42}={}){
    while(who.refire>DT)tick()
    const input={...IDLE,...aim(who,pos),ads}
    const bow=id===14&&!alt
    if(bow)tick(draw,{...input,held:true,fire:true},who)
    const ammo=who.ammo[0],serial=who.shots
    r.control(who,{...input,at:r.t,n:who.ack+1,fire:!bow&&!alt,release:bow,alt})
    assert.equal(who.shots,serial+1)
    assert.equal(who.ammo[0],ammo-(alt?guns[id].alt.ammo:1))
  }
  const events=type=>r.events.filter(h=>h.type===type)
  const traces=(mode,who=p)=>weaponTraces(r).filter(t=>t.mode===mode&&t.by===who.id)
  const cues=(who=p)=>{
    const all=events('fork').filter(f=>f.by===who.id)
    for(const h of all){
      assert.equal(h.weapon,id);assert.equal(h.branch,branch)
      for(const v of [h.pos,h.to].filter(Boolean))assert.ok([v.x,v.y,v.z].every(Number.isFinite))
    }
    return all
  }
  return {r,p,q,mob,wall,aim,tick,fire,events,traces,cues}
}

test('each special weapon has two distinct compact camp choices',()=>{
  const all=Object.values(specialForks).flat()
  assert.equal(new Set(all.map(f=>f.id)).size,12)
  for(let i=12;i<=17;i++){
    assert.equal(specialForks[i].length,2)
    for(const f of specialForks[i]){
      assert.match(f.id,/^[a-z]+$/)
      assert.match(f.color,/^#[0-9a-f]{6}$/i)
      assert.ok(f.short.length<=10&&f.short.length>=6)
      assert.ok(f.tip.length>=26&&f.tip.length<=38)
    }
  }
})

test('beacon follows ADS, then resumes nearest-target fire on release or loss of sight',()=>{
  const {p,fire,mob,aim,tick,wall,events,cues,traces}=range(13,'beacon')
  fire()
  const near=mob(2,-10),far=mob(0,-19)
  const hold={...IDLE,...aim(p,center(far)),ads:true}
  tick(12,hold);tick(30);tick(60,hold)
  wall(0,-15,1,.1);tick(60,hold)
  assert.deepEqual(events('hit').map(h=>h.mob),[far.id,near.id,far.id,far.id,near.id,near.id])
  assert.equal(traces('sentry')[0].left,0)
  assert.equal(cues().length,2)
})

test('beacon cannot retarget from a holstered gun, through cover or onto an untouched post',()=>{
  for(const reason of ['swap','cover','post']){
    const {p,fire,mob,aim,tick,wall,events,cues}=range(13,'beacon')
    fire()
    const near=mob(2,-9),far=mob(-6,-18)
    if(reason==='post')far.post=2
    if(reason==='swap')p.gun=1
    if(reason==='cover')wall(-3,-13.5,.3,.3)
    tick(12,{...IDLE,...aim(p,center(far)),ads:true})
    assert.equal(events('hit')[0].mob,near.id)
    assert.equal(cues().length,0)
  }
})

test('barrage trades blast radius for the open channel between two visible, owned turrets',()=>{
  for(const mode of ['active','blocked','foreign','stock']){
    const {p,q,fire,mob,tick,wall,traces,events,cues}=range(13,mode==='stock'?undefined:'barrage')
    const z=-Math.sqrt(45)
    fire(sight(-6,z));fire(sight(6,z),{who:mode==='foreign'?q:p});tick(63)
    const middle=mob(0,z),side=mob(-10,z),under=mob(-6,z)
    if(mode==='blocked')wall(1,z)
    fire(sight(),{alt:true})
    assert.equal(middle.hp<5000,mode==='active')
    assert.equal(side.hp<5000,mode!=='active')
    assert.equal(events('hit').filter(h=>h.mob===under.id).length,1)
    assert.ok(events('blast').every(h=>h.r===(mode==='active'?3.5:5)))
    assert.equal(traces('sentry',q).length,mode==='foreign'?1:0)
    assert.equal(cues().length,mode==='active'?1:0)
  }
})

test('crossbow rotates a full draw at the first body and clips the transverse ice line at walls',()=>{
  const {fire,mob,wall,traces,tick,cues}=range(14,'crossbow')
  const first=mob(0,-12),side=mob(4,-12),blocked=mob(-4,-12),behind=mob(.6,-18)
  wall(-2,-12)
  fire(center(first))
  const [wire]=traces('frost-wire')
  close(wire.z,-12);close(wire.to.z,-12)
  assert.ok(wire.x>-2&&wire.to.x>5)
  tick(2)
  assert.equal(side.phase,'stun')
  assert.equal(blocked.hp,5000)
  assert.equal(behind.phase,'move')
  assert.equal(cues().length,1)
})

test('a short draw, clear miss or distant hit retains the ordinary bow behaviour',()=>{
  for(const mode of ['partial','miss','far']){
    const {fire,mob,traces,cues}=range(14,'crossbow')
    const e=mob(mode==='miss'?6:0,mode==='far'?-41:-12)
    fire(mode==='miss'?sight():center(e),{draw:mode==='partial'?8:42})
    const [wire]=traces('frost-wire')
    if(mode==='partial')assert.equal(wire,undefined)
    else {close(wire.x,0);close(wire.to.x,0)}
    assert.equal(cues().length,0)
  }
})

test('shatter consumes only the shooter’s touched wire once, beyond the fan but not through cover',()=>{
  const {q,fire,mob,wall,traces,tick,cues}=range(14,'shatter')
  const first=mob(0,-10),open=mob(2.98,-10),covered=mob(-2.98,-10)
  wall(-2.4,-10)
  fire(center(first));tick(2)
  fire(center(first),{alt:true,who:q})
  assert.equal(open.hp,5000)
  assert.equal(traces('frost-wire').length,1)
  fire(center(first),{alt:true})
  assert.ok(open.hp<5000);assert.equal(covered.hp,5000)
  assert.equal(traces('frost-wire').length,0)
  const once=open.hp
  fire(center(first),{alt:true})
  assert.equal(open.hp,once)
  assert.equal(cues().length,1)
  assert.equal(cues(q).length,0)
})

test('rebound spends at most its first two real intercepts and never fires at foes behind the shield',()=>{
  for(const blocked of [false,true]){
    const {r,fire,mob,wall,traces,tick,events,cues}=range(15,'rebound')
    fire(sight(),{alt:true})
    const front=mob(0,-8),back=mob(0,-2),post=mob(0,-5,{post:1})
    if(blocked)wall(0,-6,1,.1)
    const [shield]=traces('bulwark')
    r.projectiles=Array.from({length:6},()=>({x:0,y:EYE,z:shield.z-.5,vx:0,vy:0,vz:60,ttl:1}))
    tick()
    assert.equal(events('intercept').length,6)
    assert.equal(events('hit').length,blocked?0:2)
    assert.equal(front.hp<5000,!blocked)
    assert.equal(back.hp,5000);assert.equal(post.hp,5000)
    assert.equal(cues().length,blocked?0:2)
    assert.equal(traces('bulwark').length,0)
  }
})

test('breach needs ADS, centre contact across the owner’s barrier and a staggerable target',()=>{
  for(const mode of ['valid','hip','foreign','short','elite','side','blocked']){
    const {p,q,mob,fire,traces,cues,wall}=range(15,'breach')
    fire(sight(),{alt:true})
    const e=mob(mode==='side'?9:0,mode==='short'?-2:-8,{elite:mode==='elite'})
    if(mode==='blocked')wall(0,-5,1,.1)
    fire(center(e),{ads:mode!=='hip',who:mode==='foreign'?q:p})
    assert.equal(e.phase==='stun',mode==='valid',mode)
    assert.equal(traces('bulwark')[0].left,mode==='valid'?5:6)
    assert.equal(cues().length,mode==='valid'?1:0)
  }
})

test('smelt detonates exactly three existing marks on a single host, without delayed duplicate damage',()=>{
  const {fire,mob,events,traces,tick,cues}=range(16,'smelt')
  const first=mob(0,-10),side=mob(2,-10)
  fire(center(first));fire(center(first))
  assert.equal(traces('brand').length,2)
  assert.equal(events('blast').length,0)
  fire(center(first))
  assert.equal(traces('brand').length,0)
  assert.equal(events('blast').length,3)
  const splash=events('hit').filter(h=>h.mob===side.id)
  assert.equal(splash.length,3)
  assert.equal(new Set(splash.map(h=>h.activation)).size,3)
  assert.equal(cues().length,1)
  const hp=side.hp
  tick(120)
  assert.equal(side.hp,hp)
})

test('smelt does not pool teammate marks, distinct enemies or expired brands',()=>{
  for(const reason of ['peer','other','late']){
    const {p,q,fire,mob,tick,cues,events}=range(16,'smelt')
    const first=mob(0,-10),side=mob(4,-10)
    fire(center(first));fire(center(first))
    if(reason==='late')tick(75)
    fire(center(reason==='other'?side:first),{who:reason==='peer'?q:p})
    assert.equal(cues().length+cues(q).length,0)
    assert.equal(events('blast').length,reason==='late'?1:0)
  }
})

test('wildfire widens spread brands only, surrendering single-neighbor transmission',()=>{
  for(const mode of ['split','same','hidden','stock']){
    const {fire,mob,wall,events,cues}=range(16,mode==='stock'?undefined:'wildfire')
    const left=mob(-3,-10),right=mob(3,-10)
    fire(center(left));fire(center(mode==='same'?left:right))
    if(mode==='hidden')wall(1.5,-5)
    const splash=mob(-6.75,-10),second=mob(8.5,-10)
    fire(sight(),{alt:true})
    assert.ok(events('blast').length>0)
    assert.ok(events('blast').every(h=>h.r===(mode==='split'?4:2.8)))
    assert.equal(cues().length,mode==='split'?2:0)
    if(mode==='split'){
      assert.ok(splash.hp<5000)
      assert.equal(second.hp,5000)
      assert.equal(events('bolt').length,0)
    }else assert.ok(events('bolt').length>0)
  }
})

test('undertow teleports only the blast, spends the original stack and does not reach back to the caster',()=>{
  const {fire,mob,traces,events,cues}=range(17,'undertow')
  const target=mob(0,-18)
  for(let n=0;n<3;n++)fire(center(target))
  const inRange=mob(5,-18),outside=mob(7,-18),local=mob(3,-3)
  fire(sight(),{alt:true})
  assert.equal(traces('twin').length,0)
  assert.deepEqual(events('blast')[0].pos,center(target))
  assert.equal(events('blast')[0].r,6)
  assert.ok(inRange.hp<5000)
  assert.equal(outside.hp,5000)
  assert.equal(local.hp,5000)
  assert.equal(target.phase,'stun')
  assert.equal(cues().length,1)
  fire(sight(),{alt:true})
  assert.ok(local.hp<5000)
  assert.equal(events('blast')[1].r,9)
  assert.equal(cues().length,1)
})

test('undertow cannot displace the blast onto distant, blocked, incomplete or other-player marks',()=>{
  for(const reason of ['far','cover','short','other','late']){
    const {p,q,mob,fire,wall,events,tick,cues}=range(17,'undertow')
    const target=mob(0,reason==='far'?-25:-16)
    for(let n=0;n<(reason==='short'?2:3);n++)fire(center(target))
    if(reason==='cover')wall(0,-9,1,.1)
    if(reason==='late')tick(70)
    const hp=target.hp,local=mob(2,-3)
    fire(sight(),{alt:true,who:reason==='other'?q:p})
    assert.equal(events('blast')[0].r,9)
    assert.equal(target.hp,hp)
    assert.ok(local.hp<5000)
    assert.equal(cues().length+cues(q).length,0)
  }
})

test('drift passes half of the last stack into the next hit, briefly freezes the first foe and never chains from a miss',()=>{
  for(const reason of ['shift','miss','far','blocked','late','elite']){
    const {mob,fire,tick,traces,wall,cues}=range(17,'drift')
    const old=mob(-2,-10,{elite:reason==='elite'}),next=mob(reason==='far'?7:3,-10)
    for(let n=0;n<6;n++)fire(center(old))
    if(reason==='miss')fire(sight(12))
    if(reason==='late')tick(70)
    if(reason==='blocked')wall(0,-10)
    fire(center(next))
    const passed=['shift','elite'].includes(reason)
    assert.equal(traces('twin').length,1)
    assert.equal(traces('twin')[0].r,passed?4:1)
    assert.equal(old.phase==='stun',reason==='shift')
    assert.equal(cues().length,passed?1:0)
  }
})

test('a delayed fork cannot be activated by changing the branch after firing or spending a stale item',()=>{
  for(const mode of ['new','remove','gear','offline']){
    const {p,mob,fire,tick,events,cues,aim}=range(13,mode==='new'?undefined:'beacon')
    fire()
    const near=mob(2,-9),far=mob(0,-18)
    if(mode==='new')p.forks[13]='beacon'
    if(mode==='remove')delete p.forks[13]
    if(mode==='gear')p.gear[0]={...p.gear[0]}
    if(mode==='offline')p.online=false
    tick(16,{...IDLE,...aim(p,center(far)),ads:true})
    if(['new','remove'].includes(mode))assert.equal(events('hit')[0].mob,near.id)
    else assert.equal(events('hit').length,0)
    assert.equal(cues().length,0)
  }
})

test('late changes do not upgrade a previously deployed turret pair, barrier or stack of marks',()=>{
  for(const [id,branch] of [[13,'barrage'],[14,'shatter'],[15,'breach'],[16,'smelt'],[16,'wildfire'],[17,'undertow'],[17,'drift']]){
    const {p,mob,fire,tick,cues}=range(id)
    const a=mob(0,-12),b=mob(4,-12)
    if(id===13){fire(sight(-6));fire(sight(6))}
    if(id===14){fire(center(a));tick(1)}
    if(id===15)fire(sight(),{alt:true})
    if(id===16){fire(center(a));fire(center(branch==='smelt'?a:b))}
    if(id===17)for(let i=0;i<3;i++)fire(center(a))
    p.forks[id]=branch
    if(branch==='drift')fire(center(b))
    else if(branch==='breach'||branch==='smelt')fire(center(a),{ads:true})
    else fire(sight(),{alt:true})
    assert.equal(cues().length,0,branch)
  }
})

test('a volley can cash out one ice line only; two touched targets cannot duplicate a frost inscription',()=>{
  const {p,mob,fire,tick,events,traces,cues}=range(14,'shatter')
  const first=mob(0,-9),second=mob(.91,-9)
  p.gear[0]={gun:14,level:0,rarity:3,affix:9}
  p.runes=1<<4
  fire(center(first));tick(2)
  assert.equal(second.phase,'stun')
  fire(center(first));tick(2)
  assert.equal(traces('frost-wire').length,2)
  fire(center(first),{alt:true})
  assert.equal(traces('frost-wire').length,1)
  assert.equal(cues().length,1)
  assert.equal(events('hit').filter(h=>h.source==='arc').length,1)
})

test('rebound never repeats the legendary arc or a perk for a secondary shield hit',()=>{
  const {p,r,mob,fire,tick,traces,events,cues}=range(15,'rebound')
  p.gear[0]={gun:15,level:0,rarity:3,affix:6}
  p.runes=1;p.arcHits=3
  mob(0,-10);mob(2,-10);mob(-2,-10)
  fire(sight(),{alt:true})
  const [shield]=traces('bulwark')
  r.projectiles=Array.from({length:4},()=>({x:0,y:EYE,z:shield.z-.5,vx:0,vy:0,vz:60,ttl:1}))
  tick()
  assert.equal(events('hit').length,2)
  assert.equal(events('hit').filter(h=>h.source==='arc').length,0)
  assert.equal(p.arcHits,3)
  assert.equal(cues().length,2)
})
