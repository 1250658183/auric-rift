import test from 'node:test'
import assert from 'node:assert/strict'
import {enqueue,consume} from '../server/inputs.js'
import {Run} from '../server/run.js'
const cmd=(n,extra)=>({n,f:0,r:0,gun:0,...extra})

test('simulated 15 FPS, 20 FPS, 30 FPS and 60 FPS players keep every movement tick',()=>{
  for(const batch of [4,3,2,1]){
    const seat={pending:[],p:{vx:0,vz:0,gun:0}}
    for(let i=1;i<=360;i++){
      if((i-1)%batch===0)for(let j=0;j<batch;j++)enqueue(seat.pending,cmd(i+j,{f:1,fire:true,held:true}))
      assert.equal(consume(seat).n,i)
    }
  }
})
test('a stall during stationary aim does not delay a fresh shot by eight ticks',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  for(let i=1;i<=7;i++)enqueue(s.pending,cmd(i))
  enqueue(s.pending,cmd(8,{fire:true}))
  consume(s)
  assert.equal(consume(s).n,8)
})
test('preserves action edges when the receive buffer overflows',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  const actions=[{dash:true},{reload:true},{skill:true},{jump:true},{fire:true},{interact:true},{gun:1}]
  for(let i=1;i<=24;i++)enqueue(s.pending,cmd(i,i<=actions.length?actions[i-1]:{gun:1,f:1}))
  assert.ok(s.pending.length<=8)
  for(let i=0;i<actions.length;i++)assert.deepEqual(consume(s),cmd(i+1,actions[i]))
})
test('slowly drains persistent input lag without simulating extra movement',()=>{
  const s={pending:[],p:{vx:0,vz:0,gun:0}}
  const move=n=>enqueue(s.pending,cmd(n,{f:1}))
  for(let i=0;i<6;i++)move(i)
  let last=-1
  for(let i=6;i<120;i++){
    move(i)
    const n=consume(s).n
    assert.ok(n>last&&n<=last+2)
    last=n
  }
  assert.equal(s.pending.length,1)
})
test('confirmed rounds have a unique serial across input skips and gun changes',()=>{
  const room=new Run('INPUT',true,1800)
  const p=room.join('如风',0)
  room.start()
  for(let i=0;i<132;i++)room.control(p,cmd(i*2+1,{gun:i<56?0:1,fire:true,held:true}))
  const rounds=room.events.filter(e=>e.type==='shot')
  assert.ok(rounds.length>7&&rounds.at(-1).gun===1)
  assert.deepEqual(rounds.map(e=>e.serial),Array.from({length:p.shots},(_,i)=>i+1))
})

// Exercise real Controls listeners without a GPU or browser dependency.
globalThis.matchMedia=()=>({matches:false})
const {Controls:DesktopControls}=await import('../src/controls.js?desktop-input-test')
globalThis.matchMedia=()=>({matches:true})
const {Controls:TouchControls}=await import('../src/controls.js?touch-input-test')
class Events{
  constructor(){this.listeners=new Map()}
  addEventListener(name,listener){
    if(!this.listeners.has(name))this.listeners.set(name,[])
    this.listeners.get(name).push(listener)
  }
  emit(name,extra={}){
    const e={type:name,button:0,movementX:0,movementY:0,pointerType:'touch',timeStamp:0,
      clientX:900,clientY:300,target:inputTarget(),preventDefault(){this.prevented=true},...extra}
    for(const fn of this.listeners.get(name)||[])fn(e)
    return e
  }
}
function inputTarget(key){
  return {tagName:'DIV',closest:selector=>selector==='[data-key]'&&key?{dataset:{key}}:null}
}
function inputHarness(touch=false,options={}){
  const win=new Events(),doc=new Events(),play=new Events(),stick={style:{transform:''}},sent=[]
  doc.pointerLockElement=null;doc.documentElement={requestPointerLock(){doc.requests=(doc.requests||0)+1}}
  doc.body={classList:{toggle(){}}};doc.querySelector=()=>stick;doc.getElementById=()=>play
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  play.setPointerCapture=()=>{}
  globalThis.document=doc;globalThis.addEventListener=win.addEventListener.bind(win)
  globalThis.innerWidth=1920
  const game={opts:{sensitivity:100,fov:74,map:false,...options},yaw:0,pitch:0,gun:0,
    me:{gun:0,loadout:[0,1,2]},view:{here:{ads:0,catalog:0},cam:{aspect:16/9},aimTick:42},
    state:{solo:false,epoch:3},active:()=>true,menu:{mode:'',back(){},mute(){}},save(){},
    pause(){this.pauses=(this.pauses||0)+1},interactLoot:()=>false,send:c=>sent.push(c)}
  const controls=new (touch?TouchControls:DesktopControls)(game)
  return {win,doc,play,stick,game,controls,sent}
}
const contact=(play,name,id,key,x=900,y=300,time=0)=>play.emit(name,{pointerId:id,target:inputTarget(key),clientX:x,clientY:y,timeStamp:time})

test('desktop ADS defaults to hold; toggle changes only on press edges and releases drag',()=>{
  for(const mode of [undefined,'hold','toggle']){
    const {doc,controls:c}=inputHarness(false,{adsMode:mode})
    doc.emit('mousedown',{button:2});assert.equal(c.command(1).ads,true)
    doc.emit('mousedown',{button:2});assert.equal(c.command(2).ads,true)
    doc.emit('mouseup',{button:2});assert.equal(c.drag,false)
    assert.equal(!!c.command(3).ads,mode==='toggle')
    if(mode==='toggle'){
      doc.emit('mousemove',{movementX:10});assert.equal(c.yaw,0)
      doc.emit('mousedown',{button:2});assert.equal(c.command(4).ads,undefined)
    }
    c.reset();assert.equal(c.command(5).ads,undefined);assert.equal(c.adsDown,false)
  }
})
test('hold/toggle retain primary fire, charge release, action edges and rescue commands',()=>{
  for(const mode of ['hold','toggle']){
    const {doc,win,controls:c}=inputHarness(false,{adsMode:mode})
    doc.emit('mousedown',{button:0});doc.emit('mousedown',{button:2})
    const first=c.command(1);assert.equal(first.fire,true);assert.equal(first.held,false);assert.equal(first.ads,true)
    assert.equal(c.command(2).held,true)
    win.emit('keydown',{code:'KeyE'});win.emit('keydown',{code:'KeyV'})
    const rescue=c.command(3)
    assert.equal(rescue.use,true);assert.equal(rescue.interact,true);assert.equal(rescue.alt,true)
    assert.equal(rescue.at,42)
    const next=c.command(4);assert.equal(next.use,true);assert.equal(next.interact,undefined);assert.equal(next.alt,undefined)
    doc.emit('mouseup',{button:0});assert.equal(c.command(5).release,true)
    assert.equal(c.command(6).release,undefined)
    win.emit('keyup',{code:'KeyE'});assert.equal(c.command(7).use,undefined)
  }
})
test('single desktop or touch loot interaction never emits held rescue or an automatic claim',()=>{
  const desk=inputHarness()
  desk.game.interactLoot=()=>true
  const press=desk.win.emit('keydown',{code:'KeyE'})
  assert.equal(press.prevented,true)
  assert.equal(desk.controls.command(1).use,undefined)
  assert.equal(desk.controls.command(2).interact,undefined)
  assert.equal(desk.sent.length,0)
  const mobile=inputHarness(true)
  mobile.game.interactLoot=()=>true
  const tap=contact(mobile.play,'pointerdown',1,'use')
  assert.equal(tap.prevented,true);assert.equal(mobile.controls.touches.size,0)
  assert.equal(mobile.controls.command(1).use,undefined)
  assert.equal(mobile.controls.command(2).interact,undefined)
  assert.equal(mobile.sent.length,0)
  mobile.game.interactLoot=()=>false
  contact(mobile.play,'pointerdown',2,'use')
  assert.equal(mobile.controls.command(3).use,true)
  assert.equal(mobile.controls.command(4).use,true)
  contact(mobile.play,'pointerup',2,'use')
  assert.equal(mobile.controls.command(5).use,undefined)
})
test('pointer-lock rescue, focus loss, reset and mark/map/weapon shortcuts stay intact',()=>{
  const {doc,win,game,controls:c,sent,stick}=inputHarness(false,{adsMode:'toggle'})
  doc.emit('pointerlockerror');assert.equal(c.failed,true)
  doc.emit('mousedown',{button:2});assert.equal(doc.requests,undefined)
  doc.emit('mousemove',{movementX:10});assert.ok(c.yaw>0)
  doc.emit('mousedown',{button:1});assert.equal(sent[0].type,'mark');assert.equal(sent[0].at,42)
  win.emit('keydown',{code:'Tab'});assert.equal(game.opts.map,true)
  win.emit('keyup',{code:'Tab'});assert.equal(game.opts.map,false)
  win.emit('keydown',{code:'Digit3'});assert.equal(game.gun,2)
  c.lock();assert.equal(doc.requests,1)
  doc.pointerLockElement={};doc.emit('pointerlockchange')
  assert.equal(c.failed,false);assert.equal(c.capture,true)
  doc.pointerLockElement=null;doc.emit('pointerlockchange');assert.equal(game.pauses,1)
  c.kick.fire({gun:0});game.state.solo=true
  win.emit('blur')
  assert.equal(game.pauses,2);assert.equal(c.command(1).ads,undefined)
  assert.equal(c.kick.y,0);assert.equal(c.drag,false);assert.equal(stick.style.transform,'')
  doc.pointerLockElement={};c.release();assert.equal(doc.pointerLockElement,null);assert.equal(c.capture,false)
})
test('native touch keeps movement, look and fire as three independent simultaneous contacts',()=>{
  const {play,controls:c,stick}=inputHarness(true)
  contact(play,'pointerdown',1,'move',60,500)
  contact(play,'pointerdown',2,'look',800,300)
  contact(play,'pointerdown',3,'fire',1100,500)
  contact(play,'pointermove',1,'move',85,480,20)
  contact(play,'pointermove',2,'look',810,302,20)
  contact(play,'pointermove',3,'fire',1104,500,20)
  assert.equal(c.touches.size,3);assert.ok(c.yaw>0&&c.pitch<0)
  const cmd=c.command(1)
  assert.ok(cmd.f>0&&cmd.r>0);assert.equal(cmd.fire,true);assert.equal(cmd.held,false)
  contact(play,'pointerup',2,'look')
  assert.equal(c.command(2).held,true);assert.notEqual(stick.style.transform,'')
  contact(play,'pointerup',3,'fire');assert.equal(c.command(3).release,true)
  contact(play,'pointercancel',1,'move');assert.equal(c.x,0);assert.equal(c.y,0)
  assert.equal(c.touches.size,0);assert.equal(stick.style.transform,'')
})
test('touch ADS stays natural tap-toggle even with desktop hold, until explicit touch hold',()=>{
  for(const adsMode of [undefined,'hold','toggle']){
    const {play,controls:c}=inputHarness(true,{adsMode})
    contact(play,'pointerdown',1,'ads');assert.equal(c.command(1).ads,true)
    contact(play,'pointerup',1,'ads');assert.equal(c.command(2).ads,true)
    contact(play,'pointerdown',2,'ads');assert.equal(c.command(3).ads,undefined)
    contact(play,'pointercancel',2,'ads');assert.equal(c.command(4).ads,undefined)
    contact(play,'pointerdown',3,'ads');c.reset();assert.equal(c.command(5).ads,undefined)
  }
  for(const release of ['pointerup','pointercancel','lostpointercapture']){
    const {play,controls:c,game}=inputHarness(true,{touchAdsMode:'hold'})
    contact(play,'pointerdown',1,'ads');contact(play,'pointerdown',2,'ads')
    assert.equal(c.command(1).ads,true)
    contact(play,release,1,'ads');assert.equal(c.command(2).ads,true)
    game.opts.touchAdsMode='toggle' // Hold ownership belongs to the active gesture.
    contact(play,release,2,'ads');assert.equal(c.command(3).ads,undefined)
  }
})
test('touch acceleration is opt-in, bounded, event-speed based and absent on desktop',()=>{
  const trace=(hz,curve,touch=true)=>{
    const {play,controls:c}=inputHarness(touch,{touchCurve:curve})
    if(touch){
      contact(play,'pointerdown',1,'look',500,300)
      for(let i=1;i<=hz;i++)contact(play,'pointermove',1,'look',500+900*i/hz,300,1000*i/hz)
    }else for(let i=0;i<hz;i++)c.look(900/hz,0,1/hz)
    return c.yaw
  }
  for(const hz of [30,60,144]){
    const linear=trace(hz,false),accelerated=trace(hz,true)
    assert.ok(accelerated>linear&&accelerated<=linear*1.8)
    assert.ok(Math.abs(accelerated-trace(60,true))<1e-11)
    assert.ok(Math.abs(trace(hz,true,false)-trace(hz,false,false))<1e-11)
  }
})
test('touch map/mark/swap and canceled fire retain their original edge semantics',()=>{
  const {play,controls:c,game,sent}=inputHarness(true)
  contact(play,'pointerdown',1,'Tab');assert.equal(game.opts.map,true)
  contact(play,'pointerup',1,'Tab');assert.equal(game.opts.map,false)
  contact(play,'pointerdown',2,'mark');assert.equal(sent[0].type,'mark')
  contact(play,'pointerdown',3,'swap');assert.equal(game.gun,1)
  contact(play,'pointerdown',4,'fire');c.command(1)
  contact(play,'pointercancel',4,'fire');assert.equal(c.command(2).release,undefined)
  c.reset();assert.equal(c.touches.size,0)
})
