# 第1轮：已完成

日期：2026-12-28。目标：从战斗、构筑、遭遇/合作三维独立核对当前 P0，筛选最多两个有限范围的问题，而不是扩充功能数量。

## 基线与已发生事项

已核对并保存当前 P0 的223项源码和26项构建，指纹及恢复路径见 [baseline](../baseline.md)。原始主树只读；当前轮不提交、不推送、不部署。

五个项目角色和研究 workflow 已创建；三名独立研究者已并行启动，各自只写本轮 combat/buildcraft/encounter 研究文档。独立开发者并行实现台账只读校验与其单测，不修改游戏。协调者迁移锻造、拾取和性能驱动，去除机器绝对依赖和历史提交假设；资产创建不等于游戏验收。

## 选择与开发进度

研究返回五个候选，已核对报告实际存在、覆盖与限制。协调者选择ARL-0001触点射击所有权，冻结五项标准。ARL-0002/0003保留proposed供后轮复核；ARL-0004因缺可听对照暂缓，ARL-0005因即时HUD兜底和队列失效风险暂缓。

开发者已交付controls、inputs测试和独立开发记三文件。协调者读取实际代码并对照冻结P0：修改只涉及fire共享所有权、最终离开边沿与触屏兼容mouseup隔离，既有输入测试保留；新增真实Run玩家与生产cycle用例，不是physics替代实现。针对性/全量测试及构建尚未执行，台账状态为implementing，不是verifying或accepted。

独立QA已完成冻结P0前测，报告为`../acceptance/ARL-0001/baseline.md`。三轮原性能断言全部pass：RAF p95中位35.0ms、snapshot p95中位69.078ms，实际请求gzip 3,518,439字节；第三轮snapshot p99 87.748ms保留。两种触屏视口均实际产生A先up/B仍保持的双fire指针，凝曜出现native提前release和shots 0→1/ammo 6→5。风隼即时快照相等断言仍failure；另有release n与后续ack关联的shots/ammo平台证明停止held，不能改记整套基线pass。两次工具调整和所有失败保留，35张PNG由QA逐张检查；协调者已核对实际报告、JSON时序及凝曜三张截图。

前测自有Chrome/server关闭后，开发者独占CPU串行完成输入50/50、全量1092通过/1既有GPU跳过/0失败、构建exit0；协调者核对原始日志和devlog。指定WHAT注释在测试前删除，未发生失败修复。已用snapshot工具冻结 `proof/improvement/ARL-0001-v1/` 的229项源码/26项构建；sourceHash为 `04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`，buildHash为 `1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`，台账verifying及资产校验通过。

独立QA已获唯一运行时段，仅从冻结source启动服务，串行进行三轮性能、原生双触点/桌面与局部边界、四席短程/FULL及独立单测；代码/需求不变，只写自己的verification证据。原生浏览器修复对照是ARL-0001必须项，不能以合成监听器测试关闭。独立QA首验已返回 `../acceptance/ARL-0001/verification-v1.md`：核心双指/桌面、三轮性能预算、四席短程/FULL及独立50/1092单测通过，原有GPU项skip，真实顶层blur未产生，整体not-tested；全部工具失败和26张实际PNG保留。协调者已核对原始FULL/exit、双方性能比较、229/26最终hash和两张核心截图。

没有改判首验通过。协调者找到原cinema单测已有 `CINEMA_GPU_TEST` 开关，并委派新的独立补验QA：原测试启用GPU、仅自有Chrome获得实际OS前台后切出产生可信window blur；不改源码、测试或旧证据，不重跑已通过FULL/性能。补验已完成：原cinema GPU suite14/14无skip；两视口真实顶层blur、native清空command/authority ack、恢复后晚到up不补射通过。Playwright默认focus emulation掩盖真实OS失焦，补验仅关闭自有页的该仿真后获得可信目标事件，不改游戏；首个补验not-tested保留。QA补验pass但非accepted，协调者已核对原GPU TAP、可信focus/blur时序与两张成功PNG。9张补验图片由QA逐张查看。

combat与buildcraft两研究者已交付实际文档，逐AC均pass。首次编排complete=false是combat绝对文档路径与描述式AC标签导致；原输出和journal重试留痕保留。只规范化精确指定路径/五个已知标签，原verdict、证据、理由不动；相同agent调用缓存重放实际12ms返回complete/readyForCoordinator=true。后处理1个正例及15个拒绝例通过，未知/重复/缺失AC、角色/hash/路径错误及fail/not-tested不放行。

协调者重新核对实际源码、需求、完整两份审查和此前原始QA链，当前/冻结229源码与26构建全部匹配。实际三方regression+combat+buildcraft覆盖AC1–5，通过validateLedger后才更新ARL-0001 accepted、completedRounds=1。验收汇总为 `../acceptance/ARL-0001/coordinator-v1.md`；原/规范输出、格式检查、指纹与台账门禁位于 `proof/improvement/ARL-0001-crossreview-v1/`。原始主树干净，未提交/推送/部署。

## 结论与后续

第1轮已完成一个有限范围改进及独立验收。自然GUI拾取、真机/Safari、主观音效、自然四真人通关与60FPS仍未证明，不由本轮接受外推；旧失败/skip不改写。第2轮重新研究并复核ARL-0002/0003等候选，不能直接把proposed当ready。
