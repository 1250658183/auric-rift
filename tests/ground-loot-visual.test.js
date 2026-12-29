import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {GroundLoot} from '../src/ground-loot.js'
import {weapon} from '../src/armory/weapons.js'
import {guns} from '../shared/weapons.js'
import {affixPool,affixes,rarities,gearDamage,gearCap,gearReload,gearAltAmmo} from '../shared/loot.js'
import {maps} from '../shared/maps.js'
import {groundPosition,canClaimGround} from '../shared/ground-loot.js'
import {nearbyLoot,inspectLoot,spoils,refreshQuartermaster} from '../src/quartermaster.js'

const offer=(id=1,gun=0,extra={})=>({id,gun,level:2,rarity:3,affix:affixPool(gun,3)[0],
  ground:{x:id,y:2,z:-3},expires:85,...extra})
function freeze(value){
  if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}
  return value
}
const meshes=root=>{const out=[];root.traverse(o=>{if(o.isMesh)out.push(o)});return out}
const model=root=>root.getObjectByName('ground-weapon')
function signature(root){
  const hash=createHash('sha256')
  for(const o of meshes(root))if(o.visible){
    for(const a of [o.geometry.attributes.position,o.geometry.index])
      hash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength))
    hash.update(JSON.stringify(o.matrix.toArray()))
  }
  return hash.digest('hex')
}

test('private ground loot is capped at four, grounded exactly, decorative and non-raycastable',()=>{
  const scene=new T.Scene(),view=new GroundLoot(scene),offers=freeze(Array.from({length:20},(_,i)=>offer(i+1,i%guns.length)))
  const snapshot=JSON.stringify(offers)
  view.update(offers,10)
  assert.equal(scene.children.length,4)
  for(const [i,root] of scene.children.entries()){
    assert.deepEqual(root.position.toArray(),Object.values(offers[i].ground))
    assert.ok(meshes(root).length<=10,'bounded rigid model plus one ring and one pillar')
    root.traverse(o=>{
      assert.equal(o.castShadow,false);assert.equal(o.receiveShadow,false)
      assert.deepEqual(o.userData,{decorative:true})
    })
    root.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model(root))
    assert.ok(bounds.min.y>=offers[i].ground.y+.06)
    assert.ok(bounds.max.y<offers[i].ground.y+.7)
  }
  assert.equal(new T.Raycaster(new T.Vector3(1,10,-3),new T.Vector3(0,-1,0)).intersectObjects(scene.children,true).length,0)
  assert.equal(JSON.stringify(offers),snapshot)
  view.dispose()
})

test('nested offer validation rejects malformed coordinates, catalog/affix mismatches and paid risk',()=>{
  const scene=new T.Scene(),view=new GroundLoot(scene)
  const invalid=[null,{},offer(0),offer(1,guns.length),offer(1,0,{gun:'0'}),offer(1,0,{level:6}),
    offer(1,0,{rarity:4}),offer(1,0,{affix:8}),offer(1,0,{ground:null}),
    offer(1,0,{ground:{x:0,y:NaN,z:0}}),offer(1,0,{ground:{x:0,y:0,z:Infinity}}),
    offer(1,0,{ground:{x:'0',y:0,z:0}}),offer(1,0,{ground:[0,0,0]}),
    offer(1,0,{ground:{x:0,y:0,z:20000}}),offer(1,0,{expires:'85'}),offer(1,0,{expires:NaN})]
  const risk=offer();delete risk.ground;delete risk.expires;invalid.push(risk)
  for(const o of invalid){view.update([o],10);assert.equal(scene.children.length,0)}
  view.update([offer(1),offer(1),offer(2)],10)
  assert.equal(scene.children.length,2,'duplicate private IDs do not create duplicate models')
  view.update([null,null,null,null,offer()],10)
  assert.equal(scene.children.length,0,'validation work is capped as well as meshes')
  view.dispose()
})

test('stable offers and changed snapshots reuse roots, armory geometry and quality resources',()=>{
  const scene=new T.Scene(),view=new GroundLoot(scene)
  view.update([offer()],10)
  const root=scene.children[0],parts=meshes(root),resources=parts.map(m=>[m,m.geometry,m.material])
  for(let i=0;i<200;i++)view.update([offer(1,0,{ground:{x:i/100,y:2,z:-3}})],10+i/100)
  assert.equal(scene.children[0],root)
  for(const [mesh,geometry,material] of resources){assert.equal(mesh.geometry,geometry);assert.equal(mesh.material,material)}
  const borrowed=weapon(0)
  assert.equal(model(root).getObjectByName('receiver').geometry,borrowed.receiver.geometry)
  const original=signature(model(root))
  view.update([offer(1,9)],13)
  assert.equal(scene.children[0],root);assert.notEqual(signature(model(root)),original)
  view.update([offer(1,0)],14)
  assert.equal(signature(model(root)),original)
  view.clear();view.update([offer(2)],15)
  assert.equal(scene.children[0],root,'reconnect/new scope reuses the bounded pool')
  scene.clear();view.update([offer(2),offer(3,9)],16)
  assert.equal(scene.children.length,2);assert.equal(scene.children[0],root)
  assert.notEqual(scene.children[0],scene.children[1],'external scene clear cannot alias active roots')
  view.dispose()
  borrowed.root.getObjectByName('charge').geometry.dispose()
  for(const name of ['rotor','collimator','exit pupil'])borrowed.root.getObjectByName(name)?.material.dispose()
})

test('all catalog silhouettes differ geometrically, with no optic, gauge, particle or target meshes',()=>{
  const scene=new T.Scene(),view=new GroundLoot(scene),signatures=new Set()
  for(const gun of guns){
    view.update([offer(1,gun.id)],10)
    const root=scene.children[0],body=model(root),bounds=new T.Box3().setFromObject(body),size=bounds.getSize(new T.Vector3())
    if(gun.id===6){
      assert.ok(size.x>.48&&size.y>.45&&size.z<size.x*.7,'floating focus has a broad disc profile')
    }else if(gun.id===12||gun.id===13){
      assert.ok(size.z>.75&&size.z>size.x*2&&size.y>.27,'compact hive and lantern with broad outer mechanisms')
    }else if(gun.id===14){
      assert.ok(size.x>1.05&&size.z>.63&&size.y<.2,'tall bow limbs and a narrow arrow channel')
    }else if(gun.id===15){
      assert.ok(size.y>.53&&size.z>.4&&size.y>size.z,'open fan leaves extend wider than the bore')
    }else if(gun.id===17){
      assert.ok(size.z>.48&&size.z<.6&&size.y>.38,'two short pistols')
      const right=new T.Box3().setFromObject(body.getObjectByName('receiver'))
      const left=new T.Box3().setFromObject(body.getObjectByName('bolt'))
      assert.equal(right.intersectsBox(left),false,'the pair is displayed with separated grips')
    }else assert.ok(size.z>.9&&size.z>size.x*2,'a recognizably long weapon, not a cube')
    signatures.add(signature(body))
    for(const name of ['charge','rotor','collimator','exit pupil'])assert.equal(root.getObjectByName(name),undefined)
    if(gun.id===5)assert.ok(root.getObjectByName('mortar-tube'))
    if(gun.id===10)assert.ok(root.getObjectByName('mine-tray'))
    for(const m of meshes(body))assert.ok([...m.geometry.attributes.position.array].every(Number.isFinite))
  }
  assert.equal(signatures.size,guns.length)
  view.dispose()
})

test('expiry uses simulation time; inactive, invalid, scope clear and dispose remove only this view',()=>{
  const scene=new T.Scene(),unrelated=new T.Group();scene.add(unrelated)
  const view=new GroundLoot(scene)
  view.update([offer(1,0,{expires:11})],10)
  const root=scene.children[1],ring=root.getObjectByName('quality-ring'),pillar=root.getObjectByName('quality-pillar')
  let ringDisposals=0,pillarDisposals=0,qualityDisposals=0,borrowedDisposals=0
  ring.geometry.addEventListener('dispose',()=>ringDisposals++)
  pillar.geometry.addEventListener('dispose',()=>pillarDisposals++)
  ring.material.addEventListener('dispose',()=>qualityDisposals++)
  model(root).getObjectByName('receiver').geometry.addEventListener('dispose',()=>borrowedDisposals++)
  view.update([offer(1,0,{expires:11})],11);assert.deepEqual(scene.children,[unrelated])
  for(const action of [()=>view.update([offer()],12,false),()=>view.update(null,12),
    ()=>view.update([offer()],NaN),()=>view.update([offer()],-1),()=>view.clear(),()=>view.update([offer()],9)]){
    view.update([offer()],12);action();assert.deepEqual(scene.children,[unrelated])
  }
  view.clear();view.update([offer(2)],0);assert.equal(scene.children[1],root)
  view.dispose();view.dispose();view.update([offer()],1);view.clear()
  assert.deepEqual(scene.children,[unrelated])
  assert.equal(ringDisposals,1);assert.equal(pillarDisposals,1);assert.equal(qualityDisposals,1)
  assert.equal(borrowedDisposals,0,'never dispose shared armory resources')
})

function kit(){
  const ground=groundPosition(maps[0],maps[0].spawns[0])
  assert.ok(ground)
  const p={id:'private-seat',...ground,hp:105,online:true,kit:3,gun:0,mods:{7:1},loadout:[0,1,2],
    gear:[0,1,2].map(gun=>({gun,level:0,rarity:0,affix:0}))}
  const state={code:'PRIVATE',run:1,epoch:2,act:0,zone:0,group:0,phase:'play',time:10,players:[p]}
  const inventory={run:1,epoch:2,kit:3,loadout:[...p.loadout],gear:structuredClone(p.gear),
    coins:50,offers:[offer(1,4,{ground:{...ground}}),offer(2,9,{ground:{...ground,x:ground.x+.5}})]}
  const sent=[],g={id:p.id,online:true,state,me:p,inventory,opts:{loadout:[0,1,2]},send:body=>sent.push(body)}
  return {g,p,state,inventory,sent,menu:{g,mode:'',choosing:false}}
}

test('nearbyLoot reads only synced owned eligible offers, is nearest-first and never mutates snapshots',()=>{
  const {g,menu,inventory}=kit()
  inventory.offers.reverse()
  const old=JSON.stringify(g);freeze(g)
  assert.equal(nearbyLoot(menu),inventory.offers[1])
  assert.equal(JSON.stringify(g),old);assert.equal(menu.mode,'')
  for(const change of [s=>{s.g.online=false},s=>{s.p.online=false},s=>{s.p.hp=0},
    s=>{s.state.paused=true},s=>{s.state.wait=true},s=>{s.inventory.kit++},
    s=>{s.inventory.epoch++},s=>{s.inventory.run++},s=>{s.state.phase='lobby'},
    s=>{s.p.x+=20},s=>{s.p.y+=3},s=>{s.state.time=85},s=>{s.inventory.offers.forEach(o=>delete o.ground)},
    s=>{s.state.players.push({...s.p,id:'ally',hp:0})}]){
    const sample=kit();change(sample);assert.equal(nearbyLoot(sample.menu),null)
  }
  const wrong=kit();wrong.inventory.offers=[offer(1,0,{ground:{x:wrong.p.x,y:wrong.p.y,z:wrong.p.z},affix:8})]
  assert.equal(nearbyLoot(wrong.menu),null,'weapon-specific mechanism validation')
})

// Minimal native-control harness, not a browser or jsdom/GPU pass. It exercises
// stable DOM identity, textContent-only rendering, explicit selection and clicks.
class Node{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.value='';this._text=''}
  get isConnected(){return this===this.doc.panel||!!this.parentNode?.isConnected}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('')}
  set textContent(value){this.replaceChildren();this._text=String(value)}
  append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node)}}
  remove(){if(this.parentNode){const p=this.parentNode;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}}
  replaceChildren(...nodes){for(const n of [...this.children])n.remove();this._text='';this.append(...nodes)}
  setAttribute(key,value){this.attributes[key]=String(value)}
  getAttribute(key){return this.attributes[key]??null}
  addEventListener(key,fn){this.listeners[key]=fn}
  focus(){this.doc.activeElement=this}
  matches(selector){
    if(selector==='[hidden]')return !!this.hidden
    if(selector.startsWith('#'))return this.id===selector.slice(1)
    if(selector.startsWith('.'))return (this.className??'').split(' ').includes(selector.slice(1))
    return this.tagName===selector.toUpperCase()
  }
  closest(selector){return this.matches(selector)?this:this.parentNode?.closest(selector)??null}
  querySelectorAll(selector){
    const out=[]
    const visit=n=>{for(const child of n.children){if(selector.split(',').some(s=>child.matches(s.trim().split(':')[0]))&&!child.disabled)out.push(child);visit(child)}}
    visit(this);return out
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]??null}
}
function dom(){
  const old=globalThis.document,doc={createElement:tag=>new Node(tag,doc),getElementById:()=>doc.panel}
  doc.panel=new Node('div',doc);globalThis.document=doc
  const sample=kit(),{menu}=sample
  menu.open=(mode,title,content)=>{
    assert.equal(content,'','dynamic content never enters Menu.open HTML')
    menu.mode=mode;doc.panel.replaceChildren()
    const close=doc.createElement('button');close.id='close';doc.panel.append(close)
  }
  return {...sample,doc,restore(){if(old===undefined)delete globalThis.document;else globalThis.document=old}}
}
const findButton=(root,label)=>root.querySelectorAll('button').find(n=>n.textContent.startsWith(label))
function selectReplacement(doc,slot=0){
  const select=doc.panel.querySelector('.qm-inspect').querySelector('select');select.value=String(slot);select.onchange();return select
}

test('explicit inspect focuses the requested comparison, leaves selection empty and never auto-opens on refresh',()=>{
  const s=dom()
  try{
    refreshQuartermaster(s.menu);assert.equal(s.menu.mode,'');assert.equal(s.sent.length,0)
    assert.equal(inspectLoot(s.menu,999),false);assert.equal(s.menu.mode,'')
    assert.equal(inspectLoot(s.menu,2),true)
    assert.equal(s.menu.mode,'spoils');assert.equal(s.doc.panel.querySelector('select').value,'-1')
    assert.equal(s.doc.activeElement,s.doc.panel.querySelector('h3'))
    const selected=s.doc.panel.querySelectorAll('.qm-offer').find(n=>n.getAttribute('aria-pressed')==='true')
    assert.ok(selected.textContent.includes(guns[9].name));assert.equal(s.sent.length,0)
    const claim=findButton(s.doc.panel,'领取并替换');assert.equal(claim.getAttribute('aria-disabled'),'true')
    claim.onclick();assert.equal(s.sent.length,0)
    const focused=s.doc.activeElement,root=s.doc.panel.querySelector('.qm')
    refreshQuartermaster(s.menu);spoils(s.menu)
    assert.equal(s.doc.panel.querySelector('.qm'),root);assert.equal(s.doc.activeElement,focused)
    assert.match(root.textContent,/传说属性 · 霜刃归途/)
    assert.ok(root.textContent.includes(affixes[8].info));assert.ok(root.textContent.includes(rarities[3].info))
  }finally{s.restore()}
})

test('comparison values use shared gear helpers in slot context; click rechecks pending and physical eligibility',()=>{
  const s=dom()
  try{
    inspectLoot(s.menu,1);selectReplacement(s.doc)
    const claim=findButton(s.doc.panel,'领取并替换')
    const preview={...s.p,loadout:[4,1,2],gear:[s.inventory.offers[0],...s.inventory.gear.slice(1)]}
    const content=s.doc.panel.textContent,fmt=n=>String(Math.round(n*100)/100)
    assert.ok(content.includes(`单次基础伤害 ${fmt(gearDamage(preview,0))}`))
    assert.ok(content.includes(`弹匣上限 ${gearCap(preview,0)} 发`))
    assert.ok(content.includes(`基础换弹 ${fmt(gearReload(preview,0))} 秒`))
    assert.ok(content.includes(`副射 · ${guns[4].alt.name}（耗弹 ${gearAltAmmo(preview,0)} 发）`))
    assert.equal(claim.getAttribute('aria-disabled'),'false')
    s.p.x+=20;claim.onclick();assert.equal(s.sent.length,0);assert.match(s.doc.panel.textContent,/距离太远/)
    s.p.x-=20;refreshQuartermaster(s.menu);claim.focus();claim.onclick()
    assert.deepEqual(s.sent,[{type:'claim',id:1,slot:0,kit:3,epoch:2}])
    assert.equal(claim.getAttribute('aria-disabled'),'true');assert.equal(s.doc.activeElement,claim)
    claim.onclick();assert.equal(s.sent.length,1)
    s.inventory.kit=s.p.kit=4;refreshQuartermaster(s.menu)
    assert.equal(claim.getAttribute('aria-disabled'),'false');assert.equal(s.doc.activeElement,claim)
  }finally{s.g.online=false;refreshQuartermaster(s.menu);s.restore()}
})

test('manual inspection and forge combat claims explain expiry, block, death, offline, pause and rescue',()=>{
  const cases=[['expired',s=>{s.state.time=85},/过期/],['blocked',s=>{s.inventory.offers[0].ground.y+=.5},/阻挡|不可站立/],
    ['dead',s=>{s.p.hp=0},/倒地/],['offline',s=>{s.g.online=false},/连接中断/],['pause',s=>{s.state.paused=true},/暂停/],
    ['rescue',s=>{s.state.players.push({...s.p,id:'ally',hp:0})},/救援/]]
  for(const [name,change,pattern] of cases){
    const s=dom()
    try{
      inspectLoot(s.menu,1);selectReplacement(s.doc);change(s)
      findButton(s.doc.panel,'领取并替换').onclick()
      assert.equal(s.sent.length,0,name);assert.match(s.doc.panel.textContent,pattern)
    }finally{s.restore()}
  }
  const s=dom()
  try{
    s.state.phase='forge';s.menu.mode='forge'
    s.menu.choosing=true
    assert.equal(inspectLoot(s.menu,1),true)
    assert.equal(s.menu.mode,'spoils');assert.equal(s.menu.choosing,true)
    assert.equal(s.doc.panel.querySelector('.qm-inspect').hidden,false)
    assert.equal(s.doc.panel.querySelector('.qm-sheet').hidden,true)
    assert.equal(s.doc.panel.querySelector('.qm-shelf'),null)
    s.menu.choosing=false;selectReplacement(s.doc)
    s.p.x+=20;findButton(s.doc.panel,'领取并替换').onclick()
    assert.equal(s.sent.length,0);assert.match(s.doc.panel.textContent,/距离太远/)
  }finally{s.restore()}
})

test('pending timeout, stale review, send failure and scope invalidation preserve focus and safe retries',()=>{
  const s=dom(),oldSet=globalThis.setTimeout,oldClear=globalThis.clearTimeout
  let timer=null,cleared=0
  globalThis.setTimeout=(fn,ms)=>{assert.equal(ms,4500);timer=fn;return 1}
  globalThis.clearTimeout=()=>{cleared++}
  try{
    inspectLoot(s.menu,1);selectReplacement(s.doc)
    const claim=findButton(s.doc.panel,'领取并替换');claim.focus()
    s.p.kit=s.inventory.kit=4
    claim.onclick();assert.equal(s.sent.length,0);assert.match(s.doc.panel.textContent,/装备有更新/)
    claim.onclick();assert.equal(s.sent.length,1);assert.equal(claim.getAttribute('aria-disabled'),'true')
    assert.equal(nearbyLoot(s.menu),null,'one outstanding kit request at a time')
    timer();assert.match(s.doc.panel.textContent,/未收到装备更新/)
    assert.equal(claim.getAttribute('aria-disabled'),'false');assert.equal(s.doc.activeElement,claim)
    s.g.send=()=>{throw new Error('offline')}
    claim.onclick();assert.match(s.doc.panel.textContent,/未能发送/)
    assert.equal(claim.getAttribute('aria-disabled'),'false');assert.equal(s.doc.activeElement,claim)
    s.g.send=body=>s.sent.push(body)
    claim.onclick();assert.equal(s.sent.length,2)
    s.state.epoch=s.inventory.epoch=3;refreshQuartermaster(s.menu)
    assert.ok(cleared>0);assert.equal(s.doc.panel.querySelector('select').value,'-1')
    assert.equal(s.doc.panel.querySelector('.qm-inspect').hidden,true);assert.equal(s.menu.mode,'spoils')
    claim.onclick();assert.equal(s.sent.length,2,'stale control cannot send after scope reset')
  }finally{
    s.g.online=false;refreshQuartermaster(s.menu);s.restore()
    globalThis.setTimeout=oldSet;globalThis.clearTimeout=oldClear
  }
})

test('paid risk stays forge-only and scope transitions reset review without unsolicited modals',()=>{
  const s=dom()
  try{
    const risk=offer(3,4);delete risk.ground;delete risk.expires;s.inventory.offers=[risk]
    inspectLoot(s.menu,3);selectReplacement(s.doc)
    findButton(s.doc.panel,'领取并替换').onclick()
    assert.equal(s.sent.length,0);assert.match(s.doc.panel.textContent,/用生命换的枪只能在营地/)
    s.state.phase='forge';refreshQuartermaster(s.menu)
    assert.equal(s.menu.mode,'spoils');assert.equal(s.doc.panel.querySelector('select').value,'-1')
    inspectLoot(s.menu,3);selectReplacement(s.doc);findButton(s.doc.panel,'领取并替换').onclick()
    assert.equal(s.sent.length,1)
    s.g.online=false;refreshQuartermaster(s.menu)
  }finally{s.restore()}
})

test('ground inspection distinguishes fixed traits and requires reviewing a changed candidate',()=>{
  const s=dom()
  try{
    const held={gun:0,level:1,rarity:3,affix:6,trait:1}
    s.inventory.gear[0]=held
    const candidate=Object.assign(s.inventory.offers[0],held)
    inspectLoot(s.menu,1);selectReplacement(s.doc)
    const claim=findButton(s.doc.panel,'领取并替换'),compare=s.doc.panel.querySelector('.qm-compare')
    assert.equal(claim.getAttribute('aria-disabled'),'true')
    candidate.trait=5
    refreshQuartermaster(s.menu)
    assert.equal(claim.getAttribute('aria-disabled'),'false')
    assert.match(compare.textContent,/固定属性 · 重锤.*可刷新 · 逐雷连锁.*固定属性 · 短匣.*可刷新 · 逐雷连锁/s)
    candidate.trait=2
    claim.onclick()
    assert.equal(s.sent.length,0)
    assert.match(compare.textContent,/固定属性 · 加仓/)
    claim.onclick()
    assert.deepEqual(s.sent,[{type:'claim',id:1,slot:0,kit:3,epoch:2}])
  }finally{s.g.online=false;refreshQuartermaster(s.menu);s.restore()}
})
