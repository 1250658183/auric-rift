import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {firstShotRange} from '../shared/pass.js'
import {warning} from '../src/formation-cues.js'
import {starObjective} from '../src/star-objective.js'

test('the fuse runner gets the correct height cue and teammates know whose kill or interaction counts',()=>{
  const p={id:1,name:'甲',hp:100,x:5,y:15,z:8},q={...p,id:2,name:'乙'}
  const marker={id:'star-latch',state:'armed',by:p.id,until:20,x:5,y:0,z:8}
  const state={phase:'play',zone:3,time:10,players:[p,q],expedition:{markers:[marker]}}
  assert.match(starObjective(state,p).task,/高度/)
  assert.match(starObjective(state,q).task,/让甲击杀圈内敌人/)
  Object.assign(marker,{id:'star-cache',state:'ready'})
  assert.match(starObjective(state,q).task,/仅甲可开匣/)
})

test('a ring offers its safe centre, while a disc instructs players to leave',()=>{
  const h={partner:3,role:'angler',life:1,shape:'ring'}
  assert.match(warning(h,1,20),/进内圈或退远/)
  assert.match(warning({...h,shape:'disc'},1,20),/跑出红圈/)
})

test('phone HUD gives a reload action, actual alt cost and route guidance that reflects spent springs',async t=>{
  const nodes=new Map()
  const node=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){}},
    firstElementChild:{},setAttribute(){},querySelector:node,append(){}})
  const field=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
  const doc=globalThis.document,media=globalThis.matchMedia
  t.after(()=>{globalThis.document=doc;globalThis.matchMedia=media})
  globalThis.document={createElement:node,getElementById:field,querySelector:field}
  globalThis.matchMedia=()=>({matches:true})
  const {hud}=await import('../src/hud.js')
  const r=new Run('HUD',true,32)
  r.join('试炼者',0,[11,0,1]);r.start();r.group=4;r.depart()
  const s=r.snapshot(),p=s.players[0]
  const g={state:s,view:{loot:{},ui:{}},opts:{},ping:50}
  const hint=road=>{
    const {x,y,z}=r.map.pass.routes[road]
    Object.assign(p,{x,y,z,gun:0,ads:false})
    p.ammo[0]=2
    hud(g,p)
    return field('hint').textContent
  }
  assert.ok(hint(0).includes(firstShotRange+' 米外首枪命中'))
  assert.match(field('gun').innerHTML,/换弹 · 完美散热/)
  assert.match(field('gun').innerHTML,/破围环 · 耗 2 发/)
  assert.match(hint(1),/全队补满弹匣/)
  s.drops=s.drops.filter(d=>!d.pass)
  assert.doesNotMatch(hint(1),/风泉|补给/)
})
