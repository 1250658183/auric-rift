import {angle,clamp,diff,dist,line,point,EYE,DT,free} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {change,prepare} from './ai.js'
import {noticeTime,watchRange} from '../shared/pass.js'

// The guardian already exists in the world on the walk down from the ridge.
// It is a normal hit target even on the very first long-distance shot.
export function reveal(room){
  const {points,pass}=room.map
  if(room.enemies.some(e=>e.kind==='titan'&&e.hp))return
  const e=room.spawn('titan',false,points[4])
  Object.assign(e,{post:4,phase:'move',progress:1,watch:0})
  const {x,y,z}=pass.routes[1]
  room.drops.push({kind:'spring',pass:true,x,y,z,id:room.uid(),life:3600})
}

// A living scout has to be exposed. Briefly ducking behind the parapet
// slows the lock and ultimately clears it. Turning the boss updates its
// weak spot; use the same pose and terrain rays as the actual gun.
export function vigil(e,room){
  if(e.aspect===1)e.y=e.base+3.25+.81*Math.sin(room.time*1.63+e.seed)
  const origin=weak(e)
  const visible=room.alive.filter(p=>!p.hide&&dist(e,p)<watchRange&&line(origin,point(p,EYE),room.map))
  const old=visible.find(p=>p.id===e.victim)
  const p=old||visible.sort((a,b)=>dist(e,a)-dist(e,b))[0]
  e.exposed=!!p
  const a=p?angle(e,p):Math.PI+.37*Math.sin(room.time*.47+e.seed)
  e.yaw+=clamp(diff(e.yaw,a),-.034,.034)
  if(!p){
    e.watch=Math.max(0,e.watch-DT*.79)
    if(!e.watch)e.victim=0
    return
  }
  if(e.victim!==p.id){
    room.event('discovered',{to:p.id,mob:e.id})
    e.victim=p.id
  }
  e.watch=Math.min(1,e.watch+DT/noticeTime(room.hard))
  if(e.watch>=1)room.wave(4,undefined,'seen')
}

// A single roaming party cuts across the approach before the watch begins.
// If the team is spread out, alternate the point of contact between lanes.
// No formation member may appear beside a player or inside another monster.
export function intercept(room,lead){
  const m=room.map,party=room.alive
  const split=party.find(q=>q!==lead&&q.z<m.pass.entry+14&&Math.abs(q.x-lead.x)>17)
  const n=room.online.length
  const amount=n+(n>=3||room.act>0||room.hard?1:0)+(room.hard&&n>=3?1:0)
  const groups=[
    ['hound','wing','hound','guard','wing','hound'],
    ['wing','hound','wing','hawk','hound','guard'],
    ['hound','guard','hawk','hound','wing','hound'],
    ['hawk','hound','wing','guard','hound','hawk']
  ][room.zone]
  for(let i=0;i<amount;i++){
    const p=i%2&&split||lead
    for(let j=0;j<9;j++){
      const k=(j+i)%9,flank=k%2?1:-1
      const q={x:p.x+flank*(3+(k%5)*2.41),z:p.z-15-(k%3)*3.75}
      if(!free(q.x,q.z,1.05,m)||party.some(a=>dist(a,q)<12)||
        room.enemies.some(e=>e.hp&&dist(e,q)<3.6))continue
      const e=room.spawn(groups[i],false,q)
      e.side=flank
      break
    }
  }
}

export function wake(room,e,by,opening){
  const first=room.players.find(p=>p.id===by)
  const p=first||room.alive.find(q=>q.id===e.victim)||room.alive[0]
  e.target=p?.id
  e.watch=e.exposed=undefined
  if(opening==='ambush'){
    // One well placed bullet before the alarm gives a brief free opening.
    change(e,'stun',1.48)
    first.breaks++
  }else if(p&&(opening==='seen'||opening==='alert')){
    prepare(e,p,'seek',room)
    // Retain the regional opener after this extra salvo.
    e.pattern=0
  }else e.cool=.32
}
