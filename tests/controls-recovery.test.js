import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.matchMedia=()=>({matches:false})
const {Controls:Desktop}=await import('../src/controls.js?recovery-desktop')
globalThis.matchMedia=()=>({matches:true})
const {Controls:Touch}=await import('../src/controls.js?recovery-touch')

function events(){
  const handlers=new Map()
  return {
    addEventListener(type,listener){handlers.set(type,listener)},
    emit(type,data={}){
      const target={tagName:'DIV',closest:q=>q==='[data-key]'&&data.key?{dataset:{key:data.key}}:null}
      handlers.get(type)?.({type,target,preventDefault(){},pointerId:1,pointerType:'touch',clientX:200,clientY:300,timeStamp:0,...data})
    }
  }
}
function setup(Device=Desktop,solo=false){
  const win=events(),doc=events(),play=events(),stick={style:{}}
  globalThis.addEventListener=win.addEventListener
  globalThis.document=doc
  doc.documentElement={requestPointerLock(){throw new Error('denied')}}
  doc.exitPointerLock=()=>{doc.pointerLockElement=null}
  doc.body={classList:{toggle(){}}}
  doc.getElementById=()=>play
  doc.querySelector=()=>stick
  play.setPointerCapture=()=>{}
  const game={
    yaw:0,pitch:0,gun:0,opts:{sensitivity:100,fov:74},state:{solo,phase:'play'},view:{aimTick:8},
    menu:{mode:''},pauses:0,active(){return !this.menu.mode},interactLoot(){return false},
    pause(){this.pauses++;this.menu.mode='pause';controls.release()}
  }
  const controls=new Device(game)
  return {win,doc,play,game,controls,stick}
}
const idle={n:1,yaw:0,pitch:0,f:0,r:0,gun:0}

test('hidden document without blur clears keys, pending actions and the map; only solo pauses',()=>{
  for(const solo of [false,true]){
    const {win,doc,game,controls}=setup(Desktop,solo)
    for(const code of ['KeyW','KeyE','Tab','Space'])win.emit('keydown',{code})
    doc.emit('mousedown',{button:0})
    doc.hidden=true;doc.emit('visibilitychange')
    assert.equal(game.pauses,Number(solo))
    assert.equal(game.opts.map,false)
    doc.hidden=false;doc.emit('visibilitychange')
    game.menu.mode=''
    doc.emit('mouseup',{button:0})
    assert.deepEqual(controls.command(1),idle)
    win.emit('keydown',{code:'KeyW'})
    assert.equal(controls.command(2).f,1)
    win.emit('blur')
    assert.equal(controls.command(3).f,0)
  }
})

test('camp stays interactive on focus loss and unlock, and sends the normal weapon controls without hero skills',()=>{
  for(const solo of [false,true]){
    const {win,doc,controls,game}=setup(Desktop,solo)
    game.state.phase='forge'
    let toggles=0
    game.menu.readyCamp=()=>{toggles++}
    win.emit('keydown',{code:'KeyP'})
    win.emit('keydown',{code:'KeyP',repeat:true})
    assert.equal(toggles,1)
    doc.emit('mousedown',{button:0})
    assert.equal(controls.failed,true,'camp attempts pointer lock and falls back to drag when denied')
    doc.emit('mousemove',{buttons:1,movementX:10,movementY:0})
    assert.ok(game.yaw>0)
    for(const code of ['KeyW','KeyF','Space','KeyV','KeyE'])win.emit('keydown',{code})
    assert.deepEqual(controls.command(1),{...idle,f:1,jump:true,yaw:game.yaw,fire:true,held:false,alt:true,at:8})
    doc.pointerLockElement={};doc.emit('pointerlockchange')
    doc.pointerLockElement=null;doc.emit('pointerlockchange')
    win.emit('blur')
    assert.equal(game.pauses,0)
    assert.deepEqual(controls.command(2),{...idle,n:2,yaw:game.yaw})
  }
})

test('page suspension without pointerup clears stick, queued touch actions and held fire',()=>{
  const {win,play,controls,stick}=setup(Touch)
  play.emit('pointerdown',{key:'move'})
  play.emit('pointermove',{clientX:240})
  play.emit('pointerdown',{pointerId:2,key:'fire'})
  play.emit('pointerdown',{pointerId:3,key:'ultimate'})
  win.emit('pagehide')
  play.emit('pointerup',{pointerId:2})
  assert.deepEqual(controls.command(1),idle)
  assert.equal(controls.touches.size,0)
  assert.equal(stick.style.transform,'')
})

test('after lock denial a missed mouseup stops only missing buttons, without firing charged shots',()=>{
  const {doc,controls,win}=setup()
  doc.emit('mousedown',{button:0});doc.emit('mousedown',{button:2})
  assert.equal(controls.failed,true)
  assert.equal(controls.command(1).fire,true)
  doc.emit('mousemove',{buttons:2,movementX:8,movementY:0})
  const held=controls.command(2)
  assert.equal(held.fire,undefined);assert.equal(held.release,undefined)
  assert.ok(held.yaw>0&&held.ads)
  doc.emit('mousemove',{buttons:0,movementX:8,movementY:0})
  assert.equal(controls.command(3).ads,undefined)
  assert.equal(controls.yaw,held.yaw)
  assert.equal(controls.drag,false)
  doc.documentElement.requestPointerLock=()=>{doc.pointerLockElement={};doc.emit('pointerlockchange')}
  win.emit('keydown',{code:'KeyL'})
  assert.equal(controls.failed,false)
  doc.emit('mousemove',{buttons:0,movementX:8,movementY:0})
  assert.ok(controls.yaw>held.yaw)
})

test('failed touch capture does not leave an owner or block the next fire press',()=>{
  const {play,controls}=setup(Touch)
  play.setPointerCapture=()=>{throw new DOMException('pointer expired','NotFoundError')}
  play.emit('pointerdown',{key:'fire'})
  assert.equal(controls.touches.size,0)
  assert.deepEqual(controls.command(1),idle)
  play.setPointerCapture=()=>{}
  play.emit('pointerdown',{pointerId:2,key:'fire'})
  assert.equal(controls.command(2).held,false)
  play.emit('pointerup',{pointerId:2})
  assert.equal(controls.command(3).release,true)
})

test('touch cancellation before the simulation tick discards the pending action, normal taps still work',()=>{
  for(const key of ['jump','dash','skill','use','reload','alt','tactic','ultimate']){
    for(const cancel of ['pointercancel','lostpointercapture']){
      const {play,controls}=setup(Touch)
      play.emit('pointerdown',{key});play.emit(cancel)
      assert.deepEqual(controls.command(1),idle)
      play.emit('pointerdown',{key});play.emit('pointerup');play.emit('lostpointercapture')
      assert.equal(controls.command(2)[key==='use'?'interact':key],true)
    }
  }
})

test('interrupted rescue touch preserves another rescue finger until its own release',()=>{
  const {play,controls}=setup(Touch)
  play.emit('pointerdown',{key:'use'})
  play.emit('pointerdown',{key:'use',pointerId:2})
  play.emit('pointercancel')
  assert.equal(controls.command(1).use,true)
  play.emit('lostpointercapture',{pointerId:2})
  assert.equal(controls.command(2).use,undefined)
})

test('cancelled touch cannot erase an earlier completed tap or keyboard action',()=>{
  for(const keyboard of [false,true]){
    const {play,controls,win}=setup(Touch)
    if(keyboard)win.emit('keydown',{code:'KeyV'})
    else{play.emit('pointerdown',{key:'alt'});play.emit('pointerup')}
    play.emit('pointerdown',{key:'alt',pointerId:2})
    play.emit('pointercancel',{pointerId:2})
    assert.equal(controls.command(1).alt,true)
    assert.equal(controls.command(2).alt,undefined)
  }
})

test('Esc and browser unlock both pause once, discard pending input and tolerate denied recapture',async()=>{
  for(const escape of [true,false]){
    const {win,doc,game,controls}=setup(Desktop,true)
    doc.pointerLockElement={};doc.emit('pointerlockchange')
    win.emit('keydown',{code:'KeyD'});doc.emit('mousedown',{button:0})
    if(escape)win.emit('keydown',{code:'Escape'})
    doc.pointerLockElement=null;doc.emit('pointerlockchange')
    win.emit('blur');doc.hidden=true;doc.emit('visibilitychange')
    assert.equal(game.pauses,1)
    doc.hidden=false;doc.emit('visibilitychange')
    game.menu.mode=''
    doc.documentElement.requestPointerLock=()=>Promise.reject(new Error('denied'))
    controls.lock();await Promise.resolve()
    assert.equal(controls.failed,true)
    doc.emit('mouseup',{button:0})
    assert.deepEqual(controls.command(1),idle)
    game.opts.adsMode='toggle'
    doc.emit('mousedown',{button:2})
    doc.emit('mousemove',{buttons:0,movementX:7,movementY:0})
    assert.equal(controls.drag,false)
    assert.equal(controls.command(2).ads,true)
    doc.emit('mousedown',{button:2})
    assert.equal(controls.command(3).ads,undefined)
    doc.emit('mousedown',{button:0})
    assert.equal(controls.command(4).fire,true)
  }
})
