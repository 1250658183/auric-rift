// Opt-in measurements in an isolated Run. No telemetry in the networked game.
// Count each wind and the first committed shot or contact in each attack. Attribute
// damage using the exact source passed to Run.hurt, after invulnerability.
import {DT} from '../shared/rules.js'

const empty=()=>({count:0,starts:0,casts:0,active:0,dead:0,age:0})
export function observeCombat(room){
  const attackers=new WeakMap()
  const acts=[]
  let page
  function encounter(act,boss){
    if(!acts[act])acts[act]={field:{types:{},hits:{},skills:{}},boss:{types:{},hits:{},skills:{}}}
    return acts[act][boss?'boss':'field']
  }
  const hurt=room.hurt
  room.hurt=function(p,amount,source){
    const offset=this.events.length
    hurt.call(this,p,amount,source)
    const damage=this.events[offset]
    if(damage?.type!=='hurt')return
    const k=source.action||source.type||(source.seek?'seek':source.ttl?'shot':'eclipse')
    page.hits[k]=(page.hits[k]||0)+damage.amount
  }
  return {
    acts,
    before(){
      page=encounter(room.act,room.site===4&&!room.travel?.length)
    },
    after(){
      // Travelling into the last trigger spawns the guardian at the end
      // of this same step. Classify that spawn in the new fight.
      page=encounter(room.act,room.site===4&&!room.travel?.length)
      for(const e of room.enemies){
        if(e.post)continue
        let track=attackers.get(e)
        if(!track){
          const key=e.kind
          const record=page.types[key]??=empty()
          record.count++
          track={record,at:room.t,casts:0}
          attackers.set(e,track)
        }
        if(track.done)continue
        const d=track.record
        if(e.phase==='wind'&&track.phase!=='wind')d.starts++
        const cast=e.phase==='strike'&&(e.contact>0||e.action==='wheel')
        if(cast&&!track.contact){
          d.casts++
          if(!track.casts++)d.active++
        }
        track.phase=e.phase
        track.contact=cast
        if(!e.hp){
          track.done=true
          d.dead++
          const age=room.t-track.at
          d.age+=age
        }
      }
      for(const e of room.events)if(e.type==='wind'){
        page.skills[e.action]=(page.skills[e.action]||0)+1
      }
    }
  }
}

export function summarizeCombat(runs){
  for(let act=0;act<4;act++)for(const fight of ['field','boss']){
    const pages=runs.map(r=>r.log?.[act]?.[fight]).filter(p=>p&&Object.keys(p.types).length)
    if(!pages.length)continue
    const types={},hits={},skills={}
    for(const p of pages){
      for(const [kind,row] of Object.entries(p.types)){
        const sums=types[kind]??=empty()
        for(const k of Object.keys(sums))sums[k]+=row[k]
      }
      for(const [key,val] of Object.entries(p.hits))hits[key]=(hits[key]||0)+val
      for(const [key,val] of Object.entries(p.skills))skills[key]=(skills[key]||0)+val
    }
    let report={}
    for(const [kind,p] of Object.entries(types)){
      report[kind]=[p.count,p.starts,p.casts,Math.round(100*p.active/p.count),p.dead?+(p.age*DT/p.dead).toFixed(2):null]
    }
    const avg=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,+(v/pages.length).toFixed(2)]))
    console.log('Combat',JSON.stringify({act,fight,visits:pages.length,types:report,hits:avg(hits),starts:avg(skills)}))
  }
}
