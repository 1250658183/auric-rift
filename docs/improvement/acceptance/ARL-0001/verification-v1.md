# ARL-0001 独立回归 v1（2026-12-28）

## 结论

**verdict：not-tested；不是 accepted。** AC1、AC2、AC4 已有有效通过证据；AC3 的真实顶层失焦未成功产生，AC5 的既有 GPU composite 单测仍 skip，因此不能给所有当前项 overall pass。未发现本轮双指修复的权威射击回归。所有工具失败、异常轮次、原断言及未测边界保留；不把进程 exit 0 当作会话通过。

项目：`/Users/zhuxun/Expe/daily/auric-issue-1`。
证据根：`proof/improvement/ARL-0001-verification-v1/`（下文短路径均相对此目录，引用旧证据时注明）。
机器结论：`regression-review.json`；全部工具/证据及本文 SHA-256：`evidence-manifest.json`（不含自身）。

## 唯一被测版本及边界

仅运行 `proof/improvement/ARL-0001-v1/source/`：

- sourceHash：`04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`，229 项。
- buildHash：`1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`，26 项。
- source manifest 文件 SHA-256：`6e20d1b1bf77b4459b1b8e083be891ec74fc3fc6cc2bab4774563d1496580839`。
- build manifest 文件 SHA-256：`be030a3a673fb1408d823b80d8bf990b311acfb9ea00babe5520e388e7cca6f0`。

`tools/common.mjs` 从基线复制后仅更换冻结根、manifest 与 hash。每阶段/单测前后逐文件重算 SHA-256，按排序 `path + NUL + sha256 + LF` 重算 digest，全部一致；见所有 `hash-*.json`，最终 `hash-final-review.json`。node_modules 只复用已有链接，不安装依赖、不 build。

全部五个自有服务 cwd 都是冻结 source，HOST=127.0.0.1、PORT=0、PREFIX=/rift/；静态 public 在该版本启动时缓存。未运行当前工作树或旧 P0 服务。性能 → 初版浏览器 → 两次独立工具调整 → 短程/FULL → 关服 → 输入/全量单测，负载全部串行。没有修改游戏、tests、requirements、ledger、devlog、settings、AGENTS、依赖，没有任何 git 写入或远端操作。

## 逐 AC

### AC1 — pass：监听器所有权与边沿

独立 `node --test tests/inputs.test.js`：50 pass、0 fail、0 skip、exit 0。覆盖第二/重复 down、非最终 up/cancel/lostcapture、两种释放顺序、未知 ID、最终 cancel/lostcapture、reset/blur 和兼容 mouseup 隔离。真实浏览器的四个双指会话均满足首 down 一次 tap、B 加入没有新 tap、A up 后继续 native fire/held 且没有 release、最终 B up 恰一次 release、随后自动 lostcapture 没有补发。

证据：`serial-load/inputs.log`、`inputs-exit.json`、`browser-findings.json`、`touch-v1/{390x844,844x390}-{default-falcon,charge-catalog3}.json`。未知 ID、独立强制捕获丢失、全部 cancel 排列仅为单测，不冒充真实浏览器输入。

### AC2 — pass：真实 cycle 与权威结果

输入单测把真实 Controls.command 送入实际武器 cycle，50 项包含风隼、凝曜及 reset/blur 取消，没有 physics fallback。

真实浏览器严格用 A-up 后的 command n 与权威 ack 建立稳定区间，而非 dispatch 前即时快照：

| 视口/武器 | 已消费 post-up held 命令数 | 稳定权威区间 | 最终 up |
| --- | --- | --- | --- |
| 390×844 风隼 | 54 | ack 42→84，shots 7→14，ammo 23→16，持续 weaponHeld | native release 1 次；随后权威平台停止 |
| 844×390 风隼 | 54 | ack 39→84，shots 6→14，ammo 24→16，持续 weaponHeld | native release 1 次；随后权威平台停止 |
| 390×844 凝曜 | 53 | 始终 charging/weaponHeld，shots 0、ammo 6 | shots 1、ammo 5，停止 charging |
| 844×390 凝曜 | 53 | 始终 charging/weaponHeld，shots 0、ammo 6 | shots 1、ammo 5，停止 charging |

风隼稳定区间远超过至少三条已消费命令和至少两发增量要求，不能用一发 queued 旧命令假通过。最终停止同样依据 release 被 ack 消费后的稳定平台，允许在途输入，不声称即时快照相等。

最后一次 local-only 工具的两个凝曜会话：真实单指按放均 shots 0→1、ammo 6→5；随后原生 touchCancel 和实际 Escape 菜单 reset 均保持 shots 1、ammo 5，无 charging/weaponHeld，无 native release。菜单 reset 先等待权威取消，再原生取消旧接触，未注入游戏状态。真实顶层 blur 没产生，blur 的 cycle 通过仅来自输入单测。

证据：`browser-findings.json`、上述 `touch-v1/*.json`、`touch-adjusted2/{390x844,844x390}-charge-catalog3.json`、`serial-load/inputs.log`。

### AC3 — not-tested：局部回归大部分通过，真实失焦有缺口

有效通过项：1280×800 真实鼠标主射/释放、ADS hold/toggle 两会话；触屏单指凝曜、独立 move/look/fire 三接触、ADS toggle（竖屏）/hold（横屏）、横屏双 ADS 所有权、地图按住/松开、切枪和标记实际按钮可达；两个视口的原生取消及菜单 reset 不补射。

**not-tested：** 实际顶层 window blur。第一次用另一自有页切焦、最后用自有 Chrome 窗口最小化/恢复，均未得到所需顶层可信 blur。最终严格记录 `targetWindow`，两次均无目标事件；其后正常 touchEnd 的一发/扣弹不能解释为 blur 实现失败，也绝不能改成通过。原始 `local_actualBlurNoShot=false` 和会话 fail 保留。实际自然拾取优先场景未采集；单测中的拾取/救援优先通过。触屏兼容鼠标隔离、reset 清空全部所有者的完整枚举明确为单测证据。

证据：`touch-v1/1280x800-desktop-{hold,toggle}-default-falcon.json`、`touch-adjusted2/*.json`、`browser-findings.json`、`serial-load/inputs.log`。

### AC4 — pass：真实 headed Chrome 双指对照

Chrome 159.0.8154.113，真实 ANGLE Metal；触屏模拟390×844、844×390，桌面1280×800。通过原生 GUI 配装风隼 catalog0 / 凝曜 catalog3；凝曜下拉为 Home、一次 ArrowDown、Tab，跳过 disabled 1/2。三个普通公开 WS peers 仅正常 join/ready/leave；未给 native-host socket 发 commands，未用 dispatchEvent/selectOption/production window.app、夹具或 HP/位置注入。

实际 fire 按钮上 native CDP touchStart A → touchStart A/B → touchEnd [A] → touchEnd []。可信 pointerId 明确证明先 A up 而 B 保持；不沿用错误“剩余点”语义。原始 pointers、native commands、authority、inputs、实际资源 SHA-256、时序和 PNG 均保留。四个初版会话的**核心双指检查全部通过**，其整会话 status 仍因局部工具问题为 fail，未覆盖原失败。

故障对照仍为 `docs/improvement/acceptance/ARL-0001/baseline.md` 与 `proof/improvement/ARL-0001-baseline/`。P0 两视口的提前 release/凝曜 0→1 shots、6→5 ammo，以及风隼 ack 后平台保留；P0 原即时快照相等断言的 failure 未改、没有重跑旧 P0。

26 张实际 PNG（性能3、初版16、调整1为3、调整2为4）全部逐张 Read，包括失败场景。房间/邀请区域有实际遮罩，未见 token/房间泄露。竖屏军械库图只显示槽2/3，不单凭该图证明槽1；槽1另有实际 UI 值与权威 loadout。见 `visual-review.json`。

### AC5 — not-tested：规定负载/版本通过，但一个既有 GPU 单测仍未测

- 短程四席：原冻结 `tests/online.js`，显式 GAME_URL，默认 pilot，exit 0，7.735s。房间独立/席位上限/authority/主机迁移/重连/加载屏障原断言通过。
- FULL=1：同一自有冻结服务、原脚本、没有 HUNT/PASS/截短，原14分钟上限不变。实际301.387s、exit 0、watchdog 未触发；Final won zone3、20据点、四区、同步结局、七祝福/三升级、困难重开原断言通过。是普通公开 WS 模拟玩家，不是真人通关。
- 服务关闭后独立输入50 pass；`node --test --test-concurrency=2 tests/*.test.js` 总1093，1092 pass、0 fail、**1 skip**，exit 0，30.907s。既有 `WebGL composite produces distinct regions while preserving red and weakpoint pixels` GPU 项未测；不称1093全通过，Metal浏览器也不替代该像素单测。
- 开发者既有 `proof/improvement/ARL-0001-development/{target-01,full-01,build-01}.log` 已读：50/1092 pass、1 GPU skip、build EXIT=0。QA 未重建冻结版。

证据：`serial-load/online-{short,full}.log`、各 invocation/exit、`serial-load/{inputs,all-tests}.log`、`serial-load/summary.json`、`performance-comparison.json`、`hash-final-review.json`。

## 三轮原方法性能预算

直接执行主项目 `tests/improvement/benchmark.mjs`，未修改方法或原断言；执行内容副本为 `tools/benchmark-executed.mjs`。显式 GAME_URL、OUT、SOURCE_HASH、绝对 BUILD_MANIFEST，1280×800/high/英雄1/四席/3秒预热/10秒采样，同服务与同 Chrome/context，首轮冷、后两轮热。

| 后测轮 | 原断言 | RAF p95/p99 ms | snapshot p95/p99 ms | shots 增量 |
| --- | --- | --- | --- | --- |
| 1 | pass | 34.700/35.200 | 51.421/61.562 | 39 |
| 2 | pass | 34.900/35.100 | 63.265/64.381 | 39 |
| 3 | pass | 34.400/35.000 | 51.474/52.210 | 39 |

| 指标 | P0 中位 | v1 中位 | 预算上限 | 结果 |
| --- | --- | --- | --- | --- |
| RAF p95 ms | 35.000 | 34.700 | 40.250（+15%） | pass |
| snapshot p95 ms | 69.078 | 51.474 | 75.9858（+10%） | pass |
| 实际请求 gzip level8 bytes | 3518439 | 3518495 | 4222126.8（+20%） | pass |

三轮各25个实际请求资源逐项匹配冻结构建，无页面/资源/socket/context错误、退出确认通过。gzip增加56 bytes。P0 source/build 为 `1f6e3833920417b303cdb25f65544dc603ee98f5156a6eb81f070d511d394c98` / `2ef155d2dc46fa47792723dd716abc4d3f82f983e6fc38995887e199f56b2538`。比较 JSON 同时绑定双方 hash 和原 summary 文件 hash，保留双方全部rounds/outlier（含 P0 snapshot p99 87.748ms），不删除异常值。RAF 是调度间隔而非 GPU 执行时间；不称60FPS或自然场景完全一致。

## 工具失败、清理及剩余范围

独立工具最多两次调整，全部新文件/新目录，未覆盖 baseline 工具或证据：

1. `touch-v1/`：地图错误 DOM 选择器；多触点菜单点击/旧接触结束干扰菜单，凝曜 local 部分未完成。双指核心及桌面两会话有效。
2. `touch-adjusted1/`：改为实际 Escape 与 `#play.chart`，仍过早读地图松开；取消事件因捕获 target 没有 data-key，不能靠 target 判断 owner；某一晚期截图主机死亡，不能当切枪通过；页切焦捕获到了元素 blur，不足以证明顶层失焦。
3. `touch-adjusted2/`：最后调整，仅 fresh local-only 会话，不冒充再次跑双指。改用已记录 pointer activeBefore 所有权、等待地图下一渲染、先确认菜单 reset 权威取消再清理旧触点，并严格区分顶层 blur。除无法产生顶层 blur 外，当前局部断言通过。两个凝曜原始 fail 仍保留，不再调整工具、不修改游戏。

`process-closure.json` 与五个 `server.log.cleanup.json` 记录所有自有服务和在线/CPU child 的退出、最终精确 PID 已不存在。性能/三个浏览器驱动均等待自身 browser.close 完成；Chrome OS PID 未单独记录，关闭证据是已等待的 API 与原日志/summary，不声称额外 OS PID 审计。只停止本次自有 child/Chrome，没有停止其它进程。

真实失焦边界、自然GUI拾取优先、既有 GPU composite skip 为未测限制；真机/Safari、主观音效、自然真人通关、60FPS、远端发布和三方最终 accepted 均未证明。这份报告仅独立 regression 结论，不能替协调者或研究方最终接受。
