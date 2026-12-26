// One paced queue for all *large* responses on this instance. Let the
// invitation shell, room traffic and control messages through immediately.
// Round-robin pieces within a priority level. Unwritable clients cost no
// ticks, and delayed timers cannot create a catch-up burst on the network.
import {performance} from 'node:perf_hooks'
export function assetTier(path,length){
  if(length<=24576)return -1
  if(path.endsWith('.js'))return length<=65536?-1:0
  if(path.endsWith('.mp3'))return 4
  if(path.endsWith('.wav'))return 3
  if(path==='/squad.webp'||path==='/title.webp')return 1
  return 2
}
export class Transfers{
  constructor(kib=0){
    this.rate=Number.isFinite(kib)&&kib>0?kib*1.024:0
    this.queue=[]
    this.players=0
    this.timer=null;this.last=-1;this.credit=0
  }
  budget(){
    // Once there is combat, leave headroom for compressed snapshots and
    // retransmission. Critical engine code can use a larger share while
    // the slower textures and score continue with the background budget.
    const cap=this.queue.some(q=>!q.tier)?(this.players?.77:1):.57
    return Math.max(this.rate*.19,this.rate*cap-this.players*12.288)
  }
  serve(req,res,path,payload){
    if(req.method==='HEAD')return res.writeHead(200).end()
    const tier=assetTier(path,payload.length)
    if(!this.rate||tier<0){
      if(this.queue.length)this.credit=Math.max(-this.rate*180,this.credit-payload.length)
      return res.writeHead(200).end(payload)
    }
    const job={res,payload,tier,offset:0,at:performance.now()}
    res.writeHead(200)
    res.on('close',()=>this.remove(job))
    this.queue.push(job)
    this.wake()
  }
  remove(job){
    const i=this.queue.indexOf(job)
    if(i>=0)this.queue.splice(i,1)
    if(!this.queue.length){
      clearTimeout(this.timer);this.timer=null
    }
  }
  wake(){
    if(this.timer===null)this.timer=setTimeout(()=>this.pump(),1)
  }
  pump(){
    this.timer=null
    const now=performance.now()
    const rate=this.budget()
    this.credit=Math.min(16384,this.last<0?8192:this.credit+(now-this.last)*rate)
    this.last=now
    while(this.queue.length){
      const n=Math.min(8192,Math.floor(this.credit))
      if(n<2048){
        this.timer=setTimeout(()=>this.pump(),Math.min(40,Math.max(1,(Math.min(8192,Math.max(2048,rate*8))-n)/rate)))
        return
      }
      let best=-1,rank=Infinity
      for(let i=0;i<this.queue.length;i++){
        const q=this.queue[i]
        if(q.res.writableNeedDrain||q.res.destroyed)continue
        // An old large response must still finish if rooms keep opening.
        const weight=Math.max(0,q.tier-Math.floor((now-q.at)/4000))
        if(weight<rank){best=i;rank=weight}
      }
      if(best<0)return
      const [job]=this.queue.splice(best,1)
      const {res,payload,offset}=job
      const piece=payload.subarray(offset,offset+n)
      job.offset+=piece.length;this.credit-=piece.length
      if(job.offset===payload.length){res.end(piece);continue}
      this.queue.push(job)
      if(!res.write(piece))res.once('drain',()=>this.wake())
    }
  }
}
