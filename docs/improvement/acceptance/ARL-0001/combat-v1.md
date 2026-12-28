# ARL-0001 combat 独立交叉验收 v1

- 日期：2026-12-28
- 角色：combat，只读研究审查；不是开发者或实测 QA。
- 独立结论：**pass（本角色、指定冻结版本、AC1–AC5）**。
- 不代表最终 accepted，不关闭 Issue，不覆盖首验或任何失败记录。三方意见汇总及最终状态由协调者处理。

## 1. 唯一版本与审查方法

项目根目录：`/Users/zhuxun/Expe/daily/auric-issue-1`。下文证据路径均相对此目录。

- sourceManifest：`proof/improvement/ARL-0001-v1/source-manifest.json`
- buildManifest：`proof/improvement/ARL-0001-v1/build-manifest.json`
- sourceHash：`04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`
- buildHash：`1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`
- 真实冻结源码根：`/Users/zhuxun/Expe/daily/auric-issue-1/proof/improvement/ARL-0001-v1/source`
- 真实冻结构建根：`/Users/zhuxun/Expe/daily/auric-issue-1/proof/improvement/ARL-0001-v1/source/public`
- 清单计数：229 个源码条目、26 个构建条目；node_modules 链接不在 digest 内。

已完整读取两份 manifests；源码审查使用它们 root 下的文件，不以当前工作树或旧 Git HEAD 替代。首验 `hash-final-review.json` 与补验 `hash-final-supplement.json` 均记录 expected/declared/actual 等于上述两个 hash、mismatches 为空；主协调者也已验证实际源码/构建及 QA 前后 hash 一致。本人没有运行 digest 重算，版本认证依据明确是这些原始记录与协调者核验，而非声称自行计算。

先读取角色文件、协作 README、Issue 和冻结需求，并读取 baseline、verification-v1、supplement-v1 验收报告。完整读取冻结 `src/controls.js`（193 行）和 `tests/inputs.test.js`（500 行）、P0 Controls；读取实际 `shared/rules.js` 的完整 cycle 和 `src/main.js` 的 command/预测/发送/ack 重放关键段。对比 P0 清单中 main、rules、weapons、motion、aiming、server/inputs、cinema 测试的 hash，均与 v1 相同；没有把这种清单对比说成对所有文件的全文审计。

证据审查包括两轮 QA review/findings、版本与旧记录完整性 JSON、输入测试及负载日志、六轮性能对照及原 benchmark 日志、GPU 原测试相关段和原始输出。大型会话 JSON 采用定点抽读真实 pointer、发出 command、authority ack/武器状态与局部回归段，不仅采信摘要，也不声称完整读过每个大型 JSON 或全量日志。抽读 QA driver 的原生输入、被动网络观察、配装和 blur 方法段；未执行它们。

本人仅使用 Read/Grep/Glob，并写本文件；没有运行测试、GPU、服务、浏览器或 FULL，没有修改游戏、tests、需求、台账、他人文档、权限或配置，没有提交或远端操作，也没有开展下一轮研究。以下实测结果均归属独立 QA 或开发者原始记录，不冒充本人实测。

## 2. 逐项冻结 AC 判定

### AC1：监听器所有权与边沿 — pass

证据：

- `proof/improvement/ARL-0001-v1/source/src/controls.js`（61–102、105–110、179–191）
- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（239–383）
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-charge-catalog3.json`

独立理由：fire pointerdown 在加入 touches 前检查是否已有 fire 所有者；首 down 设置 tap.fire，第二及重复 down 不重新制造边沿。release 先查真实 pointerId，未知/重复结束直接返回，再删对应触点，仅以剩余 fire 所有者决定 held.fire；move/look/ADS 不算 fire 所有者。非最终 up/cancel/lostpointercapture 保持 held.fire 且不产生 release。最终 pointerup 设置一次 release，后续 lostpointercapture 因 ID 已删除不重复；最终 cancel/lostpointercapture 删除未消费 tap.fire，不产生 release。reset 清空 held、tap、touches、移动和 ADS 等状态，晚到结束事件不能复活输入。

实际监听器单测覆盖非最终三种结束 × 最终三种结束 × 两种释放顺序、三 fire 触点、未知/重复 ID、未消费 tap、quick up、reset/blur 和兼容鼠标事件；独立输入日志为 50 pass、0 fail、0 skip。浏览器原始 command 在非最终 up 后仍是 fire/held、无 release，最终 up 有唯一 release；与源码机制相互印证，而不是用单测冒充原生双指。

### AC2：真实武器 cycle — pass

证据：

- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（真实 import、93–104、384–499）
- `proof/improvement/ARL-0001-v1/source/shared/rules.js`（268–344）
- `proof/improvement/ARL-0001-v1/source/src/main.js`（344–347、415–438、469–476）
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-findings.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3.json`

独立理由：输入测试直接 import 实际 shared/rules.js 的 cycle/DT/FIRE，并把真实 Controls.command 送入 cycle；没有 physics fallback。真实 cycle 对风隼使用持续 fire，对凝曜在 fire 时保持充能，只有 release 且仍 charging 才提交射击、扣一次弹。新的空 command 直接取消 trigger，与 IDLE 超时路径不同。

客户端实际每个 command 先 predict（内部调用 cycle），随后加入 pending/unsent，通过公开 WebSocket 的 commands 发送；权威 ack 后过滤已消费 pending 并重放。该链及 shared 规则的 P0/v1 清单 hash 不变；不是人为替换武器规则来通过验收。

两个视口的原生双指证据均显示：风隼在非最终 up 后继续收到已消费 held command 并持续增加 shots/扣弹；凝曜在各 53 个已消费的 post-up command 区间始终 shots=0、ammo=6、charging=true，最终唯一 release 后 shots=1、ammo=5。不能把派发前后即时快照当已消费结果，也不能把风隼最终 up 前在途射击的后续入账误当重复 release。

局部原始凝曜记录显示 native touchCancel：充能时 ack54、shots1/ammo5，随后 ack78 已清 charging/held，shots/ammo 不变；实际菜单 reset：充能 ack93，随后 ack113 清 charging/held，仍 shots1/ammo5。真实顶层 blur 另由补验两视口提供明确清空 command→权威 ack→恢复→晚到 up 的完整链，详见第 3 节。源码、真实 cycle 单测及浏览器结果共同支持 cancel/reset/blur 不补射。

### AC3：局部回归 — pass

证据：

- `proof/improvement/ARL-0001-v1/source/src/controls.js`
- `proof/improvement/baseline-p0/source/src/controls.js`
- `proof/improvement/ARL-0001-v1/source/tests/inputs.test.js`（106–237、330–383、441–499）
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-hold-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-toggle-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-verification-v1/touch-adjusted2/844x390-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/browser-findings.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-findings.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3.json`

独立理由：P0/v1 Controls 对照将变动限定在 fire 所有权/边沿和触屏 mouseup 隔离；desktop 分支保留原鼠标主射释放与 ADS hold/toggle。两份 1280×800 desktop 原始会话 status=pass，实际 command/authority 与右键 hold 松开关闭、toggle 松开保持一致。touch 分支 mouseup 直接返回，不清除仍活跃 fire 所有者；实际监听器测试覆盖兼容 mousedown/up 与 touch ADS 共存。

既有监听器单测保留单指、独立 move/look/fire、touch ADS 所有权、标记、地图、切枪、拾取/救援优先和 reset/blur 全触点清空；新增真实 cycle 回归覆盖单指充能释放及取消。adjusted2 原始局部证据支持这些有效项，例如横屏地图按下 true→松开 false、move/look/fire 独立及双 ADS 所有权；凝曜原生单指 shots0/ammo6→充能仍0/6→最终1/5、cancel/reset 不补射。其没有真实 Window blur 的旧失败不被改为通过；该缺口由新补验补足。

**自然 GUI 拾取优先仍为 not-tested。** 当前有效拾取/救援优先证据来自真实 Controls 监听器单测：interactLoot 返回 true 后不发送 use/interact/救援输入，不是假生产监听器，也不是自然游戏实体拾取实测。冻结 AC3 要求保留既有优先行为，未要求新增自然 GUI 拾取场景，故按该证据判 pass；不偷偷扩大标准，也不隐藏未测范围。

### AC4：真实浏览器 P0/v1 对照 — pass

证据：

- `docs/improvement/acceptance/ARL-0001/baseline.md`
- `proof/improvement/ARL-0001-baseline/touch-adjusted2/390x844-default-falcon.json`
- `proof/improvement/ARL-0001-baseline/touch-adjusted2/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-verification-v1/tools/touch-v1.mjs`（19–78）
- `proof/improvement/ARL-0001-verification-v1/browser-findings.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/844x390-charge-catalog3.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-hold-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/touch-v1/1280x800-desktop-toggle-default-falcon.json`
- `proof/improvement/ARL-0001-verification-v1/visual-review.json`
- `proof/improvement/ARL-0001-supplement-v1/visual-review.json`
- 第 4 节列出的四张本人实际 Read 的 PNG。

独立理由：QA 使用 headed Chrome/Metal，实际浏览器尺寸分别为 1280×800、390×844、844×390；两个触点命中真实 fire DOM 按钮，原生 Input.dispatchTouchEvent 产生可信 pointer IDs。driver 的 native-host 是被动网络状态记录，不持有注入 socket；三个普通 WS peer 是其他席位。配装凝曜通过真实 select 键盘 Home/ArrowDown/Tab 和保存 UI，UI 值 [3,1,2] 与 authority 配装对应；没有 dispatchEvent、game/window.app 后门或发 native-host 命令来制造结果。

关键方法是该 Chrome 的 touchEnd 参数列出结束的触点：[A] 表示抬 A、B 仍存活，而不是误将 [B] 当作“剩余触点”。可信 pointerdown/up 所有者、实际发出 command n 与 authority ack/武器稳定区间关联后，P0 提前 release/停止或提前射击，v1 保留非最终所有者、最终唯一 release；具体数值见第 3 节。

四个 v1 双指核心有效，但它们所属 touch-v1 **整会话 status 仍为 fail**；本判定只采纳可独立验证的核心/桌面证据，并用有效局部项和新补验填补其他缺口，不把会话 fail 改为 pass。QA 记录逐张查看了首验 26 张、补验 9 张图并检查遮罩；本人仅亲自抽看四张，图像只作为可见战斗/弹药与隐私抽样证据，时序结论必须依 command/authority。触屏模拟不是真机。

### AC5：整体验证与版本 — pass

证据：

- `proof/improvement/ARL-0001-development/target-01.log`
- `proof/improvement/ARL-0001-development/full-01.log`
- `proof/improvement/ARL-0001-development/build-01.log`
- `proof/improvement/ARL-0001-verification-v1/serial-load/inputs.log`
- `proof/improvement/ARL-0001-verification-v1/serial-load/all-tests.log`
- `proof/improvement/ARL-0001-verification-v1/serial-load/summary.json`
- `proof/improvement/ARL-0001-verification-v1/serial-load/online-short.log`
- `proof/improvement/ARL-0001-verification-v1/serial-load/online-full.log`
- `proof/improvement/ARL-0001-verification-v1/serial-load/online-full-invocation.json`
- `proof/improvement/ARL-0001-verification-v1/performance-comparison.json`
- `proof/improvement/ARL-0001-baseline/performance-original/benchmark.log`
- `proof/improvement/ARL-0001-verification-v1/performance-original/benchmark.log`
- `proof/improvement/ARL-0001-verification-v1/hash-final-review.json`
- `proof/improvement/ARL-0001-v1/source/tests/cinema.test.js`（194–278）
- `proof/improvement/ARL-0001-supplement-v1/gpu-result.json`
- `proof/improvement/ARL-0001-supplement-v1/gpu.stdout.log`
- `proof/improvement/ARL-0001-supplement-v1/hash-final-supplement.json`
- `proof/improvement/ARL-0001-supplement-v1/old-record-integrity.json`
- `proof/improvement/ARL-0001-supplement-v1/process-closure-final.json`

独立理由：开发者输入测试 50 pass/0 fail/0 skip，冻结前全量 1093 项中 1092 pass/0 fail/1 skip，构建 EXIT=0；不是开发者自述代替 QA。独立 QA 再测 inputs 同为 50 pass/0 fail/0 skip，全量仍 1092 pass/0 fail/1 skip。原 skip 是 cinema 的 GPU 子测；新补验通过现有 CINEMA_GPU_TEST 开关启用原测试，14 pass/0 fail/0 skip，包含真实 WebGL composite 子测。原测试 hash 在执行前后相同，P0/v1 也相同；原断言实际要求 ANGLE/Metal 非软件渲染并做 readPixels 等检查，未改字节或断言。**不将旧全量改写为 1093 pass。**

独立四席短程和 FULL 均 exit0、未触发 watchdog。FULL 原始日志为 Final won、最终 time298.9，四区和同步胜利、七祝福、三升级、硬重启相关结果通过；运行约 301387ms，原 840000ms 内部上限未缩短。FULL 是四席普通公开 WS 模拟玩家，不是四位自然真人通关。记录显示浏览器在 online 前关闭、服务在 CPU 测试前停止，补验 GPU 在 blur 前关闭，GPU/性能/FULL/CPU 串行；最终自有进程清理记录 remainingOwnedPids=[]。本人未独立查询 OS 进程状态。

P0 与 v1 相同方法各三轮，均四席、3 秒预热/10 秒采样、每轮 200 个 snapshot，首轮冷、后两轮热；六轮数值全部保留，不排异常：

- RAF p95（ms）：P0 [35,35,35]；v1 [34.7,34.9,34.4]。中位数 35→34.7，上限 40.25（+15%），pass。
- snapshot p95（ms）：P0 [69.078,54.107,71.487]；v1 [51.421,63.265,51.474]。中位数 69.078→51.474，上限 75.9858（+10%），pass。
- gzip（bytes）：P0 每轮 3518439；v1 每轮 3518495。增加 56 bytes，上限 4222126.8（+20%），pass。
- RAF p99（ms）：P0 [35.2,35.3,35.3]；v1 [35.2,35.1,35.0]。
- snapshot p99（ms）：P0 [72.540,54.875,87.748]；v1 [61.562,64.381,52.210]。87.748ms 原异常值保留。

这是指定预算下无回退证据，不是因果性能提升或 60FPS 证明。首验及补验版本记录均绑定唯一 hash；old-record-integrity 记录前轮 122 个证据文件字节 hash 全部不变、原 verdict=not-tested 保留。三方结论一致才可 accepted 是后续协调门禁；本项 pass 仅表示本角色审查到的冻结验证与版本证据满足要求，不替代另一研究方意见或最终 accepted。

## 3. 故障、失败保留与补验链

### 3.1 P0 对照不是整体通过

读取 baseline 报告与竖屏关键 raw 后确认：

- 风隼原 authoritativeFireStops=false/status=failure **保留**。即时快照 before shots4/ammo26→after shots5/ammo25，不满足原“即时相等”断言；不能以排队输入解释把原失败抹掉。另有非最终 up 后 release n32，后续 authority ack40/43/46/49 均 shots5/ammo25/weaponHeld=false，B 仍按却不再持续射，独立证明 P0 所有权故障。
- 凝曜 before shots0/ammo6/charging→非最终 up 后 shots1/ammo5/charging=false，最终 up 后仍1/5，直接证明提前射击及扣弹。
- P0 两次工具修正（原 disabled 下拉误选 catalog5、touchEnd 方向错误）及 not-tested/失败记录不删除。baseline 报告的横屏结论有记录；本人未逐一全文复核横屏 P0 raw 或 baseline 全部图。

### 3.2 v1 核心有效，不改变首验整体结论

- 竖屏风隼：before 4/26 ack24→nonfinal 后14/16 ack84、held=true→final 后16/14 ack122、held=false；稳定已消费区间 ack42→84，shots7→14。
- 横屏风隼：before4/26 ack24→nonfinal14/16 ack84、held=true→final16/14 ack122、held=false；稳定区间 ack39→84，shots6→14。
- 两视口风隼分别有 54 个已消费 post-up held command，不能只靠某一个在途 shot 判断持续射击。
- 两视口凝曜均 before0/6→nonfinal0/6 且 charge 达1→final1/5；各 53 个已消费 post-up command 保持充能、不扣弹。最终 release command n97/n98 唯一，并有 authority ack 后一发/扣一次的对应结果。

`verification-v1.md` 和其 review 的整体 verdict **仍是 not-tested**。touch-v1 双指四核心虽有效，整会话失败源于错误地图 DOM 选择器及菜单触点干扰；adjusted1 保留地图过早采样、捕获 target 无 owner key、晚期死亡不能算切枪通过、元素 blur 非顶层 blur；adjusted2 保留两个凝曜 local_actualBlurNoShot=false、没有真实 Window blur，整会话仍 fail。正常最终 up 的一发不能伪装成 blur 通过，也不能单独宣称为实现补射故障。

### 3.3 补验只补 GPU 与真实顶层 blur

补验没有重跑或改写 FULL、性能、双指、desktop、输入或全量，也没有重建版本；引用同版本先验中有效项目。

首次补验虽然做 Chrome→Finder 的 OS 切出，仍因 Playwright 默认 focus emulation 无法产生可信 target Window blur，超时 `actual trusted target Window blur`；`blur-summary.json`、原 stdout 和 findings 的 **not-tested 保留**。

唯一新工具调整是解除自有页 `Emulation.setFocusEmulationEnabled` 默认 enabled=true 的覆盖，设置 enabled=false；method-adjustment 记录依赖精确位置与 hash。没有 synthetic dispatch、没有改游戏/依赖或测试断言。调整后精确激活自有 Chrome PID74970，原生 A/B 同按实际 fire 并已权威充能时激活 Finder PID849，再恢复自有 Chrome：

- 390×844：fire pointer10/11，可信 targetWindow blur4235.1→focus4402.2ms；最后 held command n49→明确清空 n50，CDP 间隔31.881ms，authority ack50 已清 charging/weaponHeld。恢复首 n72，6 个 clear command；晚到 A/B 原 up 后14个 clear command，无 release。最终 ack89、shots0/ammo6、charging=false、weaponHeld=false。
- 844×390：pointer11/12，可信 targetWindow blur4037.8→focus4163.4ms；held n42→clear n43，间隔33.623ms，authority ack43 清 charging/held。恢复首 n59，6 个 clear command；晚到原 up 后14个 clear command，无 release。最终 ack76、shots0/ammo6、charging=false、weaponHeld=false。

两个新会话 status=pass、各15项检查 true，但判定不是只数 true：原始可信 Window 事件、OS 前台记录、实际发出清空 command 和已消费 ack、恢复与晚到 up 的零 release/shot 链均已抽读。明确新空 command 在 authority ack 时取消，排除“仅 server IDLE 超时导致看似清空”的解释。上述证据补足旧 blur 缺口，不反向改写旧失败或 not-tested。

GPU 新原始日志为14/14 pass、0 skip（WebGL 子测约2402ms）；旧1092 pass+1 skip永久保持。补验新 regression verdict=pass 是新证据结论，不是最终 accepted，也不以多数票覆盖客观失败。

## 4. 本人截图抽样与 QA 全图审查的区别

本人实际用 Read 查看以下四张，不声称看过其他未读 PNG：

1. `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3-nonfinal-up-B-still-held.png`：真实竖屏战斗、凝曜、弹药6/6；所在整会话仍 fail。
2. `proof/improvement/ARL-0001-verification-v1/touch-v1/390x844-charge-catalog3-final-up.png`：同场景弹药5/6，与原始 authority 一发/扣一次吻合。
3. `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/390x844-charge-catalog3-returned-late-up-no-shot.png`：恢复并晚到 up 后仍6/6。
4. `proof/improvement/ARL-0001-supplement-v1/blur-adjusted/844x390-charge-catalog3-returned-late-up-no-shot.png`：横屏恢复/晚到 up 后仍6/6。

四图可见战斗 HUD 和自有 host/peer 场景，未见房间码、邀请地址或 token 泄露；可见遮罩区域。图像不能单独证明可信 blur、命令边沿或零 shots；这些依赖 raw JSON。

QA 的 `visual-review.json` 分别记录首验26张、补验9张逐张 Read（包括失败尝试），是 QA 全图审查，不是本人的全图声明。补验 armory 图仅显示槽2/3，不能凭该图证明槽1为凝曜；该项依据原生 UI 值与 authority，不提升图像证明力。

## 5. 限制与独立结论

仍未证明/不在本次 pass 外推范围：

- 自然 GUI 实体拾取优先：not-tested；只有实际监听器单测的优先证据。
- 物理移动设备、Safari、真实多指手感、主观音效和完整战斗体验：not-tested。
- 60FPS、性能提升因果及更长/更广平台负载：未证明；约35ms RAF 不是60FPS。
- 四位自然真人 FULL 通关：not-tested；当前 FULL 是普通 WS 模拟玩家。
- 本人没有运行任何实测或独立 hash/进程重算；大型证据定点抽读，PNG 仅上述四张。全图/全运行声明归属 QA 记录。
- 原首验 not-tested、touch-v1/adjusted 会话 fail、P0 原即时断言失败、首次补验 not-tested 和旧全量 GPU skip 均保留。
- 不证明远端/线上发布门禁，不替另一研究方作结论，不宣布最终 accepted，不改问题状态。

在上述边界下，源码机制、真实 Controls→cycle→客户端发出/权威 ack 链、P0 原生故障对照、v1 有效核心与局部回归、新可信 blur、原 GPU 启用结果、四席短程/FULL、三轮性能预算和版本记录共同覆盖全部冻结 AC；未发现足以推翻这些具体 AC 的未解决客观失败。**combat 独立 scoped verdict：pass；AC1–AC5 均 pass。** 最终 accepted 仍须协调者独立汇总三方意见与后续门禁，本文件不能自动产生该状态。
