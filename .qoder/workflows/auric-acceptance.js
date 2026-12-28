export const meta = {
  name: 'auric-acceptance',
  description: '两名独立研究者按冻结需求、实际源码和原始QA证据交叉验收本地改进，不自动关闭问题',
  phases: [{ title: 'CrossReview' }]
}
const relative = p => typeof p==='string' && p.length>0 && !p.startsWith('/') && !p.includes('\\') && !/[\u0000-\u001f]/.test(p) && p.split('/').every(s=>s && s!=='.' && s!=='..')
const roles = ['combat','buildcraft','encounter']
if (!args || !Array.isArray(args.reviewers) || args.reviewers.length!==2 || new Set(args.reviewers.map(r=>r.role)).size!==2 || !args.reviewers.every(r=>roles.includes(r.role) && relative(r.agentFile) && relative(r.document))) throw Error('Two distinct research roles with relative assets required')
const required = args.requiredCriteria
if (!Array.isArray(required) || !required.length || new Set(required).size!==required.length || !required.every(c=>/^AC[1-9]\d*$/.test(c))) throw Error('Frozen criterion IDs required')
if (!Array.isArray(args.sourceFiles) || !args.sourceFiles.length || !args.sourceFiles.every(relative) || !relative(args.qaReport) || !relative(args.qaReview) || !Array.isArray(args.priorReports) || !args.priorReports.every(relative) || typeof args.reviewContext!=='string' || !args.reviewContext.trim()) throw Error('Coordinator-frozen scope and evidence paths required')
if (!args.version || !/^[a-f0-9]{64}$/.test(args.version.sourceHash) || !/^[a-f0-9]{64}$/.test(args.version.buildHash) || !relative(args.version.sourceManifest) || !relative(args.version.buildManifest)) throw Error('Frozen manifests and hashes required')
phase('CrossReview')
const results = await parallel(args.reviewers.map(r => () => {
  const schema = {
    type:'object', additionalProperties:false,
    properties:{
      role:{type:'string',enum:[r.role]}, document:{type:'string',enum:[r.document]},
      verdict:{type:'string',enum:['pass','fail','not-tested']},
      sourceHash:{type:'string',enum:[args.version.sourceHash]}, buildHash:{type:'string',enum:[args.version.buildHash]},
      checks:{type:'array',minItems:required.length,maxItems:required.length,items:{
        type:'object',additionalProperties:false,
        properties:{criterion:{type:'string',enum:required},result:{type:'string',enum:['pass','fail','not-tested']},evidence:{type:'array',minItems:1,items:{type:'string'}},rationale:{type:'string'}},
        required:['criterion','result','evidence','rationale']
      }},
      limitations:{type:'array',items:{type:'string'}}
    },required:['role','document','verdict','sourceHash','buildHash','checks','limitations']
  }
  return agent(`你是独立${r.role}研究验收者，不是开发者或实测QA。用户已授权三轮本地研究—开发—独立验收，本次只交叉验收${args.issue}，不研究下一轮、不自动关闭问题。根目录 ${args.root}。先Read ${r.agentFile}、docs/improvement/README.md、docs/improvement/issues/${args.issue}.md及docs/improvement/requirements/${args.issue}.md。
只允许写你的 ${r.document}，不得修改游戏/tests、需求、台账、他人文档、settings/permissions/AGENTS。不得Bash、Agent、Workflow、启动测试/浏览器/服务/负载、提交或远端操作。每项如实pass/fail/not-tested；缺证据不能猜通过，不能多数票覆盖客观失败。
唯一版本 ${JSON.stringify(args.version)}。Read两份manifest，按其root读取真实冻结源码，不以当前工作树或旧Git HEAD替代。完整读取这些指定小文件/关键函数及真实调用链：${args.sourceFiles.join(', ')}。冻结标准ID仅为${required.join(', ')}；逐项核对完整需求，不增加或降低标准。协调者冻结的具体审查范围与反证如下：
${args.reviewContext}
Read独立QA报告 ${args.qaReport} 与结构化review ${args.qaReview}；此前报告 ${args.priorReports.join(', ') || '无'}。再读取每项引用的实际原始JSON/log，不仅采信摘要。区分自然GUI输入、辅助夹具、公开WS模拟玩家和单测；没有真实运行的项目不能记通过，失败或not-tested只能由实际新证据补齐，不改写旧记录。
核对开发者针对性/全量/构建日志、独立单测、四席短程/FULL与三轮性能/版本证据，以本项需求规定为准。保留冷热缓存、异常和既有GPU skip；约35ms RAF不是60FPS，模拟玩家FULL不是自然四真人通关。若本项涉及UI，抽读至少两张对应真实PNG并说明你实际抽查与QA全图检查的区别；图像不单独证明时序/权威/命令。隐私遮罩、失败链、进程收尾和版本不符均须反证审查。
写${r.document}：唯一版本、每项裸AC ID的证据/理由、方法、失败/补验链、未证明事项和独立结论。随后按schema返回role=${r.role}、document=${r.document}、verdict、两个hash、恰覆盖每项裸AC ID一次的checks和limitations；证据必须是真实项目相对路径。只有全部冻结标准有有效证据才pass，否则如实fail/not-tested。不得伪造实测、原始记录或最终accepted。`,{label:`accept:${r.role}`,phase:'CrossReview',agentType:'general-purpose',schema})
}))
const valid = (r,i) => r && r.role===args.reviewers[i].role && r.document===args.reviewers[i].document && r.sourceHash===args.version.sourceHash && r.buildHash===args.version.buildHash && r.checks.length===required.length && new Set(r.checks.map(c=>c.criterion)).size===required.length && r.checks.every(c=>required.includes(c.criterion) && c.evidence.length>0 && c.evidence.every(relative))
return {
  issue:args.issue,round:args.round,
  complete:results.length===2 && results.every(valid),
  readyForCoordinator:results.length===2 && results.every((r,i)=>valid(r,i) && r.verdict==='pass' && r.checks.every(c=>c.result==='pass')),
  results,failedRoles:args.reviewers.filter((r,i)=>!valid(results[i],i)).map(r=>r.role),
  scope:'Research cross-review only; QA and coordinator ledger gate still required; no auto-acceptance'
}
