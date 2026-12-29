import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {expeditionState,stepExpedition,useExpedition} from '../server/expedition.js'
import {expeditionTuning as rules} from '../shared/expedition.js'
import {starObjective} from '../src/star-objective.js'

function setup(){
  const r=new Run('STAR',false,4101)
  r.join('行者甲',0);r.join('行者乙',1);r.start();r.act=3;r.begin()
  const [p,q]=r.players
  const marker=()=>expeditionState(r)[0]
  function stand(player=p){
    const {x,y,z}=marker()
    Object.assign(player,{x,y,z,air:false,flight:0,yaw:0,inv:0})
  }
  const cue=(player=p,opts)=>starObjective(r.snapshot(),player,opts)
  stand()
  return {r,p,q,cue,stand,marker}
}

test('star latch explains the locked step, eligible range, expiry and second chance without local progress',()=>{
  const {r,p,q,cue,marker}=setup()
  assert.equal(cue().button,undefined)
  assert.match(cue().task,/长明之巅/)
  r.site=rules.cacheSite;r.travel=[];r.queue=[{}]
  assert.equal(cue().button,'接通')
  assert.match(cue().task,/亲手击杀/)
  assert.equal(useExpedition(r,p),true)
  assert.equal(cue().step,2)
  assert.equal(cue().timer,'16.0秒')
  assert.match(cue(q).task,/行者甲/)
  assert.equal(cue(q).button,undefined)
  p.x+=rules.cacheRange
  assert.match(cue().task,/回到引信/)
  p.x-=rules.cacheRange;p.y+=rules.cacheRise+.1
  assert.match(cue().task,/回到引信/)
  p.y-=1
  assert.match(cue().task,/28米内亲手杀敌/)
  r.time=marker().until-2.5
  assert.equal(cue().urgent,true)
  assert.equal(cue().timer,'2.5秒')
  r.time=marker().until;stepExpedition(r)
  assert.equal(cue(),undefined)
  r.time+=rules.cacheRetry;stepExpedition(r)
  assert.equal(cue().step,1)
})

test('clearing the summit changes the objective without resetting the timer; only the runner can finish',()=>{
  const {r,p,q,cue,marker,stand}=setup()
  r.site=3;r.travel=[];r.queue=[{}]
  assert.ok(useExpedition(r,p))
  r.time+=3;r.queue=[];r.enemies=[]
  stepExpedition(r)
  assert.equal(marker().id,'star-echo')
  assert.equal(cue().step,2)
  assert.match(cue().task,/→ 14米/)
  p.yaw=Math.PI/2
  assert.match(cue().task,/↑ 14米/)
  assert.equal(cue().timer,'13.0秒')
  stand(q)
  assert.equal(cue(q).button,undefined)
  assert.equal(useExpedition(r,q),false)
  stand()
  assert.match(cue(p,{touch:true}).prompt,/点按接回/)
  assert.equal(useExpedition(r,p),true)
  assert.equal(cue().step,3)
  assert.equal(cue().timer,'13.0秒')
  stand();r.time++
  assert.match(cue().prompt,/E 开启星砂封匣/)
  assert.ok(useExpedition(r,p))
  assert.equal(cue(),undefined)
  assert.equal(cue(q),undefined)
})

test('relay and interaction prompts respect the press priority and floor constraints',()=>{
  const {r,p,cue}=setup()
  r.site=3;r.travel=[];r.queue=[];r.enemies=[]
  assert.match(cue().task,/接回星火/)
  assert.match(cue(p,{ally:{}}).task,/救援/)
  assert.match(cue(p,{loot:{ready:true}}).task,/移开拾取准星/)
  assert.equal(cue(p,{loot:{ready:false}}).button,'接通')
  p.air=true;assert.match(cue().task,/落地/)
  p.air=false;p.y+=rules.rise+.1
  assert.match(cue().task,/同一层/)
  p.hp=0;assert.equal(cue(),undefined)
})

test('touch button uses the existing interaction edge, reverts for rescue and stays hidden for other players',async t=>{
  const nodes=new Map()
  const node=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){},contains(){return false}},
    setAttribute(k,v){this[k]=v},firstElementChild:{},append(){},querySelector:node})
  function field(key){
    if(!nodes.has(key))nodes.set(key,node())
    return nodes.get(key)
  }
  const oldDoc=globalThis.document,oldMedia=globalThis.matchMedia
  t.after(()=>{globalThis.document=oldDoc;globalThis.matchMedia=oldMedia})
  globalThis.matchMedia=()=>({matches:true})
  globalThis.document={createElement:node,querySelector:field,getElementById:field}
  const {hud}=await import('../src/hud.js')
  const {Controls}=await import('../src/controls.js')
  const {r,p,q,stand}=setup()
  r.site=3;r.travel=[];r.queue=[];r.enemies=[]
  const g={view:{loot:{},ui:{}},opts:{},ping:40}
  function update(player){
    g.state=r.snapshot()
    hud(g,player)
  }
  const btn=field('[data-key=use]')
  btn.dataset.ico='heal'
  update(p)
  assert.equal(btn.hidden,false)
  assert.equal(btn.textContent,'接通')
  assert.match(btn['aria-label'],/星砂引信/)
  stand(q);q.hp=0;update(p)
  assert.equal(btn.dataset.star,undefined)
  assert.match(btn.innerHTML,/svg/)
  assert.match(field('hint').textContent,/救起/)
  q.hp=100;update(p)
  const control={held:{use:true},tap:{use:true},game:{gun:p.gun},yaw:p.yaw,pitch:p.pitch,x:0,y:0}
  const press=Controls.prototype.command.call(control,1)
  assert.equal(press.interact,true)
  assert.equal(Controls.prototype.command.call(control,2).interact,undefined)
  r.control(p,press)
  stand(q);update(q)
  assert.equal(btn.hidden,true)
  assert.match(field('starTask').textContent,/行者甲/)
  assert.match(field('starLabel').textContent,/2\/3 星火残影/)
  assert.ok(field('starClock').textContent)
  stand();update(p)
  assert.equal(btn.textContent,'接回')
})

test('the full chart separates the objective from the summit pin, and the minimap keeps its true kill radius',async t=>{
  const {Overlay}=await import('../src/overlay.js')
  const {p,r,marker,cue}=setup()
  r.site=3;r.travel=[];r.queue=[{}]
  assert.ok(useExpedition(r,p))
  const labels=[],arcs=[],positions=[]
  let depth=0
  const ctx=new Proxy({
    save(){depth++},restore(){depth--},
    measureText(s){return {width:s.length*10}},
    createLinearGradient(){return {addColorStop(){}}},
    fillText(...args){labels.push(args)},
    arc(...args){arcs.push(args)},translate(...args){positions.push(args)}
  },{get:(o,k)=>o[k]??(()=>{})})
  const previous=globalThis.Path2D
  t.after(()=>{globalThis.Path2D=previous})
  globalThis.Path2D=class{moveTo(){}lineTo(){}}
  const ui=new Overlay({getContext:()=>ctx})
  ui.w=844;ui.h=390;ui.charts=new Map([[r.map,{}]])
  const run=full=>ui.radar(r.snapshot(),p,true,full,null,null,cue())
  run(true)
  const mark=labels.find(([s])=>s.includes('星砂引信'))
  const site=labels.find(([s])=>s.includes('长明之巅'))
  assert.ok(mark[1]>0&&site[1]<0)
  assert.ok(labels.some(([s])=>s.includes('圈内亲手击杀')))
  assert.ok(labels.some(([s])=>s.includes('16.0秒')))
  assert.equal(depth,0)
  arcs.length=0
  p.x+=44
  run(false)
  const k=40/32
  assert.ok(arcs.some(([x,z,a])=>x===marker().x*k&&z===marker().z*k&&a===rules.cacheRange*k))
  assert.ok(positions.some(([x,z])=>Math.abs(x-(p.x*k-33))<1e-6&&Math.abs(z-p.z*k)<1e-6))
  assert.equal(depth,0)
})

test('a fast transition replaces stale dialogue and retry instructions expire when the latch reopens',async t=>{
  const {dispatch}=await import('../src/chronicle.js')
  const original=globalThis.document,nodes={}
  t.after(()=>{globalThis.document=original})
  globalThis.document={getElementById:key=>nodes[key]??={}}
  const g={opts:{archive:[],endings:[],letters:0},save(){}}
  const {r,p}=setup()
  const s={...r.snapshot(),story:null,journal:[]}
  const send=(time,intent,data={})=>{
    const e={type:'expedition',id:'s'+time,zone:3,intent,by:p.id,...data}
    dispatch(g,{...s,time,events:intent?[e]:[]},s,p)
  }
  send(10,'armed',{until:26})
  assert.match(nodes.dispatchLine.textContent,/击败|打倒/)
  send(10.1,'relay',{until:26})
  assert.match(nodes.dispatchLine.textContent,/残影/)
  send(10.9,'primed',{until:26})
  assert.match(nodes.dispatchLine.textContent,/封匣/)
  send(11,'failed',{reason:'down',retryAt:13})
  assert.match(nodes.dispatchLine.textContent,/倒下/)
  send(13)
  assert.equal(nodes.dispatch.hidden,true)
})
