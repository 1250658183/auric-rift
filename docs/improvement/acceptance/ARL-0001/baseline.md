# ARL-0001：冻结 P0 前测与故障对照（2026-12-28）

## 结论与范围

独立 QA 仅采集旧 P0，不验收正在开发的 controls/tests。任务 A 原 benchmark 三轮全部 pass；任务 B 在 390×844、844×390 的真实 headed Chrome/Metal 中，均产生两个可信 fire 指针，并在最终正确的“A 先 up、B 仍保持”序列中观察到提前 release/停止 held，以及凝曜提前射击和扣弹。**不是 accepted、不是修复通过、不是 overall pass**。风隼即时快照比较断言仍失败，所有失败原样保留；另有 ack 关联的权威射击平台证据。

证据根：`/Users/zhuxun/Expe/daily/auric-issue-1/proof/improvement/ARL-0001-baseline/`。

## 版本核验

逐文件重算 SHA-256，并按排序后的 `path + NUL + sha256 + LF` 重算 digest；每次运行前后及最终均一致：

- sourceHash：`1f6e3833920417b303cdb25f65544dc603ee98f5156a6eb81f070d511d394c98`，223 项。
- buildHash：`2ef155d2dc46fa47792723dd716abc4d3f82f983e6fc38995887e199f56b2538`，26 项。
- source manifest 文件自身 SHA-256：`596cad934bc570e9cb4506e8c193a77d4e5b051ca160e000b79126b27e0044b6`。
- build manifest 文件自身 SHA-256：`75f2399784dd3376956fcb9094beddc618474efaedec05f47741759fe303aa15`。
- 记录：证据根的 `hash-*.json`；最终为 `hash-final.json`。node_modules 仅复用已有安全链接，未纳入 digest。

每个服务器只从 `/Users/zhuxun/Expe/daily/auric-issue-1/proof/improvement/baseline-p0/source/` 启动，cwd 为该 source，HOST=`127.0.0.1`、PORT=`0`、PREFIX=`/rift/`。静态 public 在启动时缓存；没有启动当前工作树服务，也没有构建。

## A：三轮性能冻结

直接执行 `/Users/zhuxun/Expe/daily/auric-issue-1/tests/improvement/benchmark.mjs`，原文件未改。执行时脚本 SHA-256 为 `ca6aa28cfd71446b0d6e60656cef63ccabf547b40ae15255bb8539e35716220a`，已保留同内容 `tools/benchmark-executed.mjs`。

显式 GAME_URL 为本次自有 loopback 服务；OUT 为已存在的新目录 `performance-original/`；SOURCE_HASH 为上述 sourceHash；BUILD_MANIFEST 为绝对冻结路径 `/Users/zhuxun/Expe/daily/auric-issue-1/proof/improvement/baseline-p0/build-manifest.json`。具体调用记录在 `performance-original/invocation.json`。

Chrome 159.0.8154.113，Apple M4 / ANGLE Metal，1280×800、高清、英雄 1；一个真实鼠标键盘浏览器和三个普通 WS 输入驱动席。每轮固定 3 秒预热、10 秒采样，四席；同一服务器、Chrome/context，首轮冷缓存，后两轮热缓存。自然房间 RNG，不声称相同敌人/掉落布局。

| 轮 | 结果 | RAF p95 / p99 ms | snapshot p95 / p99 ms | 权威主机 shots 增量 |
| --- | --- | --- | --- | --- |
| 1 | pass | 35.000 / 35.200 | 69.078 / 72.540 | 39 |
| 2 | pass | 35.000 / 35.300 | 54.107 / 54.875 | 39 |
| 3 | pass | 35.000 / 35.300 | 71.487 / 87.748 | 40 |

RAF p95 中位 35.000ms；snapshot p95 中位 69.078ms，保留第三轮 87.748ms p99。每轮 200 个采样快照、25 个实际请求资源，全部逐项匹配冻结构建；实际请求资源 gzip level 8 合计每轮 3,518,439 字节。页面/资源/socket/context 错误均为空；全部原断言与退出房间确认通过。A 无工具失败。

证据：`performance-original/baseline-round{1,2,3}.{json,png}`、`baseline-summary.json`、`benchmark.log`、`server.log*`。三个截图逐张 Read，实际战斗画面正常，未见房间或凭据。这只是前测，没有新实现后测、预算比较或 60FPS 结论。

## B：真实双指 P0 故障

在 A 浏览器及服务器关闭后串行进行；没有与性能采样混跑。GUI 创建正常四席房间，三个普通 peers 仅发送正常 join/ready/leave；浏览器自行 native-ready。凝曜通过实际军械库 select 的键盘 Home、一次 ArrowDown、Tab，及真实触摸保存按钮配装 `[3,1,2]`。没有 selectOption/dispatchEvent、生产 window.app、native-host socket 发送、fixture、HP/位置注入或游戏 API 调用。CDP Network 只读记录 native commands、权威 shots/ammo/charging/ack；另有被动可信指针事件记录。

最终证据目录 `touch-adjusted2/`。两个触点确实命中实际 fire 按钮；序列 touchStart A → touchStart A/B → 非最终 up A、保留 B → 最终全部结束。**此 Chrome 的 touchEnd 参数表示结束的触点，不是剩余触点**：最终驱动向 touchEnd 提供 `[A]`，由真实 pointerId 证明 A 消失、B 保持；不是把 `[B]` 的调用误称为此序列。

| 视口 / 武器 | 真实 A / B pointerId | 非最终 up 后 native release n | 权威故障证据 |
| --- | --- | --- | --- |
| 390×844 风隼 default | 7 / 8，up 7，余 8 | 32 | release 后 held 消失；ack 40/43/46/49 对应 shots=5、ammo=25、weaponHeld=false，B 此时仍按下 |
| 844×390 风隼 default | 7 / 8，up 7，余 8 | 32 | 同上，四个稳定权威状态；最终 up 后 shots/ammo 仍为 5/25 |
| 390×844 凝曜 catalog3 | 10 / 11，up 10，余 11 | 30 | 非最终 up 前 charging=true、weaponCharge=0.5758、shots=0、ammo=6；之后 charging=false、shots=1、ammo=5；最终 up 后仍为 1/5 |
| 844×390 凝曜 catalog3 | 10 / 11，up 10，余 11 | 30 | 同上；提前射击/扣弹发生在 B 保持、最终 up 之前 |

最终四个会话均验证真实双 fire 指针、正确 A-up/B-remaining、held-before、premature release、四席在线、主机存活且无 reload/wait/pause、实际资源 hash 匹配、运行时零错误。触屏实际网络原文的必要字段和指针/dispatch/command/authority 时序在四个独立会话 JSON 中；CDP 时间戳与各自观察时钟分别保存，不将它们混成精确因果延迟。

### 失败与两次工具调整（均保留）

1. 原 `touch/`：下拉中 catalog1/2 因已有其它槽位占用而 disabled，三次 ArrowDown 实际选到 catalog5，catalog3 断言失败，凝曜记 not-tested。随后对尚处原生 select 焦点的页面进行 touchEnd 清理挂起；前台 240 秒超时转后台后，通过 TaskStop 停止**本次自有任务**。实际失败 PNG、JSON、日志、关闭异常均保留；服务器 SIGTERM 退出。
2. `touch-adjusted1/`：改成一次 ArrowDown/Tab，有界独立清理，两个凝曜故障复现。发现 touchEnd `[B]` 实际抬 B 留 A；虽有真实双指及故障，但不能冒充要求的 A 先抬序列。原 `touch/` 也有此方向问题。
3. `touch-adjusted2/`：第二次、也是最后一次工具调整，按实际 CDP 语义抬 A，并增加真实 pointerId 严格方向检查。未改游戏/测试/需求、未降低已有断言。
4. **所有风隼运行均保留原 `authoritativeFireStops=false`、会话 `status=failure`**：最后一次运行即时比较是 shots 4→5、ammo 26→25，而不是立即不变。dispatch 前快照不能代表 queued native commands 已被权威消费，故额外一发不能被抹掉。另保存 release n 与 ack 关联的后续平台（shots=5/ammo=25/weaponHeld=false），证明剩余 B 不能继续保持射击；这不是把失败断言改为 pass。因此各原始 touch summary 仍为 `incomplete-baseline`，不声称整套脚本通过。
5. 图片追加隐私遮罩时本机 Pillow 缺失，改用独立、无依赖 PNG 矩形遮罩工具，没有安装依赖。两次离线提取命令曾因 compact lobby 的可选 key/ack 缺失报错；后续按可选字段读取成功，原始证据未改。

## 截图、留痕与运行边界

35 个实际 PNG（A 3、原 B 4、两次调整各 14）**全部逐张 Read**，包括错误 catalog5、所有 lobby、非最终 up 和最终 up。房间/邀请区域已遮罩；较早 lobby 图有完整追加矩形遮罩，游戏像素未改。竖屏保存配装 PNG 滚动至槽位 2/3，不能单凭该图证明槽位 1，槽位 1 有实际 UI 值、authority loadout 与战斗枪型佐证。横屏保存截图可见凝曜。

- `visual-review.json`：全部逐图审查及当前图片 hash。
- `baseline-findings.json`：机器可读结果、失败、限制和最终时序。
- `evidence-manifest.json`：89 项证据/工具文件 SHA-256；不含自身。
- `tools/`：独立服务器/性能驱动、三版触屏驱动、遮罩和留痕工具；原工具版本未覆盖。

四次自有服务器（A + 三个 B 尝试）均有 `server.log.cleanup.json`，PID 48079、49772、53318、54983 均 SIGTERM 退出；后续精确 PID 检查不存在。各自有 Chrome 已关闭；仅原尝试 TaskStop 时出现关闭异常，未杀其它 Chrome 或服务。没有持续轮询 developer。

没有运行 fulltests、单测集合、build、FULL；没有验收新实现的 AC1/2/3/5、后测或远端门禁，没有 commit/push/remote/settings/需求/台账/开发记修改。触屏为本机 Chrome 模拟，非真机/Safari；未证明自然真人通关、主观音效满意或 60FPS。本报告仅冻结前测和 P0 故障对照，供协调者后续对照使用。
