import test from 'node:test'
import assert from 'node:assert/strict'
import {Overlay} from '../src/overlay.js'
import {sightData} from '../src/field-sights.js'
import {EYE,guns} from '../shared/rules.js'
import {branches} from '../shared/forks.js'

test('prediction lights recoil only, a confirmed hit owns the combat marker',()=>{
  const ui=new Overlay({getContext:()=>({})})
  ui.shoot({}, {id:3,critical:true})
  assert.equal(ui.pulse,1);assert.equal(ui.hit,0)
  const hit={type:'hit',by:1,mob:3,d:24,pos:{x:1,y:2,z:3},crit:true}
  ui.event(hit,2);assert.equal(ui.hit,0)
  ui.event(hit,1);assert.ok(ui.hit>0);assert.equal(ui.crit,true)
})

test('every authoritative conversion uses its own colour, remote observers see no duplicate beam',async t=>{
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},createRadialGradient:()=>({addColorStop(){}})})})}
  t.after(()=>{globalThis.document=old})
  const {Effects}=await import('../src/fx.js')
  const sparks=[],rays=[]
  const fx={spark:(...args)=>sparks.push(args),ray:(...args)=>rays.push(args)}
  const input={type:'fork',by:1,pos:{x:1,y:2,z:3},to:{x:1,y:4,z:1}}
  for(const {id:weapon} of guns)for(const path of branches(weapon)){
    const event={...input,weapon,branch:path.id}
    Effects.prototype.event.call(fx,event,1)
    const expected=parseInt(path.color.slice(1),16)
    assert.equal(rays.at(-1)[2],expected)
    assert.equal(sparks.at(-1)[1],expected)
    Effects.prototype.event.call(fx,event,2)
    assert.equal(sparks.at(-1)[2],2)
  }
  Effects.prototype.event.call(fx,{...input,branch:'wire',weapon:0},1)
  Effects.prototype.event.call(fx,{...input,branch:'wire',weapon:12,pos:null},1)
  assert.equal(rays.length,36);assert.equal(sparks.length,72)
})

test('undertow reticle requires three live, owned stacks with an exposed route within 24 metres',()=>{
  const p={id:1,x:0,y:0,z:0,pitch:0,yaw:0,ammo:[12],gun:0,loadout:[17,0,2],forks:{17:'undertow'}}
  const open={w:70,d:70,blocks:[]}
  function cue(mark={},map=open){
    return sightData(guns[17],p,{mobs:[],traces:[{mode:'twin',by:1,x:0,y:EYE,z:-24,r:3,life:.4,...mark}]},map)
  }
  assert.equal(cue().remote,true)
  assert.equal(cue().count,3)
  for(const change of [{by:2},{life:0},{r:2},{z:-24.1},{mode:'sting'}])assert.equal(cue(change).remote,false)
  const hidden=cue({},{...open,blocks:[{x:0,y:0,z:-4,w:3,d:.5,h:6}]})
  assert.equal(hidden.remote,false);assert.equal(hidden.obstructed,true)
  p.forks={17:'drift'}
  assert.equal(cue().remote,false);assert.equal(cue().reach,9)
})
