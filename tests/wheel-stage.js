import {Run} from '../server/run.js'
import {ground} from '../shared/maps.js'
import {angle,DT,IDLE,motor} from '../shared/rules.js'
export function furnace(n=1,hard=false,stage=2,hero=0,d=16){
 const r=new Run('SPIN',n===1,654)
 for(let i=0;i<n;i++)r.join('P'+i,hero)
 r.start(hard);r.act=2;r.begin();r.group=4;r.wave(4);r.bossStage=stage
 r.queue=[];r.events=[]
 const b=r.enemies[0]
 Object.assign(b,{phase:'move',progress:0,cool:-1,hp:Math.floor(b.max*(stage===3?.29:.64))})
 for(const p of r.players){
   const a=p.slot*Math.PI/4
   p.x=b.x+d*Math.sin(a);p.z=b.z+d*Math.cos(a)
   Object.assign(p,{y:ground(r.map,p.x,p.z),inv:0,yaw:angle(p,b)})
 }
 b.yaw=angle(b,r.players[0])
 return {r,b,p:r.players[0]}
}
import {ringCue} from '../src/dodge.js'
export function motionTrial({n=1,hard=false,stage=2,hero=1,delay=1,react=15,offset=0,d=16,stride=IDLE}){
 const {r,p,b}=furnace(n,hard,stage,hero,d)
 const action=[],hits=[],cue=[],timing=[]
 const fire=new Map()
 for(let i=0;i<420;i++){
   const h=r.danger.find(h=>h.type==='wheel')
   if(i>=20&&!h)break
   const cmd=new Map()
   for(const a of r.players){
     let input=i<72||!a.hp?IDLE:stride
     if(!fire.has(a.id)&&i%3===offset&&h){
       const q={...a}
       for(let j=0;j<delay;j++)motor(q,input,r.map)
       const call=ringCue(r.snapshot(),q,delay*DT*1000,input)
       if(call&&call.stage!=='soon'){
         cue.push([a.id,i,call.stage,+call.t.toFixed(2)])
         fire.set(a.id,{start:i+delay+react,kind:call.stage})
       }
     }
     const plan=fire.get(a.id)
     if(plan&&i===plan.start){
       input={...input,[plan.kind]:true}
       action.push([a.id,i,plan.kind])
     }
     if(plan&&i>=plan.start+18)fire.delete(a.id)
     cmd.set(a.id,input)
   }
   const mask=h?.grace.slice()
   r.step(cmd)
   if(h)for(const q of r.players)if(h.grace[q.slot]>mask[q.slot])timing.push([q.id,i,+(q.y-ground(r.map,q.x,q.z)).toFixed(2)])
   for(const e of r.events)if(e.type==='hurt')hits.push([e.id,i])
   r.events=[]
 }
 return {hits,cue,action,timing}
}
