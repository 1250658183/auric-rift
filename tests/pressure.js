// How long before a stationary, unmodified scout goes down? Eight seeds
// per boss, with the regular escort queue. No skips after starting the wave.
import {Run} from '../server/run.js'
import {ground,maps} from '../shared/maps.js'
import {guardians} from '../shared/guardians.js'
import {free} from '../shared/rules.js'
import assert from 'node:assert/strict'

const trials=[]
for(const hard of [false,true])for(const {index} of maps){
  const times=[]
  for(let i=0;i<8;i++){
    const r=new Run('PRESSURE',true,42+i)
    const player=r.join('test',0)
    r.start(hard);r.act=index;r.begin();r.group=4;r.visited=15
    const {x,z}=r.map.points[4]
    Object.assign(player,{inv:0,x,z:z+16,y:ground(r.map,x,z+16)})
    assert.ok(free(x,z+16,.37,r.map,player.y))
    r.wave(4)
    while(player.hp&&r.time<60)r.step(new Map())
    assert.equal(player.hp,0,'No hit at '+index+' seed '+i)
    assert.ok(r.events.some(e=>e.type==='down'&&e.id===player.id))
    times.push(r.time)
  }
  trials.push({boss:guardians[index].name,hard,
    min:+Math.min(...times).toFixed(2),mean:+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(2),max:+Math.max(...times).toFixed(2)})
}
console.table(trials)

// Once a teammate has drawn out the guardian, a player may stay all the
// way back on a trail. Verify that no new firing position is a safe pocket.
const outer=[]
for(const m of maps)for(const t of [...m.trails,...m.pass.routes]){
  const samples=[],initial=[]
  const points=t.bell?[t.path[2],t.path[5],t.path[7],[t.x,t.bell.z],[t.side*(m.w-.4),m.d-.4]]:
    [t.path[1],t.path[3],[t.x,t.z],t.path.at(-3),[t.mast.x,t.mast.z+t.mast.d+1]]
  for(const [x,z] of points){
    const run=new Run('BACKLINE',true,442),p=run.join('scout',0)
    run.start();run.act=m.index;run.begin();run.group=4;run.visited=15
    Object.assign(p,{x,z,y:ground(m,x,z),inv:0})
    assert.ok(free(x,z,.37,m,p.y))
    run.wave(4)
    let first
    while(run.time<35&&p.hp){
      run.events=[]
      run.step(new Map())
      if(!first&&run.events.some(e=>e.type==='hurt'&&e.id===p.id))first=run.time
    }
    assert.ok(first>0&&p.hp===0,t.name+' failed at '+x+','+z)
    initial.push(first);samples.push(run.time)
  }
  outer.push({route:t.name,places:points.length,firstHitMax:+Math.max(...initial).toFixed(2),
    downMin:+Math.min(...samples).toFixed(2),downMax:+Math.max(...samples).toFixed(2)})
}
console.table(outer)
