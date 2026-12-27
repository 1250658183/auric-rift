// Consume exactly one command per simulation tick. Keep input from slow
// displays in batches, but retire stale held controls after a render stall.
const edge=q=>q.skill||q.jump||q.dash||q.reload||q.alt||q.release||q.tactic||q.ultimate||q.interact||q.fire&&!q.held
const rest=q=>!q.f&&!q.r&&!q.ads&&!q.fire&&!q.use&&!edge(q)
// Timer precision matters when replaying a snapshot from the wire.
const accurate=new Set(['refire','reload','swap','dash','boost','buffer','skill','coyote','padCD'])
export const round=(k,v)=>typeof v!=='number'||Number.isInteger(v)?v:accurate.has(k)?Math.round(v*1e7)/1e7:Math.round(v*1e4)/1e4

export function enqueue(buf,q){
  if(buf.length>=8){
    const spare=buf.findIndex((v,i,a)=>i>0&&!edge(v)&&a[i-1].gun===v.gun&&v.gun===(a[i+1]||q).gun)
    buf.splice(Math.max(0,spare),1)
  }
  buf.push(q)
}

export function consume(s){
  const buf=s.pending
  // Flush old stationary aim samples before a fresh press. Idle samples
  // with the same gun do not alter any held button or movement state.
  while(buf.length>2&&rest(buf[0])&&buf[0].gun===buf[1].gun&&buf[0].gun===s.p.gun&&
        !s.p.boost&&Math.abs(s.p.vx)+Math.abs(s.p.vz)<.06)buf.shift()
  // A packet of four commands every four ticks (15 FPS) is healthy. Only
  // shorten a queue whose low-water mark stays elevated over an entire batch.
  if(buf.length<=2){s.ahead=0}
  else if((s.ahead=(s.ahead||0)+1)>=18){
    const i=buf.findIndex((v,i,a)=>{
      const q=a[i+1]
      return q&&!edge(v)&&!edge(q)&&(a[i-1]||s.p).gun===v.gun&&q.gun===v.gun&&q.ads===v.ads&&q.use===v.use&&q.fire===v.fire
        &&Math.abs(v.f-q.f)+Math.abs(v.r-q.r)<.13
    })
    if(i>=0)buf.splice(i,1)
    s.ahead=0
  }
  return buf.shift()
}
