import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {favors} from '../shared/favors.js'
import {omens,tiers} from '../shared/buildcraft.js'
import {mountInfo,runBenefits} from '../src/run-info.js'
import {openAwakening} from '../src/awakening.js'

test('run benefits use the local seat, including favor zero, and do not infer missing picks',()=>{
  const state={tier:2,omen:'gilded',players:[{favor:4}]}
  assert.deepEqual(runBenefits(null,{}),[])
  assert.deepEqual(runBenefits(state,null),[])
  for(const [favor,entry] of favors.entries()){
    const [active,level]=runBenefits(state,{favor})
    assert.deepEqual(active,{name:'星约 · '+entry.name,info:entry.info})
    assert.equal(level.name,tiers[2].name)
    assert.ok(level.info.includes(omens.gilded.info))
  }
  for(const favor of [null,undefined,'0',-1,favors.length,1.5]){
    assert.equal(runBenefits(state,{favor}).length,1)
  }
})

test('the recap only lists risks and rewards that apply on this tier',()=>{
  for(const [tier,level] of tiers.entries()){
    const rows=runBenefits({tier,omen:'drought'},{favor:0})
    const {name,info}=rows.at(-1)
    assert.equal(name,level.name)
    assert.equal(rows.length,tier>=2?2:1)
    assert.equal(info.includes(omens.drought.info),tier>=2)
    assert.equal(info.includes('精英拦截'),tier>=3)
    assert.equal(info.includes('雷圈'),tier>=4)
    assert.equal(info.includes('可能错峰落雷'),tier>=5)
    if(tier>=3)assert.ok(info.includes('每位在线队员得 '+[4,6,8][tier-3]+' 铸币'))
  }
})

function dom(t){
  const nodes=new Map(),previous=globalThis.document,media=globalThis.matchMedia
  function get(id){
    if(!nodes.has(id))nodes.set(id,{querySelector:get,querySelectorAll:()=>[],append(){},after(){},insertBefore(){}})
    return nodes.get(id)
  }
  globalThis.document={getElementById:get,createElement:get,querySelectorAll:()=>[]}
  globalThis.matchMedia=()=>({matches:false})
  t.after(()=>{globalThis.document=previous;globalThis.matchMedia=media})
  return get
}

test('pause shows the actual favor while copied diagnostics remain four public lines',t=>{
  const get=dom(t),r=new Run('SECRET',true,81)
  r.join('旅行者昵称',0);r.start()
  const state=r.snapshot(),me=state.players[0]
  Object.assign(state,{tier:3,phase:'forge',omen:'<secret>'})
  me.favor=0
  mountInfo({state,me},true,'极致')
  const html=get('details').innerHTML,report=get('textarea').value
  assert.ok(html.includes(favors[0].name)&&html.includes(favors[0].info))
  assert.doesNotMatch(html+report,/SECRET|旅行者昵称|<secret>/)
  assert.equal(report.split('\n').length,4)
  assert.match(report,/营地整备/)
  assert.ok(!report.includes(favors[0].info))
})

test('a two-awakening hand warns about the redraw, then clears the hint on the new hand',t=>{
  dom(t)
  const r=new Run('FIRST',true,19)
  r.join('行者',0);r.start();r.group=2;r.site=1;r.forge(false)
  const me=r.players[0]
  const menu={g:{state:r.snapshot(),me},panels:{mountForks(){}},open(mode,title,body){this.body=body}}
  openAwakening(menu,'<button>祝福</button>','')
  assert.match(menu.body,/aria-describedby="rerollHint awFirst".*两种觉醒.*刷新后只会出现一种/)
  assert.ok(r.reroll(me))
  openAwakening(menu,'<button>祝福</button>','')
  assert.doesNotMatch(menu.body,/awFirst/)
})
