import {free,dist,line,point,EYE,angle} from '../shared/rules.js'
import {ground} from '../shared/maps.js'
import {factions} from '../shared/factions.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {breachTime} from './director.js'

// A ranged hunter drives the party out of cover into a rushing escort.
// Down in the valley the melee hunter drives them through ranged fire.
// Keep movement-locking jammers out of the sniper and blade openings.
function huntingParty(zone,high){
  const [native,captain,a,b]=factions[zone].roles
  const [close,far]=enemyRoles[a].range<enemyRoles[b].range?[a,b]:[b,a]
  const vanguard=['stalker','bulwark','runner','guard'][zone]
  const cover=['spotter','mender','weaver','wing'][zone]
  return high?['ray',close,captain,vanguard,far,native,cover,'hound']:
    ['guard',far,captain,cover,close,native,zone===3?'hound':vanguard,zone===3?'hawk':'wing']
}

// Keep space for the next lookout to wake up and the one roaming patrol
// which can still arrive outside the wave director's normal spawn budget.
function huntSize(room){
  const n=room.online.length,living=room.alive.length
  const active=room.enemies.filter(e=>e.hp&&!e.post).length
  let reserve=room.travel.length?1:0
  if(reserve&&!room.patrol)reserve+=room.travel[0]===4?
    n+1+Number(room.hard&&n>=3):1+Math.ceil(n*.68)
  const slots=Math.min(6+2*n-reserve,6+2*living)-active
  return Math.min(slots,3+living+Number(room.hard&&living===n))
}
const retry=new WeakMap()
function defer(room,trail,label){
  if((retry.get(room)??0)<=room.t){
    room.event('encounter',{beat:'pressure',label,pos:trail.bell})
    retry.set(room,room.t+120)
  }
  return false
}

// Choose actual positions on the two approaches. Keep the hunters clear of
// allies, masonry and each other. A shooter can always retreat to the main
// route, where the remaining hunters are counted in the next encounter.
export function ring(room,p,trail){
  if(room.hunt)return false
  const count=huntSize(room),wide=count>=6&&room.alive.length>=3
  if(count<3)return defer(room,trail,'猎钟 · 先清理附近守军，再射钟')
  const {map}=room,candidates=[],selected=[]
  const party=huntingParty(room.zone,trail.high),players=room.online,eye=point(p,EYE)
  // A full party can cover both shoulders of the trail. Only escorts
  // may take the outer lanes, and only on the same shelf as the bell path.
  const lanes=wide?[0,-3.6,3.6,-7.2,7.2]:[0,-3.6,3.6]
  for(const sign of [-1,1])for(const dz of [0,2,4,6,10,14,18,22,26,29])for(const dx of lanes){
    if(!dz&&sign<0)continue
    const x=trail.x+dx,z=trail.bell.z+dz*sign
    if(!free(x,z,1.22,map))continue
    const q={x,z,y:ground(map,x,z)}
    if(Math.abs(dx)>4&&Math.abs(q.y-ground(map,trail.x,z))>1.1)continue
    if(players.some(p=>dist(p,q)<8.5)||room.enemies.some(m=>m.hp&&dist(m,q)<3.3))continue
    const distance=dist(p,q)
    const facing=Math.cos(angle(p,trail.bell)-angle(p,q))
    if(facing<=0||distance>39)continue
    candidates.push({q,distance,facing,dx})
  }
  for(let i=0;i<count;i++){
    const {range,family}=enemyRoles[party[i]]
    const height=family==='ray'?3.12:family==='wing'?2.3:1.3
    // Keep the high-ground caller in a second rank behind its charging
    // partner, so one short-range opener cannot sweep the whole relay.
    const rear=i===2&&trail.high
    const ideal=rear?21:i?Math.min(20,Math.max(12,range-6)):trail.high?22:12
    let best=-Infinity,pick
    for(const {q,distance,facing,dx} of candidates){
      const spacing=Math.min(14,...selected.map(a=>dist(a,q)))
      if(!i&&Math.abs(dx)>4)continue
      if(spacing<3.5||!i&&distance<10)continue
      const visible=line(eye,point(q,height),map)
      if(!i&&!visible)continue
      // The elite stays in the shooter's sight picture. Prefer opposite
      // shoulders for its escorts, with a clear interruptible relay.
      const sight=i?(visible?9:0)+dx*(i%2?1:-1):facing*25
      let value=sight-Math.abs(distance-ideal)+spacing*.47
      if(wide){
        // Space the caller away from chain hits on the front line. Never
        // force a distant candidate if cover or the map offer no clear lane.
        if(i===1)value-=2*Math.abs(distance-15)
        if(i===2){
          const partner=selected[1],gap=dist(partner,q)
          if(gap<19&&line(point(partner,1.3),point(q,1.3),map))value+=7
          if(visible&&distance<32)value+=35-4*Math.abs(distance-30)
          if(spacing>13)value+=12
        }
        if(i>2&&dist(q,selected[2])<13.3)value-=20
      }else if(i===2){
        const partner=selected[1],gap=dist(partner,q)
        if(gap<18&&line(point(partner,1.3),point(q,1.3),map))value+=17-Math.abs(gap-(rear?12:7))
      }
      if(value>best){best=value;pick=q}
    }
    if(!pick)break
    selected.push(pick)
  }
  if(selected.length<3)return defer(room,trail,'猎钟 · 留出空地，退到钟前再射击')
  for(const [i,q] of selected.entries()){
    const e=room.spawn(party[i],!i,q)
    if(i===0){
      e.hp=e.max=Math.round(e.max*2.4)
      room.hunt={site:trail.site,leader:e.id}
    }
    // A private squad never shares an assigned pair with a queued wave.
    e.squad=-room.hunt.leader
    if(i===1||i===2)e.pair=e.squad
    // The captain calls the opening shot even when a concentrated volley
    // has already killed the elite. This order never goes on the wire.
    if(i===2)e.huntCall={target:p.id,high:!!trail.high,at:room.time+breachTime+(wide?.05:.55)}
    if(i){
      // Generic flankers share the hunt, not the regional support role.
      const region=factions[room.zone]
      if(region.roles.includes(party[i])||region.support.includes(party[i]))e.biome=room.zone
      e.side=i%2?1:-1
    }
    // Both timers start on spawn. The leader gets the first opening,
    // followed by one escort per beat, even if all portals are visible.
    e.duration=breachTime+Math.max(0,i-2)*.22
    e.cool=breachTime+.1+i*.65
  }
  if(!room.travel.length){room.total+=selected.length;room.next=0}
  room.event('hunt',{site:trail.site,by:p.id,pos:trail.bell})
  room.event('encounter',{beat:'pressure',label:selected.length+' 敌 · 打断'+enemyRoles[party[2]].name+'的合击',pos:trail.bell})
  return true
}
