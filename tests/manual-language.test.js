import test from 'node:test'
import assert from 'node:assert/strict'
import {treePaths} from '../shared/constellation-tree.js'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'
import {fieldTechniques} from '../src/field-techniques.js'

test('starting gun bonuses distinguish a level increase from replacing an attribute',()=>{
  const level=treePaths[2].nodes[2]
  const [first,,,last]=treePaths[3].nodes
  assert.match(level.info,/开局.*升 1 级.*轻机.*疾铸/)
  assert.match(first.info,/精良.*轻机.*18%/)
  assert.match(last.info,/稀有.*裂隙疾铸.*替换.*轻机.*25%.*10%/)
  for(const path of treePaths)for(const node of path.nodes)assert.doesNotMatch(node.info,/淬炼|词缀|稀有机芯/)
})

test('manual distinguishes moving out of fire from stopping recovery or protected allies',()=>{
  assert.match(enemyAffixes.barrier.description,/3 秒.*半条护盾.*一次/)
  assert.match(enemyAffixes.volatile.description,/掩体.*火圈/)
  assert.match(enemyRoles.conch.summary,/罩内.*潮音螺/)
  assert.match(enemyRoles.jammer.summary,/行者技能.*冲刺/)
})

test('pickup prompts specify the action to take after applying a mark or building a charge',()=>{
  const tip=(gun,fork)=>fieldTechniques({gun},undefined,fork)
  assert.match(tip(0,'battery').primary,/第 3 发.*弱点/)
  assert.match(tip(13,'barrage').primary,/7 至 18 米/)
  assert.match(tip(15,'breach').primary,/开镜.*盾.*开火.*普通敌人/)
  assert.match(tip(17,'undertow').secondary,/三层.*远程/)
})
