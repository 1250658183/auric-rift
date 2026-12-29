import {aim,beasts,cap,EYE,line,point,tip,wall} from '../shared/rules.js'
import {guardian,torsoHeight} from '../shared/guardians.js'
import {activeAwakening,awakeningRank,build} from '../shared/buildcraft.js'

const range=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const along=(a,b,d)=>(b.x-a.x)*d.x+(b.y-a.y)*d.y+(b.z-a.z)*d.z
const bolt=(room,p,from,to)=>room.event('bolt',{from,to,hero:p.hero})

// A finite vertical band in addition to spherical range keeps F from clearing
// a second floor just because its targets are close on the minimap.
function foes(room,from,rise,radius,count,order=(e,to,d)=>d){
  const list=[]
  for(const e of room.enemies){
    if(!(e.hp>0)||e.post)continue
    const to=point(e,torsoHeight(e)),d=range(from,to)
    if(!(d<=radius)||Math.abs(to.y-from.y)>rise)continue
    const score=order(e,to,d)
    if(Number.isFinite(score)&&line(from,to,room.map))list.push({e,to,score})
  }
  return list.sort((a,b)=>a.score-b.score||a.e.id-b.e.id).slice(0,count)
}

function linked(room,p,o,radius){
  const allies=[]
  for(const q of room.alive){
    if(q.id===p.id||!(q.hp>0))continue
    const to=point(q,1.2),d=range(o,to)
    if(d<=radius&&Math.abs(to.y-o.y)<=3.6&&line(o,to,room.map))allies.push({q,to,d})
  }
  allies.sort((a,b)=>a.d-b.d||a.q.id-b.q.id)
  return [{q:p,to:o},...allies.slice(0,3)]
}

const hasten=(p,seconds)=>{p.tactic=Math.max(0,(p.tactic??0)-seconds)}
function supply(p,fraction){
  const size=cap(p)
  p.ammo[p.gun]=Math.min(size,p.ammo[p.gun]+Math.ceil(size*fraction))
  if(p.ammo[p.gun]===size)p.reload=0 // A skill supply never completes a reload.
}

function rail(room,p,ops,rank){
  const from=point(p,EYE),dir=aim(p.yaw,p.pitch),end=wall(from,dir,room.map,0,36)
  const hits=foes(room,from,12,36,rank+3,(e,to,d)=>{
    const s=along(from,to,dir),w=.76+(guardian(e)?.r??beasts[e.kind].r)
    return s>=0&&s<end&&d*d-s*s<=w*w?s:Infinity
  })
  bolt(room,p,from,tip(from,dir,end))
  let landed=false
  for(const {e} of hits){
    if(!(e.hp>0))continue
    const hp=e.hp,sh=e.sh,ar=e.ar
    const marked=rank>=2&&p.relayLeft>0&&e.id===p.relayId
    ops.harm(e,235*(marked?1.3:1),'arc','shock')
    if(e.hp<hp||e.sh<sh||e.ar<ar)landed=true
  }
  if(rank>=3&&landed){hasten(p,3);supply(p,.3)}
}

function relay(room,p,o,ops,rank){
  const seen=new Set()
  for(const {q,to:from} of linked(room,p,o,14)){
    for(let g=0;g<q.ammo.length;g++)q.ammo[g]=cap(q,g)
    q.reload=0 // Skill refill cancels the reload; it is not a completed reload.
    if(rank>=2)ops.restore(q,0,12)
    if(rank>=3)hasten(q,3)
    if(q!==p)bolt(room,p,o,from)
    for(const {e,to} of foes(room,from,6,17,2,(e,to,d)=>seen.has(e.id)?Infinity:d)){
      if(!(e.hp>0))continue
      seen.add(e.id)
      bolt(room,p,from,to)
      // The original caster gets credit, even for a bolt emitted by an ally.
      ops.harm(e,105,'arc','shock')
    }
  }
}

function bulwark(room,p,o,ops,rank){
  for(const {q,to} of linked(room,p,o,11)){
    ops.restore(q,rank>=2?36:26,rank>=2?80:66)
    q.inv=Math.max(q.inv??0,rank>=2?1.2:.9)
    if(rank>=3){hasten(q,4);supply(q,.25)}
    if(q!==p)bolt(room,p,o,to)
  }
}

function challenge(room,p,o,ops,rank){
  const dir=aim(p.yaw)
  const hits=foes(room,o,6,rank>=2?15:13,rank>=2?6:5,(e,to,d)=>
    along(o,to,dir)>=Math.hypot(to.x-o.x,to.z-o.z)*.5?d:Infinity)
  let landed=0,resolved=false
  for(const {e,to} of hits){
    if(!(e.hp>0))continue
    bolt(room,p,o,to)
    const hp=e.hp,sh=e.sh,ar=e.ar
    ops.harm(e,rank>=2?186:166,'pulse','ember');landed++
    if(e.hp<hp||e.sh<sh||e.ar<ar)resolved=true
  }
  for(const {e} of hits)if(e.hp>0){
    e.taunt=p.id;e.tauntUntil=room.time+(rank>=2?4:3)
    if(rank>=2)e.forgeLink={by:p.id,until:e.tauntUntil}
  }
  if(landed)ops.restore(p,0,18*landed)
  if(rank>=3&&resolved)hasten(p,4)
}

function execute(room,p,ops,rank){
  const from=point(p,EYE),dir=aim(p.yaw,p.pitch),cone=Math.cos(Math.PI/9)
  const [hit]=foes(room,from,6,17,1,(e,to,d)=>along(from,to,dir)>=d*cone?d:Infinity)
  if(!hit)return
  const {e,to}=hit
  bolt(room,p,from,to)
  const low=e.hp<=e.max*(rank>=2?.6:.5)
  ops.harm(e,low?(rank>=2?500:420):(rank>=2?280:250),'blade','frost')
  if(e.hp<=0){
    p.dash=0
    if(rank>=3){p.tactic=0;supply(p,.25)}
  }
}

function veil(room,p,o,rank){
  for(const {q,to} of linked(room,p,o,12)){
    q.dash=0;q.hide=Math.max(q.hide??0,rank>=2?3.4:2.8)
    if(rank>=3){supply(q,.3);hasten(q,4)}
    if(q!==p)bolt(room,p,o,to)
  }
  // Backstep on the existing motor so cover and flight still govern movement.
  const dir=aim(p.yaw)
  p.boost=.157;p.dashMode=0;p.dx=-dir.x;p.dz=-dir.z;p.inv=Math.max(p.inv??0,.25)
}

export function awakening(room,p,o,ops){
  const rank=awakeningRank(p)
  if(!rank)return false
  switch(activeAwakening(p)){
    case build.rail:rail(room,p,ops,rank);break
    case build.relay:relay(room,p,o,ops,rank);break
    case build.bulwark:bulwark(room,p,o,ops,rank);break
    case build.challenge:challenge(room,p,o,ops,rank);break
    case build.execute:execute(room,p,ops,rank);break
    case build.veil:veil(room,p,o,rank);break
    default:return false
  }
  return true
}
