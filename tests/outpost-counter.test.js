import test from 'node:test'
import assert from 'node:assert/strict'
import {maps} from '../shared/maps.js'
import {angle,EYE,dist,IDLE,diff} from '../shared/rules.js'
import {Run} from '../server/run.js'
import {weak} from '../shared/target.js'
import {exposed} from '../shared/lance.js'
function aim(p,e){
 const head=weak(e)
 return {...IDLE,n:1,yaw:angle(p,head),pitch:Math.atan2(head.y-p.y-EYE,dist(p,head)),fire:true}
}
function trial(m,seed,hero,hard,response,after=17){
 const room=new Run('SENTRY',true,seed),p=room.join('QA',hero)
 room.start(hard);room.act=m.index;room.begin();room.enemies=[];room.queue=[];room.depart();room.patrol=true;room.visited=1
 room.step(new Map())
 const t=m.trails[0],e=room.enemies.find(q=>q.post===t.site)
 Object.assign(p,{x:t.x,y:t.y,z:t.z,inv:0,gun:2,rank:room.act*2})
 room.events=[]
 room.step(new Map([[p.id,aim(p,e)]]))
 const ray=room.enemies.find(e=>e.kind==='ray')
 assert.ok(ray)
 const heading=Math.abs(diff(p.yaw,angle(p,ray)))
 let locked=-1,initial=false,fired=false,blocked=false,hit=false,head=false,n=0
 for(;n<190;n++){
   if(ray.beam?.locked&&locked<0){locked=n;initial=exposed(p,ray.beam)}
   let c=IDLE
   if(locked>=0&&n-locked>=after){
    if(response==='shoot')c=aim(p,ray)
    else c={...IDLE,r:response}
   }
   room.step(new Map([[p.id,c]]))
   const shot=room.events.find(f=>f.type==='lance'&&f.mob===ray.id)
   if(shot){fired=true;hit=exposed(p,shot);break}
   if(!ray.hp||ray.phase==='stun'){blocked=true;head=room.events.some(f=>f.type==='hit'&&f.mob===ray.id&&f.crit);break}
 }
 return {heading,n,locked,initial,fired,hit,blocked,head,
   hurt:room.events.some(v=>v.type==='hurt'&&v.id===p.id)}
}
for(const m of maps)for(const response of [0,1,-1,'shoot']){
 const move=response==='shoot'?'critical rail shot':response<0?'step left':response>0?'step right':'hold position'
 test(m.trails[0].name+' against a returning marksman, '+move,()=>{
   for(const hard of [false,true])for(let i=0;i<6;i++){
     const t=trial(m,31+i*9,i%3,hard,response)
     assert.ok(t.heading<Math.PI/12)
     // 72 warning ticks precede the wind-up on every difficulty.
     // Normal/hard still offer 33/32 ticks after the beam locks.
     assert.equal(t.locked,hard?116:120)
     assert.ok(t.initial)
     if(response==='shoot'){
       assert.ok(t.head&&t.blocked&&!t.fired)
     }else{
       assert.ok(t.fired&&!t.blocked)
       assert.equal(t.hit,!response)
       assert.equal(t.hurt,!response)
       assert.equal(t.n-t.locked,hard?32:33)
     }
   }
 })
}
