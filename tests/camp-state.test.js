import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {guns} from '../shared/weapons.js'
import {Run} from '../server/run.js'
import {claimOffer,giveOffers,grantCoins,lootRevision,lootState,marketAction,smith} from '../server/loot.js'
import {enqueue} from '../server/inputs.js'
import {skipCoins} from '../shared/buildcraft.js'
import {isSlot} from '../shared/loot.js'
import {boons,cancelTrigger,clamp,dist,HZ,PROTOCOL} from '../shared/rules.js'

// Run the gateway's real message and attachment paths offline. No listeners,
// time acceleration, altered simulation rules or special server messages.
const main=readFileSync(new URL('../server/main.js',import.meta.url),'utf8')
const handler=main.slice(main.indexOf('function elect(r){'),main.indexOf('\nfunction readyRoom(r){'))
function enterStalls(p){
  const {x,y,z}=p.stations[0]
  Object.assign(p,{x,y,z})
}
function camp(count=2,cleared=false){
  const r=new Run('CAMP',count===1,439)
  for(let i=0;i<count;i++)r.join('p'+i,0)
  r.start();r.epoch=4;r.group=2;r.forge(cleared)
  const [p,q]=r.players,seats=new Map()
  enterStalls(p)
  r.seats=new Set()
  const {attach,receive}=runInNewContext(handler+'\n({attach,receive})',{
    cancelTrigger,PROTOCOL,seats,marketAction,claimOffer,smith,isSlot,enqueue,
    number:(n,b=1)=>Number.isFinite(n)?clamp(n,-b,b):0,send(){},fail(){assert.fail('seat lost')}
  })
  const seat={p,r,token:'local',pending:[]}
  seats.set(seat.token,seat);r.seats.add(seat)
  let ws={}
  attach(ws,seat)
  const message=(type,fields)=>({type,epoch:r.epoch,run:r.run,...fields})
  const draft=(fields={})=>message('choice',{rev:p.offerRev,n:p.options[0],stay:true,...fields})
  const ready=value=>message('campReady',{rev:p.offerRev,ready:value})
  function send(m){receive(ws,m)}
  function resume(){
    ws.s=null;seat.ws=null;p.online=false
    ws={}
    send({type:'resume',code:r.code,token:seat.token,version:PROTOCOL})
    assert.equal(ws.s,seat)
  }
  const order=(type,fields)=>message(type,{kit:p.kit,...fields})
  return {r,p,q,seat,send,resume,draft,ready,order}
}

test('the third opening card grants its awakening immediately and excludes both duplicate and competing choices',()=>{
  const {r,p,seat,draft,ready,send,order}=camp(1)
  const [,alternative,n]=p.options
  assert.deepEqual(p.options.map(i=>boons[i].kind),['boon','awakening','awakening'])
  assert.notEqual(n,alternative)
  send(ready(true))
  assert.equal(p.campReady,false)
  send(draft({n,stay:'true'}))
  assert.equal(p.choice,null)
  const start={x:p.x,z:p.z},choice=draft({n})
  send(choice)
  assert.equal(p.mods[n],1)
  assert.equal(p.campReady,false)
  send(order('commands',{cmd:[{n:1,f:1,yaw:0}]}))
  r.step(new Map([[p.id,seat.pending.shift()]]))
  assert.equal(p.ack,1)
  assert.ok(dist(start,p)>.01)
  for(let i=0;i<65*HZ;i++)r.step(new Map())
  assert.equal(r.phase,'forge')
  assert.equal(r.snapshot().left,0)
  send(choice);send(draft({n:alternative}));send(draft({n:-2,skip:true}));send({...choice,type:'reroll'})
  assert.equal(p.mods[n],1)
  assert.equal(p.mods[alternative],0)
  assert.equal(p.rerolls,2)
  assert.equal(p.coins,0)
  send(ready(true));r.step(new Map())
  assert.equal(r.phase,'play')
  assert.equal(p.mods[n],1)
  assert.equal(p.campReady,false)
})

test('a reconnect after a redraw preserves the single route and rejects the opening confirmation',()=>{
  const {p,draft,send,resume}=camp(1)
  const opening=p.options.slice(1),rev=p.offerRev
  send({...draft(),type:'reroll'})
  const hand=p.options.slice()
  resume()
  assert.deepEqual(p.options,hand)
  assert.equal(p.offerRev,rev+1)
  const retained=hand.filter(n=>opening.includes(n))
  assert.equal(retained.length,1)
  const [n]=retained,removed=opening.find(i=>i!==n)
  // Even a card present in both hands requires a fresh confirmation.
  send(draft({n,rev}))
  send(draft({n:removed}))
  assert.equal(p.choice,null)
  send(draft({n}))
  assert.equal(p.choice,n)
  assert.equal(p.mods[n],1)
  assert.equal(p.mods[removed],0)
})

test('readiness belongs to one claimed draft, is reversible and survives reconnection',()=>{
  const {r,p,q,send,resume,draft,ready}=camp()
  send(draft({n:-2,skip:true}))
  const toggle=ready(true)
  r.dirty=false
  for(const patch of [{run:0},{epoch:3},{rev:0},{rev:undefined},{ready:1},{ready:'true'},{ready:null}]){
    send({...toggle,...patch})
    assert.equal(p.campReady,false)
    assert.equal(r.dirty,false)
  }
  for(const key of ['wait','paused']){
    r[key]=true;send(toggle);r[key]=false
    assert.equal(p.campReady,false)
  }
  send(toggle)
  assert.equal(p.campReady,true)
  assert.equal(r.dirty,true)
  r.dirty=false;send(toggle)
  assert.equal(r.dirty,false)
  resume()
  const me=r.snapshot().players.find(x=>x.id===p.id)
  assert.equal(me.campReady,true)
  assert.equal(me.choice,-2)
  send(ready(false));resume()
  assert.equal(p.campReady,false)
  r.choose(q,q.options[0]);r.step(new Map())
  assert.equal(q.campReady,true)
  assert.equal(r.phase,'forge')
  send(draft({n:-2,skip:true}))
  assert.equal(p.coins,skipCoins)
  send(toggle);r.step(new Map())
  assert.equal(r.phase,'play')
  r.forge(true);enterStalls(p);send(draft())
  assert.equal(toggle.epoch,r.epoch)
  assert.notEqual(toggle.rev,p.offerRev)
  send(toggle)
  assert.equal(p.campReady,false)
  q.online=false
  send(ready(true));r.step(new Map())
  assert.equal(r.phase,'play')
  assert.equal(r.act,1)
})

test('an empty room cannot depart and a returning seat must finish its own draft',()=>{
  const {r,p,q,send,resume,draft,ready}=camp()
  const hand=p.options.slice()
  r.choose(q,q.options[0])
  assert.equal(q.campReady,true)
  p.online=q.online=false
  r.step(new Map())
  assert.equal(r.phase,'forge')
  resume()
  q.online=true
  r.step(new Map())
  assert.equal(r.phase,'forge')
  assert.deepEqual(p.options,hand)
  assert.equal(p.choice,null)
  send(draft())
  r.step(new Map())
  assert.equal(r.phase,'forge')
  send(ready(true))
  r.step(new Map())
  assert.equal(r.phase,'play')
})

test('a post-boss camp waits for late arrivals and only grants safe fallback to absent seats',()=>{
  const {r,p,q,send,draft,ready}=camp(2,true)
  const n=p.options[0],etch=p.blueprints[2]
  send(draft({route:2,etch}))
  assert.equal(p.mods[n],1)
  assert.equal(p.runes,1<<etch)
  const late=r.join('late',0)
  assert.equal(late.mods[n],0)
  assert.equal(late.runes,0)
  assert.equal(late.choice,null)
  assert.equal(late.campReady,false)
  q.options=[16,17,18]
  const safe=late.options[0]
  const clock=[r.t,r.time],revision=p.offerRev
  for(let i=0;i<65*HZ;i++)r.step(new Map())
  assert.equal(r.phase,'forge')
  assert.deepEqual([r.t,r.time],clock)
  assert.equal(r.snapshot().left,0)
  assert.equal(p.offerRev,revision)
  assert.equal(p.campReady,false)
  assert.equal(q.choice,null)
  assert.equal(late.choice,null)
  assert.equal(late.mods[safe],0)
  q.online=false
  send(ready(true));r.step(new Map())
  assert.equal(r.phase,'forge','late online seat has not selected a draft')
  r.choose(late,safe,2,undefined,false,undefined,undefined,true)
  for(let i=0;i<65*HZ;i++)r.step(new Map())
  assert.equal(r.phase,'forge','claimed reward is separate from ready')
  assert.equal(late.mods[safe],1)
  assert.equal(r.setCampReady(late,true),true)
  r.step(new Map())
  assert.equal(r.zone,2)
  assert.equal(p.mods[n],1)
  assert.equal(p.runes,1<<etch)
  assert.equal(q.mods.reduce((a,b)=>a+b),0)
  assert.equal(late.mods[safe],1)
  assert.ok(q.runes&&late.runes)
  assert.ok(r.players.every(v=>!v.campReady&&v.choice===null))
})

test('camp trades remain live before and after readiness without reusing old kits or prices',()=>{
  const {r,p,seat,send,order,draft,ready}=camp()
  grantCoins(p,150)
  send(draft())
  const buy=order('smith',{action:'upgrade',slot:0})
  for(const fields of [{kit:0},{epoch:3},{run:0}]){
    send({...buy,...fields})
    assert.equal(p.coins,150)
  }
  send(buy)
  const balance=p.coins
  assert.equal(p.gear[0].level,1)
  send(buy)
  assert.equal(p.coins,balance)
  send(ready(true))
  const shelf=lootState(p).market,item=shelf.items[3]
  const purchase=order('market',{action:'buy',slot:0,id:item.id,rev:shelf.rev})
  send({...purchase,rev:shelf.rev-1})
  assert.equal(p.coins,balance)
  send(purchase)
  assert.equal(p.coins,balance-item.price)
  assert.equal(p.loadout[0],item.gun)
  const offer=giveOffers(r,p,'encounter',p).find(o=>!p.loadout.includes(o.gun))
  send(order('claim',{id:offer.id,slot:1}))
  assert.equal(p.loadout[1],offer.gun)
  const pos={x:p.x,z:p.z}
  send(order('commands',{cmd:[{n:2,r:1}]}))
  r.step(new Map([[p.id,seat.pending.shift()]]))
  assert.ok(dist(p,pos)>.01)
  assert.equal(p.campReady,true)
  assert.equal(r.phase,'forge')
})

test('a single-rank shelf pact and a draft cannot both claim the last rank in either order',()=>{
  for(const shopFirst of [true,false]){
    const {r,p,send,draft,order}=camp()
    grantCoins(p,100)
    const item=lootState(p).market.items[1]
    p.options=[item.boon,0]
    const chosen=draft({n:item.boon})
    const buy=order('market',{action:'buy',id:item.id,confirm:true})
    const revision=lootRevision(p)
    if(shopFirst){
      send(buy);send(chosen)
      assert.equal(p.choice,null)
      assert.equal(p.coins,100-item.price)
      assert.ok(p.offerRev>chosen.rev&&!p.options.includes(item.boon))
      assert.equal(p.options[1],0)
    }else{
      send(chosen);send(buy)
      assert.equal(p.choice,item.boon)
      assert.equal(p.coins,100)
      assert.equal(lootRevision(p),revision)
    }
    r.advance()
    assert.equal(p.mods[item.boon],1)
  }
})

test('legacy one-click messages still depart, including exhausted hands',()=>{
  const {r,p,q,send,draft}=camp()
  p.options=[]
  send(draft({stay:undefined,n:-1}))
  assert.equal(p.campReady,true)
  r.choose(q,q.options[0])
  r.step(new Map())
  assert.equal(r.phase,'play')
})

test('one visit covers the current stall session only, even across reconnect or reroll',()=>{
  const {r,p,q,send,draft,ready,resume}=camp()
  const away={x:0,y:0,z:130}
  Object.assign(p,away)
  enterStalls(q)
  r.step(new Map())
  assert.equal(r.visitedCamp(q),true)
  assert.equal(r.visitedCamp(p),false)
  send(draft())
  assert.equal(p.choice,null)
  enterStalls(p)
  r.step(new Map())
  Object.assign(p,away)
  assert.equal(r.visitedCamp(p),true)
  send({...draft(),type:'reroll'})
  assert.equal(p.rerolls,1)
  resume()
  send(draft())
  assert.notEqual(p.choice,null)
  send(ready(true))
  r.choose(q,q.options[0])
  r.step(new Map())
  assert.equal(r.phase,'play')
  r.forge(true)
  assert.equal(r.visitedCamp(p),false)
  send(draft())
  assert.equal(p.choice,null)
})

test('clearing mid-switch and replacing the held gun never strand a draw timer in camp',()=>{
  const {r,p,order,draft,ready,send}=camp(1)
  r.phase='play'
  Object.assign(p,{swap:.15,refire:.4,flash:.06})
  r.forge(false)
  const settle=()=>{for(let i=0;i<30;i++)r.step(new Map())}
  settle()
  assert.ok(!p.swap&&p.refire<=0&&!p.flash)
  const slot=p.gun,drop=giveOffers(r,p,'elite',p)[0]
  send(order('claim',{id:drop.id,slot}))
  assert.equal(p.loadout[slot],drop.gun)
  assert.equal(p.swap,.225)
  settle()
  assert.equal(p.swap,0)
  const second=giveOffers(r,p,'elite',p)[0]
  send(order('claim',{id:second.id,slot:1}))
  for(const gun of [1,2,0]){
    r.step(new Map([[p.id,{gun,f:0,r:0}]]))
    settle()
    assert.deepEqual([p.gun,p.swap],[gun,0])
  }
  grantCoins(p,80)
  const kit=p.kit
  send(order('smith',{action:'upgrade',slot}))
  assert.equal(p.kit,kit+1)
  settle()
  assert.ok(!p.swap&&p.refire<=0)
  send(draft());send(ready(true));r.step(new Map())
  assert.equal(r.phase,'play')
  assert.deepEqual([p.swap,p.refire],[0,0])
})

test('a live pickup still requires draw time and cannot bypass recovery',()=>{
  const r=new Run('LIVE',true,439),p=r.join('p',0)
  r.start()
  const offer=giveOffers(r,p,'elite',p)[0]
  p.refire=.4
  assert.ok(claimOffer(r,p,offer.id,p.gun))
  assert.deepEqual([p.swap,p.refire],[.225,.4])
  r.step(new Map([[p.id,{gun:1,fire:true,f:0,r:0}]]))
  assert.ok(p.swap>0&&p.swap<.225)
  assert.deepEqual([p.gun,p.shots],[0,0])
})

test('camp and combat share primary, held, release, alternate and reload timing for the full catalog',()=>{
  for(let gun=0;gun<guns.length;gun++){
    const make=()=>{
      const r=new Run('GUNS',true,439),loadout=[gun,...[0,1,2].filter(i=>i!==gun).slice(0,2)]
      const p=r.join('p',0,loadout)
      r.start()
      r.queue=[];r.enemies=[];r.site=1;r.group=2;r.visited=3
      assert.equal(p.loadout[0],gun)
      return {r,p}
    }
    const {r,p}=make(),live=make()
    r.forge(false)
    const frozen=[r.time,r.t]
    const status=q=>[q.shots,q.ammo[0],q.reload,q.refire,q.ads,q.charging,q.weaponCharge,q.lastAlt]
    for(let i=0;i<270;i++){
      const c={n:i+1,gun:0,f:0,r:0,yaw:0,pitch:-.25,ads:i<60,fire:i<52,held:i>0&&i<52,release:i===52,alt:i===125,reload:i===145}
      r.step(new Map([[p.id,c]]))
      live.r.time+=1/HZ
      live.r.control(live.p,c)
      stepWeaponActions(live.r)
      assert.deepEqual(status(p),status(live.p),'gun '+gun+' at tick '+i)
    }
    assert.ok(p.shots>0&&r.events.some(e=>e.type==='shot'&&e.weapon===gun),'missing shot '+gun)
    assert.deepEqual([r.time,r.t],frozen)
    for(let i=0;i<500;i++)r.step(new Map())
    assert.equal(r.weaponEffects.length,0,'effect lifetime '+gun)
  }
})

test('commands tagged before camp departure cannot fire afterwards',()=>{
  const {r,p,order,draft,ready,send,seat}=camp(1)
  const late=order('commands',{phase:'forge',cmd:[{n:1,gun:0,fire:true}]})
  send(draft());send(ready(true));r.step(new Map())
  assert.equal(r.phase,'play')
  send(late)
  assert.equal(seat.pending.length,0)
  send({...late,phase:'play'})
  r.step(new Map([[p.id,seat.pending.shift()]]))
  assert.equal(p.shots,1)
})
