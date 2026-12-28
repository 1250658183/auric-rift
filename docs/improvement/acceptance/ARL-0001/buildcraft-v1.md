# ARL-0001 v1 独立 buildcraft 验收（2026-12-28）

## 结论与权限边界

**buildcraft verdict：pass。AC1–AC5 均有同一冻结版本的有效证据；结论包含后续有效补验，不是首验整体通过，也不是最终 accepted。**

本记录仅对 ARL-0001 作独立研究交叉审查。本人只使用 Read、Grep、Glob 读取规范、冻结代码、原始 JSON/log 与抽样 PNG，并写本文件；没有运行测试、Chrome、GPU、服务或负载，没有重新计算 digest，没有修改游戏、tests、需求、他人验收文档、台账、设置或权限，没有提交或远端操作。运行结果来自独立 QA 的留痕，不冒充本人执行。最终三方结论核对、accepted/关闭问题仍由协调者负责。

## 唯一版本与审查方法

项目根：`/Users/zhuxun/Expe/daily/auric-issue-1`。以下证据路径均相对项目根。

- source manifest：`proof/improvement/ARL-0001-v1/source-manifest.json`；root：`proof/improvement/ARL-0001-v1/source`；229 项。
- sourceHash：`04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`。
- build manifest：`proof/improvement/ARL-0001-v1/build-manifest.json`；root：`proof/improvement/ARL-0001-v1/source/public`；26 项。
- buildHash：`1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`。

已读取角色 `.qoder/agents/auric-buildcraft-researcher.md`、`docs/improvement/README.md`、`docs/improvement/issues/ARL-0001.md` 与冻结 `docs/improvement/requirements/ARL-0001.md`。按 manifest root 完整阅读 Controls 与 inputs 测试，阅读真实 rules.cycle 和 main 的 command/预测/发送/ack 重放链；没有以当前工作树或旧 Git HEAD 替代冻结代码。

版本依据是两 manifest、协调者已完成的核验，以及实际读取的 `proof/improvement/ARL-0001-verification-v1/hash-final-review.json`、`proof/improvement/ARL-0001-supplement-v1/hash-final-supplement.json`：记录的 expected/declared/actual 均相同，229/26 项无 mismatch；node_modules 链接不计 digest。此处是只读核对记录，非本人重算。

另读取 P0 manifest 和冻结 Controls 作实现对照：P0 任意 fire pointerup 都设 release、任意该触点退出都清 held；v1 改为剩余 fire 所有者计数，并隔离触屏兼容 mouseup。两 manifest 中 `src/main.js`、`shared/rules.js`、`tests/cinema.test.js` 的文件 SHA-256 相同。Controls 内桌面、ADS、运动、其他按钮及 command 编码的既有路径经阅读核对，没有借本问题修改规则、协议、武器数值或换弹机制。

审查不只采信 QA 摘要：抽读原生输入与 pointerId、发出 commands、已消费 authority ack、shots/ammo/charging 原始区间；并核对输入/全量/GPU/构建/FULL 原日志。浏览器时序以 command n 与 authority ack 对齐，不把 dispatch 前后的旧即时 snapshot 当作因果证明，也不混用页面事件时间、CDP 时间与采集时间宣称精确延迟。

## 逐 AC 判定

### AC1 — pass：监听器所有权与边沿

证据：

- `proof/improvement/ARL-0001-v1/source/src/controls.js`（61–102、179–190）。
- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（239–350）。
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-default-falcon.json`。

理由：pointerdown 在写 Map 前检查是否已有 fire 所有者；只有首触点产生 tap，后续触点只保持 held。退出先删除实际 pointerId，再从剩余 Map 决定 held。非最终 up/cancel/lostcapture 均不生成 release；最终 up 生成一次 release；最终 cancel/lostcapture 删除未消费 fire tap，不补射。未知 ID 直接返回，重复 lostcapture 无边沿。command 消费后清 tap，保留连续 held 命令。

实际输入测试覆盖两种释放顺序、非最终/最终三类事件组合、第二触点在 tap 消费前后加入、重复/未知 ID、三 fire 与其他触点、快速最终 up/cancel。QA 原日志为 50 pass、0 fail、0 skip。原生浏览器抽查见可信 A=7、B=8 同为 fire，A up 后 activeAfter 只余 B，随后 A lostcapture 仍余 B，最终 B up 清空；与所有权实现一致。未知 ID、强制 lostcapture 及全部取消排列的穷举证据是监听器单测，不冒充浏览器全枚举。

### AC2 — pass：真实 Controls.command → 武器 cycle

证据：

- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（cycleHarness、384–498）。
- `proof/improvement/ARL-0001-v1/source/shared/rules.js`（268–344）。
- `proof/improvement/ARL-0001-v1/source/src/main.js`（306–348、415–487）。
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-default-falcon.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3.json`。

理由：测试导入真实 shared/rules 的 DT/cycle/FIRE，经真实 Run/join/start、实际 equippedGun 和 Controls.command 驱动，未用 physics fallback。风隼非最终事件后跨多个周期继续射击；凝曜保持 charging、不花弹，最终 up 仅一次 shot/一次扣弹，最终 cancel、reset、blur 和晚到事件不补射。真实 cycle 的 charged 射击条件为 release 且 charging，commit 先扣 ammo 再 shots++；未改先扣弹、武器/换弹规则。

main 固定 DT 获取 command，经 predict/cycle、pending/unsent 后发普通 commands(epoch/kit)，接收权威 ack 后过滤已消费 pending 并重放余命令；epoch/kit 改变会清队列并 reset。没有另一套伪造武器链。

浏览器原始对照：390 风隼非最终 up 后首命令 n32 仍 fire/held，无 release；已消费稳定区间 ack42→84，shots7→14、ammo23→16、weaponHeld=true。390 凝曜非最终后 ack83 仍 charging、shots0/ammo6，最终 ack121 为 shots1/ammo5；横屏凝曜最终 ack122 同为 1/5。native touchCancel 与实际菜单 reset 的局部原记录保持 shots1/ammo5，charging/held 清空。真实顶层 blur 的额外取消证据见 AC3，不将旧未产生 Window blur 的尝试算作取消通过。

### AC3 — pass：局部回归与真实失焦清理

证据：

- `proof/improvement/ARL-0001-v1/source/src/controls.js`。
- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（106–237、330–382、441–498）。
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-hold-default-falcon.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-toggle-default-falcon.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/844x390-charge-catalog3.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-findings.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/method-adjustment.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3.json`。

理由：触屏分支 mouseup 直接返回，不清活跃 fire/ADS；非触屏原 mouseup 路径保留。reset 清 touches、held/tap、摇杆、drag/adsDown、地图；既有 Window blur 调用 reset。输入测试实际覆盖桌面主射/释放与 ADS hold/toggle、单指、move/look/fire 独立、ADS hold 所有权、标记/地图/切枪、拾取优先及救援 held 路径、reset/blur 和晚到事件。两个桌面原 JSON status=pass，鼠标射击、唯一 release、停止和两种 ADS 检查通过；不能将桌面停止前排队命令仍产生的 shots 误判为释放失败。

touch-adjusted2 的单指凝曜、nativeCancel、实际菜单 reset、ADS、地图、切枪、标记局部证据有效，但凝曜整会话仍 fail，local_actualBlurNoShot=false；旧记录没有真实 targetWindow blur，因此该项旧判定是 not-tested，不是实现取消失败，也不据其正常最终 up 的一发来判 blur。

新补验只对自有页面解除 Playwright 默认 `Emulation.setFocusEmulationEnabled(true)` 覆盖，没有改游戏/依赖或伪造事件。原 A/B 同按时确认自有 Chrome PID74970 在 OS 前台，切到现有 Finder PID849，产生 trusted=true、targetWindow=true 的实际 blur，随后恢复精确自有 Chrome。

- 390×844：blur 时 fire IDs10/11 仍活跃；原 commands n49 fire/held → n50 无 fire/held/release；权威 ack50 charging=false、weaponHeld=false、shots0/ammo6。恢复后六条清空命令，原触点晚到 touchEnd 后十四条仍清空；最终 ack89 为 shots0/ammo6。
- 844×390：blur 时 IDs11/12 仍活跃；n42 fire/held → n43 清空；权威 ack43 取消且 shots0/ammo6；恢复后六条、晚到 up 后十四条无补射命令；最终 ack76 为 shots0/ammo6。

此链包含真实 OS 前台、可信 Window 事件、发出的清空 command、消费 ack 和原触点晚到 up；不是仅凭 server IDLE 超时。观察器的 activePointers 不是 Controls 内部 Map，blur 后观察器仍保留 A/B 不等于游戏未 reset。自然 GUI 拾取仍 not-tested；冻结 AC3 要求的拾取/救援优先已有真实监听器测试，不偷偷扩大为自然拾取通关验收。

### AC4 — pass：同冻结版本的真实浏览器与 P0 故障对照

证据：

- `docs/improvement/acceptance/ARL-0001/baseline.md`。
- `proof/improvement/baseline-p0/source-manifest.json`。
- `proof/improvement/ARL-0001-baseline/touch-adjusted2/390x844-default-falcon.json`。
- `proof/improvement/ARL-0001-baseline/touch-adjusted2/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-verification-v1/browser-findings.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-default-falcon.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-default-falcon.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-charge-catalog3.json`。
- `proof/improvement/ARL-0001-verification-v1/visual-review.json`。
- `proof/improvement/ARL-0001-supplement-v1/visual-review.json`。
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3-nonfinal-up-B-still-held.png`。
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3-returned-late-up-no-shot.png`。

理由：独立 QA 使用 headed Chrome159.0.8154.113、ANGLE Metal Apple M4，桌面1280×800及触屏模拟390×844/844×390。原生 Input.dispatchTouchEvent 到真实 fire 按钮，GUI 原生 select Home/一次 ArrowDown/Tab 配装 catalog3（跳过 disabled1/2），UI 值及权威 loadout 对应凝曜；风隼 catalog0。证据链为原生输入、可信 pointerId、普通发出 commands 和权威快照，不是 dispatchEvent、game/window.app 后门或注入 native-host socket commands。

390 风隼原输入 touchStart[A]、touchStart[A,B]、touchEnd[A] 确实抬 A、留 B；本 Chrome touchEnd 参数表示结束的点，不能用 [B] 冒充 A up。四个核心记录均有双 fire owners 与已消费命令：非最终 up 不发 release；风隼继续射击，凝曜不提前花弹；最终分别唯一 release n97（390风隼/凝曜、844风隼）及 n98（844凝曜）。风隼最终权威 ack122 为 shots16/ammo14、held=false；凝曜为 shots1/ammo5。整个 touch-v1 会话的 status 仍 fail，不把核心通过改写成整会话通过。

P0 sourceHash 为 `1f6e3833920417b303cdb25f65544dc603ee98f5156a6eb81f070d511d394c98`，buildHash 为 `2ef155d2dc46fa47792723dd716abc4d3f82f983e6fc38995887e199f56b2538`。已读关键 raw：风隼非最终 up 提前 release n32，B 仍按，权威 ack40/43/46/49 为 shots5/ammo25/held=false 平台；其原即时快照相等断言 authoritativeFireStops=false、status=failure 保留，附加 ack 平台不是覆写旧断言。P0 凝曜非最终 release n30，charging 从 true 变 false、shots0→1、ammo6→5，最终 up 不再增加，构成提前射击实证。与 v1 稳定窗口形成可判别对照，不用排队旧 shot 伪造连续性。

本人实际用 Read 抽查上述两张 PNG：竖屏核心图与横屏补验图均为实际战斗画面，可见三名队友、HUD6/6 与触控布局，未见房间/邀请/token 泄露。截图不单独证明 charging、pointer 所有权或零补射。QA 的 visual-review 另记录前轮26张、补验9张全部逐张 Read 与遮罩核对，含失败图；这是 QA 全图记录，不是本人看过全部图片。本人的两图抽查与其全图检查明确区分。竖屏军械库只显示槽2/3的图不能独立证明槽1配装，配装依据仍是 UI/native input/authority。

### AC5 — pass：输入/全量/构建、串行负载、性能预算与版本留痕

证据：

- `proof/improvement/ARL-0001-development/target-01.log`。
- `proof/improvement/ARL-0001-development/full-01.log`。
- `proof/improvement/ARL-0001-development/build-01.log`。
- `proof/improvement/ARL-0001-verification-v1/serial-load/summary.json`。
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`。
- `proof/improvement/ARL-0001-verification-v1/serial-load/all-tests.log`。
- `proof/improvement/ARL-0001-verification-v1/serial-load/online-short.log`。
- `proof/improvement/ARL-0001-verification-v1/serial-load/online-full.log`。
- `proof/improvement/ARL-0001-verification-v1/performance-comparison.json`。
- `proof/improvement/ARL-0001-v1/source/tests/cinema.test.js`。
- `proof/improvement/ARL-0001-supplement-v1/gpu-result.json`。
- `proof/improvement/ARL-0001-supplement-v1/gpu.stdout.log`。
- `proof/improvement/ARL-0001-v1/source-manifest.json`。
- `proof/improvement/ARL-0001-v1/build-manifest.json`。
- `proof/improvement/ARL-0001-verification-v1/hash-final-review.json`。
- `proof/improvement/ARL-0001-supplement-v1/hash-final-supplement.json`。
- `proof/improvement/ARL-0001-supplement-v1/old-record-integrity.json`。
- `proof/improvement/ARL-0001-supplement-v1/process-closure-final.json`。

理由：开发 target50 pass/0 skip，冻结前全量1092 pass/1 skip/0 fail，构建 EXIT=0；独立 QA 输入50 pass，全量同为1092 pass/1 skip，短程及 FULL code0、watchdog=false。原全量跳过的确是 WebGL composite GPU 项，未将总数1093冒称1093 pass。补验启用原 cinema 的 CINEMA_GPU_TEST 开关，原 tests 文件 SHA-256 前后不变、断言未降；原 shader/readPixels、区域差异、红色/弱点保护、两个 scale 与单 texel 边缘断言实际执行。新增独立 cinema 日志为14 pass、0 fail、0 skip（GPU为 ok14），补足未测项，但不覆写旧全量 skip。

FULL 原日志四席普通 WS 模拟玩家，20个 Sites、四区 Guardians（0/2/1/3）、Final won3 t298.9，以及七祝福、三武器升级、hard重启检查通过；这是本轮模拟玩家 FULL，不是自然真人通关。串行 summary 记录 Chrome 关闭后才 online、服务器停止后才 CPU；补验 process-closure-final 记录 GPU 关闭后才 blur、自有 PID 无遗留且恢复原前台，没有 GPU/CPU/FULL 混跑。

同方法 P0/v1 各三轮，均 cold/hot/hot，3秒预热、约10秒采样、1280×800 high四席、实际资源匹配。保留六轮及 p99/max，没有丢弃异常；按记录的三轮中位数预算核对：

- RAF p95（ms）：P0 `[35,35,35]` → v1 `[34.7,34.9,34.4]`；中位35→34.7，上限40.25（+15%），pass。
- snapshot p95（ms）：P0 `[69.078,54.107,71.487]` → v1 `[51.421,63.265,51.474]`；中位69.078→51.474，上限75.9858（+10%），pass。
- 实际请求资源 gzip level8（bytes）：每轮3518439→3518495，增加56，上限4222126.8（+20%），pass。

约35ms RAF不是60FPS证明；冷热缓存有注明，不把一次较低 snapshot 当作全面性能承诺。版本原核验和补验均无 mismatch；old-record-integrity 记录前轮122文件未改，前次 verdict=not-tested 保留。AC5 的运行、预算、版本技术证据满足；“三方结论一致才可 accepted”仍是协调者最终门禁，本记录不声称已执行该门禁。

## 不可覆盖的失败与补验链

1. P0 的误选 disabled catalog、错误 touchEnd 方向等早期方法失败留存；最终 raw 风隼即时相等断言 failure、凝曜提前 shot/ammo 证据也留存。附加 ack 平台只补解释，不洗掉原失败。
2. v1 touch-v1 核心双指有效，但错误 DOM 地图选择器/菜单多触点等使整会话 fail。touch-adjusted1 包含提前读取地图、错误 captured target、元素 blur、晚期死亡不能证明切枪等方法问题，不采纳失败局部作 pass。
3. touch-adjusted2 的有效局部可引用，但最小化/恢复未产生实际顶层 blur，凝曜旧会话仍 fail；`docs/improvement/acceptance/ARL-0001/verification-v1.md` 与其 `regression-review.json` 的整体结论仍 not-tested，AC3/AC5 当时未补齐。
4. 新 GPU 14/14 只补原 GPU 未测项，不重写1092+1skip。第一次 OS blur 尝试仍 `proof/improvement/ARL-0001-supplement-v1/blur-summary.json` status=not-tested；只作一次有记录的方法调整，解除自有 page 的 Playwright focus 覆盖后，两个真实 Window blur 链有效。
5. `docs/improvement/acceptance/ARL-0001/supplement-v1.md` 与新 `proof/improvement/ARL-0001-supplement-v1/regression-review.json` 为新证据判定 pass，而非修改前轮或 accepted。本人的 pass 来自逐 AC 的代码与有效原记录交叉核对，不靠多数票覆盖客观失败。

## 仍未证明的事项

- 真机触屏、其他浏览器/硬件、主观音效、60FPS、自然真人通关均未测试，不在已证明范围。
- 自然 GUI 拾取仍 not-tested；这里只确认冻结 AC3 的监听器拾取/救援优先，不借辅助/模拟场景宣称自然体验。
- 本人未亲自运行测试/服务/GPU、未重算 digest；依赖已验证同版本的独立 QA 原证据。全部取消/未知 ID/lostcapture 的穷举来自单测，不声称全部原生浏览器枚举。
- 本人只实际抽读两张 PNG；其他图片的全图隐私检查引用 QA 留痕，不冒称本人已看。
- 旧失败、首验 not-tested、首次补验 not-tested 与旧 GPU skip 不变。最终协调验收、另一研究者结论一致性、问题关闭及任何远端发布均未由本人执行。

## 独立结论

在上述冻结需求与边界内，非最终 fire 触点退出不再夺走剩余所有者；凝曜取消/reset/真实 blur 不产生补射，最终 up 保持唯一释放及实际一次扣弹。桌面和既有配装/输入优先链有有效回归证据，补验补齐真实失焦与 GPU 缺口，性能预算及本轮四席 FULL 有同版本留痕。故本独立 buildcraft 审查为 **pass**；不自动关闭 ARL-0001，不宣称最终 accepted。
