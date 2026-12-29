// node tests/art-results.mjs path/to/*.json
// Rows are server outcomes, columns are answers. Only aggregate cells leave
// this process. Never print paths, identifiers, notes or parser diagnostics.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as same} from 'node:util'

const variants={A:'原版',B:'近景模型精修',C:'动作与声音调整',D:'模型与反馈合并'}
const versions=Object.keys(variants)
const matrixLabels=['未命中','普通寄针','弱点未破招','破招','归巢']
const warningFrames=[0,36,36,19,0]
const permutation=(list,keys)=>Array.isArray(list)&&list.length===keys.length&&keys.every(k=>list.includes(k))
const blank=version=>({
  version,matrix:matrixLabels.map(()=>Array(5).fill(0)),correct:0,total:0,
  weakPointBlocked:0,weakPointUnclear:0,warningCount:0,warningMissed:0,
  warningUnclear:0,warningUndetected:0,warningFalsePositive:0
})

export function aggregate(records){
  if(!Array.isArray(records)||!records.length)throw Error('请提供盲测 JSON 文件。')
  const seen=new Set(),firstChoice={A:0,B:0,none:0},summaries=versions.map(blank)
  for(const [index,r] of records.entries()){
    const check=(ok,reason='记录不完整或格式错误')=>{
      if(!ok)throw Error('第 '+(index+1)+' 份'+reason)
    }
    check(r?.schema==='auric-rift.art-blind.v1'&&typeof r.id==='string'&&/^[a-f0-9]{16}$/.test(r.id))
    check(!seen.has(r.id),'记录编号重复')
    seen.add(r.id)
    check(permutation(r.firstOrder,['A','B'])&&r.firstChoice?.timeSeconds===.25)
    const {version,position}=r.firstChoice
    check(version===null?position===null:r.firstOrder.includes(version)&&position===r.firstOrder.indexOf(version)+1)
    firstChoice[version??'none']++
    check(Array.isArray(r.groups)&&permutation(r.groups.map(g=>g?.version),versions))
    check(Array.isArray(r.trials)&&r.trials.length===20&&same(r.matrixLabels,matrixLabels))
    check(same(r.variants,variants)&&typeof r.feedback==='string'&&r.feedback.length<=1200)
    const individual=versions.map(blank)
    for(const [i,g] of r.groups.entries()){
      check(permutation(g.segments,[0,1,2,3,4]))
      const k=versions.indexOf(g.version)
      for(const [j,row] of g.segments.entries()){
        const t=r.trials[5*i+j],col=matrixLabels.indexOf(t?.answer)
        check(t?.version===g.version&&t.group===i+1&&t.segment===row+1&&t.truth===matrixLabels[row]&&col>=0)
        check(t.warningFrames===warningFrames[row]&&['看到了','没看到','无法判断'].includes(t.groundWarning))
        check(['被遮挡','没被遮挡','无法判断'].includes(t.weakPoint)&&Number.isSafeInteger(t.restarts)&&t.restarts>=0)
        check(typeof t.note==='string'&&t.note.length<=160)
        for(const s of [individual[k],summaries[k]]){
          s.matrix[row][col]++;s.total++;s.correct+=row===col
          s.weakPointBlocked+=t.weakPoint==='被遮挡'
          s.weakPointUnclear+=t.weakPoint==='无法判断'
          if(t.warningFrames){
            s.warningCount++
            s.warningMissed+=t.groundWarning==='没看到'
            s.warningUnclear+=t.groundWarning==='无法判断'
            s.warningUndetected+=t.groundWarning!=='看到了'
          }else s.warningFalsePositive+=t.groundWarning==='看到了'
        }
      }
    }
    check(same(individual,r.summaries),'记录的统计与逐段判断不一致')
  }
  const percent=n=>Number((100*n/summaries[0].total).toFixed(2))
  for(const s of summaries){
    s.accuracyPercent=percent(s.correct)
    s.deltaVsAPoints=percent(s.correct-summaries[0].correct)
  }
  return {participants:seen.size,firstChoice,matrixLabels,summaries}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const records=process.argv.slice(2).map((file,i)=>{
      try{return JSON.parse(readFileSync(file,'utf8'))}
      catch{throw Error('第 '+(i+1)+' 份文件不可读或 JSON 无效')}
    })
    console.log(JSON.stringify(aggregate(records),null,2))
  }catch(error){console.error(error.message);process.exitCode=1}
}
