import test from 'node:test'
import assert from 'node:assert/strict'
import {Overlay} from '../src/overlay.js'
import {Sound} from '../src/sound.js'

const hit=(extra={})=>({type:'hit',by:1,mob:9,d:50,pos:{x:0,y:1,z:0},...extra})
const overlay=()=>new Overlay({getContext:()=>({})})

test('defense break numbers distinguish shields from armor and ordinary contacts',()=>{
  for(const [layer,prefix] of [['shield','破盾 '],['armor','破甲 ']]){
    const ui=overlay()
    ui.event(hit({layer,broken:true}),1)
    assert.equal(ui.numbers[0].style.prefix,prefix)
    assert.equal(ui.hitColor,ui.numbers[0].style.color)
    ui.event(hit({layer}),1)
    assert.equal(ui.numbers[1].style.prefix,'')
  }
})

test('kill, interrupt and fusion retain priority over a defense break',()=>{
  for(const [extra,prefix] of [[{kill:true},'击杀 '],[{stun:true},'破招 '],
    [{reaction:'flashover'},'闪燃 '],[{reaction:'overload'},'过载 '],[{reaction:'shatter'},'碎裂 ']]){
    const ui=overlay()
    ui.event(hit({layer:'shield',broken:true,...extra}),1)
    assert.equal(ui.numbers[0].style.prefix,prefix)
    assert.ok(ui.impact)
  }
})

test('numbers remain bounded and other seats cannot add personal damage confirmations',()=>{
  const ui=overlay()
  ui.event(hit({by:2}),1)
  assert.equal(ui.numbers.length,0)
  for(let i=0;i<80;i++)ui.event(hit({d:i}),1)
  assert.equal(ui.numbers.length,24)
  assert.equal(ui.numbers[0].d,56)
  assert.equal(ui.numbers.at(-1).d,79)
})

function soundHit(extra){
  const sound=new Sound({mute:false})
  sound.ctx={currentTime:1,state:'running'}
  const pulses=[]
  sound.pulse=(...args)=>pulses.push(args)
  sound.event(hit(extra),{id:1,x:0,y:0,z:0,yaw:0},true)
  return pulses
}

test('shield and armor breaks have distinct bounded sound accents',()=>{
  const normalShield=soundHit({layer:'shield'})
  const brokenShield=soundHit({layer:'shield',broken:true})
  const brokenArmor=soundHit({layer:'armor',broken:true})
  assert.equal(brokenShield.length,normalShield.length+1)
  assert.notDeepEqual(normalShield,brokenShield)
  assert.notDeepEqual(brokenShield,brokenArmor)
  assert.ok(brokenShield.length<=4&&brokenArmor.length<=4)
  for(const pulse of [...brokenShield,...brokenArmor])assert.ok(pulse.slice(0,4).every(Number.isFinite))
})

test('sound confirmation precedence remains kill, stun, fusion, lucky, weakpoint, body',()=>{
  for(const [winner,losers] of [
    [{kill:true},{stun:true,reaction:'flashover',lucky:true,crit:true}],
    [{stun:true},{reaction:'overload',lucky:true,crit:true}],
    [{reaction:'shatter'},{lucky:true,crit:true}],
    [{lucky:true},{crit:true}]
  ])assert.deepEqual(soundHit({...losers,...winner}),soundHit(winner))
  const signatures=[{}, {crit:true}, {lucky:true}, {reaction:'flashover'},
    {reaction:'overload'}, {reaction:'shatter'}, {stun:true}, {kill:true}].map(e=>JSON.stringify(soundHit(e)))
  assert.equal(new Set(signatures).size,signatures.length)
})

test('thick armor, flesh and shields differ in waveform, bandwidth and envelope',()=>{
  const profiles=['flesh','armor','shield'].map(layer=>soundHit({layer}))
  assert.equal(new Set(profiles.map(JSON.stringify)).size,3)
  assert.equal(profiles[0][0][7],'sine')
  assert.equal(profiles[1][0][7],'square')
  assert.equal(profiles[2][1][7],'bandpass')
  assert.ok(profiles.every(p=>p.length<=3))
})

test('sound rejects another owner even when the caller incorrectly sets own',()=>{
  const sound=new Sound({mute:false,vol:1})
  sound.ctx={currentTime:1,state:'running'}
  const pulses=[]
  sound.pulse=(...args)=>pulses.push(args)
  sound.event(hit({by:2,kill:true,layer:'shield',broken:true}),{id:1,x:0,y:0,z:0,yaw:0},true)
  sound.event(hit(),{id:1,x:0,y:0,z:0,yaw:0},false)
  assert.deepEqual(pulses,[])
})
