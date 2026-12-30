import test from 'node:test'
import assert from 'node:assert/strict'
import {Sound,fireProfile,hitProfile,reloadProfile,voiceLimits} from '../src/sound.js'
import {guns} from '../shared/rules.js'
import {factions} from '../shared/factions.js'

class Param{
  constructor(value=0){this.value=value;this.calls=[]}
  set(method,value,time){
    assert.ok(Number.isFinite(value)&&Number.isFinite(time),`${method}: finite automation`)
    if(method==='exponential')assert.ok(value>0)
    this.value=value;this.calls.push({method,value,time})
  }
  setValueAtTime(value,time){this.set('set',value,time)}
  linearRampToValueAtTime(value,time){this.set('linear',value,time)}
  exponentialRampToValueAtTime(value,time){this.set('exponential',value,time)}
  setTargetAtTime(value,time,span){assert.ok(Number.isFinite(span)&&span>0);this.set('target',value,time)}
}
class Node{
  constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.connections=[];this.disconnects=0;ctx.nodes.push(this)}
  connect(node){this.connections.push(node);return node}
  disconnect(){this.connections=[];this.disconnects++}
}
class Source extends Node{
  constructor(ctx,kind){super(ctx,kind);this.frequency=new Param();this.playbackRate=new Param(1);this.stops=[]}
  start(time=this.ctx.currentTime){
    assert.ok(Number.isFinite(time)&&time>=this.ctx.currentTime)
    if(this.ctx.failStart)throw new Error('start failed')
    this.started=time;this.ctx.starts.push(this)
  }
  stop(time=this.ctx.currentTime){
    assert.ok(Number.isFinite(time));this.stops.push(time)
    if(this.failStop||this.ctx.failStop)throw new Error('already stopped')
  }
}
class Context{
  constructor(){this.currentTime=1;this.sampleRate=12000;this.state='running';this.nodes=[];this.starts=[];this.buffers=[];this.destination={}}
  createGain(){const n=new Node(this,'gain');n.gain=new Param(1);return n}
  createStereoPanner(){const n=new Node(this,'pan');n.pan=new Param();return n}
  createBiquadFilter(){const n=new Node(this,'filter');n.frequency=new Param();n.Q=new Param();return n}
  createOscillator(){return new Source(this,'oscillator')}
  createBufferSource(){return new Source(this,'buffer')}
  createDynamicsCompressor(){
    const n=new Node(this,'limiter')
    for(const key of ['threshold','knee','ratio'])n[key]=new Param()
    return n
  }
  createBuffer(channels,length,rate){
    assert.equal(channels,1);assert.ok(Number.isInteger(length)&&length>0)
    const data=new Float32Array(length),buffer={duration:length/rate,getChannelData:()=>data}
    this.buffers.push(buffer);return buffer
  }
  async decodeAudioData(){return this.createBuffer(1,2400,this.sampleRate)}
  async resume(){this.state='running'}
}
const player={id:1,x:0,y:0,z:0,yaw:0}
const hit=(extra={})=>({type:'hit',by:1,mob:9,pos:{x:0,y:1,z:-2},...extra})
function sound(opts={}){
  const s=new Sound({mute:false,vol:1,music:0,...opts},true),c=s.ctx=new Context()
  s.master=c.createGain();s.music=c.createGain();s.noise=c.createBuffer(1,9600,c.sampleRate)
  s.noise.getChannelData(0).fill(.25)
  for(const key of ['rifle','shell','rail','reload','roar'])s.buffers[key]=c.createBuffer(1,2400,c.sampleRate)
  return s
}
const keys=s=>s.ctx.starts.map(n=>Object.keys(s.buffers).find(k=>s.buffers[k]===n.buffer)).filter(Boolean)
const lowCount=s=>keys(s).filter(k=>k==='mechanical:low-ammo').length
function bounds(s){
  assert.ok(s.voices.size<=voiceLimits.total)
  assert.ok([...s.voices].filter(v=>v.remote).length<=voiceLimits.remote)
  assert.ok([...s.voices].filter(v=>!v.confirm).length<=voiceLimits.total-voiceLimits.reserve)
  assert.ok(s.ctx.starts.filter(n=>!n.disconnects).length<=voiceLimits.total)
  for(const v of s.voices){
    assert.ok(v.nodes.includes(v.source))
    if(!v.loop)assert.ok(Number.isFinite(v.end)&&v.end>v.start&&v.end-v.start<=4.01)
  }
}
function disconnected(voices){
  for(const v of voices){
    assert.equal(v.source.onended,null)
    for(const n of v.nodes){assert.ok(n.disconnects>0,n.kind);assert.deepEqual(n.connections,[])}
  }
}
function documentFor(t,value){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value})
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'document',descriptor)
    else delete globalThis.document
  })
}

test('all eighteen actual catalog profiles are unique, finite and consumed by fire',()=>{
  for(const alt of [false,true]){
    const profiles=guns.map(g=>fireProfile(g.id,alt))
    assert.equal(new Set(profiles.map(p=>JSON.stringify(p))).size,18)
    for(const [id,p] of profiles.entries()){
      assert.equal(p.base,['rifle','shell','rail'][guns[id].model])
      assert.equal(p.mechanical,guns[id].primary)
      assert.ok(p.layers.length<=3)
      for(const layer of p.layers){
        assert.ok(layer.slice(0,4).every(Number.isFinite))
        assert.ok(layer[2]>0&&layer[2]<=.31&&layer[3]>0&&layer[3]<=.43)
      }
      const s=sound()
      s.fire(id,.4,false,1,alt)
      assert.equal(s.voices.size,alt?5:4)
      assert.ok(keys(s).includes(p.base)&&keys(s).includes('mechanical:'+p.mechanical))
      const waves=[...s.voices].filter(v=>v.source.kind==='oscillator')
      assert.equal(waves[0].source.type,p.layers[1][6])
      assert.equal(waves[0].source.frequency.calls[0].value,p.layers[1][0])
      bounds(s)
    }
  }
  assert.equal(fireProfile(18).mechanical,'hitscan')
  for(const id of [-1,19,1.5,'1',undefined])assert.equal(fireProfile(id),null)
})

test('decoded bases and bounded synthesized mechanisms are reused across shots and resets',()=>{
  const s=sound()
  s.fire(5,0,false,1,false,{ammo:1,capacity:6})
  const body=s.buffers.shell,mechanical=s.buffers['mechanical:lob'],low=s.buffers['mechanical:low-ammo']
  assert.ok(mechanical.getChannelData(0).every(n=>Number.isFinite(n)&&Math.abs(n)<=1))
  assert.ok(low.getChannelData(0).every(n=>Number.isFinite(n)&&Math.abs(n)<=1))
  const count=s.ctx.buffers.length
  s.reset();s.fire(5,0,false,1,false,{ammo:1,capacity:6})
  assert.equal(s.ctx.buffers.length,count)
  assert.equal(s.buffers.shell,body);assert.equal(s.buffers['mechanical:lob'],mechanical)
  assert.equal(s.buffers['mechanical:low-ammo'],low)
  assert.equal(s.voices.size,5)
})

test('20% accent uses only supplied remaining ammo, including last round and changed capacity',()=>{
  const s=sound()
  for(const [ammo,capacity,expected] of [[7,30,0],[6,30,1],[1,7,1],[2,7,0],[0,5,1],[2,10,1],[3,10,0]]){
    s.reset()
    const before=lowCount(s)
    s.fire(1,0,false,1,false,{ammo,capacity})
    assert.equal(lowCount(s)-before,expected,`${ammo}/${capacity}`)
    assert.equal(s.voices.size,4+expected)
  }
  for(const metadata of [undefined,{}, {ammo:1}, {ammo:1,capacity:0}, {ammo:-1,capacity:30},
    {ammo:Infinity,capacity:30}, {ammo:1,capacity:NaN}, {ammo:'1',capacity:30}, {ammo:31,capacity:30}]){
    s.reset();const before=lowCount(s)
    s.fire(0,0,false,1,false,metadata)
    assert.equal(lowCount(s),before)
  }
  s.reset();const before=lowCount(s)
  s.fire(0,0,true,1,false,{ammo:0,capacity:30})
  assert.equal(lowCount(s),before,'no personal low-ammo accent for remote shots')
  s.reset();s.fire(0,0,false,1,true,{ammo:3,capacity:30})
  assert.equal(lowCount(s),before+1,'alternate ammo cost is already accounted for by caller')
})

test('refill, absent metadata and reset never carry forward a low-ammo counter or play on reset',()=>{
  const s=sound()
  s.fire(0,0,false,1,false,{ammo:1,capacity:30})
  const voices=[...s.voices],starts=s.ctx.starts.length,low=lowCount(s)
  s.reset()
  assert.equal(s.ctx.starts.length,starts);assert.equal(s.voices.size,0);assert.equal(s.recent.size,0)
  disconnected(voices)
  s.fire(0,0,false,1,false,{ammo:30,capacity:30})
  assert.equal(lowCount(s),low)
  s.reset();s.fire(0)
  assert.equal(lowCount(s),low)
})

test('real hit playback distinguishes flesh, thick armor, shield, weakpoint, kill and dry no-hit',()=>{
  const profiles=[{layer:'flesh'},{layer:'armor'},{layer:'shield'},{crit:true},{kill:true}]
  const signatures=[]
  for(const extra of profiles){
    const s=sound(),profile=hitProfile(extra)
    s.event(hit(extra),player,true)
    assert.equal(s.voices.size,profile.layers.length)
    signatures.push(JSON.stringify([...s.voices].map(v=>({wave:v.source.type,
      nodes:v.nodes.map(n=>n.type??n.kind),frequency:v.source.frequency.calls,
      filter:v.nodes.find(n=>n.kind==='filter')?.frequency.calls,end:v.end}))))
    bounds(s)
  }
  const s=sound()
  s.event({type:'shot',by:1,weapon:0,serial:1,from:player,to:{x:0,y:1,z:-4},hit:false},player,true)
  assert.equal(s.voices.size,2)
  assert.ok([...s.voices].some(v=>v.nodes.some(n=>n.type==='highpass')))
  assert.ok(![...s.voices].some(v=>v.confirm))
  assert.equal(new Set(signatures).size,profiles.length)
  s.reset();s.event({type:'shot',by:1,weapon:0,serial:2,hit:false,projectile:true},player,true)
  assert.equal(s.voices.size,0,'no premature impact on a projectile launch')
})

test('broken shield keeps the normal accent plus fracture, unlike normal shield or broken armor',()=>{
  const variants=[{layer:'shield'}, {layer:'shield',broken:true}, {layer:'armor',broken:true}]
  const counts=[],signatures=[]
  for(const extra of variants){
    const s=sound()
    s.event(hit(extra),player,true)
    counts.push(s.voices.size);signatures.push(JSON.stringify(hitProfile(extra)))
    bounds(s)
  }
  assert.deepEqual(counts,[3,4,3]);assert.equal(new Set(signatures).size,3)
  assert.equal(hitProfile({kill:true,stun:true,reaction:'flashover',lucky:true,crit:true}).kind,'kill')
  assert.equal(hitProfile({stun:true,reaction:'overload',lucky:true,crit:true}).kind,'stun')
  assert.equal(hitProfile({reaction:'shatter',lucky:true,crit:true}).kind,'shatter')
})

test('empty/tactical reloads use different live layers and timing, with legacy fallback',()=>{
  const signatures=[]
  for(const empty of [false,true]){
    const s=sound(),metadata={empty,weapon:5,span:2},profile=reloadProfile(metadata)
    s.action('reload',metadata)
    assert.equal(s.voices.size,empty?5:4)
    assert.ok(keys(s).includes('reload')&&keys(s).includes('mechanical:lob'))
    assert.ok([...s.voices].some(v=>v.start===s.ctx.currentTime+1.1))
    assert.ok([...s.voices].some(v=>v.start===s.ctx.currentTime+2*(empty?.86:.68)))
    signatures.push(JSON.stringify(profile));bounds(s)
    const old=[...s.voices]
    s.action('reload',{empty,weapon:5,span:1})
    disconnected(old)
    const pending=[...s.voices]
    s.action('swap')
    disconnected(pending)
    assert.ok([...s.voices].every(v=>v.tag!=='reload'))
  }
  assert.notEqual(...signatures)
  assert.equal(reloadProfile({span:100}).span,3)
  assert.equal(reloadProfile({span:-5}).span,.35)
  assert.equal(reloadProfile({weapon:guns[2],span:NaN}).mechanical,'pierce')
  const s=sound();delete s.buffers.reload
  s.action('reload')
  assert.equal(s.voices.size,3,'synthesized reload still works without decoded media')
  const old=[...s.voices]
  s.fire(0)
  disconnected(old)
})

test('all old action names work with bounded finite synthesis and no context is safe',()=>{
  for(const name of ['click','dash','jump','launch','vault','step','land','swap','reload']){
    const s=sound();s.action(name)
    assert.ok(s.voices.size>0,name);bounds(s)
  }
  const s=new Sound({mute:false})
  assert.doesNotThrow(()=>{s.fire(0);s.action('reload');s.event(hit(),player,true);s.reset()})
})

test('remote floods are capped and own kill confirmations reclaim lower-priority voices',()=>{
  const s=sound()
  for(let i=0;i<80;i++){
    s.event({type:'shot',by:2,weapon:i%guns.length,serial:i,from:{x:1,y:0,z:-2},hit:true},player,false)
    bounds(s)
  }
  assert.equal([...s.voices].filter(v=>v.remote).length,voiceLimits.remote)
  const remote=[...s.voices]
  for(let i=0;i<15;i++){s.fire(i%guns.length);bounds(s)}
  assert.equal([...s.voices].filter(v=>!v.confirm).length,16)
  assert.ok(remote.some(v=>v.source.disconnects>0))
  for(let i=0;i<10;i++){
    s.event(hit({mob:i,layer:'shield',broken:true,kill:true}),player,true)
    bounds(s)
  }
  assert.equal(s.voices.size,24)
  assert.ok([...s.voices].every(v=>v.confirm&&v.priority===7))
  assert.equal([...s.voices].filter(v=>v.group===s.voiceGroup).length,5,'newest important confirm retains its complete profile')
  const starts=s.ctx.starts.length
  s.fire(0,0,true);s.fire(0);s.action('step')
  assert.equal(s.ctx.starts.length,starts,'routine audio cannot evict important confirmations')
})

test('own normal confirmations reserve eight slots and kills preempt normal confirmations',()=>{
  const s=sound()
  for(let i=0;i<20;i++)s.fire(0)
  assert.equal(s.voices.size,16)
  for(let i=0;i<4;i++)s.event(hit({mob:i}),player,true)
  assert.equal([...s.voices].filter(v=>v.confirm).length,8)
  assert.equal(s.voices.size,24)
  for(let i=0;i<12;i++)s.event(hit({mob:100+i,kill:true}),player,true)
  assert.ok([...s.voices].every(v=>v.priority===7));bounds(s)
})

test('pellet explosions and duplicate shots coalesce without suppressing a new payload or kill',()=>{
  const s=sound(),blast={type:'blast',by:2,gun:5,serial:8,pos:{x:0,y:0,z:-3}}
  for(let i=0;i<30;i++)s.event({...blast},player,false)
  assert.equal(s.ctx.starts.length,2)
  s.event({...blast,serial:9},player,false)
  assert.equal(s.ctx.starts.length,4)
  s.ctx.currentTime+=.07;s.event(blast,player,false)
  assert.equal(s.ctx.starts.length,6)
  s.reset()
  for(let i=0;i<11;i++)s.event(hit({layer:'armor'}),player,true)
  assert.equal(s.voices.size,3)
  s.event(hit({layer:'armor',kill:true}),player,true)
  assert.equal(s.voices.size,7,'a killing pellet is not swallowed by ordinary contact dedupe')
  s.reset()
  const shot={type:'shot',by:2,weapon:0,serial:99,from:player,hit:true}
  s.event(shot,player,false);const starts=s.ctx.starts.length
  s.event({...shot},player,false)
  assert.equal(s.ctx.starts.length,starts)
  s.reset();s.event(shot,player,false)
  assert.ok(s.ctx.starts.length>starts,'reset clears event dedupe')
  for(let i=0;i<200;i++)s.event(hit({mob:500+i}),player,true)
  assert.ok(s.recent.size<=128);bounds(s)
})

test('foreign or missing owner cannot produce personal confirms despite a true own flag',()=>{
  const s=sound()
  for(const e of [hit({by:2,kill:true}),hit({by:undefined,stun:true}),hit({by:2,layer:'shield',broken:true})])s.event(e,player,true)
  s.event(hit(),player,false)
  assert.equal(s.voices.size,0);assert.equal(s.ctx.starts.length,0);assert.equal(s.recent.size,0)
  s.event(hit(),player,true)
  assert.equal(s.voices.size,2)
})

test('natural ends, stale stops, scheduled reset and repeated cleanup disconnect the entire graph',()=>{
  const s=sound()
  s.pulse(1300,200,.1,.1,true,.5,.6,'bandpass')
  s.sample('rifle',.2,1,-.5,.8)
  const voices=[...s.voices],late=voices[0].source.onended
  for(const v of voices)v.source.failStop=true
  s.ctx.currentTime+=5
  s.pulse(800,200,.1,.1)
  disconnected(voices)
  assert.ok(voices.every(v=>v.source.stops.length===2),'stale sources get an explicit stop even if onended was lost')
  assert.equal(s.voices.size,1)
  const current=[...s.voices]
  current[0].source.onended()
  disconnected(current);assert.equal(s.voices.size,0)
  s.ctx.failStop=false;s.action('launch')
  const pending=[...s.voices],starts=s.ctx.starts.length
  s.reset();s.reset();late()
  disconnected(pending);assert.equal(s.voices.size,0);assert.equal(s.ctx.starts.length,starts)
})

test('failed starts and invalid inputs never leak voices or non-finite automation',()=>{
  const s=sound();s.ctx.failStart=true
  assert.equal(s.sample('rifle'),false);assert.equal(s.pulse(500,100,.1,.1,true,.4),false)
  assert.equal(s.voices.size,0)
  assert.ok(s.ctx.nodes.filter(n=>!['gain'].includes(n.kind)).every(n=>n.disconnects>0))
  const nodes=s.ctx.nodes.length
  for(const args of [[NaN,100,.1,.1],[500,0,.1,.1],[500,100,-1,.1],[500,100,.1,Infinity]])assert.equal(s.pulse(...args),false)
  assert.equal(s.sample('rifle',1,NaN),false);s.fire(99);s.fire(0,NaN)
  assert.equal(s.ctx.nodes.length,nodes)
})

test('mute, effects volume, music and hidden state stop existing voices and gate new playback',t=>{
  const doc={hidden:false};documentFor(t,doc)
  const s=sound({music:.5})
  s.buffers.score=s.ctx.createBuffer(1,2400,s.ctx.sampleRate)
  s.buffers.wind=s.ctx.createBuffer(1,2400,s.ctx.sampleRate)
  s.loop('score');s.loop('wind');s.fire(0)
  assert.equal(s.loops.size,2);bounds(s)
  const old=[...s.voices]
  s.opts.mute=true;s.sync()
  disconnected(old);assert.equal(s.voices.size,0)
  let starts=s.ctx.starts.length
  s.fire(0);s.action('reload');s.event(hit(),player,true);s.loop('score')
  assert.equal(s.ctx.starts.length,starts)
  s.opts.mute=false;s.opts.vol=0;s.loop('score');s.loop('wind');s.fire(0)
  assert.equal(s.loops.size,1);assert.equal(s.ctx.starts.length,starts+1)
  assert.equal(s.loops.has('score'),true)
  s.opts.music=0;s.sync();assert.equal(s.voices.size,0)
  s.opts.vol=.7;s.opts.music=.4;s.loop('score');s.fire(0)
  doc.hidden=true;s.sync()
  assert.equal(s.voices.size,0)
  starts=s.ctx.starts.length;s.fire(0);s.action('reload');s.event(hit(),player,true)
  assert.equal(s.ctx.starts.length,starts)
  doc.hidden=false;s.sync(true);s.fire(0)
  assert.ok(s.voices.size>0)
  s.sync(false)
  assert.equal(s.voices.size,0,'leaving play clears transient tails without playing a reset cue')
})

test('background loops share the global budget, reuse buffers and reset without restarting',()=>{
  const s=sound({music:.5})
  s.buffers.score=s.ctx.createBuffer(1,2400,s.ctx.sampleRate)
  s.buffers.wind=s.ctx.createBuffer(1,2400,s.ctx.sampleRate)
  s.loop('score');s.loop('score');s.loop('wind');s.loop('wind')
  assert.equal(s.loops.size,2);assert.equal(s.ctx.starts.length,2)
  for(let i=0;i<50;i++){s.fire(i%guns.length);bounds(s)}
  assert.equal(s.loops.size,2,'routine fire does not cut the score or wind')
  for(let i=0;i<20;i++){s.event(hit({mob:i,kill:true}),player,true);bounds(s)}
  assert.equal(s.loops.size,2,'confirmations respect the background mix within the global budget')
  const voices=[...s.voices],starts=s.ctx.starts.length
  s.reset();disconnected(voices)
  assert.equal(s.loops.size,0);assert.equal(s.wind,null);assert.equal(s.ctx.starts.length,starts)
})

test('in-flight loop decoding after reset caches audio but cannot start it',async t=>{
  const s=sound({music:.5})
  let resolve,fetches=0
  t.mock.method(globalThis,'fetch',()=>{fetches++;return new Promise(done=>{resolve=done})})
  const pending=s.load('score')
  s.reset()
  resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)})
  await pending
  assert.ok(s.buffers.score);assert.equal(s.ctx.starts.length,0);assert.equal(s.busy.size,0)
  await s.load('score');await s.load('score')
  assert.equal(fetches,1);assert.equal(s.ctx.starts.length,1);assert.equal(s.loops.size,1)
})

test('start initializes one context and resumes it without requiring media',t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{configurable:true,value:{AudioContext:Context}})
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'window',descriptor);else delete globalThis.window})
  const s=new Sound({mute:false,vol:1,music:0},true)
  s.start();const c=s.ctx
  s.ctx.state='suspended';s.start()
  assert.equal(s.ctx,c);assert.equal(s.ctx.state,'running');assert.equal(s.ctx.starts.length,0)
  s.fire(4)
  assert.equal(s.voices.size,3,'synthesized attack/body/mechanics work before WAV decoding')
  bounds(s)
})

test('alternating pistols move the muzzle report between ears, remote channels retain spatial panning',()=>{
  const s=sound()
  for(const [hand,other,expected] of [[-1,false,-.36],[1,false,.36],[-1,true,.71]]){
    s.reset()
    s.fire(17,.71,other,1,false,{hand})
    for(const v of s.voices){
      const pan=v.nodes.find(n=>n.pan)
      assert.equal(pan.pan.value,expected)
    }
    bounds(s)
  }
})

test('a charged bow has a cached plucked string, swarms and multi-contact wires share their muzzle cue',()=>{
  const s=sound()
  s.fire(14)
  const string=s.buffers['mechanical:longbow']
  const data=string.getChannelData(0)
  assert.ok(data.every(n=>Number.isFinite(n)&&Math.abs(n)<=1))
  assert.ok(data.subarray(900).some(n=>Math.abs(n)>.03))
  s.reset();s.fire(14)
  assert.equal(s.buffers['mechanical:longbow'],string)
  s.reset()
  for(let i=0;i<6;i++)s.event({type:'bolt',gun:12,mode:'swarm',by:1,from:player},player,true)
  assert.equal(s.voices.size,1)
  s.ctx.currentTime+=.07
  s.event({type:'bolt',gun:13,mode:'sentry',by:1,from:player},player,true)
  assert.equal(s.voices.size,2)
  bounds(s)
})

const formation=(extra={})=>({
  type:'formation',intent:'link',role:factions[0].roles[1],owner:11,pos:{x:6,z:0},...extra
})

test('four leaders have distinct spatial calls and descending breaks, without sample files',()=>{
  const signatures=new Set()
  for(const {roles:[,role]} of factions){
    const s=sound()
    s.buffers={}
    for(const intent of ['link','cancel']){
      const previous=[...s.voices]
      s.formation(formation({role,intent}),player)
      disconnected(previous)
      const [body,texture]=s.voices
      assert.equal(s.voices.size,2)
      assert.equal(texture.group,body.group)
      for(const v of s.voices){
        assert.ok(v.remote&&!v.confirm)
        assert.equal(v.nodes.find(n=>n.pan).pan.value,.86)
        assert.ok(v.end-s.ctx.currentTime<.32)
      }
      const [{value:start},{value:end}]=body.source.frequency.calls
      assert.equal(end>start,intent==='link')
      assert.equal(texture.start>body.start,intent==='link')
      signatures.add([body.source.type,start,end].join('/'))
      bounds(s)
    }
  }
  assert.equal(signatures.size,8)
})

test('formation direction follows the listener and fades with range, muted events do not take cooldown',()=>{
  const s=sound({mute:true})
  s.formation(formation(),player)
  s.opts.mute=false
  for(const extra of [{role:'unknown'},{intent:'unknown'},{pos:null},{pos:{x:0}},{pos:{x:100,z:0}}])
    s.formation(formation(extra),player)
  assert.equal(s.ctx.starts.length,0)
  function peak(distance,yaw){
    s.formation(formation({pos:{x:distance,z:0}}),{...player,yaw})
    const [voice]=s.voices
    assert.equal(voice.nodes.find(n=>n.pan).pan.value,yaw?-.86:.86)
    return voice.nodes.find(n=>n.gain).gain.calls.find(c=>c.method==='linear').value
  }
  const near=peak(8,0)
  s.reset()
  assert.ok(peak(32,Math.PI)<near*.5)
})

test('formation cooldowns merge a crowd per phase while stopping all interrupted calls',()=>{
  const s=sound()
  s.formation(formation({owner:1}),player)
  const first=[...s.voices]
  s.ctx.currentTime+=.16
  s.formation(formation({owner:1}),player)
  assert.equal(s.ctx.starts.length,2,'same leader is still cooling down')
  s.formation(formation({owner:2}),player)
  const both=[...s.voices]
  assert.equal(both.length,4)
  for(let owner=1;owner<=32;owner++){
    s.formation(formation({owner,intent:'cancel'}),player)
    if(owner===1)disconnected(first)
    bounds(s)
  }
  disconnected(both)
  assert.equal(s.ctx.starts.length,6,'one break for the entire batch')
  for(let owner=33;owner<=64;owner++)s.formation(formation({owner,intent:'impact'}),player)
  assert.equal(s.ctx.starts.length,7,'one brief impact for the entire batch')
  s.ctx.currentTime+=.5
  s.formation(formation({owner:1}),player)
  assert.equal(s.voices.size,2)
  bounds(s)
})

test('a furnace trap underfoot sounds from the caller, surviving partner, then impact point',()=>{
  const s=sound(),leader={id:11,x:-6,z:0},ally={id:12,x:6,z:0}
  const e=formation({role:'bellows',pos:player,partner:ally.id})
  s.formation(e,player,[ally,leader])
  const pan=()=>[...s.voices][0].nodes.find(n=>n.pan)?.pan.value??0
  assert.equal(pan(),-.86)
  s.formation({...e,intent:'cancel'},player,[ally])
  assert.equal(pan(),.86)
  s.reset()
  s.formation({...e,intent:'impact'},{...player,yaw:Math.PI/2},[ally,leader])
  assert.equal(pan(),0)
})
