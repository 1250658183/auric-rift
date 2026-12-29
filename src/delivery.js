// Normal frames go directly to the simulation. After a long pause in
// delivery a browser can receive seconds of ordered frames in a single
// render interval. Keep the newest pose, not dozens of old gun sounds.
const durable=new Set(['wave','travel','hunt','enrage','unbound','loot','revive','reinforce','eclipsed','quenched','guardianLoot'])
export class Delivery {
  constructor(accept){
    this.accept=accept
    this.clear()
  }
  clear(){
    this.last=this.tick=this.epoch=this.run=this.next=null
    this.catchup=false
  }
  push(s,now,localId){
    if(s.phase!=='play'||s.paused||s.wait){
      this.clear()
      this.accept(s)
      return
    }
    if(s.epoch!==this.epoch||s.run!==this.run||s.t<this.tick)this.clear()
    const gap=now-this.last,lag=gap-(s.t-this.tick)*1000/60
    if(this.last!==null&&gap>280&&lag>200)this.catchup=true
    else if(this.catchup&&!this.next&&gap>32)this.catchup=false
    this.last=now;this.tick=s.t;this.epoch=s.epoch;this.run=s.run
    if(!this.catchup){this.accept(s);return}
    if(this.next){
      // The first shot after leaving camp can land while shaders compile.
      // Carry only the local HUD receipt for up to 200 ms of simulation.
      // Never replay an old damage event, impact or sound.
      const last=this.next
      const bonus=localId!=null&&last.events.some(e=>e.type==='hit'&&e.by===localId&&e.resonated===true)?
        {by:localId,t:last.t}:last.recentResonance
      if(bonus&&bonus.by===localId&&s.t-bonus.t<=12)s.recentResonance=bonus
      const keep=this.next.events.filter(e=>durable.has(e.type))
      if(keep.length)s.events=keep.slice(-8).concat(s.events)
    }
    this.next=s
  }
  flush(){
    if(!this.next)return
    const s=this.next
    this.next=null
    this.accept(s)
  }
  interrupted(now){
    return this.last!==null&&now-this.last>550
  }
}
