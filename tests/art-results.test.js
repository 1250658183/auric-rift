import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregate} from './art-results.mjs'

function record(choice='B',id='fedcba9876543210'){
  const variants={A:'原版',B:'近景模型精修',C:'动作与声音调整',D:'模型与反馈合并'}
  const matrixLabels=['未命中','普通寄针','弱点未破招','破招','归巢']
  const answers={A:[0,1,3,3,4],B:[0,4,4,3,4],C:[0,1,2,3,4],D:[0,1,2,3,4]}
  const groups=['D','A','C','B'].map(version=>({version,segments:[3,0,4,1,2]}))
  const trials=groups.flatMap(({version,segments},i)=>segments.map(row=>({
    version,group:i+1,segment:row+1,truth:matrixLabels[row],answer:matrixLabels[answers[version][row]],
    weakPoint:['被遮挡','无法判断','没被遮挡','没被遮挡','没被遮挡'][row],
    groundWarning:['看到了','没看到','无法判断','看到了','无法判断'][row],
    warningFrames:[0,36,36,19,0][row],note:'private annotation',restarts:0
  })))
  const summaries=Object.keys(variants).map((version,i)=>({
    version,matrix:answers[version].map(col=>matrixLabels.map((_,j)=>Number(col===j))),
    correct:[4,3,5,5][i],total:5,weakPointBlocked:1,weakPointUnclear:1,
    warningCount:3,warningMissed:1,warningUnclear:1,warningUndetected:2,warningFalsePositive:1
  }))
  const firstOrder=['B','A']
  return {schema:'auric-rift.art-blind.v1',id,groups,trials,summaries,variants,matrixLabels,
    firstOrder,firstChoice:{version:choice,position:choice?firstOrder.indexOf(choice)+1:null,timeSeconds:.25},
    feedback:'private comment'}
}

test('anonymous first looks are separate from shuffled four-way recognition trials',()=>{
  const r=aggregate([record(),record('A','1'.repeat(16)),record(null,'2'.repeat(16))])
  assert.equal(r.participants,3)
  assert.deepEqual(r.firstChoice,{A:1,B:1,none:1})
  assert.deepEqual(r.summaries.map(s=>[s.accuracyPercent,s.deltaVsAPoints]),[[80,0],[60,-20],[100,20],[100,20]])
  const [a]=r.summaries
  assert.deepEqual(a.matrix[2],[0,0,0,3,0])
  assert.deepEqual([a.total,a.correct,a.weakPointBlocked,a.weakPointUnclear],[15,12,3,3])
  assert.deepEqual([a.warningCount,a.warningMissed,a.warningUnclear,a.warningUndetected,a.warningFalsePositive],[9,3,3,6,3])
  assert.doesNotMatch(JSON.stringify(r),/private|fedcba9876543210|trials|feedback|note/)
})

test('empty, repeated, incomplete or inconsistent records fail without echoing the input',()=>{
  assert.throws(()=>aggregate([]))
  assert.throws(()=>aggregate([record(),record()]),/编号重复/)
  for(const corrupt of [
    r=>r.schema='bad',r=>r.id=null,r=>r.firstOrder.reverse(),r=>r.firstChoice.version='D',
    r=>r.groups[0].segments.fill(0),r=>r.groups.reverse(),r=>r.trials.pop(),
    r=>r.trials[0].warningFrames=0,r=>r.trials[0].answer='private',
    r=>r.trials[0].groundWarning=null,r=>r.trials[0].weakPoint='bad',
    r=>r.trials[0].restarts=-1,r=>r.summaries[1].correct++,r=>delete r.summaries
  ]){
    const r=record()
    corrupt(r)
    assert.throws(()=>aggregate([r]),error=>/^第 1 份/.test(error.message)&&!/private|fedcba/.test(error.message))
  }
})
