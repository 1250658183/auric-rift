import {tales} from './tales.js'
import {mission,resolution,reward} from '../shared/chronicle.js'
import {expeditionCollectibles,expeditionEndings,expeditionForks,storyLine} from '../shared/expedition.js'
import {dist} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {show,txt} from './dom.js'

const title=s=>tales[s.story?.id]
const count=bits=>[1,2,4,8].filter(bit=>bits&bit).length
const decision=(s,index)=>title(s).decisions[index]
const effect=[
  ['先去'+maps[1].name+' · 全队多 1 次自动复起','先去'+maps[2].name+' · 全员伤害加成 +9.5%'],
  ['下一区每人首次破盾时回满护盾，免伤 1.2 秒','下一区每场前两名增援少 40% 生命，首领战除外'],
  ['迎战赫曜时，全队护盾和终式充能回满','赫曜的灵链护卫生命减半']
]
const aid={
  shield:'护盾已回满 · 免伤 1.2 秒',ambush:'伏击成功 · 前两名增援少 40% 生命',
  lastStand:'援军抵达 · 护盾与终式已满',sabotage:'灵链受损 · 护卫生命减半'
}
export function cleanArchive(opts){
  for(const [key,table] of [['archive',expeditionCollectibles],['endings',expeditionEndings]]){
    const old=opts[key]
    opts[key]=Object.keys(table).filter(id=>Array.isArray(old)&&old.includes(id))
  }
}
function collect(game,s){
  const opts=game.opts,{archive,endings}=opts
  const learned=s.journal.filter(id=>Object.hasOwn(expeditionCollectibles,id)&&!archive.includes(id))
  const won=s.phase==='won'
  const ending=won&&Object.hasOwn(expeditionEndings,s.ending)&&!endings.includes(s.ending)
  const bit=won&&title(s)?1<<(s.story.id*3+resolution(s.story)):0
  if(!learned.length&&!ending&&!(bit&~opts.letters))return
  archive.push(...learned)
  if(ending)endings.push(s.ending)
  opts.letters|=bit
  game.save()
}
export function objective(s,p){
  const t=title(s),l=s.story
  if(!t||s.phase!=='play'||s.site===4)return ''
  const goal=mission(l.id,s.zone),tag=t.name+' · '
  if(l.done&1<<s.zone)return s.group===2?tag+(l.won&1<<s.zone?'已取回线索 · 每人 +'+reward+' 铸币':'错过线索，继续前进'):''
  const mob=l.mark&&s.mobs.find(e=>e.id===l.mark)
  const range=mob?'（现距'+Math.floor(dist(p,mob))+'米）':''
  const seconds=l.until?Math.max(0,Math.ceil(l.until-s.time)):goal.seconds
  const intent=goal.seconds?seconds+' 秒内击杀金标使者':goal.guards?'别杀金标，先杀其他敌人 '+l.progress+'/'+goal.guards:
    '距金标至少'+goal.range+'米再击杀'+range
  return tag+(mob?'':'下个据点　')+intent
}
export function dispatch(game,s,old,rider){
  if(s.phase!=='lobby')collect(game,s)
  const key=[s.code,s.run,s.zone].join('/')
  if(game.dispatchKey!==key){
    game.dispatchKey=key;game.dispatchSeen=new Set();game.lines=[];game.dispatchUntil=0
  }
  if(s.phase!=='play'||s.wait||s.paused){show('dispatch',false);return}
  const t=title(s)
  function enqueue(line,main=false){
    if(!line||game.dispatchSeen.has(line.id))return
    game.dispatchSeen.add(line.id)
    // Keep the conversation across bursts of combat chatter. Time-sensitive
    // boss callouts replace pending ambient dialogue.
    if(!main)game.lines=game.lines.filter(item=>item.main)
    game.lines.push({...line,main})
  }
  const say=(id,text)=>enqueue({id,speaker:t.speaker+'　·　'+t.name,text},true)
  if(s.epoch!==old?.epoch||old?.wait||old?.phase!=='play'){
    if(t){
      const vote=s.story.choices[s.act-1]
      if(vote)say('reply',decision(s,s.act-1).responses[vote-1])
      say('open',t.open[s.zone])
    }else if(s.act===1&&expeditionForks[s.fork])enqueue({id:'fork',speaker:'路线回电',text:expeditionForks[s.fork].line})
    enqueue(storyLine({type:'zone'},s,rider))
  }
  if(t&&s.story.done&1<<s.zone&&s.group===2){
    const won=!!(s.story.won&1<<s.zone)
    say('outcome',(won?t.success:t.failure)[s.zone])
  }
  for(const e of s.events){
    if(e.type==='aid'&&aid[e.effect]&&(!e.by||e.by===rider.id)){
      enqueue({id:e.effect+s.group,speaker:'战地回电',text:aid[e.effect]},true)
    }else if(e.type==='expedition'&&e.zone===3&&['armed','relay','primed','failed','recorded'].includes(e.intent)){
      // A quick kill can advance the cache before the first line finishes.
      // Never keep instructing the runner to shoot after the cache opens.
      if(game.starSpeech&&!game.dispatchSeen.has(e.id))game.dispatchUntil=0
      const line=storyLine(e,s,rider)
      if(line)enqueue({...line,star:true,until:e.retryAt??e.until})
    }else enqueue(storyLine(e,s,rider))
  }
  if(s.time<game.dispatchUntil)return
  while(game.lines[0]?.until<=s.time)game.lines.shift()
  const next=game.lines.shift()
  game.starSpeech=!!next?.star
  if(!next){show('dispatch',false);return}
  game.dispatchUntil=Math.min(next.until??Infinity,s.time+(next.main?4.4:3.6))
  txt('speaker',next.speaker);txt('dispatchLine',next.text);show('dispatch')
}

export function tally(s){
  if(!title(s)||!s.cleared||s.act>=3)return
  const names=decision(s,s.act).options
  const totals=names.map((name,i)=>name+' '+s.players.filter(p=>p.online&&p.vote===i+1).length+' 票')
  txt('ballotCount',totals.join('　·　')+'　票多者胜。平票按房主选择，房主未投则选左侧。')
}
export function ballot(s,vote){
  if(!s.cleared||s.act>=3||!title(s))return ''
  const d=decision(s,s.act)
  return '<div class="ballot"><b>'+title(s).speaker+'　·　'+d.question+'</b><div class="routes">'+
    d.options.map((label,i)=>'<button type="button" data-route="'+(i+1)+'" aria-pressed="'+(vote===i+1)+'" class="'+(vote===i+1?'chosen':'')+'">'+label+
      '<small>'+effect[s.act][i]+'</small></button>').join('')+'</div>'+
    (s.solo?'':'<small id="ballotCount"></small>')+'</div>'
}
export function epilogue(s){
  const t=title(s)
  if(!t)return ''
  const end=s.phase==='won'&&t.endings[resolution(s.story)]
  const path=s.story.choices.map((v,i)=>decision(s,i).options[v-1]).join('　→　')
  return '<article class="endingNote"><b>'+t.name+'　·　'+(end?end.name:'未完')+'　｜　线索 '+count(s.story.won)+' / 4</b>'+
    (path?'<p>'+path+'</p>':'')+(end?'<p>'+end.text+'</p>':'')+'</article>'
}
export function storyArchive(bits){
  let n=0
  const chapters=tales.map((t,i)=>{
    const leaves=t.endings.map((e,j)=>{
      if(bits&1<<(3*i+j)){
        n++
        return '<article><b>'+e.name+'</b><p>'+e.text+'</p></article>'
      }
      return '<div class="emptyLeaf">'+['至少两次选左侧，未集齐线索','至少两次选右侧，未集齐线索','集齐四区线索'][j]+' · 未记录</div>'
    })
    return '<details class="archiveLeaf"><summary>'+t.name+'　·　'+t.speaker+' <small>'+count((bits>>(i*3))&7)+' / 3</small></summary>'+
      '<p>'+t.open[0]+'</p>'+leaves.join('')+'</details>'
  })
  return '<div class="archiveLead">众生来信　·　通关解锁结局，在原房间再来一局可切换故事 <b>'+n+' / 9</b></div>'+chapters.join('')
}
