import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {stepWeaponActions,weaponTraces} from '../server/weapon-actions.js'
import {DT,EYE,IDLE,angle} from '../shared/rules.js'
import {midForks} from '../shared/mid-forks.js'

const close=(actual,want,epsilon=1e-6)=>assert.ok(Math.abs(actual-want)<=epsilon,actual+' vs '+want)
const sight=(x,z)=>({x,y:EYE,z})
const aim=(p,to)=>({yaw:angle(p,to),pitch:Math.atan2(to.y-p.y-EYE,Math.hypot(to.x-p.x,to.z-p.z))})

// All comparisons use the real trigger, action queue, clip, item, hit ledger
// and geometry. Only AI, damage-over-time and uncontrolled movement are idle.
function range(id,branch){
  const r=new Run('PAIRED',false,806),p=r.join('A',0,[id,1,2]),q=r.join('B',0,[id,1,2])
  r.start();r.resetScene()
  Object.defineProperty(r,'map',{value:{w:70,d:80,blocks:[],pads:[]}})
  Object.assign(r,{t:0,time:0,events:[],hitRand:()=>1})
  for(const a of r.players)Object.assign(a,{gun:0,x:0,y:0,z:0,yaw:0,pitch:0,forks:branch?{[id]:branch}:{}})
  const add=(x,z,props={},kind='guard')=>Object.assign(r.spawn(kind,false,{x,z}),
    {hp:5000,max:5000,ar:0,sh:0,phase:'move',...props})
  const wall=(x,z,w=.12,d=.7)=>r.map.blocks.push({x,z,w,d,h:4})
  const events=type=>r.events.filter(h=>h.type===type)
  const hits=e=>events('hit').filter(h=>h.mob===e.id)
  const traces=()=>weaponTraces(r)
  function step(n,input={},who=p){
    while(n--){
      r.time=++r.t*DT
      for(const a of r.players)r.control(a,{...IDLE,yaw:a.yaw,pitch:a.pitch,ads:a.ads,...(a===who?input:{}),at:r.t,n:r.t})
      stepWeaponActions(r)
    }
  }
  function shoot(input={},who=p){
    const ammo=who.ammo[0],serial=who.shots
    step(1,{fire:!input.alt,...input},who)
    assert.equal(who.shots,serial+1);assert.equal(who.ammo[0],ammo-1)
  }
  function verify(){
    const cues=events('fork')
    const perActivation=new Map()
    for(const f of cues){
      assert.equal(f.weapon,id);assert.equal(f.branch,branch)
      const ticket=f.by+'/'+f.serial
      perActivation.set(ticket,(perActivation.get(ticket)??0)+1)
      assert.ok(perActivation.get(ticket)<=2)
      assert.ok([p.id,q.id].includes(f.by))
      for(const v of [f.pos,f.to].filter(Boolean))assert.ok([v.x,v.y,v.z].every(Number.isFinite))
    }
    for(const a of r.players)assert.equal(a.damage,events('hit').filter(h=>h.by===a.id).reduce((n,h)=>n+h.d,0))
    return cues
  }
  return {r,p,q,add,wall,shoot,step,hits,events,traces,verify}
}

test('weapons 8–11 expose independent branch pairs',()=>{
  assert.deepEqual([8,9,10,11].map(i=>midForks[i].map(f=>f.id).sort()),[
    ['rake','triple'],['orbit','skewer'],['ambush','daisy'],['conduct','grasp']
  ])
})

test('rake preserves the opening shot, offsets the two later rays by 0.13 rad and returns to a single line in ADS',()=>{
  for(const [branch,ads] of [[undefined,false],['rake',false],['rake',true]]){
    const {add,shoot,step,hits,events,verify}=range(8,branch)
    const d=12*Math.tan(.13),a=add(0,-12),b=add(-d,-12),c=add(d,-12)
    shoot({ads});step(2);assert.equal(hits(a).length,1)
    step(4)
    const wide=branch&&!ads
    assert.deepEqual([a,b,c].map(e=>hits(e).length),wide?[1,1,1]:[3,0,0])
    assert.equal(verify().length,wide?2:0)
    if(wide){
      const offsets=events('bolt').map(e=>angle(e.from,e.to)).sort((a,b)=>a-b)
      close(offsets[0],-.13);close(offsets[1],.13)
    }
    assert.equal(events('shot').length,1)
  }
})

test('triple bursts once after the third same-body hit, including the host and nearby visible bodies only',()=>{
  for(const mode of ['stock','stay','switch','miss']){
    const {p,add,shoot,step,hits,events,wall,verify}=range(8,mode==='stock'?undefined:'triple')
    const a=add(0,-12),b=add(2.65,-12),far=add(2.9,-12),hidden=add(-2,-12),post=add(-.9,-13,{post:1})
    wall(-1,-12)
    shoot()
    step(3,mode==='switch'?aim(p,sight(b.x,b.z)):mode==='miss'?{yaw:1}:{})
    step(2,{yaw:0})
    assert.equal(events('blast').length,0)
    step(1);step(12)
    const ok=mode==='stay'
    assert.equal(events('blast').length,+ok)
    assert.equal(verify().length,+ok)
    if(ok){close(events('blast')[0].r,2.8);assert.equal(hits(a).length,4)}
    assert.equal(hits(b).length,+(ok||mode==='switch'))
    assert.deepEqual([far,hidden,post].map(e=>hits(e).length),[0,0,0])
    assert.equal(events('shot').length,1)
  }
})

test('orbit trades the 18m path for a 10m turnaround, covering both wide wings and the parry lane',()=>{
  for(const branch of [undefined,'orbit']){
    const {r,add,shoot,step,hits,traces,events,verify}=range(9,branch)
    const side=add(2.35,-6),outside=add(-2.52,-6),far=add(0,-14)
    r.projectiles.push(sight(-2.35,-4),sight(2.51,-4))
    shoot()
    let reach=0
    for(let i=0;i<75;i++){
      step(1)
      const [blade]=traces()
      if(blade)reach=Math.max(reach,-blade.z)
    }
    close(reach,branch?10:18)
    assert.equal(events('intercept').length,branch?1:0)
    assert.deepEqual([side,outside,far].map(e=>hits(e).length),branch?[2,0,0]:[0,0,2])
    assert.equal(traces().length,0);verify()
  }
})

test('skewer spends two centre strikes per leg and relinquishes the stock 1.55m wing lane',()=>{
  for(const branch of [undefined,'skewer']){
    const {add,shoot,step,hits,verify}=range(9,branch)
    const row=[add(0,-4),add(0,-8),add(0,-12)],flank=add(1.1,-6)
    shoot();step(31)
    const count=()=>[...row,flank].map(e=>hits(e).length)
    assert.deepEqual(count(),branch?[1,1,0,0]:[1,0,0,1])
    step(40)
    assert.deepEqual(count(),branch?[1,2,1,0]:[1,0,1,2])
    verify()
  }
})

test('ambush ignores a near miss at 1.15m, then detonates within one metre and reaches a bystander at 3.7m',()=>{
  for(const branch of [undefined,'ambush']){
    const {add,shoot,step,hits,events,traces,verify}=range(10,branch)
    shoot({pitch:-.3});step(40)
    const [mine]=traces()
    close(mine.r,branch?1:1.6)
    const walker=add(1.15,mine.z,{},'hound'),bystander=add(-3.7,mine.z,{},'hound')
    step(1)
    assert.equal(events('blast').length,branch?0:1)
    walker.x=.3;step(1);step(6)
    assert.equal(events('blast').length,1);close(events('blast')[0].r,branch?4:3.3)
    assert.equal(hits(walker).length,1)
    assert.equal(hits(bystander).length,branch?1:0)
    assert.equal(traces().length,0);verify()
  }
})

test('daisy remote blast links one armed owned mine within 8m only when the pair and operator have clear lines',()=>{
  for(const mode of ['stock','pair','limit','ally','blocked','hidden','far','arming','changed']){
    const {r,p,q,wall,shoot,step,events,traces,verify,add,hits}=range(10,mode==='stock'?undefined:'daisy')
    p.x=-3
    shoot({pitch:-.3});step(50)
    const partner=mode==='ally'?q:p
    partner.x=mode==='far'?5.2:mode==='limit'?5:3
    if(mode==='changed')p.kit++
    shoot({pitch:-.3},partner);step(50)
    p.x=0
    const [first,second]=traces()
    assert.equal(traces().length,2)
    if(mode==='blocked')wall(0,first.z)
    if(mode==='hidden')wall(second.x/2,second.z/2,.34,.25)
    // Offset only the arming deadline to isolate the second mine's gate.
    if(mode==='arming')r.weaponEffects.find(f=>f.id===second.id).armAt=r.time+.2
    const a=add(first.x-2,first.z),b=add(second.x+2,second.z),outer=add(second.x+3.5,second.z)
    shoot({...aim(p,first),alt:true})
    step(2)
    const linked=mode==='pair'||mode==='limit'
    assert.equal(hits(a).length,1,mode)
    assert.equal(hits(b).length,+linked,mode)
    assert.equal(hits(outer).length,0,mode)
    if(linked)assert.notEqual(hits(a)[0].activation,hits(b)[0].activation)
    assert.equal(events('blast').length,linked?2:1,mode)
    assert.deepEqual(traces().map(f=>f.id),linked?[]:[second.id],mode)
    if(linked)assert.ok(events('blast')[1].r<events('blast')[0].r)
    assert.equal(verify().length,+linked)
  }
})

test('conduct needs a completed fourth pulse and strikes only two visible neighbors inside six metres',()=>{
  for(const mode of ['stock','complete','release','blocked']){
    const {add,shoot,step,wall,hits,verify}=range(11,mode==='stock'?undefined:'conduct')
    const a=add(0,-12),b=add(2,-12),c=add(4,-12),d=add(5.5,-12),e=add(-6.2,-12)
    const hidden=add(-2,-12)
    wall(-1,-12)
    shoot();step(26,{fire:true})
    assert.equal(hits(a).length,3)
    assert.equal(hits(b).length,0)
    if(mode==='blocked')wall(0,-5)
    step(1,{fire:mode!=='release'})
    assert.equal(hits(a).length,['blocked','release'].includes(mode)?3:4)
    assert.deepEqual([b,c,d,e,hidden].map(t=>hits(t).length),mode==='complete'?[1,1,0,0,0]:[0,0,0,0,0])
    assert.equal(verify().length,mode==='complete'?2:0)
  }
})

test('grasp moves a free target by 1.5m per renewal only, never pulling a steady guard or through new cover',()=>{
  for(const mode of ['stock','pull','steady','blocked']){
    const {add,shoot,step,wall,hits,verify}=range(11,mode==='stock'?undefined:'grasp')
    const e=add(0,-13,{steadfast:mode==='steady'})
    shoot();close(e.z,-13)
    for(let i=1;i<=3;i++){
      if(i===2&&mode==='blocked')wall(0,-5)
      step(9,{fire:true})
      const pulls=mode==='pull'?i:mode==='blocked'?1:0
      close(e.z,-13+1.5*pulls,.075)
    }
    assert.equal(hits(e).length,mode==='blocked'?2:4)
    verify()
  }
})

test('conduct measures six metres from the lock, excluding dormant posts and a visible body outside the radius',()=>{
  const {add,shoot,step,hits,verify}=range(11,'conduct')
  const a=add(0,-15),inside=add(6,-15),outside=add(-6.1,-15),post=add(2,-15,{post:1})
  shoot();step(27,{fire:true})
  assert.deepEqual([a,inside,outside,post].map(e=>hits(e).length),[4,1,0,0])
  assert.equal(verify().length,1)
})

test('grasp never drags a locked target through the operator or moves it again at the two-metre limit',()=>{
  const {add,shoot,step,hits,verify}=range(11,'grasp'),foe=add(0,-3)
  shoot();step(9,{fire:true});close(foe.z,-2)
  step(18,{fire:true});close(foe.z,-2)
  assert.equal(hits(foe).length,4)
  assert.equal(verify().length,1)
})

test('changing the active item or going offline cancels follow-up rounds and final-pulse bonuses',()=>{
  for(const [id,branch] of [[8,'triple'],[11,'conduct']])for(const mode of ['offline','item','reload']){
    const {p,add,shoot,step,hits,verify}=range(id,branch)
    const first=add(0,-9),other=add(1.8,-9)
    shoot()
    if(mode==='offline')p.online=false
    if(mode==='item')p.kit++
    if(mode==='reload')p.reload=1
    step(30,{fire:false})
    assert.deepEqual([hits(first).length,hits(other).length],[1,0])
    assert.equal(verify().length,0)
  }
})

test('ambush senses the feet of a tall guard but never a different deck, dormant sentry or enemy behind cover',()=>{
  for(const mode of ['feet','cover','post','upper','outside']){
    const {add,shoot,step,hits,traces,wall,verify}=range(10,'ambush')
    shoot({pitch:-.3});step(40)
    const [mine]=traces()
    const foe=add(mode==='outside'?1.05:.94,mine.z,mode==='upper'?{base:4,y:4}:mode==='post'?{post:1}:{})
    if(mode==='cover')wall(.47,mine.z,.055,.5)
    step(1)
    assert.equal(hits(foe).length,+(mode==='feet'),mode)
    assert.equal(traces().length,+(mode!=='feet'),mode)
    assert.equal(verify().length,+(mode==='feet'),mode)
  }
})

test('changing a branch after launch cannot change a flying blade or another shooter’s return path',()=>{
  const {r,p,q,shoot,step,verify}=range(9,'orbit')
  q.forks={}
  shoot()
  p.forks[9]='skewer'
  shoot({},q)
  const reach=[0,0]
  for(let t=0;t<70;t++){
    for(const blade of r.weaponEffects){
      const i=blade.p===p?0:1
      reach[i]=Math.max(reach[i],-blade.pos.z)
    }
    step(1)
  }
  close(reach[0],10);close(reach[1],18)
  assert.equal(r.weaponEffects.length,0)
  assert.deepEqual(verify().map(f=>f.by),[p.id])
})

test('skewer keeps a narrow 0.78m defensive edge and respects a solid stop on both legs',()=>{
  const {r,add,shoot,step,hits,wall,events,verify}=range(9,'skewer')
  const open=add(0,-5),hidden=add(0,-9)
  wall(0,-7,3,.2)
  r.projectiles.push(sight(.77,-3),sight(-.79,-3))
  shoot();step(45)
  assert.equal(events('intercept').length,1)
  assert.equal(r.projectiles.length,1)
  assert.deepEqual([hits(open).length,hits(hidden).length],[2,0])
  verify()
})
