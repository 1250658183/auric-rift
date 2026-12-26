import {Run} from '../server/run.js'
import {pilot,preferred} from './pilot.js'
import assert from 'node:assert/strict'
export function simulate(n,seed,hard=false,perfect=false){
  const r=new Run('SIM',n===1,seed)
  for(let i=0;i<n;i++)r.join('P'+i,i%3)
  r.start(hard)
  const pace=[],stats={damage:0,downs:0,start:0,revs:0}
  let t=0
  while(!['won','lost'].includes(r.phase)&&t++<60*900){
    const state=r.snapshot(),cmd=new Map()
    if(r.phase==='forge')for(const p of r.players)r.choose(p,preferred(p),seed%2+1)
    if(r.phase==='play')for(const p of r.players)if(p.hp){
      cmd.set(p.id,pilot(state,p,t,perfect))
    }
    r.step(cmd)
    if(!(t%3))r.remember()
    for(const e of r.events){
      if(e.type==='wave')pace.push([r.zone,r.group,+r.time.toFixed(1)])
      if(e.type==='down')stats.downs++
      if(e.type==='revive')stats.revs++
      if(e.type==='hurt')stats.damage+=e.amount
    }
    r.events=[]
    for(const p of r.players)assert.ok(Number.isFinite(p.x+p.z+p.y+p.hp+p.sh+p.damage))
    for(const e of r.enemies)assert.ok(Number.isFinite(e.x+e.y+e.z+e.hp))
  }
  const result={n,seed,hard,perfect,phase:r.phase,zone:r.zone,time:+r.time.toFixed(1),stats,kills:r.players.map(p=>p.kills),pace}
  if(process.env.VERBOSE)console.log(result)
  return result
}
if(process.argv[1]?.endsWith('/play.js'))for(let i=0;i<(+process.env.RUNS||1);i++)for(const n of [1,2,3,4])console.log(JSON.stringify(simulate(n,9123+i,!!process.env.HARD,!!process.env.PERFECT)))
