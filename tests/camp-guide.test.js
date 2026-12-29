import test from 'node:test'
import assert from 'node:assert/strict'
import {campGuide} from '../src/camp-guide.js'
import {campSites,nearCamp} from '../shared/camp.js'
import {maps} from '../shared/maps.js'
import {angle} from '../shared/rules.js'

const camp={phase:'forge',solo:false}
const open={w:64,d:64,blocks:[]}
const station={kind:'blessing',x:0,y:0,z:0}
const p={x:0,y:0,z:12,yaw:0,choice:null,stations:[station]}

test('the compass tracks view rotation, including behind the camera, without advertising remote shops',()=>{
  for(const [yaw,turn,direction] of [[0,0,'正前方'],[Math.PI/2,-90,'向左转'],[-Math.PI/2,90,'向右转'],[Math.PI,-180,'向后转']]){
    const guide=campGuide(camp,{...p,yaw},open)
    assert.deepEqual(guide.route,{turn,direction,blocked:false,meters:12})
    assert.equal(guide.near,false)
    assert.equal(guide.station,undefined)
    assert.doesNotMatch(guide.hint,/圣匣|行商|工匠|准备|[HEJKP]/)
  }
  assert.equal(campGuide({phase:'play'},p,open),undefined)
  assert.equal(campGuide(camp,{...p,stations:undefined},open).route,undefined)
})

test('navigation and shop entry respect the floor, cover and the actual focused station',()=>{
  const near={...p,z:2}
  const blocked={...open,blocks:[{x:0,z:1,w:1,d:.3,h:4}]}
  assert.equal(campGuide(camp,near,blocked).route.direction,'绕过遮挡')
  assert.doesNotMatch(campGuide(camp,near,blocked).hint,/W|前进/)
  assert.equal(campGuide(camp,{...near,y:3},open).route.direction,'下到地面')
  const away=campGuide(camp,{...near,yaw:Math.PI},open)
  assert.equal(away.near,true)
  assert.equal(away.station,undefined)
  assert.match(away.hint,/H 圣匣.*J 行商.*K 工匠/)
  for(const [kind,label] of [['blessing','圣匣'],['smithy','工匠'],['peddler','行商']]){
    const seat={...near,stations:[{...station,kind}]}
    const phone=campGuide(camp,seat,open,true)
    assert.equal(phone.button,label)
    assert.ok(phone.hint.startsWith('点按'+label))
    assert.ok(campGuide(camp,seat,open).hint.startsWith('E · '+label))
  }
})

test('claimed and skipped rewards allow manual departure away from camp, without remote trade',()=>{
  for(const choice of [0,-2]){
    const seat={...p,choice}
    const solo=campGuide({...camp,solo:true},seat,open)
    assert.equal(solo.hint,'P 出发')
    assert.equal(campGuide(camp,seat,open).hint,'P 准备出发')
    const ready=campGuide(camp,{...seat,campReady:true},open)
    assert.equal(ready.hint,'P 取消准备')
    assert.match(ready.objective,/等待队友/)
    assert.equal(ready.route.meters,12)
    const phone=campGuide(camp,{...seat,z:1},open,true)
    assert.equal(phone.button,'回顾')
    assert.doesNotMatch(phone.hint,/秒|P|H|K|J/)
  }
})

test('all shared clearings guide toward the real blessing station and switch to interaction on arrival',()=>{
  for(const map of maps)for(const site of [1,2,4]){
    const stations=campSites(p,map,site)
    const target=stations.find(q=>q.kind==='blessing')
    const far={...p,stations,x:target.x,z:target.z+20,y:target.y}
    far.yaw=angle(far,target)
    assert.equal(campGuide(camp,far,map).route.turn,0)
    const here={...far,...target}
    assert.ok(nearCamp(here,stations,map))
    assert.equal(campGuide(camp,here,map).station.kind,'blessing')
  }
})

test('the last step across the four-metre boundary is sent before a modal pauses input',async t=>{
  const original=globalThis.matchMedia
  globalThis.matchMedia=()=>({matches:false})
  t.after(()=>{if(original)globalThis.matchMedia=original;else delete globalThis.matchMedia})
  const {Menu}=await import('../src/menu.js')
  for(const kind of ['blessing','peddler','smithy']){
    const events=[]
    const menu={g:{state:camp,me:{...p,hp:100,z:4},map:open,active:()=>true,
      audio:{action(){}},flushInputs:()=>events.push('step')},
      panel:name=>events.push(name),forge:()=>events.push('blessing')}
    Menu.prototype.station.call(menu,kind)
    assert.deepEqual(events,['step',kind])
  }
})
