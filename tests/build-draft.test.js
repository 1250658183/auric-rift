import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {Run} from '../server/run.js'
import {activeAwakening,build,buildThemes,draftable} from '../shared/buildcraft.js'
import {boons,PROTOCOL,RELOADED,IDLE,clamp,cancelTrigger} from '../shared/rules.js'
import {isSlot,validateLoadout} from '../shared/loot.js'
import {claimOffer,smith,grantCoins,lootState,lootRevision} from '../server/loot.js'
import {enqueue} from '../server/inputs.js'

const paths=[[build.rail,build.relay],[build.bulwark,build.challenge],[build.execute,build.veil]]
const seeds=[17,413,1800,11791]
const newCommons=boons.map((b,n)=>n).filter(n=>boons[n].kind!=='awakening')
const routes=p=>p.options.filter(n=>boons[n].kind==='awakening')
const legal=(p,n)=>Number.isInteger(n)&&!!boons[n]&&p.mods[n]<boons[n].max&&draftable(p,n)
function room(heroes=[0],seed=413){
  const r=new Run('DRAFT',heroes.length===1,seed)
  for(const hero of heroes)r.join('行者',hero)
  r.start();r.epoch=4;r.group=2
  return r
}
function offered(heroes=[0],cleared=false,seed=413){
  const r=room(heroes,seed);r.forge(cleared)
  return r
}
function checkOffer(r,p,opening=false){
  assert.ok(p.options.length<=3)
  assert.equal(new Set(p.options).size,p.options.length)
  assert.ok(p.options.every(n=>legal(p,n)))
  const safe=boons.some((b,n)=>b.kind==='boon'&&legal(p,n))
  if(safe)assert.equal(boons[p.options[0]].kind,'boon')
  const path=activeAwakening(p)
  const eligible=paths[p.hero].filter(n=>legal(p,n))
  if(opening)assert.deepEqual(new Set(routes(p)),new Set(eligible))
  else if(path!==undefined)assert.deepEqual(routes(p),eligible)
  else assert.equal(routes(p).length,r.group>=2||r.cleared?Math.min(1,eligible.length):0)
}
function rejected(r,p,call){
  const before=structuredClone(p),counter=r.counter,events=structuredClone(r.events)
  r.dirty=false
  const rand=r.rand;r.rand=()=>assert.fail('rejected request consumed a draw')
  try{call()}finally{r.rand=rand}
  assert.deepEqual(p,before)
  assert.equal(r.counter,counter);assert.deepEqual(r.events,events);assert.equal(r.dirty,false)
}
const scope=(r,p,extra={})=>({run:r.run,epoch:r.epoch,rev:p.offerRev,...extra})

// Evaluate the actual message handler and seat attachment, without importing
// main's HTTP listener, timers, navigation warm-up or starting any service.
const main=readFileSync(new URL('../server/main.js',import.meta.url),'utf8')
const handler=main.slice(main.indexOf('function elect(r){'),main.indexOf('\nfunction readyRoom(r){'))
function enterStalls(p){
  const {x,y,z}=p.stations[0]
  Object.assign(p,{x,y,z})
}
function wire(...rooms){
  const seats=new Map(),messages=[]
  const context={seats,rooms:new Map(rooms.map(r=>[r.code,r])),PROTOCOL,cancelTrigger,
    claimOffer,smith,lootState,lootRevision,isSlot,validateLoadout,enqueue,
    number:(n,bound=1)=>Number.isFinite(n)?clamp(n,-bound,bound):0,
    send:(ws,m)=>{ws.frames.push(m);messages.push([ws,m])},
    fail:(ws,message)=>ws.frames.push({type:'problem',message})}
  const api=runInNewContext(handler+'\n({receive,attach})',context)
  const socket=()=>({readyState:1,bufferedAmount:0,frames:[],close(){this.readyState=3}})
  return {messages,socket,receive:api.receive,connect(r,p){
    if(r.phase==='forge')enterStalls(p)
    r.seats??=new Set()
    const ws=socket(),s={r,p,token:r.code+'-'+p.id,pending:[],expire:Infinity}
    seats.set(s.token,s);r.seats.add(s);api.attach(ws,s)
    return {ws,s,send:m=>api.receive(ws,m)}
  }}
}

test('draft contract keeps legacy IDs, adds thirty commons and six three-rank routes',()=>{
  assert.equal(PROTOCOL,36);assert.equal(RELOADED,16)
  assert.deepEqual(Object.values(build).filter(n=>n<25),[12,13,14,15,16,17,18,19,20,21,22,23,24])
  assert.equal(newCommons.length,30)
  assert.ok(boons.slice(0,16).every(b=>b.kind==='boon'))
  assert.ok(boons.slice(16,19).every(b=>b.kind==='relic'))
  assert.ok(boons.slice(19,25).every(b=>b.kind==='awakening'&&b.max===3))
  assert.ok(boons.slice(25,36).every(b=>b.kind==='relic'))
  for(const theme of ['shock','ember','frost','supply']){
    assert.ok(Array.isArray(buildThemes[theme])&&buildThemes[theme].length)
    assert.ok(buildThemes[theme].every(n=>Number.isInteger(n)&&!!boons[n]))
  }
  const r=room(),[p]=r.players
  assert.equal(p.rerolls,2);assert.equal(p.offerRev,0)
  r.forge(false);checkOffer(r,p,true)
  assert.equal(p.offerRev,1);assert.equal(p.rerolls,2)
})

test('refresh spends exactly two seat-local draws, changing only options and revision',()=>{
  const r=offered([0,1],true),[p,q]=r.players
  p.vote=2;p.etch=p.blueprints[0]
  const peer=structuredClone(q),privateState=lootState(p),ids=r.counter
  const events=structuredClone(r.events),blueprints=p.blueprints
  const stable=({options,offerRev,rerolls,...rest})=>rest
  const before=stable(structuredClone(p))
  for(let n=0;n<2;n++){
    const rev=p.offerRev
    r.dirty=false;assert.equal(r.reroll(p),true)
    assert.equal(p.offerRev,rev+1);assert.equal(p.rerolls,1-n)
    assert.deepEqual(stable(p),before);assert.equal(p.blueprints,blueprints)
    assert.equal(r.snapshot().left,0);assert.equal(r.counter,ids);assert.equal(r.dirty,true)
    assert.deepEqual(lootState(p),privateState);assert.deepEqual(q,peer);assert.deepEqual(r.events,events)
    checkOffer(r,p)
  }
  rejected(r,p,()=>assert.equal(r.reroll(p),false))
  const state=r.snapshot().players.find(q=>q.id===p.id)
  assert.equal(state.rerolls,0);assert.equal(state.offerRev,3)
  for(const field of ['coins','offers','gear','resonance'])assert.equal(Object.hasOwn(state,field),false)
})

test('only a new offer initializes blueprint and choice state, without restoring refreshes',()=>{
  const r=offered([0],true),[p]=r.players
  r.reroll(p)
  const rev=p.offerRev,remaining=p.rerolls
  p.choice=p.options[0];p.vote=2;p.etch=p.blueprints[0];p.blueprints=[]
  r.offer(p)
  assert.equal(p.offerRev,rev+1);assert.equal(p.rerolls,remaining);assert.equal(r.snapshot().left,0)
  assert.equal(p.choice,null);assert.equal(p.vote,null);assert.equal(p.etch,null)
  assert.equal(p.blueprints.length,3);checkOffer(r,p)
})

test('reroll rejects every closed state, empty offer and invalid budget without side effects',()=>{
  const cases=[
    ...['lobby','play','won','lost'].map(phase=>({r:{phase}})),
    {r:{paused:true}},{r:{wait:true}},{p:{online:false}},
    ...[0,-1,NaN,Infinity].map(hp=>({p:{hp}})),
    ...[0,-1,NaN,Infinity,2.5,'2',undefined].map(rerolls=>({p:{rerolls}})),
    {p:{choice:0}},{p:{choice:-1}},{p:{options:[]}}
  ]
  for(const entry of cases){
    const r=offered(),[p]=r.players
    Object.assign(r,entry.r);Object.assign(p,entry.p)
    rejected(r,p,()=>assert.equal(r.reroll(p),false))
  }
})

test('zone entry never resets budget or revision; a new run does',()=>{
  const r=offered([0,1],true),[p,q]=r.players
  assert.equal(r.reroll(p),true);q.online=false
  const rev=p.offerRev,peerRev=q.offerRev
  r.choose(p,p.options[0],2);r.advance()
  assert.equal(r.act,1);assert.equal(r.zone,2)
  assert.equal(p.rerolls,1);assert.equal(q.rerolls,2)
  assert.equal(p.offerRev,rev);assert.equal(q.offerRev,peerRev)
  r.group=2;r.forge(false)
  assert.equal(p.rerolls,1);assert.equal(p.offerRev,rev+1)
  assert.equal(q.rerolls,2);assert.equal(q.offerRev,peerRev+1)
  r.start()
  for(const seat of r.players){assert.equal(seat.rerolls,2);assert.equal(seat.offerRev,0)}
})

test('late arrivals inherit the least remaining budget, including reserved offline seats',()=>{
  const r=offered([0,1]),[p,q]=r.players
  assert.equal(r.reroll(p),true)
  assert.equal(r.reroll(q),true);assert.equal(r.reroll(q),true)
  q.online=false
  const rev=p.offerRev,offline=structuredClone(q)
  const late=r.join('晚入',2)
  assert.equal(late.rerolls,0);assert.equal(late.offerRev,1)
  assert.equal(p.offerRev,rev);assert.equal(p.rerolls,1);assert.deepEqual(q,offline)
  rejected(r,late,()=>assert.equal(r.reroll(late),false))
  r.advance()
  const later=r.join('又一席',0)
  assert.equal(later.rerolls,0);assert.equal(later.offerRev,0)
  r.start()
  assert.ok(r.players.every(p=>p.rerolls===2&&p.offerRev===0))
})

test('erasing an exhausted seat cannot restore late-arrival budget, but a new run can',()=>{
  const r=offered([0,1]),[p,q]=r.players,h=wire(r),c=h.connect(r,p)
  c.send(scope(r,p,{type:'reroll'}));c.send(scope(r,p,{type:'reroll'}))
  assert.equal(r.rerollFloor,0);assert.equal(q.rerolls,2)
  c.send({type:'leave'})
  assert.ok(!r.players.includes(p));assert.equal(r.players.length,1)
  const late=r.join('新席',2)
  assert.equal(late.rerolls,0);rejected(r,late,()=>assert.equal(r.reroll(late),false))
  r.cleared=true;r.advance();assert.equal(r.rerollFloor,0)
  r.players=r.players.filter(p=>p!==late)
  const later=r.join('跨区新席',0)
  assert.equal(later.rerolls,0)
  r.start();assert.equal(r.rerollFloor,2)
  assert.ok(r.players.every(p=>p.rerolls===2))
  const fresh=r.join('新轮新席',1)
  assert.equal(fresh.rerolls,2)
})

test('each class offers both first routes and retains only the chosen route through rank three',()=>{
  for(const hero of [0,1,2])for(const seed of seeds){
    const r=offered([hero],false,seed),[p]=r.players
    checkOffer(r,p,true);assert.equal(p.options.length,3)
    const [path,other]=routes(p)
    assert.deepEqual(new Set([path,other]),new Set(paths[hero]))
    for(let rank=1;rank<=3;rank++){
      assert.ok(p.options.includes(path));assert.equal(p.options.includes(other),rank===1)
      r.choose(p,path);assert.equal(p.choice,path);r.step(new Map())
      assert.equal(p.mods[path],rank);assert.equal(p.mods[other],0)
      r.group=2;r.forge(false);checkOffer(r,p)
    }
    assert.deepEqual(routes(p),[])
    assert.equal(p.mods.filter((n,i)=>boons[i].kind==='awakening'&&n>0).length,1)
  }
  const r=room();r.group=1;r.forge(false)
  checkOffer(r,r.players[0]);assert.equal(r.players[0].options.length,3)
})

test('explicit kinds preserve appended commons and terminate relic-only or exhausted pools',()=>{
  // Saturation fixtures are only boundary cases, not reachability evidence.
  const r=room(),[p]=r.players
  const last=newCommons.at(-1)
  assert.ok(Number.isInteger(last))
  p.mods=boons.map(b=>b.max)
  p.mods[last]=0;r.group=1;r.forge(false)
  assert.deepEqual(p.options,[last]);assert.equal(boons[last].kind,'relic')
  r.choose(p,last);assert.equal(p.choice,last);r.advance()
  p.mods=boons.map(b=>b.max)
  for(const n of [16,17,18])p.mods[n]=0
  r.group=2;r.forge(false)
  assert.equal(p.options.length,3);assert.ok(p.options.every(n=>boons[n].kind==='relic'))
  assert.equal(r.reroll(p),true);checkOffer(r,p)
  p.mods=boons.map(b=>b.max)
  for(const n of [25,26,32])p.mods[n]=0
  r.forge(false)
  assert.equal(p.options.length,3);assert.ok(p.options.every(n=>[25,26,32].includes(n)))
  assert.deepEqual(routes(p),[])
  p.mods=boons.map(b=>b.max)
  for(const n of paths[p.hero])p.mods[n]=0
  r.forge(false)
  assert.equal(p.options.length,2);assert.deepEqual(new Set(p.options),new Set(paths[p.hero]))
  assert.equal(r.reroll(p),true);assert.equal(p.options.length,1);checkOffer(r,p)
  p.mods=boons.map(b=>b.max);r.forge(false)
  assert.deepEqual(p.options,[])
  rejected(r,p,()=>assert.equal(r.reroll(p),false))
})

test('theme weighting follows the equipped catalog element, without excluding off-theme commons',()=>{
  const shock=buildThemes.shock.find(n=>!buildThemes.frost.includes(n)&&!buildThemes.supply.includes(n))
  const frost=buildThemes.frost.find(n=>!buildThemes.shock.includes(n)&&!buildThemes.supply.includes(n))
  assert.ok(Number.isInteger(shock)&&Number.isInteger(frost))
  const r=room(),[p]=r.players
  // Boundary fixture isolates weights: slot zero actually carries frost gun 6.
  p.loadout=[6,1,2];p.mods=boons.map(b=>b.max);p.mods[shock]=p.mods[frost]=0
  r.group=1;r.rand=()=>.5;r.forge(false)
  assert.equal(p.options[0],frost)
  const first=new Set()
  for(const sample of [0,1-Number.EPSILON]){
    r.rand=()=>sample;r.offer(p);first.add(p.options[0]);checkOffer(r,p)
  }
  assert.deepEqual([...first].sort((a,b)=>a-b),[shock,frost].sort((a,b)=>a-b))
})

test('choose and advance recheck caps and exclusivity rather than trusting stale options',()=>{
  for(const invalid of [-1,-2,'0',NaN,Infinity,boons.length,1.5]){
    const r=offered(),[p]=r.players
    rejected(r,p,()=>r.choose(p,invalid))
  }
  for(const mode of ['before choice','after choice','offline']){
    const r=offered(),[p]=r.players,path=routes(p)[0]
    // A stale rank-two option must not add a fourth layer.
    p.mods[path]=2
    if(mode==='after choice')r.choose(p,path)
    p.mods[path]=3
    if(mode==='before choice'){r.choose(p,path);assert.equal(p.choice,null)}
    if(mode==='offline'){p.options=[path];p.online=false}
    r.advance();assert.equal(p.mods[path],3)
  }
  for(const selected of paths[0]){
    const r=offered(),[p]=r.players,other=paths[0].find(n=>n!==selected)
    p.mods[selected]=1;p.options=[other]
    r.choose(p,other);assert.equal(p.choice,null)
    r.advance();assert.equal(p.mods[other],0)
  }
  const r=offered(),[p]=r.players,n=p.options.find(n=>boons[n].kind==='boon')
  r.choose(p,n);p.mods[n]=boons[n].max;r.advance()
  assert.equal(p.mods[n],boons[n].max)
})

test('empty solo drafts accept -1, preserve rune voting and never write a negative mod',()=>{
  for(const cleared of [false,true]){
    const r=room(),[p]=r.players
    p.mods=boons.map(b=>b.max);r.forge(cleared)
    const mods=p.mods.slice(),runes=p.runes,etch=p.blueprints[0]
    assert.deepEqual(p.options,[])
    r.choose(p,-1,2,etch);assert.equal(p.choice,-1)
    r.step(new Map());assert.equal(r.phase,'play');assert.deepEqual(p.mods,mods)
    assert.equal(Object.hasOwn(p.mods,'-1'),false);assert.equal(Object.hasOwn(p.mods,'undefined'),false)
    if(cleared){assert.equal(r.zone,2);assert.equal(p.runes,runes|1<<etch)}
  }
  const r=offered([0,1]),[p,q]=r.players
  p.mods=boons.map(b=>b.max);p.options=[];p.choice=null;q.online=false
  const before=p.mods.slice();r.step(new Map())
  assert.equal(r.phase,'forge')
  r.choose(p,-1);r.step(new Map())
  assert.equal(r.phase,'play');assert.deepEqual(p.mods,before)
})

test('wire rerolls strictly validate run, epoch and revision, but not kit',()=>{
  const r=offered(),[p]=r.players,h=wire(r),c=h.connect(r,p)
  const request=scope(r,p,{type:'reroll',kit:-999})
  const invalid=[
    {run:undefined},{run:r.run-1},{run:r.run+1},{run:String(r.run)},
    {epoch:undefined},{epoch:r.epoch-1},{epoch:r.epoch+1},{epoch:String(r.epoch)},
    {rev:undefined},{rev:null},{rev:p.offerRev-1},{rev:p.offerRev+1},{rev:String(p.offerRev)}
  ]
  for(const fields of invalid)rejected(r,p,()=>c.send({...request,...fields}))
  c.send(request);assert.equal(p.rerolls,1);assert.equal(p.offerRev,request.rev+1);assert.equal(r.dirty,true)
  rejected(r,p,()=>c.send(request))
  c.send(scope(r,p,{type:'reroll'}));assert.equal(p.rerolls,0)
  rejected(r,p,()=>c.send(scope(r,p,{type:'reroll'})))
})

test('wire choices reject old offers, epochs and runs, including same-revision restarts',()=>{
  const r=offered(),[p]=r.players,h=wire(r),c=h.connect(r,p)
  const old=scope(r,p,{type:'choice',n:p.options[0],route:2})
  c.send(scope(r,p,{type:'reroll'}))
  rejected(r,p,()=>c.send(old))
  let current=scope(r,p,{type:'choice',n:p.options[0],route:2})
  r.epoch++
  rejected(r,p,()=>c.send(current))
  for(const fields of [{run:undefined},{epoch:undefined},{rev:undefined},{rev:String(p.offerRev)}])
    rejected(r,p,()=>c.send({...scope(r,p,{type:'choice',n:p.options[0]}),...fields}))
  r.start();r.group=2;r.forge(false);enterStalls(p)
  assert.equal(p.offerRev,old.rev)
  rejected(r,p,()=>c.send({...old,epoch:r.epoch}))
  current=scope(r,p,{type:'choice',n:p.options[0],kit:-1,route:2})
  c.send(current);assert.equal(p.choice,current.n);assert.equal(p.vote,2);assert.equal(r.dirty,true)
  rejected(r,p,()=>c.send(current))
  rejected(r,p,()=>c.send(scope(r,p,{type:'reroll'})))
})

test('wire closed-state guards apply to choice and reroll; empty confirmation remains legal',()=>{
  for(const type of ['choice','reroll'])for(const entry of [
    {r:{phase:'play'}},{r:{paused:true}},{r:{wait:true}},
    {p:{online:false}},{p:{hp:0}},{p:{hp:NaN}},{p:{hp:Infinity}},{p:{choice:0}}
  ]){
    const r=offered(),[p]=r.players,h=wire(r),c=h.connect(r,p)
    Object.assign(r,entry.r);Object.assign(p,entry.p)
    rejected(r,p,()=>c.send(scope(r,p,{type,n:p.options[0]})))
  }
  const r=room(),[p]=r.players
  p.mods=boons.map(b=>b.max);r.forge(false)
  const h=wire(r),c=h.connect(r,p)
  c.send(scope(r,p,{type:'choice',n:-1}))
  assert.equal(p.choice,-1);r.step(new Map());assert.equal(r.phase,'play')
  assert.equal(Object.hasOwn(p.mods,'-1'),false)
})

test('resume uses the real version handshake and preserves a reserved seat draft and budget',()=>{
  const r=offered([0,1],true),[p]=r.players,h=wire(r),c=h.connect(r,p)
  c.send(scope(r,p,{type:'reroll'}))
  const old=scope(r,p,{type:'reroll'}),before=structuredClone(p)
  c.s.ws=null;c.ws.s=null;p.online=false
  const bad=h.socket()
  h.receive(bad,{type:'resume',version:PROTOCOL-1,token:c.s.token,code:r.code})
  assert.equal(bad.s,undefined);assert.equal(bad.frames[0].type,'problem');assert.equal(p.online,false)
  const ws=h.socket()
  h.receive(ws,{type:'resume',version:PROTOCOL,token:c.s.token,code:r.code})
  assert.equal(ws.s,c.s);assert.equal(ws.frames[0].type,'welcome');assert.equal(c.s.p,p)
  assert.equal(p.rerolls,before.rerolls);assert.equal(p.offerRev,before.offerRev)
  assert.deepEqual(p.options,before.options);assert.deepEqual(p.blueprints,before.blueprints)
  h.receive(ws,old);assert.equal(p.rerolls,0)
  rejected(r,p,()=>h.receive(ws,old))
})

test('budgets and revisions are private to the requesting seat and room',()=>{
  const a=offered([0,1]),b=offered([0,1]);a.code='ROOM-A';b.code='ROOM-B';b.run++
  const h=wire(a,b),[p,q]=a.players,[foreign]=b.players,c=h.connect(a,p)
  const peer=structuredClone(q),other=structuredClone(foreign)
  rejected(a,foreign,()=>assert.equal(a.reroll(foreign),false))
  rejected(a,p,()=>c.send(scope(b,foreign,{type:'reroll'})))
  c.send(scope(a,p,{type:'reroll'}))
  assert.equal(p.rerolls,1);assert.deepEqual(q,peer);assert.deepEqual(foreign,other)
  assert.equal(a.snapshot().players[1].rerolls,2);assert.equal(b.snapshot().players[0].rerolls,2)
})

test('smithing cannot replenish refreshes; draft messages precede the kit gate',()=>{
  const r=offered(),[p]=r.players,h=wire(r),c=h.connect(r,p)
  grantCoins(p,100)
  const oldKit=p.kit,rev=p.offerRev
  c.send(scope(r,p,{type:'reroll'}))
  c.send({type:'smith',epoch:r.epoch,kit:oldKit,action:'upgrade',slot:0})
  assert.equal(p.kit,oldKit+1);assert.equal(p.rerolls,1);assert.equal(p.offerRev,rev+1)
  rejected(r,p,()=>c.send({type:'smith',epoch:r.epoch,kit:oldKit,action:'upgrade',slot:0}))
  c.send(scope(r,p,{type:'reroll',kit:oldKit}));assert.equal(p.rerolls,0)
  const n=p.options[0]
  c.send(scope(r,p,{type:'choice',kit:oldKit,n}));assert.equal(p.choice,n)
  assert.ok(main.indexOf("if(m.type==='choice'||m.type==='reroll')")<main.indexOf('if(m.epoch!==r.epoch||m.kit!==p.kit||r.wait)'))
  assert.ok(main.indexOf('for(const s of r.seats)sendInventory(s,state.epoch)')<main.indexOf('broadcast(r.seats,frame)'))
})

test('ready, pause, mark and command kit/epoch gates remain independent',()=>{
  const r=room(),[p]=r.players,h=wire(r),c=h.connect(r,p)
  r.wait=true;p.ready=false
  c.send({type:'ready',epoch:r.epoch-1});assert.equal(p.ready,false)
  c.send({type:'ready',epoch:r.epoch});assert.equal(p.ready,true)
  c.send({type:'pause',pause:true});assert.equal(r.paused,false)
  r.wait=false;c.send({type:'pause',pause:true});assert.equal(r.paused,true)
  c.send({type:'pause',pause:false});assert.equal(r.paused,false)
  let marks=0;r.mark=()=>marks++
  c.send({type:'mark',epoch:r.epoch-1});assert.equal(marks,0)
  c.send({type:'mark',epoch:r.epoch});assert.equal(marks,1)
  const command={type:'commands',epoch:r.epoch,kit:p.kit,cmd:[{n:1,f:1}]}
  for(const fields of [{epoch:r.epoch-1},{kit:p.kit-1}]){
    c.send({...command,...fields});assert.equal(c.s.pending.length,0)
  }
  c.send(command);assert.equal(c.s.pending.length,1)
})

// Seven actual Run.forge -> Run.choose -> Run.step opportunities: the three
// cleared forges enter the next zone. Only combat is skipped; options and mods
// are never injected. Each campaign uses at most the two real rerolls.
function campaign(seed,hero,target){
  const r=new Run('NATURAL',true,seed),p=r.join('行者',hero,[7,5,9])
  r.start()
  const offers=[],choices=[]
  for(const [chance,cleared] of [false,true,false,true,false,true,false].entries()){
    r.group=cleared?5:2;r.forge(cleared)
    const record=(opening=false)=>{
      checkOffer(r,p,opening)
      offers.push({act:r.act,rev:p.offerRev,options:p.options.slice(),rerolls:p.rerolls})
    }
    record(chance===0)
    while(p.rerolls&&(!p.options.includes(target)||chance===6)){
      const ids=r.counter,rev=p.offerRev
      assert.equal(r.reroll(p),true);assert.equal(r.counter,ids);assert.equal(p.offerRev,rev+1)
      record()
    }
    const common=p.options.filter(n=>boons[n].kind==='boon')
    const fallback=common[(target+chance+seed)%common.length]??p.options[0]??-1
    const n=p.options.includes(target)?target:fallback
    assert.ok(n===-1||p.options.includes(n));r.choose(p,n,1)
    assert.equal(p.choice,n);choices.push(n);r.step(new Map())
    assert.equal(r.phase,'play')
  }
  assert.equal(offers.length,9);assert.equal(choices.length,7)
  assert.equal(p.rerolls,0);assert.equal(p.offerRev,9)
  assert.equal(p.mods.reduce((a,b)=>a+b,0),7)
  assert.equal(p.runes.toString(2).split('1').length-1,3)
  assert.ok(p.mods.every((n,i)=>n<=boons[i].max))
  assert.ok(p.mods.filter((n,i)=>boons[i].kind==='awakening'&&n>0).length<=1)
  return {offers,choices,mods:p.mods.slice()}
}

test('at least four seeds naturally reach thirty new commons and six rank-three routes within 7+2 draws',()=>{
  const reached=new Set(),rankThree=new Set(),signatures=new Set()
  const reachSeeds=[...seeds,...Array.from({length:28},(_,i)=>0x3c6ef35f+7919*i)]
  for(const seed of reachSeeds){
    const sample=campaign(seed,0,newCommons[0])
    assert.deepEqual(sample,campaign(seed,0,newCommons[0]));signatures.add(JSON.stringify(sample.offers))
    for(const target of newCommons)for(const hero of [0,1,2]){
      const trace=campaign(seed,hero,target)
      for(const n of trace.choices)if(newCommons.includes(n))reached.add(n)
    }
    for(const [hero,pair] of paths.entries())for(const path of pair){
      const trace=campaign(seed,hero,path)
      if(trace.mods[path]===3)rankThree.add(path)
    }
    if(signatures.size>=4&&reached.size===30&&rankThree.size===6)break
  }
  assert.ok(signatures.size>=4)
  assert.equal(newCommons.length,30)
  assert.deepEqual([...reached].sort((a,b)=>a-b),newCommons)
  assert.deepEqual([...rankThree].sort((a,b)=>a-b),paths.flat())
})

test('four reproducible themed builds form mid-run and reach rank three within seven offers and two rerolls',t=>{
  const builds=[
    {hero:0,kit:[4,0,2],common:[13,14],route:19},
    {hero:1,kit:[5,10,8],common:[27,28],route:22},
    {hero:2,kit:[2,6,9],common:[25,29],route:23},
    {hero:0,kit:[0,4,11],common:[32,33],route:20}
  ]
  function trace(seed,b){
    const r=new Run('THEMED',true,seed),p=r.join('行者',b.hero,b.kit),steps=[]
    r.start()
    for(const [chance,cleared] of [false,true,false,true,false,true,false].entries()){
      r.group=cleared?5:2;r.forge(cleared)
      const wanted=()=>[...b.common.filter(n=>!p.mods[n]),...(p.mods[b.route]<3?[b.route]:[])]
      const pick=()=>wanted().find(n=>p.options.includes(n))
      while(p.rerolls&&pick()===undefined){assert.equal(r.reroll(p),true)}
      const n=pick()??p.options.find(n=>boons[n].kind!=='awakening')??-1
      checkOffer(r,p,chance===0&&p.rerolls===2);r.choose(p,n,1);assert.equal(p.choice,n);r.step(new Map())
      steps.push({chance,rev:p.offerRev,rerolls:p.rerolls,choice:n,mods:p.mods.slice()})
    }
    assert.ok(p.offerRev<=9);assert.ok(p.rerolls>=0)
    return steps
  }
  const seeds=new Set()
  for(const b of builds){
    let found
    for(let seed=1;seed<=256;seed++){
      const steps=trace(seed,b),mid=steps[3].mods,end=steps[6].mods
      if(b.common.every(n=>mid[n]&&end[n])&&mid[b.route]>0&&end[b.route]===3){found={seed,steps};break}
    }
    assert.ok(found,JSON.stringify(b));assert.deepEqual(trace(found.seed,b),found.steps)
    t.diagnostic(JSON.stringify({...b,seed:found.seed,choices:found.steps.map(s=>s.choice),remaining:found.steps.at(-1).rerolls}))
    seeds.add(found.seed)
  }
  assert.ok(seeds.size>=2)
})

test('relic feedback is emitted only for an accepted Shift boost with boon 33',()=>{
  const r=room(),[p]=r.players;r.drops=[];p.mods[33]=1
  const relics=()=>r.events.filter(e=>e.type==='relic')
  r.control(p,{...IDLE,dash:true})
  assert.deepEqual(relics(),[{type:'relic',by:p.id,boon:33}])
  r.control(p,{...IDLE,dash:true});r.control(p,IDLE)
  assert.equal(relics().length,1)
  p.hp=0;r.control(p,{...IDLE,dash:true});assert.equal(relics().length,1)
  p.hp=100;p.dash=0;p.boost=0;p.mods[33]=0
  r.control(p,{...IDLE,dash:true});assert.equal(relics().length,1)
})

test('boon 32 feedback follows actual cycle completion, never reload start, swap, F or spring refill',()=>{
  for(const cause of ['completion','start','swap','skill','spring']){
    const r=room(),[p]=r.players;r.drops=[];p.mods[32]=1;p.ammo[0]=3
    p.reload=cause==='start'?0:cause==='spring'?.4:.01
    if(cause==='spring')r.drops=[{...p,kind:'spring',life:30}]
    const input=cause==='swap'?{gun:2}:cause==='skill'?{skill:true}:cause==='start'?{reload:true}:{}
    r.control(p,{...IDLE,...input})
    const events=r.events.filter(e=>e.type==='relic'&&e.boon===32)
    assert.equal(events.length,cause==='completion'?1:0,cause)
    if(events.length)assert.deepEqual(events[0],{type:'relic',by:p.id,boon:32})
    r.control(p,IDLE)
    assert.equal(r.events.filter(e=>e.type==='relic'&&e.boon===32).length,events.length)
  }
})

test('replaying paid refresh or skip messages does not spend or grant coins twice',()=>{
  const r=offered([0,1]),[p,q]=r.players,c=wire(r).connect(r,p)
  grantCoins(p,15)
  for(let i=0;i<2;i++)c.send(scope(r,p,{type:'reroll'}))
  const refresh=scope(r,p,{type:'reroll',paid:true})
  c.send(refresh)
  assert.equal(p.coins,10)
  rejected(r,p,()=>c.send(refresh))
  const skip=scope(r,p,{type:'choice',n:-2,skip:true,route:2})
  rejected(r,p,()=>c.send({...skip,skip:false}))
  rejected(r,p,()=>c.send({...skip,rev:skip.rev-1}))
  c.send(skip)
  assert.equal(p.choice,-2);assert.equal(p.vote,2);assert.equal(p.coins,16);assert.equal(q.coins,0)
  rejected(r,p,()=>c.send(skip))
})

test('relic payloads bind the actual book, revision of equipment, user confirmation, epoch and run',()=>{
  const r=room([0,1]),[p,q]=r.players,c=wire(r).connect(r,p)
  const d={x:p.x,y:p.y,z:p.z,kind:'relic',boon:build.lightframe,id:r.uid(),life:15}
  r.drops.push(d)
  const request={type:'relic',id:d.id,boon:d.boon,run:r.run,epoch:r.epoch,kit:p.kit,confirm:true}
  for(const invalid of [{id:-1},{boon:0},{run:r.run-1},{epoch:0},{kit:p.kit+1},{confirm:1},{confirm:false}]){
    rejected(r,p,()=>c.send({...request,...invalid}))
  }
  c.send(request)
  assert.equal(p.mods[d.boon],1);assert.equal(q.mods[d.boon],0)
  rejected(r,p,()=>c.send(request))
  const book={...d,id:r.uid(),life:40,boon:3};r.drops.push(book)
  c.send({...request,id:book.id,boon:book.boon,confirm:false})
  assert.equal(p.mods[3],1)
  const give={...request,action:'share',boon:3,rank:1}
  rejected(r,p,()=>c.send({...give,rank:0}))
  c.send(give);assert.equal(p.mods[3],0)
  rejected(r,p,()=>c.send(give))
  assert.equal(r.drops.filter(f=>f.donor===p.id).length,1)
})
