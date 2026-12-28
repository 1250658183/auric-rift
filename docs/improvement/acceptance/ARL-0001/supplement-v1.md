# ARL-0001 v1 独立 QA 补验（2026-12-28）

## 结论与唯一范围

**regression verdict：pass；不是 accepted。** 本轮只补原 GPU 像素单测与真实顶层 Window blur 两项。原 GPU 单条 cinema suite 启用后 14 pass、0 fail、0 skip；390×844、844×390 两个凝曜真实失焦会话均通过。其余 AC 引用同冻结版本前轮有效证据，不重跑已通过的 FULL、性能、双指、桌面或输入单测，不以多数票覆盖历史失败。

项目：`/Users/zhuxun/Expe/daily/auric-issue-1`。新增证据根：`proof/improvement/ARL-0001-supplement-v1/`（下文新证据短路径均相对该根）；机器结论：`regression-review.json`。旧 `docs/improvement/acceptance/ARL-0001/verification-v1.md`、旧 `regression-review.json` 的 not-tested、所有原 fail、GPU skip、页切焦/最小化失败全部原样保留。本轮第一次 OS 失焦尝试亦保留 not-tested；补验不是对旧文件的改写。

仅被测 `proof/improvement/ARL-0001-v1/source/`：

- sourceHash：`04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`，229 项。
- buildHash：`1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`，26 项。
- source/build manifest 文件 SHA-256 分别为 `6e20d1b1bf77b4459b1b8e083be891ec74fc3fc6cc2bab4774563d1496580839`、`be030a3a673fb1408d823b80d8bf990b311acfb9ea00babe5520e388e7cca6f0`。

复用前轮 `common.mjs`，只将新副本的证据输出根改至补验目录。GPU 前后、两次 blur 方法前后及最终逐项重算文件与排序 digest，全为 229/26、零不符；见 `hash-*.json`、`hash-final-supplement.json`。既有 node_modules 链接仅复用，不安装、不构建。前轮 evidence-manifest 的 122 个文件全部重新核对 SHA-256，零不符，见 `old-record-integrity.json`。

仅写本补验文档及新补验目录（工具位于 tools）；没有修改游戏/tests、旧 QA、requirements、ledger、devlog、settings、permissions、AGENTS 或依赖，没有 git 写入或远端操作。GPU 与浏览器阶段串行；A 自有 Chrome 消失后才启动 B。

## A：原 GPU 像素测试 — pass

核对 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` 后，从唯一冻结 source 执行：

```sh
CINEMA_GPU_TEST=1 CHROME_BIN='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test tests/cinema.test.js
```

原 `tests/cinema.test.js:194-结束` 字节未变：执行前后 SHA-256 均为 `8b7e518d60480516804ae2aa9d761f7781c72cdf5af396d28ccabdea09f51d32`。保留原 `skip:!process.env.CINEMA_GPU_TEST`、esbuild `write:false`、Darwin headed Chrome/Metal、真实 shader/readPixels 及所有断言，没有降断言或替换测试。

原 GPU 项 `WebGL composite produces distinct regions while preserving red and weakpoint pixels` 是 TAP `ok 14`，实际约 2402.13 ms；单条 cinema suite 为 14 pass、0 fail、0 skip，exit 0，约 2480.00 ms。原 Darwin 测试本身断言 ANGLE Metal 且非 SwiftShader/llvmpipe/software；原区域区分、两种分辨率 scale、红色/弱点保护、单 texel 轮廓像素断言均被实际执行。

**旧全量仍是 1092 pass + 1 skip；不是旧 suite 变成 1093 pass，也没有本轮全量重跑。** 本次独立启用原像素项补足该唯一 skip 的覆盖缺口，不能将浏览器 GPU 名称代替像素单测。

证据：`gpu-invocation.json`、完整 `gpu.stdout.log` / `gpu.stderr.log`、`gpu-result.json`（stdout、stderr、exit 分开保留）、`gpu-process-closure.json`、`tools/gpu-run.mjs`。原测试 finally 等待 browser.close；采集其自有子树 PID，测试退出后无剩余自有 PID。

## B：真实 OS 前台 → Window blur → 恢复 → 原触点晚到 up — pass

### 实际方法及保留的失败

只从冻结 source 启动自有 HOST=127.0.0.1、PORT=0、PREFIX=/rift/ 服务，检查原 health；实际静态请求逐项匹配冻结 build。复用前轮已验证 GUI create/loadout/four-seat/ready 和被动网络观察路径，不运行全部 local 回归。

凝曜由原生下拉 Home、一次 ArrowDown、Tab 选择 catalog3，实际验证 catalog1/2 disabled。三个普通公开 WS peers 仅 join/ready/leave；原生 host 通过 GUI create/start/loadout/自动 ready。没有向 native-host socket 发 commands、没有 dispatchEvent/window.app、没有 HP/位置/physics 注入。仅 CDP 原生 Input.dispatchTouchEvent 在真实 fire 按钮开始 A、加入 B；这里不重验非最终 up 的双指核心。

从 browser CDP `SystemInfo.getProcessInfo` 取唯一自有 browser PID，`Browser.getWindowForTarget` 取自有窗口。用固定可信 `tools/appkit.js` 经 `/usr/bin/osascript -l JavaScript`，通过参数传该 PID，AppKit `NSRunningApplication.activateWithOptions(2)` 激活精确自有 Chrome；每次先确认其确为 NSWorkspace frontmost，再开始充能。激活现有 Finder 造成 app 失焦，等待被动监听到可信且 `e.target===window` 的 blur，然后恢复精确自有 Chrome，最终恢复最初前台应用。

第一次尝试 `tools/blur-only.mjs`：OS 前台确实 Chrome→Finder，但没有目标 Window blur；`blur-summary.json` 与 `390x844-charge-catalog3.json` 原样为 **not-tested**，不是实现失败、不是通过。其 native held/charging 未取消的原日志和失败截图保留。

唯一一次独立工具调整：定位已有 Playwright `lib/coreBundle.js:37044-37050` 默认调用 `Emulation.setFocusEmulationEnabled({enabled:true})`，使页面保持焦点，掩盖真实 OS 切换。新 `tools/blur-adjusted.mjs` 仅在自有页将该仿真置 false，另确认实际 `document.hasFocus()`，移除自动化覆盖；不派发/伪造 focus 或 blur、不改任何游戏断言。方法出处、原实现精确范围及依赖 SHA-256 保存在 `blur-adjusted/method-adjustment.json`。此后不再调整或重复尝试。

### 两个视口的实测链路

调整后的 Chrome 159.0.8154.113、实际 ANGLE Metal；自有 browser PID 74970。两会话原生 fire down 后，权威均 charging=true、weaponHeld=true、shots=0、槽1 ammo=6；可信 blur 到来时原两个 fire pointer 仍活跃，之前没有 pointerup/cancel，排除预先取消触点冒充 blur。

| 视口 | 自有窗口 / fire pointerId | 可信目标 blur → focus（页面 ms） | native held → cleared command n | 首个已消费清空 command 的 authority ack | 返回后 / 晚到 up 后清空命令数 | 最终权威 |
| --- | --- | --- | --- | --- | --- | --- |
| 390×844 | 1396524238 / 10、11 | 4235.1 → 4402.2 | 49 → 50（CDP 间隔31.881 ms） | 50 | 6 / 14 | ack89；shots0、ammo6；charging/weaponHeld=false |
| 844×390 | 1396524240 / 11、12 | 4037.8 → 4163.4 | 42 → 43（CDP 间隔33.623 ms） | 43 | 6 / 14 | ack76；shots0、ammo6；charging/weaponHeld=false |

两边目标 blur/focus 都是 `isTrusted=true` 且 `targetWindow=true`，与此前元素 blur 明确区分。Finder 的 frontmost PID 849 与自有 Chrome PID 状态均保存；API activate 的瞬时 after 可能仍为旧 PID，因此使用后续 status 确认，而不只靠 activate 返回值。

保留失焦前已在途 held frames，不声称 CDP 收到事件的瞬间所有旧命令都已消失。native stream 实际转为清空：竖屏 n50、横屏 n43 起不再有 fire/held/release；其明确清空 command 被 authority ack 消费后 charging/weaponHeld 消失、零 shot/零花弹。恢复 OS 前台后，首个新采样 command 分别 n72/n59，晚到原 A/B 的 `touchEnd []` 前各6条均无 fire/held/release；原触点晚到 up 后各14条仍无 release，稳定权威保持0发/6弹。

**通过依据包含客户端真实清空 command + authority ack + 恢复后仍不 held + 原触点晚到 up 不 release；不是仅凭服务器 idle 超时或只有 charging 超时消失。** 可信 native pointers、原始 inputs、commands、authority、ack、focus 观察、OS PID 状态和资源 hashes 全部保留。两个会话各15个原检查均 true、status pass，驱动 exit 0；没有用进程 exit 0 替代会话检查。

证据：`blur-adjusted/{390x844,844x390}-charge-catalog3.json`、`blur-adjusted/blur-summary.json`、`blur-adjusted/blur.stdout.log` / `blur.stderr.log`、`blur-adjusted/blur-exit.json`、`blur-findings.json`、`blur-tool-provenance.json`、两个方法的所有 tools 与原失败日志。

## 逐条 AC1–AC5

### AC1 — pass；本轮不重跑

引用前轮独立输入单测50 pass/0 fail/0 skip，以及四个有效 headed 双指核心会话：首次 down 一次 tap，B 加入无新 tap；非最终 up 继续 held、无 release；最终 up 恰一次 release；重复 lostcapture 不补发。非最终 cancel/lostcapture、未知 ID、全部取消排列属于真实 Controls 监听器单测，不冒充本轮原生浏览器枚举。

证据：`proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`、`serial-load/inputs-exit.json`、`browser-findings.json`、`touch-v1/{390x844,844x390}-{default-falcon,charge-catalog3}.json`（后三类短路径均属于前轮证据根）。本轮补验只开始 A/B 以建立真实 blur 前条件，不再次证明非最终 up。

### AC2 — pass；核心引用，真实 blur 新增

前轮输入测试把真实 Controls.command 送入实际 cycle，无 physics fallback。前轮权威稳定区间：风隼竖屏 ack42→84、shots7→14、ammo23→16；横屏 ack39→84、shots6→14、ammo24→16；凝曜两视口非最终 up 始终 charging、shots0/ammo6，最终 up 恰 shots1/ammo5。稳定区间由已消费 command n 与 ack 建立，非即时旧快照假通过。前轮实际单指、native touchCancel、Escape 菜单 reset 不补射继续有效。

新增本轮真实顶层 blur：两个原触点仍在 fire 时失焦，明确清空 native command 被权威消费，恢复及晚到 up 无 release、shots0/ammo6。AC2 的 blur/cycle 现在同时有原单测与真实浏览器证据。

证据：前轮 `serial-load/inputs.log`、`browser-findings.json`、上述 `touch-v1/*.json`、`touch-adjusted2/*.json`；新增 `proof/improvement/ARL-0001-supplement-v1/blur-findings.json`、`blur-adjusted/*.json`。旧 local_actualBlurNoShot=false 不改。

### AC3 — pass；局部有效证据引用，真实顶层 blur 缺口补足

继续引用前轮1280×800真实鼠标主射/释放、ADS hold/toggle；触屏单指凝曜、独立 move/look/fire、竖屏 ADS toggle、横屏 ADS hold/双 ADS 所有权、实际地图、切枪、标记；两个视口 native cancel 与 Escape reset。兼容 mouseup、触点清空完整枚举、拾取/救援优先明确仍是单测证据。

本轮新增可信顶层 Window blur 与实际 refocus，清空命令、权威取消及最后原 up 不补射链路通过，补足原 AC3 的唯一当前阻断缺口。自然 GUI 拾取优先场景前轮未采集，本轮也未采集，继续标记 not-tested；不声称每个局部项目都重新 GUI 实测。前轮页切焦/最小化无顶层 blur 的原失败仍有效描述旧工具覆盖，不被覆盖。

证据：`proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-{hold,toggle}-default-falcon.json`、`touch-adjusted2/*.json`、`browser-findings.json`、`serial-load/inputs.log`；本轮 `blur-adjusted/{390x844,844x390}-charge-catalog3.json`、`blur-findings.json`、`visual-review.json`。

### AC4 — pass；前轮真实双指对照不重跑

前轮 Chrome/Metal 的390×844、844×390两武器四会话，原生 GUI 配装、真实 fire A→A/B→A up/B保持→最终up，可信 pointer IDs、原生 command、authority、ack、截图均有效。前轮四个整会话仍因局部工具问题为 fail，不能把其有效核心通过改写成整会话 pass。P0提前 release/提前凝曜射击与扣弹故障对照继续引用，原失败未改、不重跑。

本轮实际截图9张（初尝试3、唯一调整6）均逐张 Read；房间/邀请/token 区域有截图 mask，未见泄露。竖屏军械库截图只显示槽2/3，不能单凭图证明槽1；槽1由原生 UI 值、disabled 信息、权威 loadout3/ammo6另证。横屏图可见凝曜；所有成功战斗图显示6/6，首尝试失败图亦保留，不拿截图替代命令/权威判断。见本轮 `visual-review.json`。

证据：`proof/improvement/ARL-0001-verification-v1/browser-findings.json`、`touch-v1/*.json`、`visual-review.json`；`docs/improvement/acceptance/ARL-0001/baseline.md`、`proof/improvement/ARL-0001-baseline/`；本轮所有实际 PNG 与 `visual-review.json`。

### AC5 — pass；原全量唯一 GPU skip 新增独立启用覆盖

本轮不重跑前轮短程四席/FULL/性能/输入/全量，不 rebuild。前轮原 `tests/online.js` 普通 WS 四席短程7.735s exit0，FULL=1原301.387s exit0、未截短、watchdog未触发，原 Final won zone3/20据点/四区/同步结局等断言通过。是模拟玩家，不是真人自然通关。

前轮独立输入50 pass；全量总1093、1092 pass/0 fail/**1 skip**、exit0约30.907s，仍原样。前轮开发者 target/full/build 原证据仍引用。此次 A 将同冻结 source 的原 GPU 像素项启用，独立单条 cinema suite14 pass/0 skip；不存在“本轮1093 pass全量”声明。

性能引用原方法前后三轮串行结果，不重测、不删除异常：RAF p95中位P0 35.000→v1 34.700ms，上限40.250；snapshot p95 69.078→51.474ms，上限75.9858；实际gzip level8 3518439→3518495 bytes，上限4222126.8。三预算 pass，gzip增56 bytes。RAF为调度间隔，不称GPU执行时间或60FPS。

新增 hash 全阶段一致、旧122文件不变、原测试字节不变、GPU/B所有自有服务/Chrome停止及原前台恢复，满足本补验的独立回归版本闭环；不代替三方最终 accepted 或远端发布门禁。

证据：`proof/improvement/ARL-0001-verification-v1/serial-load/{online-short,online-full,all-tests,inputs}.log`、`serial-load/summary.json`、`performance-comparison.json`、`hash-final-review.json`、`process-closure.json`；`proof/improvement/ARL-0001-development/{target-01,full-01,build-01}.log`；新增 `gpu-result.json`、`gpu.stdout.log`、`hash-final-supplement.json`、`old-record-integrity.json`、`process-closure-final.json`。

## 清理、留痕与限制

`initial-frontmost.json` 在 A 前记录原前台 Terminal PID33048；每次 B结束恢复该原应用，不隐藏/关闭/点击任何个人窗口，不修改系统设置或 accessibility 权限。只激活精确自有 Chrome、现有 Finder及恢复原前台；所有自有 browser.close/server.stop均等待。A、B首尝试、B唯一调整的精确已知自有 PID 子树最终都不存在，见 `gpu-process-closure.json`、`blur-process-closure.json`、`blur-adjusted/blur-process-closure.json`、`process-closure-final.json`、两个 server.cleanup；未向其它进程发信号。

`evidence-manifest.json` 覆盖自身之外全部新 tools、日志、JSON、截图及本补验文档的 SHA-256；前轮原失败与首次新 not-tested 均纳入保留链路。新 verdict 仅针对指定冻结版本、两项补验及已有效 AC 证据的独立 regression 结论，不是多数票、不改台账、不最终 accepted。自然GUI拾取优先、真机/Safari、主观音效、自然真人通关、60FPS、远端发布仍未证明。
