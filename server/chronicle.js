import {dist,shieldMax} from '../shared/rules.js'
import {mission,reward} from '../shared/chronicle.js'
import {grantCoins} from './loot.js'

// Each room cycles through the three leads. Never draw from combat or loot RNG.
export function startStory(first,run){
  return {id:(first+run-1)%3,choices:[],won:0,done:0,mark:0,until:0,progress:0}
}
export function election(room){
  const votes=room.online.filter(p=>p.vote===1||p.vote===2)
  const tally=votes.reduce((sum,p)=>sum+(p.vote===1?-1:1),0)
  const tie=votes.find(p=>p.id===room.host)?.vote??1
  const choice=tally===0?tie:tally>0?2:1
  room.story.choices.push(choice)
  return choice
}
export function storyWave(room){
  const s=room.story
  if(!s)return
  if(s.mark)resolve(room,false)
  if(room.group===1){s.progress=s.until=0}
  if(room.act===3&&room.site===4&&s.choices[2]===1){
    for(const p of room.alive){p.ult=1;p.sh=shieldMax(p)}
    room.event('aid',{effect:'lastStand'})
  }
}
export function storySpawn(room,e){
  const s=room.story
  if(!s)return
  if(room.act===2&&s.choices[1]===2&&room.site!==4&&room.storyAmbush>0){
    e.hp=Math.max(1,Math.ceil(e.max*.6))
    room.storyAmbush--
    if(room.storyAmbush===1)room.event('aid',{effect:'ambush'})
  }
  if(room.group!==2||s.mark||(s.done&1<<room.zone)||e.bounty||room.site===4)return
  s.mark=e.id
  const {seconds}=mission(s.id,room.zone)
  s.until=seconds?room.time+seconds:0
  room.event('letter',{state:'mark',zone:room.zone})
}
export function rescue(room,p){
  if(room.act!==2||room.story?.choices[1]!==1||!p.hp||room.aided.has(p.id))return
  room.aided.add(p.id)
  p.sh=shieldMax(p);p.inv=Math.max(p.inv,1.2)
  room.event('aid',{effect:'shield',by:p.id})
}
function resolve(room,won){
  const s=room.story,bit=1<<room.zone
  s.mark=0;s.until=0
  if(s.done&bit)return
  s.done|=bit
  if(won){
    s.won|=bit
    for(const p of room.online)grantCoins(p,reward)
  }
  room.event('letter',{state:won?'won':'lost',zone:room.zone})
}
export function checkClock(room){
  if(room.story?.mark&&room.story.until&&room.time>=room.story.until)resolve(room,false)
}
export function storyKill(room,hit){
  const s=room.story
  if(!s?.mark||!hit.kill||room.phase!=='play')return
  const p=room.players.find(q=>q.id===hit.by)
  const e=room.enemies.find(q=>q.id===hit.mob)
  if(!p||!e||e.post||e.hp>0)return
  const {seconds,guards,range}=mission(s.id,room.zone)
  if(hit.mob===s.mark){
    resolve(room,seconds?room.time<s.until:range?dist(p,e)>=range:s.progress>=guards)
  }else if(guards&&s.progress<guards){
    if(++s.progress===guards)resolve(room,true)
  }
}
