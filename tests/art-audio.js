// Issue 9. Use the production mixer, including its voice budget and limiter,
// with no live output, ambience or score. Every cut has an independent clock.
import {Sound,fireProfile} from '../src/sound.js'
import {feedbackSound} from './art-feedback.js'

const rate=48000,quantum=128
function random(seed){
  return ()=>((seed=seed*16807%2147483647)-1)/2147483646
}

function play(audio,improved,player,ev,randomPitch){
  const {ctx}=audio,own=ev.by===player.id
  if(improved&&feedbackSound(ctx,audio.master,ev,player.id,ctx.currentTime))return
  // Sound.fire adds a little pitch jitter. Replay the same draw in all four
  // edits without changing the random stream used by the visual capture.
  const keep=Math.random
  try{
    Math.random=randomPitch
    if(own&&ev.type==='shot')audio.fire(ev.weapon??ev.gun,0,false,1,!!ev.alt,ev)
    if(ev.type==='formation')audio.formation(ev,player)
    else audio.event(ev,player,own)
  }finally{Math.random=keep}
}

async function segment({id,player,events},improved,frames,cache){
  const ctx=new OfflineAudioContext(2,frames,rate)
  const audio=new Sound({vol:.75,music:0,mute:false},true)
  audio.ctx=ctx
  audio.master=ctx.createGain()
  audio.master.gain.value=.75
  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-13;limiter.knee.value=13;limiter.ratio.value=5
  audio.master.connect(limiter);limiter.connect(ctx.destination)
  audio.noise=ctx.createBuffer(1,rate*.8,rate)
  const noise=audio.noise.getChannelData(0),grit=random(9143),pitch=random(439)
  for(let i=0;i<noise.length;i++)noise[i]=grit()*2-1

  const batches=new Map()
  for(const {time,ev} of events){
    if(!Number.isFinite(time)||time<0||!ev)throw new RangeError('Invalid audio event')
    const sample=Math.ceil(time*rate/quantum)*quantum
    if(sample>=frames)continue
    if(!batches.has(sample))batches.set(sample,[])
    batches.get(sample).push(ev)
    if(ev.type==='shot'){
      const name=fireProfile(ev.weapon??ev.gun,!!ev.alt)?.base
      if(name&&!cache.has(name)){
        const response=await fetch(name+'.wav')
        if(!response.ok)throw new Error('Missing source sample '+name)
        cache.set(name,await ctx.decodeAudioData(await response.arrayBuffer()))
      }
    }
  }
  for(const [name,data] of cache)audio.buffers[name]=data
  const first=events.find(({ev})=>ev.by===id&&ev.type==='shot')?.ev
  const {from,to}=first??{}
  const yaw=from&&to?Math.atan2(to.x-from.x,from.z-to.z):0
  const listener={x:0,y:0,z:0,...from,yaw,...player,id}
  // Suspend at the next 128-frame boundary (at most 2.67 ms late). Simply
  // scheduling every event at once would break cooldowns and voice stealing.
  const waits=[]
  for(const [sample,group] of batches){
    const emit=()=>{for(const e of group)play(audio,improved,listener,e,pitch)}
    if(!sample)emit()
    else waits.push(ctx.suspend(sample/rate).then(()=>{emit();return ctx.resume()}))
  }
  const [mix]=await Promise.all([ctx.startRendering(),...waits])
  return mix
}

function header(bytes){
  const w=new DataView(bytes.buffer)
  const label=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)}
  label(0,'RIFF');w.setUint32(4,bytes.length-8,true)
  label(8,'WAVEfmt ');w.setUint32(16,16,true)
  w.setUint16(20,1,true);w.setUint16(22,2,true)
  w.setUint32(24,rate,true);w.setUint32(28,4*rate,true)
  w.setUint16(32,4,true);w.setUint16(34,16,true)
  label(36,'data');w.setUint32(40,bytes.length-44,true)
  return w
}

// Plain base64 RIFF/WAVE, stereo PCM16. Round cumulative timestamps to avoid
// accumulating a frame-length error when joining unequal video segments.
export async function offlineAudio(segments,improved=false){
  const cache=new Map()
  let duration=0
  const cuts=segments.map(({duration:seconds})=>{
    if(!Number.isFinite(seconds)||seconds<=0)throw new RangeError('Invalid shot duration')
    duration+=seconds
    return Math.round(duration*rate)
  })
  const bytes=new Uint8Array(44+4*(cuts.at(-1)??0)),wav=header(bytes)
  let start=0
  for(let j=0;j<segments.length;j++){
    const frames=cuts[j]-start
    if(frames>0){
      const mix=await segment(segments[j],improved,frames,cache)
      for(let k=0;k<2;k++){
        const data=mix.getChannelData(k)
        for(let i=0;i<frames;i++){
          const a=data[i]*Math.min(1,(frames-1-i)/240)
          wav.setInt16(44+(start+i)*4+2*k,Math.round(32767*Math.min(1,Math.max(-1,a))),true)
        }
      }
    }
    start=cuts[j]
  }
  let encoded=''
  for(let i=0;i<bytes.length;i+=24576)encoded+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
  return encoded
}
