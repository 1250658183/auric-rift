import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Run} from '../server/run.js'
import {ground} from '../shared/terrain.js'
import {maps} from '../shared/maps.js'
import {inFormation} from '../shared/factions.js'
import {FormationWarnings,formation} from '../src/formation-warnings.js'
import {breakTarget,relayCue,relayWarning} from '../src/formation-cues.js'

const open={w:80,d:80,blocks:[]}
const blocked={...open,blocks:[{x:0,z:-5,w:2,d:1,h:3}]}
const rider={id:1,hp:110,x:0,y:0,z:0,gun:0,ammo:[25],yaw:0,pitch:0}
const guard={id:3,hp:170,max:200,kind:'guard',link:true,x:0,y:0,z:-10,phase:'move',yaw:Math.PI}
const mark={id:4,type:'relay',owner:3,to:1,aspect:0,life:.68,span:1.32,shape:'lane',
  x:0,y:0,z:-6,r:1.82,end:{x:0,y:0,z:2},from:{x:0,y:1.35,z:-10}}
const ring={...mark,shape:'ring',aspect:1,z:0,inner:2.25,r:5.7}
const disc={...mark,shape:'disc',aspect:2,z:0,r:3.55}
const cue=(hazards,p=rider,map=open,extra={})=>relayCue({phase:'play',hazards,...extra},p,map)

test('a locked mark warns anyone inside, keeps the hole safe and offers assistance outside',()=>{
  const peer={...mark,to:2,life:.39}
  assert.equal(cue([mark,peer]).h,peer)
  assert.equal(cue([peer],{...rider,x:2}).danger,false)
  assert.equal(cue([peer]).danger,true)
  assert.equal(cue([ring]).danger,false)
  assert.equal(cue([ring],{...rider,x:ring.inner}).danger,true)
  assert.equal(cue([mark],{...rider,hide:2}).danger,true)
  assert.equal(cue([mark],{...rider,inv:1}).danger,false)
  assert.equal(cue([disc],{...rider,y:1}).danger,false)
  assert.equal(cue([mark],{...rider,y:1}).danger,true)
  assert.equal(cue([mark],rider,blocked).danger,false)
  assert.equal(cue([mark],{...rider,hp:0}),undefined)
  assert.equal(cue([mark],rider,open,{paused:true}),undefined)
  assert.equal(cue([{...mark,cancelled:true},{...disc,life:0}]),undefined)
})

test('movement prompts reflect shape, time left and airborne status',()=>{
  assert.match(relayWarning(mark,rider,80),/横闪.*0.6 s/)
  assert.match(relayWarning({...mark,aspect:3},rider),/变向/)
  assert.match(relayWarning(ring,rider),/内圈.*退远/)
  assert.doesNotMatch(relayWarning(disc,rider),/跳/)
  const soon={...disc,life:.43}
  assert.match(relayWarning(soon,rider),/起跳/)
  assert.doesNotMatch(relayWarning(soon,{...rider,air:true}),/跳/)
})

test('weak shot hint respects time, ammunition, cover and other bodies intercepting the shot',()=>{
  const choose=(mobs=[guard],p=rider,map=open,hazards=[mark])=>breakTarget(mark,{mobs,hazards},p,map,()=>[90,80],90,80)
  assert.ok(choose().interrupt)
  assert.equal(choose([guard],{...rider,refire:.8}),undefined)
  assert.equal(choose([guard],{...rider,ammo:[0]}),undefined)
  assert.equal(choose([guard],rider,blocked),undefined)
  assert.equal(choose([guard,{...guard,id:5,link:false,z:-4}]),undefined)
  const lens={type:'prism',x:0,y:1.8,z:-4,facets:3}
  assert.equal(choose([guard],rider,open,[mark,lens]),undefined)
})

test('all four relay shapes reuse one terrain mesh, leave no strike residue on cancellation',()=>{
  const scene=new T.Scene(),view=new FormationWarnings(scene),cam=new T.PerspectiveCamera()
  cam.position.set(0,3,7)
  for(const h of [mark,ring,disc,{...mark,aspect:3}]){
    const s={zone:h.aspect,phase:'play',hazards:[h],mobs:[guard]}
    assert.ok(formation(h))
    view.update(s,cam,.016,1)
    assert.equal(view.floors.length,1)
    const mesh=view.floors[0],v=mesh.material.uniforms
    assert.equal(v.mode.value,h.aspect)
    assert.equal(v.relay.value,1)
    assert.equal(v.charge.value,1-h.life/h.span)
    const {position,localCoord}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const x=h.x+position.getX(i),z=h.z+position.getZ(i)
      assert.ok(Math.abs(position.getY(i)+h.y-.069-ground(maps[s.zone],x,z))<1e-5)
      const a=localCoord.getX(i),b=localCoord.getY(i)
      const d=Math.hypot(a,b-Math.max(0,Math.min(v.axis.value,b)))
      if(Math.abs(d-1)<1e-5||Math.abs(d-v.hole.value)<1e-5)continue
      assert.equal(d<1&&d>v.hole.value,inFormation(h,{x,z}))
    }
    assert.ok(view.batch.mesh.visible)
    view.update({...s,hazards:[]},cam,.016,1.1)
    assert.ok(scene.children.every(m=>!m.visible))
    assert.deepEqual(view.pending,[])
  }
  view.dispose()
})

test('touch HUD prioritizes immediate boss hazards, then relay, then stationary reply, and clears while moving',async t=>{
  const nodes=new Map()
  const stub=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){}},setAttribute(){},firstElementChild:{},append(){},querySelector:stub})
  const field=key=>{if(!nodes.has(key))nodes.set(key,stub());return nodes.get(key)}
  const oldDoc=globalThis.document,oldMedia=globalThis.matchMedia
  t.after(()=>{globalThis.document=oldDoc;globalThis.matchMedia=oldMedia})
  globalThis.matchMedia=()=>({matches:true})
  globalThis.document={createElement:stub,querySelector:field,getElementById:field}
  const {hud}=await import('../src/hud.js')
  const r=new Run('CUES',true,67)
  r.join('云舟',0);r.start()
  const s=r.snapshot(),p=s.players[0],pos={x:0,y:0,z:120}
  Object.assign(p,pos,{inv:0})
  const h={...mark,z:114,end:pos,from:{x:0,y:1.3,z:110}}
  const storm={...pos,type:'storm',reply:3,r:3.15,life:.8,span:1.35}
  const boss={...guard,id:7,kind:'titan',aspect:0,ward:1,z:105}
  Object.assign(s,{site:4,mobs:[boss,{...guard,z:110}],hazards:[storm,h]})
  const g={state:s,view:{loot:{},ui:{}},opts:{},ping:80}
  const warning=()=>{hud(g,p);return g.view.ui.warning}
  assert.match(warning(),/横闪/)
  assert.match(field('relayClock').textContent,/协攻/)
  s.hazards.push({...storm,reply:2})
  assert.match(warning(),/余震/)
  s.hazards=[storm]
  assert.match(warning(),/换位/)
  assert.match(field('relayClock').textContent,/灵链 × 1/)
  p.x+=5
  assert.equal(warning(),'')
})
