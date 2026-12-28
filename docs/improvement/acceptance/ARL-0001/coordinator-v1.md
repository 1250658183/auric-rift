# ARL-0001 协调验收 v1

日期：2026-12-28。范围：冻结 AC1–AC5 的本地实现与验证，不是远端发布或完整游戏体验认证。

## 版本

- sourceManifest：`proof/improvement/ARL-0001-v1/source-manifest.json`
- sourceHash：`04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`
- buildManifest：`proof/improvement/ARL-0001-v1/build-manifest.json`
- buildHash：`1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`

协调者重新读取实际 Controls、冻结需求和两份完整交叉审查文档，核对此前已读的原始开发/QA日志与时序。关闭前重新计算两份清单 digest，冻结副本与当前工作树全部229项源码、26项构建均匹配，零不符；原始主树只读状态干净，local diff whitespace检查无错误。没有改游戏、测试或需求来通过验收。

## 三方独立审查

| 标准 | regression补验 | combat | buildcraft | 协调核对 |
| --- | --- | --- | --- | --- |
| AC1 所有权及边沿 | pass | pass | pass | 真实监听器组合测试与原生指针/命令一致 |
| AC2 真实武器cycle | pass | pass | pass | 风隼持续射击、凝曜最终唯一释放，取消不补射 |
| AC3 局部回归 | pass | pass | pass | 桌面/触屏/ADS与既有优先单测；真实Window blur补齐 |
| AC4 原生浏览器对照 | pass | pass | pass | headed Chrome三视口、真实UI配装及权威ack，P0反例保留 |
| AC5 全量/负载/版本 | pass | pass | pass | 开发与独立单测、GPU补验、短程/FULL、三轮性能及一致版本 |

- regression：`docs/improvement/acceptance/ARL-0001/supplement-v1.md`、`proof/improvement/ARL-0001-supplement-v1/regression-review.json`
- combat：`docs/improvement/acceptance/ARL-0001/combat-v1.md`
- buildcraft：`docs/improvement/acceptance/ARL-0001/buildcraft-v1.md`
- 结构化原返回及格式修正：`proof/improvement/ARL-0001-crossreview-v1/`

开发输入50/50；开发/独立全量均1092通过、0失败、1既有GPU跳过；构建exit0。后续原cinema测试启用现有GPU开关，独立14/14、0跳过，不改写旧全量。独立四席短程/FULL exit0，FULL约301.387秒，四区同步胜利及原完整断言通过。

性能沿用冻结方法前后各三轮、串行测量并保留所有异常。RAF p95中位35.0→34.7ms（上限40.25），snapshot p95中位69.078→51.474ms（上限75.9858），gzip3,518,439→3,518,495字节（上限4,222,126.8）；全部预算通过，不称60FPS或因果性能提升。

## 失败保留与格式处理

首验整体not-tested、touch-v1及调整会话fail、P0风隼即时断言failure、首次补验blur not-tested、旧全量GPU skip全部保持原字节与原结论。有效局部证据和新的GPU/可信Window blur补验补足冻结标准，不用多数票覆盖未解决失败。补验证据打包曾引用错误的inputs-exit路径，其原失败及纠正记录也保留。

初次交叉编排两人均pass，但complete/readyForCoordinator为false：combat返回绝对文档路径和带说明的AC标签。仅将精确指定根路径转换为对应项目相对路径，将五个已知标签映射为AC1–AC5；原返回、证据、理由、限制与verdict未改。重放原agent缓存后实际门禁为true，未重新进行研究、实测或改判失败。未知/重复/缺失AC、错误角色/路径/hash与fail/not-tested均不能因此通过。

协调者本次实际Read两张PNG：竖屏凝曜最终up弹药5/6、横屏真实blur恢复及晚到up后6/6；未见房间/邀请/token泄露。此前已抽看其他关键图；不冒称亲自看过QA的全部26+9张。截图不单独证明时序，具体行为依原生命令及权威ack。

## 结论与边界

协调判定：冻结AC1–AC5满足。实际后处理1个正例、15个拒绝例及台账结构校验通过后，已更新本地ARL-0001为accepted，completedRounds=1；证据为crossreview目录中的coordinator-checks.json与ledger-gate.json。验收结构校验不是游戏、身份、全部证据内容或安全审计证明。

自然GUI实体拾取优先仍not-tested，已有优先证据仅来自真实监听器单测；真机触屏/Safari、主观音效、自然四真人通关及60FPS均未证明。FULL是普通公开WebSocket模拟玩家。没有提交、推送、远端修改、部署、全局设置/权限/AGENTS变更，也不完成旧交付Goal。
