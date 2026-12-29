import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Ballistics, HandTrail} from '../src/ballistics.js'
import {Sound} from '../src/sound.js'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const cam=new T.PerspectiveCamera()
const ray=(mode,extra={})=>({mode,a:vec(0,1,0),b:vec(0,1,-15),color:0x55aaff,weapon:11,...extra})
function check(mesh){
  assert.ok(mesh.vertices<=mesh.capacity)
  assert.ok(mesh.indices<=mesh.index.array.length)
  assert.ok(mesh.pos.array.subarray(0,3*mesh.vertices).every(Number.isFinite))
  assert.ok(mesh.rgba.array.subarray(0,4*mesh.vertices).every(Number.isFinite))
  assert.ok(mesh.index.array.subarray(0,mesh.indices).every(n=>n<mesh.vertices))
  assert.equal(mesh.mesh.geometry.drawRange.count,mesh.indices)
}
test('sustained beam follows muzzle, charged helix stays fixed, ADS suppresses only local tracers',()=>{
  const fx=new Ballistics(new T.Scene())
  const heat=ray('tether',{local:true,heat:1}),charged=ray('charge',{local:true,weapon:3,charge:1})
  const draw=(f,x,ads=0,enable=false)=>{
    fx.setBarrel(vec(x,1,-2),ads,enable,f.weapon);fx.begin()
    assert.equal(fx.ray(f,.84,2,cam,true),true)
    fx.flush();check(fx)
    return fx.indices
  }
  const count=draw(heat,1)
  assert.ok(count>0)
  const size=Math.abs(fx.pos.getY(0)-fx.pos.getY(1))
  draw({...heat,heat:0},1)
  assert.ok(Math.abs(fx.pos.getY(0)-fx.pos.getY(1))<size)
  draw(heat,2);assert.equal(heat.a.x,2)
  assert.ok(draw(charged,1)>count)
  draw(charged,2);assert.equal(charged.a.x,1)
  assert.equal(draw(heat,1,1),0)
  assert.equal(draw({...heat,local:false},1,1),count)
  assert.equal(draw(heat,1,1,true),count)
  const close=ray('tether',{local:true,b:vec(0,0,-.5)})
  draw(close,1)
  assert.ok(close.a.length()<close.b.length())
})
test('six archetypes emit distinct indexed geometry and stay finite in close-range crossfire',()=>{
  const fx=new Ballistics(new T.Scene()),buffers=fx.attributes.map(a=>a.array)
  const d=vec(0,0,-3),history={count:2,p:[vec(0,0,-2),d]}
  for(const high of [false,true]){
    const signatures=[]
    for(const mode of ['scatter','charge','tether','lob','return','homing']){
      fx.begin()
      if(!fx.ray(ray(mode,{heat:1,charge:1}),1,1,cam,high)){
        fx.projectile({...d,mode,id:3},history,0xffffff,1,1,high)
      }
      fx.flush();check(fx)
      assert.ok(fx.indices>0)
      signatures.push(fx.vertices)
    }
    assert.equal(new Set(signatures).size,6)
    for(let i=0;i<300;i++){
      fx.projectile({...d,id:4,mode:'lob',well:true},history,0xffffff,i,1,high)
      fx.ray(ray('tether',{heat:Infinity}),1,i,cam,high)
    }
    fx.flush();check(fx)
    assert.ok(fx.vertices>fx.capacity*.9)
    fx.clear();assert.equal(fx.mesh.visible,false)
    fx.attributes.forEach((a,i)=>assert.equal(a.array,buffers[i]))
  }
})
test('sigil indicators show only the local player’s marks and blade tracks actual tip, clearing on reset',()=>{
  const root=new T.Scene(),fx=new Ballistics(root),hands=new HandTrail(root)
  const mob={x:1,y:0,z:-6,sigils:{1:1,2:3},hp:40}
  fx.begin();fx.sigils(mob,{id:1},cam,1);const one=fx.vertices
  fx.begin();fx.sigils(mob,{id:2},cam,1);assert.equal(fx.vertices,one*3)
  fx.begin();fx.sigils(mob,{id:3},cam,1);assert.equal(fx.vertices,0)
  assert.ok(one>0)
  hands.fire()
  for(let i=0;i<10;i++)hands.draw(vec(.5-.1*i,.3-.05*i,-1.3),.016,9,0xffffff,0)
  check(hands);assert.ok(hands.vertices>0)
  assert.equal(hands.pos.getX(0),.5)
  assert.ok(Math.abs(hands.pos.getX(18)+.4)<1e-6)
  hands.clear();assert.equal(hands.indices,0)
  hands.fire();hands.draw(vec(),.016,6,0xffffff,1)
  assert.equal(hands.indices,0)
})
test('six bespoke weapon sounds use bounded cached waveforms at 48kHz; arrival and hammer coalesce',()=>{
  const s=new Sound({mute:false,vol:.8},true)
  const sampleRate=48000
  s.ctx={currentTime:1,state:'running',sampleRate,createBuffer(channels,size,hz){
    const data=new Float32Array(size)
    return {duration:size/hz,getChannelData:()=>data}
  }}
  const lengths=new Set()
  for(const mode of ['charge','scatter','lob','return','homing','tether']){
    const key=s.mechanism(mode),samples=s.buffers[key].getChannelData()
    assert.ok(samples.every(n=>Number.isFinite(n)&&Math.abs(n)<=1))
    assert.ok(samples.some(n=>Math.abs(n)>.15))
    assert.equal(s.buffers[s.mechanism(mode)].getChannelData(),samples)
    lengths.add(samples.length)
  }
  assert.equal(lengths.size,6)
  const sounds=[]
  s.pulse=(...args)=>sounds.push(args)
  for(let i=0;i<10;i++){s.action('encounter');s.action('hammer')}
  assert.equal(sounds.length,7)
  s.ctx.currentTime=2
  s.action('encounter');s.action('hammer')
  assert.equal(sounds.length,14)
})

test('wall impacts follow only contacted front faces and crop at block edges',async()=>{
  const {blockContact}=await import('../src/fx-composite.js')
  const map={blocks:[{x:0,z:-2,w:2,d:1,h:4}]}
  const eye=vec(0,1.5,0)
  const hit=blockContact(eye,vec(1.94,1,-1),map)
  assert.deepEqual(hit.normal,{x:0,y:0,z:1})
  assert.ok(Math.abs(hit.r-.06)<.001)
  assert.equal(blockContact(eye,vec(0,1,-.8),map),undefined)
  assert.equal(blockContact(eye,vec(0,1,-3),map),undefined)
  assert.equal(blockContact(eye,vec(0,4.1,-1),map),undefined)
  assert.equal(blockContact(vec(0,6,0),vec(0,4,-1.7),map).normal.y,1)
})

test('server shots, channel ticks and detonation route to the correct pools without duplicating beams',async()=>{
  const saved=globalThis.document
  globalThis.document={createElement(){return {getContext(){return {
    createRadialGradient(){return {addColorStop(){}}},fillRect(){}
  }}}}}
  let Effects
  try{({Effects}=await import('../src/fx.js'))}
  finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved}
  const fx=new Effects(new T.Scene(),new T.Scene()),from=vec(0,1.7,0),to=vec(0,1.8,-13)
  const player={id:1,x:0,y:0,z:0,hp:100}
  const state={zone:0,expedition:{markers:[]},mobs:[],players:[],traces:[],shots:[],drops:[],hazards:[],travel:[]}
  const tick=t=>fx.draw(state,player,cam,.016,t,true)
  const cast={type:'shot',by:1,gun:0,weapon:11,mode:'tether',heat:0,from,to,hit:true,vent:true}
  fx.setBarrel(vec(.3,1.5,-1),0,false,11)
  fx.event(cast,1);tick(0)
  const indices=fx.ballistics.indices
  assert.ok(indices>0);check(fx.ballistics)
  fx.event({type:'bolt',mode:'tether',by:1,gun:11,heat:.6,from,to},1);tick(.08)
  assert.equal(fx.entries.filter(f=>f.mode==='tether').length,1)
  assert.equal(fx.entries[0].vent,true);assert.equal(fx.entries[0].heat,.6)
  fx.event({...cast,by:2},1);tick(.12)
  assert.equal(fx.ballistics.indices,indices*2)
  fx.clear()
  const pellets=Array.from({length:5},(_,i)=>vec(i*.25,1.6,-9))
  fx.event({type:'shot',weapon:1,gun:0,from,to,pellets,by:1,hit:true},1)
  fx.event({type:'blast',mode:'sigil',by:1,pos:to,r:1.3},1)
  fx.event({type:'confluence',label:'紧膛 · 回声',by:1,pos:to},1)
  tick(.2)
  assert.equal(fx.entries.filter(f=>f.mode==='scatter').length,5)
  assert.ok(fx.entries.some(f=>f.echo))
  assert.equal(fx.composite.bursts[0].kind,'shatter')
  assert.ok(fx.ballistics.indices>0);check(fx.ballistics)
  fx.clear();assert.equal(fx.ballistics.mesh.visible,false)
})
