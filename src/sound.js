import {arsenal as guns} from '../shared/weapons.js'
import {dist,angle,clamp} from '../shared/rules.js'
const shots=['rifle','shell','rail']
const tones=[151,102,151,482,711,127,370,651,185,775,95,583,938,74,285,218,527,340,246]
export const voiceLimits=Object.freeze({total:24,remote:6,reserve:8})
// Leader call: rising body, then an offset texture (cloth whip, bubbles,
// furnace draft or a second glass oscillator). A break reverses the sweep.
const calls={
  banner:[560,2750,'triangle',.16,6100,920,'highpass',.052],
  angler:[215,1520,'sine',.18,780,130,'bandpass',.086],
  bellows:[108,410,'sawtooth',.24,2700,85,'lowpass',.029],
  prismid:[1360,3870,'sine',.14,1433,660,'sine',.013]
}
// Attack sweep, body decay/waveform, then a short receiver mechanism. These
// follow catalog primaries, not loadout slots or three shared WAV geometries.
const archetypes={
  hitscan:[7600,360,.075,.32,.16,'triangle',2100,.037],
  scatter:[4900,95,.16,.22,.31,'sawtooth',880,.075],
  pierce:[9200,950,.08,.36,.19,'sine',3400,.043],
  charge:[6100,780,.13,.58,.26,'sine',1700,.061],
  chain:[8400,1800,.064,.72,.14,'square',4300,.028],
  lob:[1850,80,.13,.19,.3,'triangle',540,.068],
  homing:[4200,620,.11,1.18,.22,'sine',2500,.055],
  ricochet:[7800,1400,.05,.68,.18,'triangle',5300,.035],
  burst:[6800,380,.058,.42,.12,'square',1400,.03],
  return:[3800,920,.14,1.4,.24,'sawtooth',3100,.072],
  mine:[1500,90,.12,.28,.27,'triangle',650,.08],
  tether:[5100,1350,.1,1.26,.23,'sine',3900,.047],
  sting:[9200,1300,.05,.64,.081,'triangle',3140,.065],
  sentry:[2300,120,.18,2.24,.28,'sine',294,.21],
  longbow:[2700,800,.27,.72,.29,'triangle',1173,.33],
  fan:[6400,236,.21,.33,.2,'sawtooth',618,.074],
  brand:[3900,140,.15,.24,.24,'square',2230,.12],
  twin:[7900,1360,.042,.39,.091,'sine',915,.036]
}
// The existing decoded gun body adds texture beneath bespoke transients.
// Non-firearms get a much lower body mix, leaving headroom for their tail.
const signature={
  // [body gain, body pitch, actuator gain, actuator delay, tail length]
  longbow:[.05,1.4,.74,0,.33],sting:[.37,1.5,.63,.015,.071],
  sentry:[.52,.76,.46,0,.27],fan:[.4,1.28,.35,.02,.084],
  brand:[.36,1.21,.3,.02,.14],twin:[.61,1.32,.27,0,.053],
  scatter:[.82,.89,.59,.014,.39],charge:[.48,1.19,.59,.006,.32],
  lob:[.47,.68,.78,0,.47],homing:[.081,1.53,.64,0,.29],
  return:[.056,1.78,.79,0,.38],tether:[.086,.64,.44,0,.22]
}
const level=(value,fallback=1)=>Number.isFinite(value)?clamp(value,0,1):fallback
const hidden=()=>!!globalThis.document?.hidden
const hitKind=e=>e.kill?'kill':e.stun?'stun':['flashover','overload','shatter'].includes(e.reaction)?e.reaction:
  e.lucky===true?'lucky':e.crit?'weakpoint':'body'
const hitRank=e=>({kill:7,stun:6,flashover:5,overload:5,shatter:5,lucky:4,weakpoint:4,body:3})[hitKind(e)]

// Tuples are [start Hz, end Hz, seconds, gain, noise, delay, waveform/filter].
// The playback methods below consume these exact profiles.
export function fireProfile(id,alt=false){
  if(!Number.isInteger(id)||!guns[id])return null
  const g=guns[id],a=archetypes[g.primary],tone=tones[id]
  const layers=[
    [a[0]*(alt?.62:1),a[1],a[2],.2,true,0,'bandpass'],
    [tone*(alt?1.58:1),id<3&&!alt?33:tone*a[3],a[4],.43,false,0,a[5]]
  ]
  if(alt)layers.push([tone*1.92,tone*.77,.132,.16,false,.04,'triangle'])
  return {base:shots[g.model],mechanical:g.primary,layers}
}
export function hitProfile(e){
  const kind=hitKind(e)
  const profiles={
    kill:[[87,39,.23,.27,false,0,'triangle'],[720,692,.105,.12,false,0,'triangle'],[1080,1024,.16,.13,false,.047,'triangle']],
    stun:[[164,54,.19,.23,false,0,'triangle'],[3460,390,.23,.23,true,0,'lowpass']],
    flashover:[[2950,316,.185,.21,true,0,'lowpass'],[288,108,.14,.13,false,0,'triangle']],
    overload:[[735,165,.088,.18,false,0,'triangle'],[1445,350,.124,.13,false,.048,'triangle']],
    shatter:[[6970,2590,.102,.18,true,0,'lowpass'],[3050,1610,.11,.115,false,.023,'triangle']],
    lucky:[[1260,1790,.074,.13,false,0,'triangle'],[1770,2200,.116,.11,false,.055,'triangle']],
    weakpoint:[[2420,1040,.102,.155,false,0,'triangle'],[6460,1840,.119,.118,true,0,'lowpass']],
    body:e.layer==='shield'?[[920,1880,.09,.12,false,0,'sine'],[3900,2600,.07,.09,true,0,'bandpass']]:
      e.layer==='armor'?[[310,103,.075,.14,false,0,'square'],[1850,440,.052,.128,true,0,'bandpass']]:
      [[186,63,.084,.14,false,0,'sine'],[1160,406,.09,.128,true,0,'lowpass']]
  }
  const layers=profiles[kind]
  if(e.layer==='shield'){
    layers.push([e.broken?3200:1610,e.broken?740:2200,e.broken?.14:.071,e.broken?.14:.058,false,.024,'triangle'])
    if(e.broken)layers.push([5800,2100,.13,.09,true,.044,'lowpass'])
  }else if(e.layer==='armor')layers.push([e.broken?1360:780,220,e.broken?.13:.054,e.broken?.14:.067,true,.018,'bandpass'])
  return {kind,layers}
}
// Render once per archetype. The moving resonances are integrated chirps.
// The time constant on the filtered noise keeps the air-swish rate stable
// across AudioContext sample rates. Avoid allocating live nodes per partial.
function synthesize(name,data,hz,grit,f){
  const tau=Math.PI*2,time=data.length/hz,air=1-Math.exp(-tau*930/hz)
  let band=0
  for(let i=0;i<data.length;i++){
    const t=i/hz,u=t/time,noise=grit?.[i%grit.length]??0
    band+=(noise-band)*air
    const a=tau*t
    let y
    switch(name){
    case 'sentry':
    case 'lob':{ // Heavy obturator, falling pressure, then the rear vent.
      const phase=tau*(42*t+3.6*(1-Math.exp(-34*t)))
      y=.66*Math.sin(phase)*Math.exp(-4*u)+.25*Math.sin(phase*2.06)*Math.exp(-9*u)
        +.52*band*Math.exp(-((u-.26)**2)*48)
      break
    }
    case 'scatter':{ // Powder crack and the two contacts of the pump.
      const z=Math.max(0,t-.163),w=Math.max(0,t-.246)
      y=(.52*noise+.41*Math.sin(a*(96-90*u)))*Math.exp(-14*u)
        +(z>0?Math.exp(-69*z)*(.53*band+.29*Math.sin(z*tau*415)):0)
        +(w>0?Math.exp(-92*w)*(.39*noise+.45*Math.sin(w*tau*224)):0)
      break
    }
    case 'charge':{ // Resonant rail discharge, dual-coil beat and sonic crack.
      const phase=tau*(348*t+26*(1-Math.exp(-29*t)))
      y=(.38*Math.sin(phase)+.23*Math.sin(phase*1.021))*Math.exp(-4*u)
        +.31*noise*Math.exp(-((u-.14)**2)*560)
      break
    }
    case 'homing':{ // Three overlapping glass fins spin up in succession.
      y=0
      for(let j=0;j<3;j++){
        const z=t-j*.039
        if(z>=0)y+=.38*Math.sin(tau*z*(1860-j*192-3650*z))*Math.exp(-21*z)
      }
      y+=.16*(noise-band)*Math.sin(Math.PI*u)**2
      break
    }
    case 'longbow':{
      // Tap of the nock, decaying string harmonics and displaced air.
      y=(.43*Math.sin(a*207)+.21*Math.sin(a*412)+.18*Math.sin(a*f))*Math.exp(-5*u)
        +.41*band*Math.sin(Math.PI*u)**2
      break
    }
    case 'return':{ // Blade crossing the ear, followed by a steel ring.
      const z=Math.max(0,t-.071)
      y=(1.06*band+.22*noise+.2*Math.sin(a*(830-620*u)))*Math.exp(-((u-.16)**2)*49)
        +(z>0?Math.exp(-9*z)*(.21*Math.sin(z*tau*2873)+.13*Math.sin(z*tau*1745)):0)
      break
    }
    case 'tether':{ // Powered arc. Successive authoritative contacts overlap.
      const phase=a*(151+54*u)+.64*Math.sin(a*73)
      y=(.39*Math.sin(phase)+.16*Math.sin(phase*3)+.15*band)*Math.min(1,(1-u)*5)
      break
    }
    default:
      y=Math.exp(-u*7)*(.45*Math.sin(a*f)+.22*Math.sin(a*f*2.71)+.18*noise)
    }
    data[i]=Math.min(1,Math.max(-1,y))*Math.min(1,t/.0015,(1-u)*14)
  }
}
const wallProfile=[[690,120,.046,.075,true,0,'highpass'],[235,62,.042,.055,false,.009,'square']]
export function reloadProfile(metadata={}){
  const id=typeof metadata.weapon==='object'?metadata.weapon?.id:metadata.weapon
  const g=guns[Number.isInteger(id)?id:0],span=clamp(Number.isFinite(metadata.span)?metadata.span:g?.reload??1.42,.35,3)
  const empty=metadata.empty===true
  if(['tether','return','homing','charge'].includes(g?.primary)){
    const [start,end]=({tether:[7300,144],return:[410,2420],homing:[870,3130],charge:[130,1350]})[g.primary]
    const layers=[[start,end,Math.min(.49,span*.53),.21,true,span*.07,'bandpass'],
      [end,start,.11,.11,false,span*.74,'sine']]
    if(empty)layers.push([end*.42,end,.081,.087,false,span*.86,'triangle'])
    return {mechanical:g.primary,span,empty,layers}
  }
  return {mechanical:g?.primary??'hitscan',span,empty,layers:empty?
    [[920,170,.08,.13,true,span*.72,'bandpass'],[2450,630,.11,.12,false,span*.86,'square']]:
    [[1460,810,.052,.08,true,span*.68,'bandpass']]}
}

export class Sound{
  constructor(opts,defer=false){
    this.defer=defer
    this.opts=opts;this.buffers={};this.busy=new Set()
    this.playing=false;this.voices=new Set();this.loops=new Map();this.recent=new Map();this.epoch=0;this.voiceGroup=0
    this.voice={priority:1,remote:false,confirm:false,tag:'',group:0}
  }
  audible(music=false){
    return !!this.ctx&&this.ctx.state!=='closed'&&!this.opts.mute&&!hidden()&&level(music?this.opts.music:this.opts.vol,music?0:1)>0
  }
  scope(options,play){
    const previous=this.voice
    this.voice={...previous,...options,group:++this.voiceGroup}
    try{return play()}finally{this.voice=previous}
  }
  release(v,stop=false){
    if(!this.voices.delete(v))return
    v.source.onended=null
    if(stop)try{v.source.stop(this.ctx.currentTime)}catch{}
    for(const node of v.nodes)try{node.disconnect()}catch{}
    if(v.loop){
      this.loops.delete(v.loop)
      if(v.loop==='wind')this.wind=null
    }
  }
  prune(){
    for(const v of this.voices)if(v.end<=this.ctx.currentTime)this.release(v,true)
  }
  admit(){
    this.prune()
    const {priority,remote,confirm}=this.voice
    const count=predicate=>[...this.voices].filter(predicate).length
    // No remote or routine voice can consume the eight confirmation slots.
    while(this.voices.size>=voiceLimits.total||
      !confirm&&count(v=>!v.confirm)>=voiceLimits.total-voiceLimits.reserve||
      remote&&count(v=>v.remote)>=voiceLimits.remote){
      const remoteFull=remote&&count(v=>v.remote)>=voiceLimits.remote
      const routineFull=!confirm&&count(v=>!v.confirm)>=voiceLimits.total-voiceLimits.reserve
      const victim=[...this.voices].filter(v=>!v.loop&&
        (v.priority<priority||confirm&&v.confirm&&v.priority===priority&&v.group!==this.voice.group)&&
        (!remoteFull||v.remote)&&(!routineFull||!v.confirm))
        .sort((a,b)=>a.priority-b.priority||a.start-b.start)[0]
      if(!victim)return false
      this.release(victim,true)
    }
    return true
  }
  track(source,nodes,start,end,loop=''){
    const v={...this.voice,source,nodes,start,end,loop}
    this.voices.add(v)
    if(loop)this.loops.set(loop,v)
    source.onended=()=>this.release(v)
    return v
  }
  cancel(tag){
    for(const v of this.voices)if(v.tag===tag)this.release(v,true)
  }
  reset(){
    this.epoch++;this.playing=false;this.recent.clear()
    for(const v of this.voices)this.release(v,true)
  }
  claim(key,span){
    const t=this.ctx.currentTime
    for(const [name,until] of this.recent)if(until<=t)this.recent.delete(name)
    if(this.recent.has(key))return false
    if(this.recent.size>=128)this.recent.delete(this.recent.keys().next().value)
    this.recent.set(key,t+span)
    return true
  }
  start(){
    const Context=globalThis.window?.AudioContext??globalThis.AudioContext
    if(!Context)return
    if(!this.ctx){
      const c=this.ctx=new Context({latencyHint:'interactive'})
      this.master=c.createGain();this.music=c.createGain()
      const limiter=c.createDynamicsCompressor()
      limiter.threshold.value=-13;limiter.knee.value=13;limiter.ratio.value=5
      this.master.connect(limiter);this.music.connect(limiter);limiter.connect(c.destination)
      this.noise=c.createBuffer(1,Math.ceil(c.sampleRate*.8),c.sampleRate)
      const noise=this.noise.getChannelData(0)
      for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1
      this.sync()
    }
    if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }
  loop(name){
    if(this.loops.has(name)||!this.buffers[name]||!this.audible(name==='score'))return
    this.scope({priority:1,remote:false,confirm:false,tag:'background'},()=>{
      if(!this.admit())return
      const c=this.ctx,source=c.createBufferSource(),nodes=[source]
      source.buffer=this.buffers[name];source.loop=true
      if(name==='score')source.connect(this.music)
      else{
        this.wind=c.createGain();this.wind.gain.value=this.playing?.13:.05
        source.connect(this.wind).connect(this.master);nodes.push(this.wind)
      }
      const v=this.track(source,nodes,c.currentTime,Infinity,name)
      try{source.start()}catch{this.release(v,true)}
    })
  }
  async load(name){
    if(!this.ctx)return
    const loop=name==='score'||name==='wind'
    if(this.buffers[name]){if(loop)this.loop(name);return}
    if(this.busy.has(name))return
    const c=this.ctx,epoch=this.epoch
    this.busy.add(name)
    try{
      const body=await fetch(name+(loop?'.mp3':'.wav'),{priority:loop||!this.playing?'low':'auto'})
      if(!body.ok)return
      this.buffers[name]=await c.decodeAudioData(await body.arrayBuffer())
      if(loop&&epoch===this.epoch&&c===this.ctx)this.loop(name)
    }catch{}finally{this.busy.delete(name)}
  }
  sync(playing=this.playing){
    if(this.playing&&!playing){
      for(const v of this.voices)if(!v.loop)this.release(v,true)
      this.recent.clear()
    }
    this.playing=playing
    if(!this.ctx)return
    this.prune()
    for(const v of this.voices)if(!this.audible(v.loop==='score'))this.release(v,true)
    const t=this.ctx.currentTime,vol=this.opts.mute||hidden()?0:1
    this.master.gain.setTargetAtTime(level(this.opts.vol)*vol,t,.045)
    this.music.gain.setTargetAtTime(level(this.opts.music,0)*(playing?.46:.87)*vol,t,.16)
    this.wind?.gain.setTargetAtTime(playing?.13:.05,t,.3)
    if(!this.defer&&this.audible()){
      for(const name of [...shots,'reload','roar'])this.load(name)
      if(playing)this.load('wind')
    }
    if(!this.defer&&this.audible(true))this.load('score')
  }
  output(src,volume,pan=0,nodes=[]){
    const c=this.ctx,g=c.createGain()
    src.connect(g);g.gain.value=volume;nodes.push(g)
    if(pan){
      const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p).connect(this.master);nodes.push(p)
    }else g.connect(this.master)
    return g
  }
  sample(key,volume=1,pitch=1,pan=0,when=0){
    if(!this.audible()||!this.buffers[key]||![volume,pitch,pan,when].every(Number.isFinite)||volume<=0||pitch<=0||!this.admit())return false
    const c=this.ctx,src=c.createBufferSource(),nodes=[src]
    pitch=clamp(pitch,.25,4);when=clamp(when,0,3)
    const start=c.currentTime+when,duration=clamp(this.buffers[key].duration/pitch||.3,.015,4)
    src.buffer=this.buffers[key];src.playbackRate.value=pitch
    this.output(src,level(volume),pan,nodes)
    const v=this.track(src,nodes,start,start+duration+.01)
    try{src.start(start);src.stop(v.end)}catch{this.release(v,true);return false}
    return true
  }
  pulse(f,end,time,gain,noise=false,pan=0,delay=0,shape='triangle'){
    const c=this.ctx
    if(!this.audible()||![f,end,time,gain,pan,delay].every(Number.isFinite)||f<=0||end<=0||time<=0||gain<=0||noise&&!this.noise||!this.admit())return false
    time=clamp(time,.012,3);delay=clamp(delay,0,3)
    const start=c.currentTime+delay,nodes=[]
    let n,source,freq
    if(noise){
      n=c.createBufferSource();n.buffer=this.noise;n.loop=true
      source=c.createBiquadFilter();source.type=['bandpass','highpass'].includes(shape)?shape:'lowpass'
      source.Q.value=shape==='bandpass'?1.4:.7
      n.connect(source);freq=source.frequency;nodes.push(n,source)
    }else{
      source=n=c.createOscillator();n.type=['sine','square','sawtooth'].includes(shape)?shape:'triangle';freq=n.frequency;nodes.push(n)
    }
    const a=this.output(source,0,pan,nodes).gain
    freq.setValueAtTime(clamp(f,20,c.sampleRate*.45),start)
    freq.exponentialRampToValueAtTime(clamp(end,20,c.sampleRate*.45),start+time)
    a.setValueAtTime(.00001,start);a.linearRampToValueAtTime(level(gain),start+.003)
    a.exponentialRampToValueAtTime(.0001,start+time)
    const v=this.track(n,nodes,start,start+time+.01)
    try{n.start(start);n.stop(v.end)}catch{this.release(v,true);return false}
    return true
  }
  profile(layers,pan=0,gain=1){
    for(const [f,end,time,volume,noise,delay,shape] of layers)this.pulse(f,end,time,volume*gain,noise,pan,delay,shape)
  }
  mechanism(name){
    const key='mechanical:'+name
    if(this.buffers[key])return key
    const a=archetypes[name],f=name==='low-ammo'?420:a?.[6],time=name==='low-ammo'?.105:signature[name]?.[4]??a?.[7]
    if(!this.ctx||!f)return null
    const c=this.ctx,buffer=c.createBuffer(1,Math.ceil(c.sampleRate*time),c.sampleRate),data=buffer.getChannelData(0)
    const grit=this.noise?.getChannelData(0)
    synthesize(name,data,c.sampleRate,grit,f)
    this.buffers[key]=buffer
    return key
  }
  fire(id,pan=0,other=false,gain=1,alt=false,metadata){
    const profile=fireProfile(id,alt)
    if(!profile||!this.audible()||![pan,gain].every(Number.isFinite)||gain<=0)return
    if(!other)this.cancel('reload')
    return this.scope({priority:other?0:2,remote:!!other,confirm:false,tag:'fire'},()=>{
      const amount=(other?.265:.9)*level(gain)
      const sig=signature[profile.mechanical]
      const body=sig?.[0]??(id>2?.7:1),pitch=sig?.[1]??1
      if(id===17&&!other)pan=metadata?.hand===-1?-.36:.36
      const quiet=id===9||id===6||id===11||id===14
      this.sample(profile.base,amount*body,pitch*(.964+Math.random()*.06)*(other?.91:1)*(alt?.81:1),pan)
      this.profile(profile.layers,pan,amount*(quiet?.26:.79))
      this.sample(this.mechanism(profile.mechanical),amount*(sig?.[2]??.19),alt?.83:1,pan,sig?.[3]??.032)
      // Remaining ammo is supplied by authoritative/predicted callers. Never
      // subtract rounds here: refills, alternates and loadouts change capacity.
      if(!other&&Number.isFinite(metadata?.ammo)&&Number.isFinite(metadata?.capacity)&&metadata.capacity>0&&
        metadata.ammo>=0&&metadata.ammo<=metadata.capacity*.2){
        this.sample(this.mechanism('low-ammo'),amount*.23,1,pan,.065)
      }
    })
  }
  action(name,metadata={}){
    if(!this.audible())return
    if(name==='swap')this.cancel('reload')
    return this.scope({priority:2,remote:false,confirm:false,tag:name==='reload'?'reload':'action'},()=>this.performAction(name,metadata??{}))
  }
  performAction(name,metadata){
    if(name==='hammer'&&this.claim('smith-hammer',.18)){
      this.pulse(5540,870,.063,.24,true,0,0,'bandpass')
      this.pulse(278,68,.109,.23,false,0,.006)
      this.pulse(1410,1320,.44,.112,false,0,.014,'sine')
      this.pulse(2280,2194,.26,.073,false,0,.021,'sine')
    }
    if(name==='encounter'&&this.claim('arrival',.42)){
      // Use a single warning for the whole incoming pack.
      this.pulse(240,2610,.53,.2,true,0,0,'bandpass')
      this.pulse(153,62,.47,.19,false,0,.052,'sine')
      this.pulse(469,407,.47,.097,false,0,.156,'triangle')
    }
    if(name==='charged'){
      this.pulse(1240,3790,.078,.088,false,0,0,'sine')
      this.pulse(3360,1970,.095,.076,true,0,.033,'bandpass')
    }
    if(name==='click')this.pulse(1360,658,.069,.097)
    if(name==='dash'){this.pulse(2400,138,.41,.51,true);this.pulse(185,46,.31,.21)}
    if(name==='jump')this.pulse(954,206,.23,.22,true)
    if(name==='launch'){
      this.pulse(152,39,.49,.27)
      this.pulse(296,2350,.96,.39,true)
      this.pulse(3300,430,2.04,.41,true,0,.126)
      this.pulse(1250,3250,.69,.23,true,0,1.86)
    }
    if(name==='vault'){
      this.pulse(655,1780,.115,.22)
      this.pulse(2230,710,.12,.16,true,0,.04)
    }
    if(name==='step'){this.pulse(156,46,.135,.064);this.pulse(1200+Math.random()*900,90,.142,.125,true)}
    if(name==='land'){this.pulse(143,31,.26,.19);this.pulse(780,111,.25,.28,true)}
    if(name==='swap'){this.pulse(2490,702,.17,.17,true);this.pulse(2660,400,.085,.21,true,.12,.144)}
    if(name==='reload'){
      this.cancel('reload')
      const profile=reloadProfile(metadata),key=this.mechanism(profile.mechanical)
      const buffer=this.buffers.reload
      this.sample('reload',['return','homing','tether','charge'].includes(profile.mechanical)?.074:.7,buffer?clamp(buffer.duration/profile.span,.5,2):1)
      this.sample(key,.16,1,0,0)
      this.sample(key,.18,profile.empty?.78:1.12,0,profile.span*.55)
      this.profile(profile.layers)
    }
  }
  formation(e,p,mobs=[]){
    if(!p||!e?.pos||!this.audible())return
    const {role,intent,owner}=e,call=calls[role]
    if(!Array.isArray(call)||!['link','cancel','impact'].includes(intent))return
    // A trap may be directly under the listener. Locate its caller until
    // detonation, then play the impact at the actual hazard.
    const pos=intent==='impact'?e.pos:mobs.find(m=>m.id===owner)??mobs.find(m=>m.id===e.partner)??e.pos
    const d=dist(p,pos)
    if(!Number.isFinite(d+p.yaw)||d>44)return
    // A batch of nearby breaks may silence several leaders, but makes one
    // audible break. A link never puts the cancellation on cooldown.
    const tag='call:'+owner,link=intent==='link'
    if(!this.claim(tag+':'+intent,.45))return
    if(!link)this.cancel(tag)
    if(!this.claim('formation:'+intent,.14))return
    const [lo,hi,wave,gain,a,b,texture,delay]=call
    const pan=d<.25?0:.86*Math.sin(angle(p,pos)-p.yaw),k=10/Math.max(10,d)
    this.scope({priority:link?3:2,remote:true,confirm:false,tag},()=>{
      // Lower bandpass centres pass proportionally less noise power.
      if(intent==='impact')return this.pulse(a,90,.16,13*k/Math.sqrt(a),true,pan,0,'bandpass')
      this.pulse(link?lo:hi,link?hi:lo*.25,link?.29:.14,gain*k,false,pan,0,wave)
      this.pulse(a,b,link?.18:.07,.18*k,texture!=='sine',pan,link?delay:0,texture)
    })
  }
  event(e,p,own){
    if(!e||!p||!this.audible())return
    own=own===true&&e.by===p.id
    if(e.type==='hit'&&!own)return
    const confirm=e.type==='hit',targeted=e.to===p.id||e.id===p.id
    const priority=confirm?Math.max(hitRank(e),e.broken?5:0):targeted?4:own?2:0
    if(confirm&&!this.claim(`hit:${e.by}:${e.mob}:${e.serial??''}:${hitKind(e)}:${e.layer??''}:${!!e.broken}`,.035))return
    if(e.type==='shot'&&e.serial!=null&&!this.claim(`shot:${e.by}:${e.weapon??e.gun}:${e.serial}`,.12))return
    // Splash/reaction batches may repeat a single explosion per target/pellet.
    // Coalesce only the same owner, payload and position in a short window.
    if(e.type==='blast'){
      const o=e.pos||e,key=[e.by,e.gun,e.serial,e.discipline,...['x','y','z'].map(k=>Number.isFinite(o[k])?Math.round(o[k]*2):'')].join(':')
      if(!this.claim('blast:'+key,.065))return
    }
    return this.scope({priority,remote:!own&&!targeted,confirm,tag:'event'},()=>this.performEvent(e,p,own))
  }
  performEvent(e,p,own){
    if(own&&this.feedback?.sound(this,e))return
    const origin=e.pos||e.from||e.mark||e
    const pan=Number.isFinite(origin.x)?.86*Math.sin(angle(p,origin)-p.yaw):0
    if(e.type==='mark'){
      this.pulse(880,1200,.108,.13,false,pan)
      this.pulse(e.kind==='help'?930:1440,880,.22,.09,false,pan,.088)
    }
    const atten=Number.isFinite(origin.x)?clamp(12/Math.max(1,dist(p,origin)),.12,1):1
    if(e.type==='reprisal'&&dist(p,origin)<8){
      this.pulse(1730,509,.37,.13)
      this.pulse(1304,438,.34,.13,false,0,.29)
    }
    if(e.type==='discovered'){
      const level=e.to===p.id?.18:.064
      this.pulse(412,791,.214,level)
      this.pulse(641,1080,.22,level*.71,false,0,.125)
    }
    if(e.type==='mirrors'){
      this.pulse(3300,300,.41,.23,true,0)
      this.pulse(147,605,1.16,.22)
    }
    if(e.type==='fixed'&&e.to===p.id){
      this.pulse(2020,620,.108,.25)
      this.pulse(1330,370,.134,.21,false,0,.114)
    }
    if(e.type==='chip'&&own)this.pulse(2260,3600,.097,.17,false,pan)
    if(e.type==='sunline'){
      const k=e.to===p.id?.8:.25*atten
      this.pulse(4600,100,.43,.7*k,true,pan)
      this.pulse(288,36,.49,.77*k,false,pan)
    }
    if(e.type==='hunt'){
      const gain=.48+.52*atten
      this.pulse(1640,170,.23,.41*gain,true,pan)
      this.pulse(274,228,1.42,.36*gain,false,pan)
      this.pulse(722,706,.78,.21*gain,false,pan,.019)
      this.pulse(1152,1039,.45,.15*gain,false,pan,.012)
    }
    if(e.type==='bolt'&&e.gun>=12&&this.claim('aux'+e.by,.06)){
      const f=e.mode==='sentry'?212:e.mode==='swarm'?3280:1690
      this.pulse(f,f*.31,.14,.17*atten,false,pan)
    }
    if(e.type==='bolt'&&e.mode==='tether'){
      const heat=level(e.heat,0)
      this.sample(this.mechanism('tether'),(own?.49:.18*atten)*(1+.24*heat),.97+.31*heat,pan)
    }
    if(e.type==='shot'){
      if(e.vent&&e.mode==='tether'){
        this.pulse(4310,390,.17,.21*(own?1:atten*.3),true,pan)
        this.pulse(988,1740,.103,.126*(own?1:atten*.3),false,pan)
      }
      if(e.charge>=.99&&e.mode==='charge')this.pulse(130,32,.35,.32*(own?1:atten*.3),false,pan)
      if(!own)this.fire(e.weapon??e.gun,pan,true,atten,!!e.alt)
      // A no-hit report is a dry contact/miss cue, not a fabricated body hit.
      // Projectile launches have no impact yet. Own shots are fired by main.
      if(e.hit===false&&!e.projectile)this.profile(wallProfile,pan,own?1:atten*.3)
    }
    if(e.type==='launch'&&!own)this.pulse(2750,319,.87,.27*atten,true,pan)
    if(e.type==='hit'&&own)this.profile(hitProfile(e).layers)
    if(e.type==='hurt'&&e.id===p.id){
      if(e.layer==='shield'){
        this.pulse(e.broken?2400:680,218,.18,.21)
        this.pulse(3800,320,e.broken?.31:.13,.21,true)
      }else{this.pulse(160,41,.29,.46);this.pulse(1290,105,.4,.26,true)}
    }
    if(e.type==='pinned'&&(e.to===p.id||dist(p,e.pos)<6)){
      this.pulse(338,85,.22,.43,false,pan)
      this.pulse(2220,320,.16,.31,true,pan)
    }
    if(e.type==='lock'&&e.to===p.id){
      this.pulse(1720,2180,.077,.17,false,pan)
      this.pulse(1720,2180,.077,.19,false,pan,.105)
    }
    if(e.type==='lance'){
      this.sample('rail',.66*atten,1.35,pan)
      this.pulse(1540,81,.24,.36*atten,true,pan)
    }
    if(e.type==='wheel'){
      this.sample('rail',.35,.56,pan)
      this.pulse(172,41,.48,.37,false,pan)
      this.pulse(3410,120,.92,.33,true,pan)
    }
    if(e.type==='quenched'){
      this.pulse(2800,275,.5,.32,true,pan)
      this.pulse(690,129,.32,.31,false,pan)
    }
    if(e.type==='wind'){
      const k=.56+.44*atten
      if(e.action==='strafe'){
        this.pulse(846,2221,.39,.088*k,false,pan)
        this.pulse(2335,713,.49,.109*k,false,pan,.17)
        this.pulse(3790,418,.67,.21*k,true,pan,.13)
      }else if(e.action==='eclipse'){
        this.sample('roar',.69*k,.57,pan)
        this.pulse(56,270,.98,.48*k)
        this.pulse(670,3300,1.13,.36*k,true,pan)
      }else if(e.action==='wheel'){
        this.sample('roar',.61*k,.77,pan)
        this.pulse(105,420,1.18,.39*k,false,pan)
        this.pulse(335,2950,1.25,.37*k,true,pan)
      }else if(e.action==='nova'){
        this.sample('roar',.52*k,.74,pan)
        this.pulse(83,480,.92,.45*k,false,pan)
        this.pulse(250,3700,.96,.37*k,true,pan)
      }else if(e.action==='lance'){
        this.pulse(331,1570,.69,.18*k,false,pan)
      }else if(e.action==='seek'){
        for(let j=0;j<3;j++)this.pulse(1400-j*210,284,.43,.23*k,false,pan,.175*j)
      }else if(['rain','slam','sweep','leap','rush','storm','fissure'].includes(e.action)){
        this.sample('roar',.6*k,e.action==='leap'?1.21:e.action==='storm'?.98:.86,pan)
      }else if(e.to===p.id)this.pulse(1880,432,.31,.23,true,pan)
    }
    if(e.type==='ember'){
      this.pulse(211,62,.22,.33*atten,false,pan)
      this.pulse(2500,186,.31,.43*atten,true,pan)
    }
    if(e.type==='brand'){
      this.pulse(720,90,.78,.31)
      this.pulse(425,70,.62,.28,false,0,.29)
    }
    if(e.type==='pulse'||e.type==='eruption'){
      const k=e.type==='pulse'?.75:.33*atten
      this.pulse(199,25,.64,.67*k,false,pan)
      this.pulse(2740,47,.92,.88*k,true,pan)
    }
    if(e.type==='sunburst'){
      this.pulse(168,22,.94,.66)
      this.pulse(7900,64,.75,.46,true,pan)
      this.pulse(390,68,.39,.25,false,pan,.07)
    }
    if(e.type==='intercept'||e.type==='unbound'||e.type==='eclipsed'||e.type==='shatter'){
      const k=own||e.type==='unbound'?1:.22*atten
      this.pulse(3720,180,.27,.43*k,true,pan)
      this.pulse(940,2040,.19,.18*k,false,pan)
    }
    if(e.type==='swing'||e.type==='meteor'){
      const k=clamp(7/Math.max(.2,dist(p,e)),.16,1)
      this.pulse(620,68,.45,.48*k,true,pan);this.pulse(126,29,.38,.42*k,false,pan)
    }
    if(e.type==='ability'||e.type==='blast'){
      const gain=own?1:.5*atten
      if(e.mode==='sigil'||e.mode==='charge'||e.mode==='whiteout'){
        this.pulse(6590,910,.2,.32*gain,true,pan,0,'highpass')
        this.pulse(e.mode==='sigil'?1711:309,67,.31,.32*gain,false,pan)
      }else if(e.mode==='lob'){
        this.pulse(73,340,.17,.41*gain,false,pan)
        this.pulse(2640,83,.56,.51*gain,true,pan,.058)
        this.pulse(112,29,.55,.48*gain,false,pan,.076)
      }else if(e.discipline==='tactic'){
        const key=[1080,466,614][e.hero]
        this.pulse(key,key*(e.hero===2?.54:1.48),.18,.27*gain,false,pan)
        this.pulse(key*1.5,key,.16,.13*gain,false,pan,.09)
      }else if(e.discipline==='ultimate'){
        if(e.type==='blast'||e.hero!==1){
          const notes=[174,109,280],key=e.type==='blast'?83:notes[e.hero]
          this.pulse(key,key*.43,.44,.42*gain,false,pan)
          this.pulse(key*3.2,key*8.5,.24,.23*gain,e.type==='blast',pan,.09)
        }
      }else{
        this.pulse(2880,94,.58,.51,true,pan)
        this.pulse(267,39,.59,.4,false,pan)
      }
    }
    if(e.type==='bolt'&&e.discipline==='ultimate'&&e.hero===2){
      this.pulse(3170,230,.17,.33*(own?1:atten),true,pan)
    }
    if(e.type==='squad'){
      if(e.role==='mender')this.pulse(540,810,.22,.18*atten,false,pan)
      else if(e.target===p.id){
        this.pulse(980,720,.095,.19,false,pan)
        this.pulse(980,460,.11,.14,false,pan,.117)
      }
    }
    if(e.type==='expedition'&&e.pos&&(own||dist(p,e.pos)<21)){
      const gain=own?1:atten*.65
      if(e.intent==='recorded')for(let i=0;i<3;i++)this.pulse(585*[1,1.25,1.5][i],440,.22,.13*gain,false,pan,.08*i)
      else if(e.intent==='armed')this.pulse(420,755,.24,.19*gain,false,pan)
      else if(e.intent==='failed')this.pulse(535,145,.27,.19*gain,e.zone===2,pan)
    }
    if(['loot','revive'].includes(e.type))this.pulse(697,1970,.24,.134)
  }
}
