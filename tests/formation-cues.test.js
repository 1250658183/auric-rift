import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {factions,inFormation,exposedToFormation} from '../shared/factions.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {maps} from '../shared/maps.js'
import {ground} from '../shared/terrain.js'
import {EYE} from '../shared/rules.js'
import {breakTarget,formationMap,formationRole,threat,warning} from '../src/formation-cues.js'
import {Overlay} from '../src/overlay.js'

const open={w:80,d:80,blocks:[]}
const blocked={...open,blocks:[{x:0,z:-5,w:2,d:1,h:3}]}
const seat={id:1,hp:120,x:0,y:0,z:0,gun:0,ammo:[10,6,8],swap:0,vx:0,vz:0,yaw:0,pitch:0,online:true}
const hazard=(more={})=>({type:'formation',id:12,role:'banner',owner:3,to:2,life:.68,span:1.3,
  shape:'lane',x:0,y:0,z:-10,r:1,end:{x:0,y:0,z:0},...more})
const mob=(role,more={})=>({id:3,hp:180,max:190,x:0,y:0,z:-10,yaw:Math.PI,phase:'wind',action:role,role,
  kind:enemyRoles[role].family,progress:.5,beat:0,bank:0,cruise:0,...more})

test('lane end caps, hollow ring, disc and collapsed segment use inclusive damage boundaries',()=>{
  const h=hazard()
  for(const [x,z,yes] of [[1,-5,true],[0,-11,true],[0,1,true],[.8,.8,false],[1.001,-10,false]]){
    assert.equal(inFormation(h,{x,z}),yes)
  }
  assert.equal(inFormation(hazard({z:0}),{x:1,z:0}),true)
  assert.equal(inFormation(hazard({shape:'disc',z:0}),seat),true)
  const ring=hazard({shape:'ring',z:0,inner:2,r:5})
  for(const x of [0,1.99,2,3.5,5,5.01])assert.equal(inFormation(ring,{x,z:0}),x>=2&&x<=5)
})

test('impact and HUD agree on jumps, interpolated slopes, both lines of sight, and bridge levels',()=>{
  const low=hazard({role:'jackal'})
  assert.equal(exposedToFormation({...low,y:4},seat,open),true)
  assert.equal(exposedToFormation({...low,end:{x:0,z:0,y:3}},seat,open),false)
  assert.equal(exposedToFormation(low,{...seat,y:1.01},open),false)
  assert.equal(exposedToFormation(hazard(),{...seat,y:1.01},open),true)
  assert.equal(exposedToFormation(hazard(),{...seat,y:3.81},open),false)
  assert.equal(exposedToFormation(hazard(),seat,blocked),false)
  const disc=hazard({shape:'disc',z:0})
  assert.equal(exposedToFormation(disc,seat,blocked),true)
  assert.equal(exposedToFormation({...disc,origin:{x:0,y:0,z:-10}},seat,blocked),false)
  const bridge={...open,bridge:{x:0,w:4,lo:-6,hi:6,y:6}}
  assert.equal(exposedToFormation(disc,{...seat,y:6},bridge),false)
  assert.equal(exposedToFormation({...disc,y:6,role:'kiln'},{...seat,y:6},bridge),true)
})

test('only the earliest live attack at our feet warns, regardless of original target',()=>{
  const h=hazard(),earlier=hazard({life:.3})
  const s={phase:'play',hazards:[hazard({type:'prism'}),h,hazard({life:.2,x:8,end:{x:8,z:0}}),earlier,hazard({life:0})]}
  assert.equal(threat(s,seat,open),earlier)
  assert.equal(threat(s,{...seat,inv:.5},open),h)
  assert.equal(threat(s,{...seat,hp:0},open),undefined)
  assert.equal(threat({...s,paused:true},seat,open),undefined)
  assert.equal(threat(s,seat,blocked),undefined)
  assert.equal(threat(s,{...seat,x:3},open),undefined)
  assert.match(warning(h,0,80),/0\.6 s/)
  assert.match(warning(hazard({shape:'ring',role:'kiln'}),2,0),/余火环/)
  for(const [zone,f] of factions.entries()){
    assert.ok(warning(hazard({partner:4}),zone,0).startsWith(f.combo))
  }
})

test('only an interruptible, clear, in-range source is recommended for aimed weak hits',()=>{
  const a=mob('banner'),b=mob('jackal',{id:4,phase:'move',x:1})
  const state={mobs:[b,a]},h=hazard({partner:b.id})
  const pick=(p=seat,map=open,project=o=>[o.x*10+100,100])=>breakTarget(h,state,p,map,project,100,100)
  assert.equal(pick().id,a.id)
  assert.equal(pick(seat,blocked),undefined)
  assert.equal(pick(seat,open,()=>null),undefined)
  assert.equal(pick({...seat,ammo:[0]}),undefined)
  assert.equal(pick({...seat,reload:1}),undefined)
  assert.equal(pick({...seat,refire:.8}),undefined)
  assert.equal(pick({...seat,loadout:[5]}),undefined)
  assert.equal(pick({...seat,loadout:[15]}).interrupt,false)
  assert.equal(pick({...seat,loadout:[13]}),undefined)
  a.phase='strike'
  assert.equal(pick().id,a.id)
  assert.equal(pick().interrupt,true)
  a.cloaked=true
  assert.equal(pick().id,b.id)
  assert.equal(pick().interrupt,true)
  b.steadfast=true
  assert.equal(pick().interrupt,false)
  b.z=-36
  assert.equal(pick({...seat,loadout:[15]}),undefined)
  b.hp=0
  assert.equal(pick(),undefined)
})

function canvas(){
  const log=[]
  let depth=0
  const ctx=new Proxy({
    save(){depth++},restore(){depth--},
    measureText(s){return {width:s.length*12}}
  },{get:(o,k)=>o[k]??((...args)=>{
    for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),k)
    log.push([k,...args])
  })})
  return {ctx,log,depth:()=>depth}
}

test('radar preserves the safe centre, hides cloaked links and skips spent strikes',()=>{
  const {ctx,log,depth}=canvas()
  const h=hazard({shape:'ring',r:5,inner:2,partner:4})
  const s={mobs:[mob('banner'),mob('jackal',{id:4})],hazards:[h,hazard({life:0})]}
  formationMap(ctx,s,2,h)
  assert.deepEqual(log.filter(a=>a[0]==='arc').map(a=>a[3]),[10,4])
  assert.ok(log.some(a=>a[0]==='fill'&&a[1]==='evenodd'))
  assert.ok(log.some(a=>a[0]==='setLineDash'))
  log.length=0;s.mobs[1].cloaked=true
  formationMap(ctx,s,2,h)
  assert.ok(!log.some(a=>a[0]==='setLineDash'))
  assert.equal(depth(),0)
})

test('all 12 windups draw one safe priority label on mobile and desktop, including the radar',()=>{
  for(const [zone,f] of factions.entries())for(const role of f.roles.slice(1)){
    assert.ok(formationRole(role))
    for(const [w,h] of [[667,375],[1280,720]]){
      const {ctx,log,depth}=canvas(),ui=new Overlay({getContext:()=>ctx})
      const map=maps[zone],z=zone===3?88:120
      ui.charts=new Map([[map,{}]]);ui.w=w;ui.h=h
      const p={...seat,z,y:ground(map,0,z)}
      const enemy=mob(role,{z:z-10,y:ground(map,0,z-10)})
      const cam=new T.PerspectiveCamera(70,w/h,.05,250)
      cam.position.set(0,p.y+EYE,z);cam.updateMatrixWorld()
      const base=hazard({role,z:enemy.z,y:enemy.y,end:{x:0,y:p.y,z}})
      const extra={...base,id:13,partner:4,life:1}
      const state={time:1,zone,mobs:[enemy,mob(f.roles[2],{id:4,x:3,z:z-10,y:enemy.y})],
        players:[p],hazards:[base,extra],shots:[],drops:[],total:6,fallen:0,
        traces:[],phase:'play',expedition:{markers:[]}}
      ui.warning=warning(base,zone,0)
      ui.draw(state,p,cam,.9,1/60,1,{})
      const labels=log.filter(([op,s])=>op==='fillText'&&s.includes('断合击'))
      assert.equal(labels.length,1,role)
      assert.ok(Math.abs(labels[0][3]-h/2)>32)
      assert.equal(depth(),0)
      ui.event({type:'formation',intent:'cancel',owner:99,partner:4},1)
      assert.equal(ui.comboBroken,0)
      ui.event({type:'formation',intent:'cancel',owner:3,partner:4},1)
      assert.ok(ui.comboBroken>0)
      ui.reset();assert.equal(ui.comboBroken,0)
    }
  }
})

test('touch HUD shares a single alert with boss cues and clears on movement while the attack still winds up',async t=>{
  const nodes=new Map()
  const node=()=>({dataset:{},style:{setProperty(){}},classList:{toggle(){},contains(){return false}},
    setAttribute(){},firstElementChild:{},append(){},querySelector:node})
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
  const r=new Run('CUES',true,67)
  r.join('test',0);r.start(0)
  const s=r.snapshot(),p=s.players[0]
  Object.assign(p,{x:0,y:0,z:120,inv:0})
  const h=hazard({z:110,end:{x:0,y:0,z:120},partner:4})
  Object.assign(s,{mobs:[mob('banner',{victim:p.id,z:110})],hazards:[h],phase:'play',zone:0})
  const ui={},g={state:s,view:{loot:{},ui},opts:{},ping:80}
  hud(g,p)
  assert.equal(ui.warning,'猎旗夹击　横移出线　0.6 s')
  s.hazards.push({type:'storm',reply:1,x:0,y:0,z:120,r:3,life:.3})
  hud(g,p)
  assert.match(ui.warning,/阵地暴露/)
  p.x=6
  hud(g,p)
  assert.equal(ui.warning,'')
})
