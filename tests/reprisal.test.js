import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {stepThreats,reply} from '../server/fields.js'
import {harm} from '../server/arsenal.js'
import {dist,DT,heroes,motor,free} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'

function trial(m,hero,hard=false,n=1){
  const r=new Run('NEST',n===1,11)
  for(let j=0;j<n;j++)r.join('Test'+j,hero)
  r.start(hard);r.act=m.index;r.begin()
  const [road]=r.map.pass.routes
  for(const p of r.players)Object.assign(p,{x:road.x,z:road.z,y:road.y,inv:0})
  r.enemies=[];r.queue=[];r.group=4;r.site=3;r.visited=15
  r.depart()
  const e=r.enemies[0],[p]=r.players
  harm(r,p,e,20,true)
  assert.equal(e.phase,'stun')
  r.time=1.33
  harm(r,p,e,20,true)
  assert.equal(r.danger.length,0)
  r.time=1.57;e.phase='move'
  return {r,e,p}
}
const life=p=>p.hp+p.sh
for(const m of maps)for(const hard of [false,true]){
  test(m.name+' sustained fire draws a fixed double impact and allows walking out on '+(hard?'hard':'normal'),()=>{
    for(let hero=0;hero<heroes.length;hero++)for(const move of [false,true]){
      const {r,p,e}=trial(m,hero,hard)
      harm(r,p,e,20,true)
      assert.equal(r.danger.length,1)
      const h=r.danger[0],before=life(p)
      assert.equal(h.reply,1)
      assert.equal(h.span,hard?1.25:1.43)
      const at={x:h.x,z:h.z}
      const yaw=m.index===3?-1.57:1.57
      for(let tick=0;tick<144;tick++){
        const rtime=tick*DT
        motor(p,{yaw,ads:true,r:0,f:move&&rtime>=.35&&rtime<1.37?1:0},m)
        stepThreats(r)
        assert.equal(dist(h,at),0)
        if((tick+1)*DT<h.span-.02&&h.reply===1)assert.equal(life(p),before)
      }
      assert.equal(r.danger.length,0)
      assert.equal(r.events.filter(e=>e.type==='meteor').length,2)
      const damage=hard?Math.round(65*1.28)+Math.round(54*1.28):119
      assert.equal(life(p),move?before:Math.max(0,before-damage))
    }
  })
}
test('relocation, stealth and closing the gap deny a ranged reprisal',()=>{
  const m=maps[0],{r,p,e}=trial(m,0)
  const move=(x,z)=>Object.assign(p,{x,z,y:ground(m,x,z)})
  move(p.x+4.2,p.z)
  assert.ok(free(p.x,p.z,.5,m))
  reply(r,e,p)
  r.time+=.65;reply(r,e,p)
  r.time+=.37;p.hide=.2;reply(r,e,p)
  r.time+=.42;p.hide=0;reply(r,e,p)
  assert.equal(r.danger.length,0)
  move(e.x,e.z+28)
  r.time+=.91;reply(r,e,p)
  r.time+=.96;reply(r,e,p)
  assert.equal(r.danger.length,0)
})
test('a stack of snipers on the same ledge shares a warning',()=>{
  const {r,e}=trial(maps[0],2,false,4)
  for(const q of r.players)reply(r,e,q)
  r.time+=.92
  for(const q of r.players)reply(r,e,q)
  assert.equal(r.danger.length,1)
  assert.equal(r.events.filter(ev=>ev.type==='reprisal').length,1)
})
