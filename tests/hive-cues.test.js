import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {EYE,angle} from '../shared/rules.js'
import {guns} from '../shared/weapons.js'
import {drillPoint,hiveReady} from '../shared/hive.js'
import {forkedHive,hiveCue} from '../src/hive-cues.js'
import {Overlay} from '../src/overlay.js'

const open={w:80,d:80,blocks:[]}
const seat=hive=>({id:1,gun:0,loadout:[12,0,1],ammo:[8,10,7],x:0,y:0,z:0,hp:100,yaw:0,pitch:0,hive,
  refire:0,reload:0,swap:0,vx:0,vz:0})
const mob=(id,x=0,more={})=>({id,x,y:0,z:-10,kind:'guard',yaw:Math.PI,hp:140,max:140,phase:'move',progress:.1,...more})
const pin=(id,x=0,n=1,more={})=>({mode:'sting',by:1,gun:12,x,y:1,z:-10,r:n,mob:id,life:1,...more})
const state=(traces,mobs=[mob(7),mob(8,2)])=>({mobs,traces})
const aimAt=(p,a)=>({...p,yaw:angle(p,a),pitch:Math.atan2(a.y-p.y-EYE,Math.hypot(a.x-p.x,a.z-p.z))})

test('ordinary Hive and other guns stay on their original sights',()=>{
  for(const v of [undefined,null,'swarm','unknown'])assert.equal(forkedHive(guns[12],seat(v)),false)
  for(const route of ['wire','drill'])for(const g of guns)assert.equal(forkedHive(g,seat(route)),g.id===12)
})

test('distributed and concentrated needles follow public selection, fallback cone and ammo gating',()=>{
  const paired=state([pin(7,0,2),pin(8,2),pin(9,1,5,{by:2}),pin(10,0,4,{life:0})])
  const stacked=state([pin(7,0,4)])
  for(const [route,s,mode,amount] of [
    ['wire',paired,'wire',3],['wire',stacked,'swarm',4],
    ['drill',paired,'swarm',3],['drill',stacked,'drill',4]
  ]){
    const p=seat(route),before=structuredClone(s)
    const cue=hiveCue(p,s,open)
    assert.equal(cue.mode,mode)
    assert.equal(cue.pins,amount)
    assert.equal(cue.ready,true)
    assert.equal(cue.action,{wire:'穿线',drill:'钻芯',swarm:'归巢'}[mode])
    assert.equal(cue.caption,'V · '+cue.action+'  '+amount+' 针')
    assert.equal(hiveCue(p,s,open,true).caption,'副射 · '+cue.action+'  '+amount+' 针')
    assert.equal(hiveCue({...p,ammo:[1]},s,open).caption,'副射弹药不足')
    assert.equal(hiveCue({...p,swap:.1},s,open).ready,false)
    assert.equal(hiveCue({...p,refire:.1},s,open).ready,false)
    assert.deepEqual(s,before)
  }
  const p=seat('drill')
  assert.equal(hiveCue(p,paired,open).lit,2)
  assert.equal(hiveCue({...p,yaw:Math.PI},paired,open).ready,false)
  assert.equal(hiveCue(p,state([]),open).caption,'单敌三针')
  assert.equal(hiveCue(seat('wire'),state([]),open).caption,'两敌各一针')
})

test('blocked paths and active wires cannot suggest a fresh cast or count the field radius as a needle',()=>{
  const p=seat('wire'),a=pin(7,-2),b=pin(8,2),s=state([a,b])
  const blocked={...open,blocks:[{x:0,z:-10,w:.4,d:1,h:3}]}
  assert.equal(hiveReady(p,s.traces,open).mode,'wire')
  const cue=hiveCue(p,s,blocked)
  assert.equal(cue.mode,'swarm')
  assert.equal(cue.hosts,2)
  assert.match(cue.status,/换位/)
  const field={...a,mode:'wire',r:.9,life:.5,to:b,other:8}
  const pending=hiveCue(p,state([...s.traces,field]),open)
  assert.equal(pending.mode,'swarm')
  assert.equal(pending.pins,2)
  assert.equal(pending.status,'引敌过线 1.2 s')
  for(const more of [{by:2},{life:0}])assert.equal(hiveCue(p,state([a,b,{...field,...more}]),open).mode,'wire')
})

test('only an aimed primary ray hitting the visible marked host gets a detonation cue',()=>{
  const a=pin(7),p=seat('drill')
  const f={...a,...drillPoint(p,a),mode:'drill',r:.21,pins:4,life:.5}
  const s=state([f]),aim=aimAt(p,f),cue=hiveCue(aim,s,open)
  assert.equal(cue.caption,'主射引爆')
  assert.equal(cue.status,'射击针簇 0.9 s')
  assert.equal(cue.pins,0)
  assert.equal(hiveCue(aim,s,open,true).caption,'点射引爆')
  assert.equal(hiveCue({...aim,refire:.2},s,open).caption,'保持瞄准')
  assert.equal(hiveCue(aimAt(p,a),s,open).aligned,false)
  assert.equal(hiveCue(aim,state([f],[mob(7),mob(9,0,{z:-5})]),open).aligned,false)
  assert.equal(hiveCue(aim,state([f],[mob(7,0,{cloaked:true})]),open).cluster,undefined)
  assert.equal(hiveCue(aim,s,{...open,blocks:[{x:0,z:-4,w:2,d:1,h:4}]}).cluster,undefined)
  assert.equal(hiveCue(aim,state([{...f,by:2}]),open).cluster,undefined)
  assert.equal(hiveCue(aim,state([{...f,life:0}]),open).cluster,undefined)
})

test('combat overlay preserves camera stack on both viewports and yields captions to threat and reload',()=>{
  let depth=0
  const labels=[]
  const c=new Proxy({save(){depth++},restore(){depth--},fillText(s){labels.push(s)},measureText(){return {width:40}}},{
    get:(o,k)=>o[k]??((...args)=>{
      for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),k)
    })
  })
  for(const [w,h] of [[667,375],[1280,720]]){
    const ui=new Overlay({getContext:()=>c}),cam=new T.PerspectiveCamera(72,w/h,.05,200)
    ui.w=w;ui.h=h;ui.radar=()=>{}
    cam.position.set(0,EYE,120);cam.updateMatrixWorld()
    for(const [route,action] of [['wire','穿线'],['drill','钻芯'],[undefined,'归巢']]){
      const p={...seat(route),z:120}
      const s={phase:'play',time:1,zone:0,total:6,fallen:0,players:[p],mobs:[mob(7),mob(8,2)].map(e=>({...e,z:110})),
        traces:[pin(7,0,3),pin(8,2)].map(f=>({...f,z:110})),hazards:[],shots:[],drops:[],expedition:{markers:[]}}
      for(const [warning,reload] of [['',0],['冲刺',0],['',.6]]){
        ui.warning=warning;labels.length=0
        ui.draw(s,{...p,reload,reloadSpan:1.5},cam,1,1/60,1,{})
        assert.equal(labels.filter(v=>v.includes(action)).length,warning||reload?0:1)
        assert.equal(depth,0)
      }
    }
  }
})

test('touch alt button reads the exact HUD action, then restores its original icon on switching away',async t=>{
  const nodes=new Map()
  const node=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){},contains(){return false}},
    setAttribute(key,value){this[key]=value},firstElementChild:{},append(){},querySelector:node})
  function field(key){
    if(!nodes.has(key))nodes.set(key,node())
    return nodes.get(key)
  }
  const oldDoc=globalThis.document,oldMedia=globalThis.matchMedia
  t.after(()=>{globalThis.document=oldDoc;globalThis.matchMedia=oldMedia})
  globalThis.matchMedia=()=>({matches:true})
  globalThis.document={createElement:node,querySelector:field,getElementById:field}
  const {Run}=await import('../server/run.js')
  const {hud}=await import('../src/hud.js')
  const r=new Run('TEST',true,67)
  r.join('test',0,[12,0,1]);r.start(0)
  const s=r.snapshot(),p=s.players[0]
  Object.assign(p,seat('wire'),{z:120,inv:0})
  Object.assign(s,{mobs:[mob(7),mob(8,2)].map(e=>({...e,z:110})),phase:'play',zone:0})
  const g={state:s,view:{loot:{},ui:{}},opts:{},ping:80}
  const button=field('[data-key=alt]'),gun=field('gun')
  button.dataset.ico='focus'
  for(const [route,pins,mode,label] of [
    ['wire',[pin(7)],'swarm','归巢'],['wire',[pin(7),pin(8,2)],'wire','穿线'],['drill',[pin(7,0,4)],'drill','钻芯']
  ]){
    p.hive=route;s.traces=pins.map(f=>({...f,z:110}))
    hud(g,p)
    assert.ok(gun.innerHTML.includes('data-mode="'+mode+'"'))
    assert.ok(gun.innerHTML.includes('副射　'+label))
    assert.ok(!gun.innerHTML.includes('<kbd>'))
    assert.equal(button['aria-label'],'副射 · '+label)
    assert.ok(button.innerHTML.includes(label))
  }
  p.gun=1;hud(g,p)
  assert.equal(button['aria-label'],'副射')
  assert.ok(button.innerHTML.includes('<svg'))
  assert.equal(button.dataset.hiveAction,undefined)
  p.gun=0;delete p.hive;hud(g,p)
  assert.ok(!gun.innerHTML.includes('data-mode'))
  assert.ok(gun.innerHTML.includes('寄针 4'))
})
