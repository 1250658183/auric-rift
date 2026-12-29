// node tests/weapon-range.js — paired, deterministic combat range. Isolate
// player mechanics from navigation, aim error, enemy attacks and random loot.
// This measures a fixed end-game loadout, NOT its probability in a run.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ailment} from '../server/arsenal.js'
import {acceptBoon} from '../server/confluence.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {cap,DT,EYE,HZ,IDLE,boons} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {guns} from '../shared/weapons.js'
import {gearItem,validResonance} from '../shared/loot.js'

const seconds=30,seeds=[310,311,312,313,314,315,316,317]
const kits=[
  {gun:3,affix:10,name:'弱点',mods:[4,4,25,27,16,2,13]},
  {gun:6,affix:7,name:'霜印融合',mods:[0,12,13,13,16,29,2],link:true},
  {gun:1,affix:7,name:'炉心技能',mods:[22,22,6,6,18,16,13],hero:1,skill:true},
  {gun:5,affix:7,name:'空仓回声',mods:[17,26,16,2,2,2,13]},
  {gun:9,affix:8,name:'剑意',mods:[13,13,13,12,16,26,2]},
  {gun:11,affix:11,name:'过载聚焦',mods:[12,13,16,2,2,26,7]}
]
const sum=a=>a.reduce((x,y)=>x+y,0)
const round=x=>Math.round(x*100)/100
const group=h=>h.source!=='gun'?h.source:h.crit?'weak':h.reaction?'fusion':'gun'
function trial(kit,seed,upgraded){
  const {gun,hero=0,mods}=kit
  const r=new Run('RANGE',true,seed),p=r.join('靶场',hero,[gun,0,2])
  r.start()
  Object.defineProperty(r,'map',{value:{w:64,d:64,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],drops:[],projectiles:[],weaponEffects:[],danger:[],time:0,t:0})
  Object.assign(p,{x:0,y:0,z:0,gun:0,rank:0,mods:boons.map(()=>0)})
  if(upgraded){
    p.gear[0]={gun,rarity:3,level:5,affix:kit.affix}
    assert.ok(gearItem(p))
    for(const n of mods)assert.ok(acceptBoon(p,n))
    if(kit.link){
      p.gear[1]={gun:0,rarity:2,level:0,affix:1}
      p.resonance={mode:'element',slots:[0,1]}
      assert.ok(validResonance(p))
    }
  }
  p.ammo[0]=cap(p)
  // Three stationary, unarmoured dummies in one rank. The same target
  // formation, controller and RNG seeds are used on both sides of every pair.
  for(const x of [0,-1.45,1.45])Object.assign(r.spawn('guard',false,{x,z:-4.2}),
    {hp:1e7,max:1e7,sh:0,ar:0,phase:'move',steadfast:true})
  const eye=weak(r.enemies[0])
  const pitch=gun===5?-.29:gun===3?Math.atan2(eye.y-EYE,-eye.z):-.05
  const breakdown={}
  for(let n=1;n<=seconds*HZ;n++){
    r.t=n;r.time=n*DT
    const marks=r.enemies[0].inscriptions?.get(p.id)
    const alt=gun===6&&marks?.stacks===3&&marks.until>r.time&&p.ammo[0]>=2||gun===9&&p.edge===3
    const release=gun===3&&p.weaponCharge>=.9999
    const reload=gun===11&&p.ammo[0]===1&&p.refire<=DT
    const fire=!alt&&!release&&!reload&&!p.reload
    r.control(p,{...IDLE,n,at:n,pitch,fire,held:fire,alt,release,reload,skill:!!kit.skill&&!p.skill})
    stepWeaponActions(r)
    for(const e of r.enemies)ailment(r,e)
    for(const h of r.events)if(h.type==='hit')breakdown[group(h)]=(breakdown[group(h)]||0)+h.d
    r.events.length=0
  }
  assert.equal(sum(Object.values(breakdown)),p.damage)
  assert.ok(p.damage>0&&p.shots>0)
  return {damage:p.damage,shots:p.shots,breakdown}
}

function measure(kit,upgraded){
  const samples=seeds.map(seed=>trial(kit,seed,upgraded))
  const total=sum(samples.map(v=>v.damage)),keys=new Set(samples.flatMap(s=>Object.keys(s.breakdown)))
  const share={}
  for(const k of keys)share[k]=round(sum(samples.map(v=>v.breakdown[k]||0))*100/total)
  return {dps:round(total/seconds/seeds.length),activations:round(sum(samples.map(v=>v.shots))/samples.length),damagePercent:share}
}
const rows=kits.map(kit=>{
  const plain=measure(kit,false),built=measure(kit,true)
  return {name:kit.name,weapon:guns[kit.gun].name,boons:kit.mods.map(i=>boons[i].name),plain,built,ratio:round(built.dps/plain.dps)}
})
console.log(JSON.stringify({seconds,seeds,rows},null,2))
