import test from 'node:test'
import assert from 'node:assert/strict'
import {skipCoins} from '../shared/buildcraft.js'
import {stationNames} from '../shared/camp.js'

globalThis.matchMedia=()=>({matches:true})
const {guide,settings,openAwakening,engraving}=await import('../src/panels.js')
function panel(t){
  const previous=globalThis.document,nodes=new Map()
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{querySelector:node,querySelectorAll:()=>[],append(){},after(){}})
    return nodes.get(id)
  }
  globalThis.document={getElementById:node,querySelectorAll:()=>[]}
  t.after(()=>{globalThis.document=previous})
  const menu={g:{state:{},me:{options:[0]},opts:{adsSensitivity:1},save(){}},
    open(mode,title,content){this.content=content},difficultyEvents(){},panels:{mountForks(){}}}
  return {node,menu}
}

test('touch guide links the camp signs to actions and distinguishes getting a reward from leaving',t=>{
  const {menu}=panel(t)
  guide(menu)
  assert.match(stationNames.blessing,/圣匣/)
  assert.match(stationNames.peddler,/行商/)
  assert.match(stationNames.smithy,/工匠/)
  assert.match(menu.content,/圣匣.*双刃.*代价.*改造.*领取前/)
  assert.ok(menu.content.includes('换 '+skipCoins+' 铸币'))
  assert.match(menu.content,/行商.*工匠.*升级.*双枪共鸣.*属性.*套装/)
  assert.match(menu.content,/清场后.*走进下一个安全营地.*顶栏按钮.*面向摊位点十字键.*随时可点「背包」/)
  assert.match(menu.content,/领奖后.*单人点「出发」.*组队点「准备出发」.*取消准备/)
  assert.doesNotMatch(menu.content,/按 P|移动鼠标/)
})

test('desktop players keep mouse look until camp and can open the bag at any distance',t=>{
  const {menu}=panel(t)
  guide(menu,false)
  assert.match(menu.content,/营地内.*圣匣.*行商.*工匠.*H　J　K/)
  assert.match(menu.content,/清场后.*移动鼠标转向.*走进下一个安全营地.*面向摊位按 E.*H、J、K.*按 B 打开背包，不限距离/)
  assert.match(menu.content,/领奖后按 P.*单人直接出发.*组队.*再按 P 可取消准备/)
  assert.doesNotMatch(menu.content,/按住右键|点顶栏/)
})

test('neither control scheme offers timed departure as a substitute for party readiness',t=>{
  const {menu}=panel(t)
  for(const touch of [true,false]){
    guide(menu,touch)
    assert.match(menu.content,/营地不限时.*所有在线队员都准备好后.*全队才出发/)
    assert.doesNotMatch(menu.content,/倒计时|超时出发|自动出发|60 秒/)
  }
})

test('skip price matches the server setting and the empty draft offers no paid skip',t=>{
  const {menu}=panel(t)
  openAwakening(menu,'<button>祝福</button>','')
  assert.match(menu.content,/领取后不能重选/)
  const skip=menu.content.match(/<button id="skipDraft".*?<\/button>/)[0]
  assert.ok(skip.includes('换取 '+skipCoins+' 铸币'))
  assert.ok(skip.includes('+'+skipCoins+' 铸币'))
  openAwakening(menu,'','')
  assert.doesNotMatch(menu.content,/skipDraft/)
  assert.match(menu.content,/无需选卡.*买枪或升级/)
})

test('inscriptions describe the free choice and ownership without advertising a spent pick',()=>{
  const p={gun:0,loadout:[0,4,12],blueprints:[0,2,4]}
  assert.match(engraving(p,null,true),/免费选 1 项.*本局同元素.*基础伤害.*未携带.*换上灼焰武器后生效/)
  assert.doesNotMatch(engraving({...p,blueprints:[-1,-1,-1]}),/免费选/)
})

test('scope and image settings use visible effects, retaining the sensitivity multiplier and modes',t=>{
  const {node,menu}=panel(t)
  for(const quality of ['auto','low','high','ultra']){
    menu.g.opts.quality=quality
    settings(menu)
    assert.doesNotMatch(menu.content+node('qdesc').textContent,/ADS|投影|多重采样|空间遮蔽/)
    assert.match(menu.content,/开镜灵敏度.*value="100" id="adsSensitivity"/)
    assert.match(menu.content,/开镜时显示弹道.*后坐力.*敌人中弹.*帧率和延迟/)
    assert.ok(node('qdesc').textContent)
  }
  menu.g.opts.touchAdsMode='hold'
  node('touchAdsMode').onclick()
  assert.equal(menu.g.opts.touchAdsMode,'toggle')
  assert.equal(node('touchAdsMode').textContent,'点击切换')
})
