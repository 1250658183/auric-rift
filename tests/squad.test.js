import test from 'node:test'
import assert from 'node:assert/strict'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'
import {factions} from '../shared/factions.js'
import {DT,angle,dist,beasts,line,moves,point} from '../shared/rules.js'
import {traceLance} from '../shared/lance.js'
import {weak} from '../shared/target.js'
import {stepThreats} from '../server/fields.js'
import {eliteStep,pursuitRate,roleWind,eliteDeath,initEnemy,noteThreat,roleAttack,roleBeam,roleDefense,roleSnapshot,squadOrder,substituteWave,threatBias,waveElite} from '../server/squad.js'

function player(spec={}){
  return {id:1,slot:0,online:true,hp:105,x:0,y:0,z:0,yaw:0,inv:0,dash:0,skill:0,...spec}
}
function arena(players=[player()]){
  let next=100
  return {time:0,t:0,site:2,group:2,act:0,players,map:{w:65,d:65,blocks:[]},enemies:[],danger:[],projectiles:[],events:[],
    get alive(){return this.players.filter(p=>p.online&&p.hp>0)},
    uid:()=>++next,event(type,props){this.events.push({type,...props})},hurt(p,n,source){if(!p.inv){p.hp-=n;this.event('hurt',{id:p.id,n,source})}},
    rand:()=>assert.fail('consumed gameplay RNG'),hitRand:()=>assert.fail('consumed hit RNG')}
}
function mob(room,key,spec={},wave=true){
  const b=enemyRoles[key],p=room.players[0],y=b.family==='wing'?1.7:b.family==='ray'?2.46:0
  const e={id:room.uid(),kind:b.family,x:0,y,z:6,base:0,seed:655,vx:0,vz:0,side:1,phase:'move',action:b.action,
    hp:b.hp,max:b.hp,ar:0,arMax:0,sh:0,shMax:0,cool:0,target:p.id,victim:p.id,contact:0,...spec}
  e.yaw=spec.yaw??angle(e,p)
  initEnemy(room,e,key,{wave})
  room.enemies.push(e)
  return e
}
const step=(room,n)=>{for(let i=0;i<n;i++){room.t++;room.time+=DT;stepThreats(room)}}
const wall=(x,z,w=.25,d=.25,h=5)=>({x,z,w,d,h})

test('catalog keeps 28 distinct identifiers and inherits the existing weak-point rigs',()=>{
  const base=['hound','guard','wing','ray','hawk'],all=Object.values(enemyRoles)
  assert.equal(all.length,28)
  assert.equal(new Set(all.map(b=>b.color)).size,28)
  for(const key of base){
    const b=enemyRoles[key]
    assert.equal(b.family,key)
    for(const k of ['name','hp','speed','r','h'])assert.equal(b[k],beasts[key][k])
  }
  for(const b of all){
    assert.ok(base.includes(b.family)&&moves[b.action]&&b.range>1&&b.summary)
    assert.equal(b.r,beasts[b.family].r)
    assert.equal(b.h,beasts[b.family].h)
  }
  assert.deepEqual(Object.keys(enemyAffixes),
    ['plated','barrier','conductor','cinder','skirmisher','mirror','fury','volatile'])
  assert.equal(new Set(Object.values(enemyAffixes).map(a=>a.color)).size,8)
})

test('substitution reserves the tutorial, counter, flybys and elites while keeping all fighters local',()=>{
  for(const [zone,{roles,support}] of factions.entries()){
    const seen=new Set()
    for(const group of [1,2,3,4])for(const n of [1,2,3,4])for(const lookout of [false,true])for(const omen of ['vanguard','']){
      if(lookout&&group===1)continue
      // Switch middle chapters. The physical location determines the troops.
      const act=[0,2,1,3][zone]
      const room={site:1,zone,act,group,omen,rand:()=>assert.fail('consumed gameplay RNG')}
      const budget=6+2*group+2*act+Math.ceil((n-1)*(3+group*.69))
      const trial=Array.from({length:budget},(_,j)=>['guard','hound','wing','hound'][j%4])
      if(group>1||act>0)trial[4]='ray'
      if(n>=3&&group>1)trial[budget-3]='ray'
      if(n>=3&&act>=2)trial[6]='hawk'
      if(lookout){trial.shift();[trial[0],trial[3]]=[trial[3],trial[0]]}
      const queue=Object.freeze(trial),result=substituteWave(room,queue)
      assert.deepEqual(result,substituteWave(room,queue))
      assert.equal(result.length,budget-Number(lookout))
      if(group===1)assert.deepEqual(result.slice(0,4),['guard',...support,roles[0]])
      let elites=0
      const local=[]
      for(let i=0;i<result.length;i++){
        const elite=waveElite(room,result.length-i)
        elites+=elite
        if(elite||omen&&result.length-i===2||['ray','hawk'].includes(queue[i])||group===1&&i===0)
          assert.equal(result[i],queue[i])
        else if(roles.includes(result[i]))local.push(result[i])
        else assert.ok(support.includes(result[i]),result[i])
      }
      if(group>1)seen.add(local[1])
      assert.equal(elites,Number(act>=1||group%2===0))
      assert.deepEqual(new Set(local),new Set(roles))
      assert.ok(local.length>=result.length*.40,JSON.stringify({zone,group,n,lookout,omen,result}))
      assert.equal(substituteWave({...room,site:4},queue),queue)
      assert.ok(!waveElite({...room,site:4},4))
    }
    assert.deepEqual(seen,new Set(roles.filter((_,i)=>i!==1)))
  }
})

test('formation lanes give each new kit a clear firing position inside its own reach',()=>{
  for(const [biome,{roles}] of factions.entries())for(const key of roles.slice(1)){
    const room=arena(),p=room.players[0]
    const e=mob(room,key,{z:45,biome})
    const order=squadOrder(room,e,p,true)
    assert.ok(order.face&&!order.canAttack,key)
    const q=order.position
    assert.ok(q&&Math.abs(q.x)>1&&dist(p,q)<enemyRoles[key].range,key)
    Object.assign(e,{x:q.x,z:q.z})
    assert.equal(squadOrder(room,e,p,true).canAttack,true)
    assert.equal(squadOrder(room,e,p,false).canAttack,false)
    room.time++
    e.pattern=1
    const reverse=squadOrder(room,e,p,true)
    assert.ok(reverse.position&&Number.isFinite(reverse.position.x))
    e.taunt=p.id;e.tauntUntil=room.time+1
    assert.equal(squadOrder(room,e,p,true)?.position,undefined)
  }
})

test('paired leaders allow a short rendezvous, never wait for a dead ally, and stagger overlapping shots',()=>{
  for(const [biome,{roles}] of factions.entries()){
    const room=arena(),p=room.players[0]
    const e=mob(room,roles[1],{z:13,biome,pair:1})
    const partner=mob(room,roles[2],{x:4,z:9,phase:'spawn',pair:1})
    const order=squadOrder(room,e,p,true)
    assert.equal(order.canAttack,false)
    assert.ok(dist(order.position,partner)<16)
    room.time=.56
    assert.equal(squadOrder(room,e,p,true).canAttack,true)
    e.cool=1;squadOrder(room,e,p,true)
    e.cool=0;partner.hp=0
    assert.equal(squadOrder(room,e,p,true).canAttack,true)
    const rival=mob(room,roles[1],{phase:'wind',progress:.3,victim:p.id})
    assert.equal(squadOrder(room,e,p,true).canAttack,false)
    rival.progress=.6
    assert.equal(squadOrder(room,e,p,true).canAttack,true)
  }
})

test('only actual regular elites roll, and plating reallocates rather than adding health',()=>{
  const room=arena(),rolls=[.01,.5,.99]
  room.eliteRand=()=>rolls.shift()
  const plain=mob(room,'hound'),runner=mob(room,'runner')
  assert.equal(plain.role,undefined)
  assert.equal(runner.kind,'hound')
  assert.equal(runner.role,'runner')
  assert.equal(runner.squad,2)
  for(const opts of [{kind:'titan'},{kind:'guard',link:true},{kind:'guard',post:1}]){
    const e={...opts,elite:true}
    assert.equal(initEnemy(room,e).affix,undefined)
  }
  const layers={elite:true,hp:180,max:180,ar:40,arMax:40,sh:30,shMax:30}
  const armored=mob(room,'guard',layers)
  assert.equal(armored.affix,'plated')
  assert.deepEqual([armored.hp,armored.sh,armored.ar],[180,13,57])
  assert.equal(armored.hp+armored.ar+armored.sh,250)
  initEnemy(room,armored)
  assert.equal(armored.ar,57)
  assert.equal(mob(room,'ray',layers).affix,'skirmisher')
  assert.equal(mob(room,'hound',layers).affix,'volatile')
  assert.equal(rolls.length,0)
  assert.equal(mob({...room,site:4},'hound',layers).affix,undefined)
  const seeded=arena()
  assert.equal(mob(seeded,'guard',{...layers,id:50}).affix,mob(seeded,'guard',{...layers,id:50}).affix)
})

test('bulwark blocks only front body shots during brace and still exposes its usual weak point',()=>{
  const room=arena(),p=room.players[0],e=mob(room,'bulwark')
  assert.equal(roleDefense(room,p,e),.48)
  assert.equal(roleDefense(room,p,e,{critical:true}),1)
  assert.equal(roleDefense(room,p,e,{source:'blast'}),1)
  assert.equal(roleDefense(room,{...p,x:9,z:6},e),1)
  assert.equal(roleDefense(room,{...p,y:10},e),1)
  assert.equal(roleDefense(room,p,e,{pose:{...e,yaw:Math.PI}}),1)
  for(const phase of ['strike','recover','stun'])assert.equal(roleDefense(room,p,{...e,phase}),1)
  assert.deepEqual(weak(e),weak({...e,role:undefined}))
  assert.equal(roleAttack(room,e,p),false)
})

test('runner fuse is fixed, visibly delayed, and checks jumps, stone and the bridge at impact',()=>{
  for(const where of ['stand','exit','jump','cover','deck']){
    const room=arena(),p=room.players[0],e=mob(room,'runner',{z:0,phase:'strike'})
    assert.ok(roleAttack(room,e,p))
    assert.equal(p.hp,105)
    const [h]=room.danger
    assert.equal(h.type,'feather')
    assert.equal(h.life,h.span)
    assert.ok(h.span>=1)
    assert.deepEqual([h.x,h.y,h.z],[e.x,e.base,e.z])
    if(where==='exit')p.x=h.r+.8
    if(where==='jump')p.y=1.1
    if(where==='cover'){p.x=2;room.map.blocks.push(wall(1,0,.25,2))}
    if(where==='deck'){p.y=2.4;room.map.bridge={x:0,w:2,lo:-3,hi:3,y:2.4}}
    step(room,Math.ceil(h.span/DT)-1)
    assert.equal(p.hp,105)
    assert.equal(room.danger.length,1)
    step(room,1)
    assert.equal(room.danger.length,0)
    assert.equal(p.hp,where==='stand'?71:105,where)
    assert.ok(room.events.some(a=>a.type==='ember'))
  }
})

test('weaver places two fixed, spaced casts at the committed aim instead of four boss pulses',()=>{
  const p=player({x:8}),room=arena([p]),locked={x:0,y:0,z:0}
  const e=mob(room,'weaver',{z:14,dest:locked,phase:'strike'})
  for(e.contact=0;e.contact<4;e.contact++)assert.equal(roleAttack(room,e,p),true)
  assert.equal(room.danger.length,2)
  const [a,b]=room.danger
  assert.deepEqual([a.x,a.y,a.z],[0,0,0])
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>a.r+b.r)
  assert.ok(b.span>a.span)
  const blocked=arena([p]);blocked.map.blocks.push(wall(0,7,10,.5))
  const f=mob(blocked,'weaver',{z:14,dest:locked,phase:'strike'})
  assert.ok(roleAttack(blocked,f,p))
  assert.deepEqual(blocked.danger,[])
})

test('mender patches one reachable ordinary ally per volley, not itself or elites/links',()=>{
  const room=arena(),p=room.players[0],e=mob(room,'mender',{phase:'strike',hp:70})
  const ally=mob(room,'wing',{hp:80,max:100,sh:17,shMax:30,x:3})
  const elite=mob(room,'guard',{elite:true,affix:'volatile',hp:1,x:-2})
  const link=mob(room,'guard',{link:true,hp:1,x:-3})
  const screened=mob(room,'wing',{hp:8,shMax:30,x:0,z:12})
  room.map.blocks.push(wall(0,9,1,.5))
  for(e.contact=0;e.contact<3;e.contact++)assert.ok(roleAttack(room,e,p))
  assert.deepEqual([ally.hp,ally.sh,e.hp,elite.hp,link.hp,screened.hp],[100,30,70,1,1,8])
  assert.deepEqual(room.events.map(({type,role})=>[type,role]),[['squad','mender']])
  e.contact=0
  assert.equal(roleAttack(room,e,p),false)
  ally.hp=70
  e.contact=1
  assert.equal(roleAttack(room,e,p),false,'the stock volley finishes rather than switching to support')
})

test('spotter focus is squad-local, breaks on cover or death, and yields to a living taunt',()=>{
  const p=player(),q=player({id:2,x:5}),room=arena([p,q])
  const e=mob(room,'spotter',{phase:'strike'}),mate=mob(room,'guard',{x:3,target:q.id})
  const stranger=mob(room,'ray',{x:2,squad:3,target:q.id},false)
  const isolated=mob(room,'wing',{x:-9,target:q.id})
  room.map.blocks.push(wall(-4,6))
  assert.ok(roleAttack(room,e,p))
  assert.equal(threatBias(room,mate,p),-12)
  assert.equal(threatBias(room,stranger,p),0)
  assert.equal(threatBias(room,isolated,p),0)
  mate.taunt=q.id;mate.tauntUntil=2
  assert.equal(threatBias(room,mate,q),-26)
  assert.equal(threatBias(room,mate,p),0)
  q.online=false
  assert.equal(threatBias(room,mate,p),-12)
  room.map.blocks.push(wall(0,3,2,.4))
  assert.equal(threatBias(room,mate,p),0)
  room.map.blocks.pop()
  e.hp=0
  assert.equal(threatBias(room,mate,p),0)
  e.hp=1;room.time=2.8
  assert.equal(threatBias(room,mate,p),0)
})

test('a jammer closes inside stock-ray stand-off and only a clear, dodgable locked beam suppresses',()=>{
  const approach=arena(),p0=approach.players[0],far=mob(approach,'jammer',{z:25})
  const order=squadOrder(approach,far,p0,true)
  assert.ok(order.position.z<19&&order.position.z>10)
  assert.equal(order.canAttack,false)
  for(const response of ['stand','sidestep','dash','wall','far','hidden','unlocked','cooling']){
    const room=arena(),p=room.players[0],e=mob(room,'jammer',{phase:'strike',z:14})
    e.beam=roleBeam(e,traceLance(room.map,weak(e),point(p,1.1)))
    e.beam.locked=response!=='unlocked'
    const {from,to}=e.beam
    assert.ok(Math.abs(Math.hypot(from.x-to.x,from.y-to.y,from.z-to.z)-19)<1e-8)
    if(response==='sidestep')p.x=2
    if(response==='dash'){p.inv=.14;p.boost=.13}
    if(response==='wall')room.map.blocks.push(wall(0,7,2,.3))
    if(response==='far')p.z=-6
    if(response==='hidden')p.hide=.5
    if(response==='cooling'){p.dash=1.8;p.skill=4}
    assert.ok(roleAttack(room,e,p))
    const hit=response==='stand'||response==='cooling'
    assert.equal(p.hp,hit?89:105,response)
    assert.equal(p.dash,response==='stand'?.85:response==='cooling'?1.8:0,response)
    assert.equal(p.skill,response==='stand'?1.05:response==='cooling'?4:0,response)
    const release=room.events.find(a=>a.type==='lance')
    if(response==='unlocked')assert.equal(release,undefined)
    else assert.deepEqual(release.to,to)
  }
})

test('stalker flanks, reveals on a hit or wind, and deals reduced damage if faced',()=>{
  const room=arena(),p=room.players[0],e=mob(room,'stalker')
  squadOrder(room,e,p,true)
  assert.equal(roleSnapshot(e).cloaked,true)
  noteThreat(room,p,e,8)
  squadOrder(room,e,p,true)
  assert.equal(roleSnapshot(e).cloaked,undefined)
  room.time=1.3;squadOrder(room,e,p,true)
  assert.equal(roleSnapshot(e).cloaked,true)
  p.yaw=Math.PI
  const order=squadOrder(room,e,p,true)
  assert.ok(order.position.z<0&&Math.abs(order.position.x)>2)
  assert.equal(order.canAttack,false)
  p.yaw=0;squadOrder(room,e,p,true)
  e.phase='wind'
  assert.equal(roleSnapshot(e).cloaked,undefined)
  e.phase='strike';e.z=2
  assert.ok(roleAttack(room,e,p))
  assert.equal(p.hp,66)
  p.yaw=Math.PI
  assert.ok(roleAttack(room,e,p))
  assert.equal(p.hp,47)
  room.map.blocks.push(wall(0,1))
  assert.ok(roleAttack(room,e,p))
  assert.equal(p.hp,47)
})

test('repeated damage prompts a bounded, layer-safe retreat; taunt cancels it',()=>{
  const p=player({z:7}),q=player({id:2,x:5,z:6}),room=arena([p,q])
  room.map.blocks.push(wall(0,0,1.3,1))
  const e=mob(room,'mender',{x:2.4,z:1.4})
  const open=line(point(p,1.59),point(e,1.1),room.map)
  assert.ok(open)
  noteThreat(room,p,e,24)
  assert.equal(squadOrder(room,e,p,open),undefined)
  room.time=.1;noteThreat(room,p,e,24)
  assert.ok(threatBias(room,e,p)<-6)
  const cover=squadOrder(room,e,p,open)
  assert.equal(cover.canAttack,false)
  assert.equal(cover.position.y,e.base)
  assert.ok(!line(point(p,1.59),point(cover.position,2.5),room.map))
  room.time=1.5
  assert.deepEqual(squadOrder(room,e,p,open),cover)
  e.taunt=q.id;e.tauntUntil=3
  assert.equal(threatBias(room,e,q),-26)
  assert.equal(threatBias(room,e,p),-3.1)
  assert.equal(squadOrder(room,e,q,true),undefined)
  room.time=3.1
  assert.equal(squadOrder(room,e,p,open),undefined)
})

test('ready squadmates alternate rush/lock priority and avoid overlapping live telegraphs',()=>{
  const room=arena(),p=room.players[0],runner=mob(room,'runner'),ray=mob(room,'ray',{x:5,z:16})
  assert.equal(squadOrder(room,runner,p,true),undefined)
  assert.equal(squadOrder(room,ray,p,true).canAttack,false)
  room.t=108;room.time=108*DT
  assert.equal(squadOrder(room,runner,p,true).canAttack,false)
  assert.equal(squadOrder(room,ray,p,true),undefined)
  room.map.blocks.push(wall(2.7,8))
  assert.equal(squadOrder(room,runner,p,true),undefined,'cover puts the marksman out of contention')
  ray.phase='wind'
  assert.equal(squadOrder(room,runner,p,true).canAttack,false)
  ray.victim=2
  assert.equal(squadOrder(room,runner,p,true),undefined)
  ray.victim=1;ray.squad++
  assert.equal(squadOrder(room,runner,p,true),undefined)
})

test('volatile death warns once and only in a nearby, clear lane',()=>{
  for(const response of ['near','far','screen','different floor','other affix','boss']){
    const room=arena([player({z:2})]),p=room.players[0]
    const e=mob(room,'hound',{elite:true,affix:'volatile',z:0})
    assert.ok(!eliteDeath(room,e))
    e.hp=0
    if(response==='far')p.z=12
    if(response==='screen')room.map.blocks.push(wall(0,1,2,.2))
    if(response==='different floor')p.y=5.1
    if(response==='other affix')e.affix='plated'
    if(response==='boss')room.site=4
    assert.equal(eliteDeath(room,e),response==='near')
    assert.ok(!eliteDeath(room,e))
    assert.equal(p.hp,105)
    if(response!=='near')assert.equal(room.danger.length,0)
    else{
      const [h]=room.danger
      const ticks=Math.ceil(h.span/DT)
      step(room,ticks-1)
      assert.equal(p.hp,105)
      step(room,1)
      assert.equal(p.hp,73)
    }
  }
})

test('regional pressure is conditional on surviving partners, valid sight lines and player counterplay',()=>{
  const room=arena(),[p]=room.players
  const scout=mob(room,'spotter',{biome:0}),ambush=mob(room,'stalker',{biome:0,cool:1.5,x:2})
  roleAttack(room,scout,p)
  assert.equal(ambush.cool,.22)
  assert.equal(pursuitRate(room,ambush),1.32)
  scout.hp=0
  assert.equal(pursuitRate(room,ambush),1)

  const wall=mob(room,'bulwark',{biome:1}),healer=mob(room,'mender',{biome:1,z:8,x:2})
  const order=squadOrder(room,healer,p,true)
  assert.ok(order.position.z>wall.z,'healer approaches the sheltered side of the shield')
  wall.hp=0
  assert.equal(squadOrder(room,healer,p,true)?.position,undefined)

  const runner=mob(room,'runner',{biome:2}),weaver=mob(room,'weaver',{biome:2,x:2})
  roleWind(room,runner)
  assert.equal(room.danger[0].owner,runner.id)
  roleAttack(room,weaver,p)
  const patches=room.danger.filter(d=>d.owner===weaver.id)
  assert.equal(patches.length,3)
  assert.ok(patches[2].span>patches[1].span)

  const jammer=mob(room,'jammer',{biome:3,phase:'strike',z:14})
  const swordsman=mob(room,'guard',{biome:3}),ordinary=mob(room,'guard')
  jammer.beam=roleBeam(jammer,traceLance(room.map,weak(jammer),point(p,1.1)))
  jammer.beam.locked=true
  p.x=3;roleAttack(room,jammer,p)
  assert.equal(pursuitRate(room,swordsman),1)
  p.x=0;roleAttack(room,jammer,p)
  assert.equal(pursuitRate(room,ordinary),1)
  assert.equal(pursuitRate(room,swordsman),1.32)
  room.time+=1.8
  assert.equal(pursuitRate(room,swordsman),1)
})

test('new elite affixes obey recharge, visibility, movement, health and shot budget rules',()=>{
  const room=arena(),[p]=room.players
  const elite=(affix,extra)=>mob(room,'guard',{elite:true,affix,...extra})
  const shield=elite('barrier',{sh:0,shMax:30})
  noteThreat(room,p,shield,11)
  room.time=2.5;eliteStep(room,shield)
  assert.equal(shield.sh,0)
  noteThreat(room,p,shield,3,{source:'burn'})
  room.time=4;eliteStep(room,shield)
  assert.equal(shield.sh,0)
  room.time=5.5;eliteStep(room,shield)
  assert.equal(shield.sh,15)
  shield.sh=0;noteThreat(room,p,shield,5);room.time+=4;eliteStep(room,shield)
  assert.equal(shield.sh,0,'one recharge per life')

  const injured=mob(room,'hound',{x:2,hp:1}),conductor=elite('conductor')
  eliteStep(room,conductor);eliteStep(room,conductor)
  assert.equal(injured.hp,23)
  const cinder=elite('cinder')
  eliteStep(room,cinder);room.time+=2;eliteStep(room,cinder)
  assert.equal(room.danger.length,1)
  cinder.x+=4;eliteStep(room,cinder)
  assert.equal(room.danger.length,2)
  const fury=elite('fury')
  assert.equal(pursuitRate(room,fury),1)
  fury.hp=Math.floor(fury.max*.5)
  assert.equal(pursuitRate(room,fury),1.42)

  const reflect=elite('mirror')
  noteThreat(room,p,reflect,6);eliteStep(room,reflect)
  assert.equal(room.projectiles.length,0)
  room.map.blocks.push(wall(0,3,3,.2))
  noteThreat(room,p,reflect,6);eliteStep(room,reflect)
  assert.equal(room.projectiles.length,0)
  room.map.blocks.pop()
  eliteStep(room,reflect);eliteStep(room,reflect)
  assert.equal(room.projectiles.length,3)
  assert.equal(new Set(room.projectiles.map(s=>s.vx)).size,3)
  assert.ok(room.projectiles.every(s=>s.vz<0&&s.dmg===14))
})

test('banner rally expires and formation casts have separate per-player, per-role and arena caps',()=>{
  const room=arena(),p=room.players[0]
  const e=mob(room,'kestrel',{biome:0,rallyUntil:1.8})
  assert.equal(pursuitRate(room,e),1.32)
  room.time=1.8
  assert.equal(pursuitRate(room,e),1)
  const mark=(owner,to,role)=>({type:'formation',owner,to,role,life:1})
  const attack=()=>squadOrder(room,e,p,true).canAttack
  room.danger=[mark(10,p.id,'banner'),mark(10,p.id,'banner')]
  assert.equal(attack(),true,'two linked trails are one cast')
  room.danger.push(mark(11,p.id,'jackal'))
  assert.equal(attack(),false)
  room.danger=[mark(10,2,'kestrel'),mark(11,3,'kestrel')]
  assert.equal(attack(),false)
  room.danger=[mark(10,2,'banner'),mark(11,3,'banner'),mark(12,4,'kestrel'),mark(13,p.id,'jackal')]
  assert.equal(attack(),false)
  e.taunt=p.id;e.tauntUntil=room.time+1
  assert.equal(attack(),false,'taunt bypasses formation movement, not the cast cap')
  room.danger[0].life=0
  assert.equal(attack(),true)
})
