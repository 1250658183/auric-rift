import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Run} from '../server/run.js'

// Keep the actual client prediction, command batching and preferences. Only
// replace the automatic boot so the test never creates a socket or renderer.
globalThis.matchMedia=()=>({matches:false})
const entry=new URL('../src/main.js',import.meta.url)
const code=readFileSync(entry,'utf8').replace(/from '(\..+?)'/g,(_,file)=>'from '+JSON.stringify(new URL(file,entry).href))
assert.match(code,/new Game\(\)\s*$/)
const isolated=code.replace(/new Game\(\)\s*$/,'export {Game,configuration,Controls}')
const {Game,configuration,Controls}=await import('data:text/javascript;base64,'+Buffer.from(isolated+'\n//# sourceURL=client-ads.js').toString('base64'))
globalThis.matchMedia=()=>({matches:true})
const {Controls:Coarse}=await import('../src/controls.js?coarse-ads')
let saved
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:()=>saved,setItem:(key,data)=>{saved=data}
},configurable:true})

function events(){
  const map=new Map()
  return {
    addEventListener(type,fn){map.set(type,fn)},
    emit(type,props={}){
      const target={tagName:'DIV',closest:name=>name==='[data-key]'&&props.key?{dataset:{key:props.key}}:null}
      map.get(type)?.({type,target,preventDefault(){},pointerType:'mouse',movementX:0,movementY:0,
        clientX:0,clientY:0,timeStamp:0,...props})
    }
  }
}

function setup(options={},Device=Controls){
  const win=events(),doc=events(),play=events(),stick={style:{}}
  globalThis.addEventListener=win.addEventListener
  globalThis.document=doc
  globalThis.requestAnimationFrame=()=>{}
  doc.getElementById=()=>play;doc.querySelector=()=>stick
  doc.body={classList:{toggle(){}}}
  doc.documentElement={requestPointerLock(){doc.pointerLockElement=this;doc.emit('pointerlockchange')}}
  doc.exitPointerLock=()=>{doc.pointerLockElement=null;doc.emit('pointerlockchange')}
  play.setPointerCapture=()=>{}
  saved=JSON.stringify(options)
  const room=new Run('INPUT',true,21),p=room.join('旅者',0)
  room.start(false)
  const frames=[],sent=[],game=Object.assign(Object.create(Game.prototype),{
    me:structuredClone(p),state:room.snapshot(),online:true,menu:{panels:{maps:[room.map]}},opts:configuration(),
    gun:0,yaw:0,pitch:0,last:0,sequence:0,predicted:new Map(),pending:[],unsent:[],clock:0,stride:{x:0,y:0,z:0},
    delayed:false,delivery:{flush(){},interrupted:()=>false},audio:{sync(){},action(){}},
    view:{frame:(state,eye)=>frames.push(eye.ads),loot:{present(){}}},
    send(m){for(const c of m.cmd){sent.push(c);room.control(p,c)}}
  })
  const controls=game.controls=new Device(game)
  const touch=(type,id,key,x=0)=>play.emit(type,{pointerType:'touch',pointerId:id,key,clientX:x})
  const right=()=>doc.emit('mousedown',{button:2,buttons:2})
  return {game,controls,p,win,doc,play,touch,right,frames,sent}
}

test('RMB release reaches the next display frame and the first outgoing command after a lost mouseup',()=>{
  for(const [event,props] of [['mousemove',{buttons:0}],['pointermove',{buttons:1}],['pointercancel',{}],['pointerup',{button:2}],['mouseup',{button:2}]]){
    const {game,controls,doc,right,p,frames,sent}=setup()
    right();assert.ok(controls.locked)
    doc.emit('mousemove',{buttons:2,movementX:5})
    game.frame(18)
    assert.ok(game.me.ads&&p.ads&&frames[0])
    doc.emit(event,props)
    game.frame(20) // no new physics tick yet
    assert.equal(frames[1],false,event)
    assert.equal(sent.length,1)
    game.frame(35)
    assert.equal(sent.length,2)
    assert.equal(sent[1].ads,undefined)
    assert.equal(p.ads,false)
    assert.equal(game.me.ads,false)
    assert.ok(controls.locked)
  }
})

test('the right button can leave a chord without firing or interrupting the held trigger',()=>{
  const {controls:c,doc,right,win}=setup()
  right();doc.emit('mousedown',{button:0,buttons:3})
  assert.ok(c.command(1).ads)
  doc.emit('pointermove',{buttons:1})
  const command=c.command(2)
  assert.ok(command.fire&&command.held)
  assert.equal(command.ads,undefined)
  assert.equal(command.release,undefined)
  win.emit('mouseup',{button:0,buttons:0})
  doc.emit('mouseup',{button:0,buttons:0})
  assert.equal(c.command(3).release,true)
  assert.equal(c.command(4).release,undefined)
  right();win.emit('mouseup',{button:2})
  assert.equal(c.command(5).ads,undefined)
})

test('only explicit toggle survives mouse release and a saved touch setting is independent',()=>{
  for(const mode of [undefined,false,true,'hold','broken','toggle']){
    const {game,controls:c,right,doc}=setup({adsMode:mode,touchAdsMode:'hold'})
    game.save()
    assert.equal(configuration().adsMode,mode==='toggle'?'toggle':'hold')
    assert.equal(configuration().touchAdsMode,'hold')
    right();right()
    assert.equal(c.command(1).ads,true)
    doc.emit('pointerup',{button:2});doc.emit('mouseup',{button:2})
    assert.equal(!!c.command(2).ads,mode==='toggle')
    right()
    assert.equal(!!c.command(3).ads,mode!=='toggle')
  }
})

test('mouse and touch releases clear only their own aim, even on a hybrid screen',()=>{
  for(const Device of [Controls,Coarse]){
    const {controls:c,touch,doc,right}=setup({touchAdsMode:'hold'},Device)
    touch('pointerdown',1,'ads');right()
    touch('pointerup',1,'ads')
    assert.ok(c.command(1).ads)
    doc.emit('mouseup',{button:2,sourceCapabilities:{firesTouchEvents:true}})
    assert.ok(c.command(2).ads)
    touch('pointerdown',2,'ads')
    doc.emit('mouseup',{button:2})
    assert.ok(c.command(3).ads)
    touch('pointercancel',2,'ads')
    assert.equal(c.command(4).ads,undefined)
  }
})

test('camp drops the previous trigger and recoil but accepts a fresh click after unlock',()=>{
  const {game,controls:c,doc,win,right}=setup()
  right();doc.emit('mousedown',{button:0,buttons:3})
  for(const code of ['KeyW','KeyD','KeyV','KeyF','Space'])win.emit('keydown',{code})
  c.kick.fire(game.me)
  game.state.phase='forge'
  c.enterCamp()
  assert.ok(c.locked&&c.capture)
  assert.equal(c.kick.y,0)
  doc.emit('mousemove',{buttons:0,movementX:9})
  assert.ok(c.yaw>0)
  assert.deepEqual(c.command(1),{f:1,r:1,n:1,gun:0,pitch:0,yaw:c.yaw})
  doc.exitPointerLock()
  doc.emit('mousedown',{button:0,buttons:1})
  assert.ok(c.locked)
  assert.deepEqual(c.command(2),{f:1,r:1,n:2,gun:0,pitch:0,yaw:c.yaw,fire:true,held:false,at:game.view.aimTick})
})

test('entering camp preserves a touch joystick and held camera swipe without releasing a charged shot',()=>{
  const {game,controls:c,touch}=setup({},Coarse)
  touch('pointerdown',1,'move');touch('pointermove',1,'move',24)
  touch('pointerdown',2,'fire');touch('pointerdown',3,'ads')
  game.state.phase='forge';c.enterCamp()
  touch('pointermove',2,'fire',22)
  assert.ok(c.command(1).r>.5&&c.yaw>0)
  touch('pointerup',2,'fire');touch('pointerup',3,'ads')
  game.state.phase='play'
  const command=c.command(2)
  assert.ok(command.r>.5&&!command.release&&!command.fire&&!command.ads)
  touch('pointerup',1,'move')
  assert.equal(c.command(3).r,0)
})
