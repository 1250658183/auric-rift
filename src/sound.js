import {dist,angle,clamp,guns} from '../shared/rules.js'
const shots=['rifle','shell','rail']
const tones=[151,102,151,482,711,127,370,651,185,775,95,583]
export class Sound{
  constructor(opts,defer=false){
    this.defer=defer
    this.opts=opts;this.buffers={};this.busy=new Set()
    this.playing=false
  }
  start(){
    if(!window.AudioContext)return
    if(!this.ctx){
      const c=this.ctx=new AudioContext({latencyHint:'interactive'})
      this.master=c.createGain();this.music=c.createGain()
      const limiter=c.createDynamicsCompressor()
      limiter.threshold.value=-13;limiter.knee.value=13;limiter.ratio.value=5
      this.master.connect(limiter);this.music.connect(limiter);limiter.connect(c.destination)
      this.noise=c.createBuffer(1,c.sampleRate*.8,c.sampleRate)
      const noise=this.noise.getChannelData(0)
      for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1
      this.sync()
    }
    if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }
  async load(name){
    if(this.buffers[name]||this.busy.has(name))return
    this.busy.add(name)
    try{
      const loop=name==='score'||name==='wind'
      const body=await fetch(name+(loop?'.mp3':'.wav'),{priority:loop||!this.playing?'low':'auto'})
      if(!body.ok)return
      this.buffers[name]=await this.ctx.decodeAudioData(await body.arrayBuffer())
      if(name==='score'||name==='wind'){
        const v=this.ctx.createBufferSource()
        v.buffer=this.buffers[name];v.loop=true
        if(name==='score')v.connect(this.music)
        else{this.wind=this.ctx.createGain();v.connect(this.wind).connect(this.master)}
        v.start();this.sync()
      }
    }catch{}finally{this.busy.delete(name)}
  }
  sync(playing=this.playing){
    this.playing=playing
    if(!this.ctx)return
    const t=this.ctx.currentTime,vol=this.opts.mute||document.hidden?0:1
    if(!this.defer&&vol&&this.opts.vol>0){
      for(const name of [...shots,'reload','roar'])this.load(name)
      if(playing)this.load('wind')
    }
    if(!this.defer&&vol&&this.opts.music>0)this.load('score')
    this.master.gain.setTargetAtTime(this.opts.vol*vol,t,.045)
    this.music.gain.setTargetAtTime(this.opts.music*(playing?.46:.87)*vol,t,.16)
    this.wind?.gain.setTargetAtTime(playing?.13:.05,t,.3)
  }
  output(src,volume,pan=0){
    const c=this.ctx,g=c.createGain()
    src.connect(g);g.gain.value=volume
    if(pan){
      const p=c.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p).connect(this.master)
    }else g.connect(this.master)
    return g
  }
  sample(key,volume=1,pitch=1,pan=0,when=0){
    if(!this.buffers[key]||this.opts.mute)return false
    const src=this.ctx.createBufferSource()
    src.buffer=this.buffers[key];src.playbackRate.value=pitch
    this.output(src,volume,pan);src.start(this.ctx.currentTime+when)
    return true
  }
  pulse(f,end,time,gain,noise=false,pan=0,delay=0){
    const c=this.ctx
    if(!c||this.opts.mute)return
    const start=c.currentTime+delay
    let n,source,freq
    if(noise){
      n=c.createBufferSource();n.buffer=this.noise;n.loop=true
      source=c.createBiquadFilter();source.type='lowpass';n.connect(source);freq=source.frequency
    }else{
      source=n=c.createOscillator();n.type='triangle';freq=n.frequency
    }
    const a=this.output(source,0,pan).gain
    freq.setValueAtTime(f,start);freq.exponentialRampToValueAtTime(end,start+time)
    a.setValueAtTime(.00001,start);a.linearRampToValueAtTime(gain,start+.003)
    a.exponentialRampToValueAtTime(.0001,start+time)
    n.start(start);n.stop(start+time+.01)
  }
  fire(id,pan=0,other=false,gain=1,alt=false){
    const g=guns[id],amount=(other?.265:.9)*gain,low=g.model===1
    this.sample(shots[g.model],amount*(id>2?.7:1),(.964+Math.random()*.06)*(other?.91:1)*(alt?.81:1),pan)
    this.pulse(tones[id]*(alt?1.58:1),id>2?tones[id]*.4:33,low?.31:.16,amount*.43,false,pan)
    this.pulse(alt?4650:7500,210,.112,amount*.2,true,pan)
    if(alt)this.pulse(tones[id]*1.92,tones[id]*.77,.132,amount*.16,false,pan,.04)
  }
  action(name){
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
    if(name==='reload')this.sample('reload',.91)
  }
  event(e,p,own){
    if(!this.ctx||!p)return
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
    if(e.type==='shot'&&!own)this.fire(e.weapon??e.gun,pan,true,atten,!!e.alt)
    if(e.type==='launch'&&!own)this.pulse(2750,319,.87,.27*atten,true,pan)
    if(e.type==='hit'&&own){
      if(e.kill){
        this.pulse(87,39,.23,.27)
        this.pulse(720,692,.105,.12)
        this.pulse(1080,1024,.16,.13,false,0,.047)
      }else if(e.stun){
        this.pulse(164,54,.19,.23)
        this.pulse(3460,390,.23,.23,true)
      }else if(e.reaction==='flashover'){
        this.pulse(2950,316,.185,.21,true)
        this.pulse(288,108,.14,.13)
      }else if(e.reaction==='overload'){
        this.pulse(735,165,.088,.18)
        this.pulse(1445,350,.124,.13,false,0,.048)
      }else if(e.reaction==='shatter'){
        this.pulse(6970,2590,.102,.18,true)
        this.pulse(3050,1610,.11,.115,false,0,.023)
      }else if(e.lucky===true){
        this.pulse(1260,1790,.074,.13)
        this.pulse(1770,2200,.116,.11,false,0,.055)
      }else if(e.crit){
        this.pulse(2420,1040,.102,.155)
        this.pulse(6460,1840,.119,.118,true)
      }else{
        this.pulse(1160,406,.084,.14)
        this.pulse(5900,1770,.126,.128,true)
      }
      if(e.layer==='shield')this.pulse(1610,2200,.071,.058,false,0,.024)
      else if(e.layer==='armor')this.pulse(780,220,.054,.067,true,0,.018)
    }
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
      if(e.discipline==='tactic'){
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
