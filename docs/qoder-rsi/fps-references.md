# 鎏沙裂境 · 16 个 3D 与 FPS 仓库调研

2026-12-29（UTC+8） · 线上基线 `0.22.0-rc.1` · `f54acd1` · 三维引擎 Three.js r180

## 先做哪一件事

**给晨曦裂谷的西风集市做两套能重复验证的交战布局。** 保留当前地形、队伍规模、生命值和伤害，用不同的掩体开口、敌人视线与技能顺序，观察同一队玩家第二次进场是否主动换路、换目标或分工。一间可穿行的店铺就能同时检验地图纵深、室内光照、怪物配合和枪械手感。

美术上先试一件玩家始终看得见的东西。让蜂巢的金属与手甲在冷色水庭和暖色锻炉中接住不同的环境光，在射击、瞄准和换弹时仍然读得清弹量。先让四个镜头证明有效，再决定是否推广到其余装备。

| 决策 | 优先参考 | 直接产出 | 暂缓 |
|---|---|---|---|
| 怪物怎么打出配合 | feral-hours、freightline | 发令、打断、恢复、绕路的事件回放 | 统一加血、伤害封顶、强制出招 |
| 同一张图怎么带来不同选择 | browser-shooter、Claude-of-Duty | 两套掩体布局、可穿行店铺、可达与射线检查 | 全地图运行时随机生成 |
| 画质投入怎么让玩家看见 | Claude-of-Duty、corosolto、img2threejs | 门框与枪械材质样片、独立手部受光 | 先给所有地图堆体积雾与视差 |
| 如何证明改动有效 | 3dviz-pro-max、open-3d-skills、OpenGame | 固定镜头、坏图识别、实际帧时、四端事件比对 | 用一段定帧视频替代游玩测试 |

**若只读三份代码**，先看 feral-hours 怎样决定暂停增援，再看 browser-shooter 如何把地图表示成可编辑数据，最后看 Claude-of-Duty 如何消除画面对照中的随机误差。三者分别对应战斗、空间和验证。

## 范围与可信度

- 通过部署机对 16 个公开项目逐个固定默认分支提交，读取元数据、完整递归文件树、根许可证及选定源码与测试。16 棵树均未标记截断。星数是调研时快照，日期取提交者记录的 UTC 日期。以提交号复核，不依赖后续变动的分支首页。
- **源码证据**指能在实现、静态计数或测试定义中查到的内容。有测试文件仅说明存在对应检查。**项目自述**包括作者的开发过程、演示效果、性能、可玩数量及活动宣传。本次未运行外部仓库脚本、未安装这些 Skill、未连接收费模型或进行外部游戏的实机横评。未证实悬赏名次、纯 AI 创作比例或商业质量。
- **本地复核**只对本项目做了基础地图摆位统计、正式低画质取帧与已有测试数据复算。报告后面的试验参数和通过线均为建议。未改动游戏逻辑、正式测试脚本或线上部署。
- P0 表示本轮原型直接值得拆读，P1 代表限定模块借鉴，P2 代表备选工作方法，P3 代表仅在特定需求出现时再看。判断基于现有项目的缺口、可核查程度、接入成本和授权条件，与通用质量或星数排名无关。

## 16 个仓库索引

下表的星标只用于定位。每个仓库的详细部分给出定位到固定提交的源码和许可证。查阅公网仓库仍应通过部署机完成。

| 优先 | 仓库与固定提交 | 星标 | 根许可 | 方向 | 选择理由 |
|---|---|---:|---|---|---|
| P0 | [peiqinzhao/feral-hours](https://github.com/peiqinzhao/feral-hours/tree/28bc4970f8299a1b77c86ea647b05e4652333c51) `28bc4970` | 0 | MIT | 战斗 | 用玩家遭遇的压力编排下一次配合，避免连续出招挤占救援窗口。 |
| P0 | [vkopitsa/browser-shooter](https://github.com/vkopitsa/browser-shooter/tree/64b16f06323196065cc0c8f734f16496b506a792) `64b16f06` | 1 | MIT | 关卡 | 给 #7 做一个能解释摆位失败、检查射线、复放输入的内部编辑器。 |
| P0 | [mshumer/Claude-of-Duty](https://github.com/mshumer/Claude-of-Duty/tree/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853) `d9b237b7` | 3,561 | MIT | 渲染 | 先做可重复取景和首见卡顿定位，再试薄层材质与室内外过渡。 |
| P0 | [viettranx/3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max/tree/d077e0e68915c25be8e71d74684d3144fd1c2aca) `d077e0e6` | 1,932 | MIT | 验证 | 将空画面、贴墙、逆光看不清和证据过期变为自动检查。 |
| P1 | [corosolto/client](https://github.com/corosolto/client/tree/857c48d13d594090f92cecaa1afe42c9a26c9cb4) `857c48d1` | 265 | AGPL-3.0 | 美术 | 手枪接触、独立受光和多枪切换专项验收，保留自有资产。 |
| P1 | [majidmanzarpour/blender-game-skills](https://github.com/majidmanzarpour/blender-game-skills/tree/f5a1a73aad4a75911185df76dcafd60b1a506c6d) `f5a1a73a` | 363 | MIT | 美术 | 给武器和精英建立可重导入的交付规格、关节与碰撞验收。 |
| P1 | [img2threejs/img2threejs](https://github.com/img2threejs/img2threejs/tree/1f038f8865c7dfc16f14488f3317e8f058dd6c46) `1f038f88` | 24,176 | Apache-2.0 | 美术 | 用零件清单和屏幕尺寸控制细部，先做一个可拆解武器组件。 |
| P1 | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1) `07bce98d` | 19,096 | Apache-2.0 | 战斗 | 整理成武器验收卡，检查弹道、倍率、开镜、镜头与关卡软锁。 |
| P1 | [zqxmoon/freightline](https://github.com/zqxmoon/freightline/tree/6386a98c37baca8400c239fce32769976501c83d) `6386a98c` | 0 | MIT | 战斗 | 用上次可见位置、反应时延和卡住计时改进末怪行为。 |
| P1 | [Moh4696/open-3d-skills](https://github.com/Moh4696/open-3d-skills/tree/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e) `abb53d23` | 936 | MIT | 验证 | 按固定时钟抽取换弹、后坐、打断关键帧。 |
| P2 | [nexu-io/opengame](https://github.com/nexu-io/opengame/tree/8b497f8fa76efedcfa763bd20bb793b12366e5a9) `8b497f8f` | 8,010 | Apache-2.0 | 验证 | 让缺失断言和不可用的浏览器明确报错，借鉴测试入口设计。 |
| P2 | [gokayfem/blockout-to-real](https://github.com/gokayfem/blockout-to-real/tree/ac82c32b00b56d6221a08796176cd8036694e123) `ac82c32b` | 33 | MIT | 美术 | 只取同机位对照、分层解决光照和异视角复核方法。 |
| P2 | [op7418/guizang-game-skill](https://github.com/op7418/guizang-game-skill/tree/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2) `6001e56e` | 700 | AGPL-3.0 | 战斗 | 复用分阶段评审方法，受击反馈限定在本地表现层。 |
| P2 | [JefaCVC/agentstrike-fps](https://github.com/JefaCVC/agentstrike-fps/tree/a39cb82b851ef43b9e7688362ee05bf568b22576) `a39cb82b` | 1 | MIT | 关卡 | 让四人能用短称呼沟通方位，检验地标和小地图是否一致。 |
| P3 | [josazar/skill-endless-scene](https://github.com/josazar/skill-endless-scene/tree/a3be493d841a4634a19d7e2b16768f00c704e85d) `a3be493d` | 80 | MIT | 渲染 | 只用于飞跃远景层或过场，近战与掩体保持真实空间。 |
| P3 | [Shellishack/3d-web-game-dev-skills](https://github.com/Shellishack/3d-web-game-dev-skills/tree/9eae28dd67b146e7a0471bad382b170f76b16935) `9eae28dd` | 6 | MIT | 美术 | 用统一的原点、朝向与命名加速灰盒，限制在低成本道具。 |

## 三类容易误判的数据

| 经常被引用的说法 | 本次核对 | 对选型的影响 |
|---|---|---|
| Claude-of-Duty 约 5.5 万行，19 种材质 | 行数因提交与统计口径而异。19 个材质条目可核实，常见图片、模型、音频扩展名计数为零。 | 把脚本生成成本、初次编译和材质效果分别测试。 |
| corosolto 有 5 图、44 人、26 枪 | 简介与源码存在时间差。菜单地图 22 减 8 为 14，角色表 93 个 ID 含 30 个通行证字段，武器 GLB 27 个。 | 用目录、运行时名单和资产许可分别核对。 |
| OpenGame 有 25 个模板，3dviz 有 223 个配方 | 前者是 README 的展示口径，模板下 462 个目录带入口文件。后者在配方目录确实有 223 个 JSON。 | 入口、配方、可交付的 FPS 场景应分别计数。 |
| 录制 60 fps 或支持四名幸存者 | 固定时钟能控制视频输出。FERAL HOURS 的默认配置为一名玩家加三名机器人。 | 需要真实帧时间和四个独立客户端的网络测试。 |

## 对照当前项目

### 先利用已有系统

| 本项目现状 | 对应文件与位置 | 本次建议补什么 |
|---|---|---|
| 四区色调、深度轮廓、光束、动态分辨率，建筑与植被合批 | `src/cinema.js:22–111,143–234`、`src/world.js:19–94`、`src/scenery/materials.js:115–195` | 局部材质的可读性、近景和室内外光差 |
| 独立的手部场景、固定方向灯和半球光 | `src/renderer.js:68–74`、`src/armory/forge.js:94–110` | 取当前位置与朝向的区域光色，保证世界画面不受影响 |
| 资源预加载、普通守卫首次绘制预热 | `src/main.js:105–119`、`src/renderer.js:29–38,131–145` | 按首见材质和技能追踪新增程序，不预先编译整个内容库 |
| 屏幕距离开镜缩放、按角度和半径生成弹群 | `src/controls.js:125–136`、`server/arsenal.js:398–403` | 用固定距离与移动轨迹检查命中误差和镜头复位 |
| 分层地形、半米可达测试、按体型寻路 | `shared/maps.js:7–91`、`server/nav.js:41–109`、`tests/world.test.js:16–34` | 显示拒绝原因、逐体型入口检查、保留失败种子 |
| 成对选点、错峰合击、救援退让、守卫协攻 | `server/director.js:98–134`、`server/formations.js:16–36`、`server/relay.js` | 按玩家状态调下一次进攻，解释合击为何终止 |
| 18 把武器与 36 条改造、D 版精修样片 | [已有武器与美术记录](expedition-forks.md)、[试验预算](trial.md) | 验证玩家能否从姿态和配件看出玩法变化 |
| 自动走位、四人协议和实际渲染验证 | `tests/pilot.js:4–11`、`tests/online.js`、`tests/tour.js` | 加一条独立输入回放，避免自动玩家与怪物共用同一寻路逻辑掩盖缺陷 |

### 现场核查一 · 被过滤的布景

在内存中给 `shared/maps.js` 的初始 add 函数加计数，记录每个候选物件第一次被拒的原因，随后把四张完整地图与未插入计数的输出逐项深比较，结果一致。表中仅统计扩展侧翼、山口与后续桥结构之前的基础布景，不能把它理解为整个地图的物件总量。

| 地图 | 候选 | 放入 | 桥区净空 | 已有物件间距 | 据点净空 | 跳过合计 |
|---|---:|---:|---:|---:|---:|---:|
| 晨曦裂谷 | 94 | 75 | 3 | 15 | 1 | 19 |
| 碧水花庭 | 95 | 75 | 6 | 12 | 2 | 20 |
| 暮砂锻炉 | 77 | 65 | 3 | 8 | 1 | 12 |
| 日蚀圣坛 | 77 | 68 | 5 | 3 | 1 | 9 |
| 合计 | 343 | 283 | 17 | 38 | 5 | 60 |

17.5% 的候选被现有过滤规则跳过，越界拒绝为零。安全间距本身有用。若策划以为墙已经放入，实际关卡却少了一面遮挡，就可能让一条本应避开的射线变成直通狙击位。编辑器应该显示原始位置、冲突对象和最终可见结果，允许策划把关键掩体标为“缺失时禁止发布”。

### 现场核查二 · 手机低档覆盖

生产配置把触屏默认质量设为 `low`。两份取帧脚本 `tests/relay-ui-frames.js:70` 和 `tests/star-objective-frames.js:23` 使用 `basic`，而 `src/cinema.js:143–148` 仅在模式等于 `low` 时开启低档。触屏布局通过与真实低档通过是两项不同的证据。

本次只在临时进程里把触屏模式替换为 `low`，在每帧绘制后断言 `view.post.basic` 为真。844 × 390 无头 Chrome 模拟触屏，协攻与换位 8 张、星砂任务 8 张，原有画面与操作断言通过。这里验证的是低档分支和界面，不代表真机能耗或持续帧率。建议下一次开发修正两份测试脚本并永久保留模式断言。

### 现场核查三 · 合击怎样才算成功

[0.22 对照记录](assault.md)中，80 次守卫协攻预警有 10 次落地、69 次取消、1 次无独立结算。69 次取消不能全部记为玩家主动打断。多次合击都被精准集火拆掉，可能意味着配合成功，也可能是发令者在玩家看清前就消失。

建议按同一攻击 ID 记录发令、预警可见、首次可反制、落地或取消、受益人和最后有效动作。取消原因至少区分弱点打断、击杀发令者、控制、首领阵亡、场景重置。玩家主动躲过的落地技能也算一次有效的走位要求。验证方式是四端事件顺序相同，每次发令最终能解释去向，不能仅优化“打中玩家的比例”。

## 逐仓拆解

以下每项列出具体实现、可迁移的方法、对《鎏沙裂境》的用途与局限。外部链接保留完整提交号，均为静态引用。

### P0 · peiqinzhao/feral-hours

**战斗导演与群体协作**　0 星 · [MIT](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/LICENSE) · [28bc4970f8](https://github.com/peiqinzhao/feral-hours/tree/28bc4970f8299a1b77c86ea647b05e4652333c51) · 2026-12-06

《FERAL HOURS》最合适回答的是“什么时候让敌人一起出手”。项目说明是一名真人加三名 AI 队友，四章、五类特殊敌人，模拟按固定 60 Hz 推进。仓库含 87 个 .test.ts 文件。按常见模型、图片和音频扩展名筛查，只发现文档截图。这里的四人并不提供四台浏览器的联网证据。

**值得拆读**　导演按玩家分别累计受伤、倒地、受困和近处击杀带来的强度，冷却后衰减。取存活者最高值决定蓄势、峰值和休息。峰值阶段会暂停追加常规新群，让已经发出的攻势兑现。队伍推进能提前结束休息。事件型请求有例外。刷怪点用身体多个采样点检查遮挡，避免中心点藏住、半个身子已经露在眼前。

**在本项目中**　把“能否加下一组敌人”与“已经发出的攻击如何结算”拆开。以旗将为例，第一招瞄正面，搭档看侧坡。被打断，奖励队伍通过这条路。若四人都没挪步且没有在途威胁，下一批换射线。借用吼叫者的蓄势、打断、调整站位和冲撞者的方向锁定。注意现有传送门要让玩家看见，隐藏选点只适合未露面的预备队。

**边界**　风险在于把近处的大量击杀当作高压，会让高配队越强越空闲。应将玩家承伤与清场速度分别记录。让最高压力保护救援，由全队活动决定何时换方向。固定输入、同种子核对事件顺序和可用出口，保留满配一击击杀。

**源码索引**　[`README.md:49–64`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/README.md#L49-L64)　[`src/sim/director/pacing.ts:36–75`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/sim/director/pacing.ts#L36-L75)　[`src/sim/director/spawning.ts:44–83`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/sim/director/spawning.ts#L44-L83)　[`src/sim/director/mobs.ts:61–82`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/sim/director/mobs.ts#L61-L82)　[`src/sim/specials/howler.ts:9–29`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/sim/specials/howler.ts#L9-L29)　[`src/sim/specials/ram.ts:5–15`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/sim/specials/ram.ts#L5-L15)　[`tests/sim.director.fuzz.test.ts:130–144`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/tests/sim.director.fuzz.test.ts#L130-L144)　[`src/render/viewmodel/materials.ts:17–27`](https://github.com/peiqinzhao/feral-hours/blob/28bc4970f8299a1b77c86ea647b05e4652333c51/src/render/viewmodel/materials.ts#L17-L27)

### P0 · vkopitsa/browser-shooter

**灰盒编辑与可达性**　1 星 · [MIT](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/LICENSE) · [64b16f0632](https://github.com/vkopitsa/browser-shooter/tree/64b16f06323196065cc0c8f734f16496b506a792) · 2026-07-20

这个小项目把关卡定义、画布交互、本地保存、随机生成和连通测试分开，包含 121 个文件名带 .test. 的测试文件。地图编辑器支持结构、出生位与目标，拖动按半单位吸附。保存使用浏览器本地存储，适合策划快速迭代。

**值得拆读**　生成器的种子随机序列与编辑逻辑可分别测试。连通检查用一米网格从进攻方起点展开，检查对方出生区与目标点。一个关键缺口在生成器结尾，最多试十轮后仍可返回未通过的布局。随机入口也允许不传种子。

**在本项目中**　先接入晨曦裂谷西风集市和断桥水渠。策划拖一段断墙，叠加首发射线、反向包抄、桥上下层和队友救援路径。每个被过滤的物件保留拒绝原因和候选位置。输出小型布局差量、种子和校验结果，房间只接受已验证的版本。

**边界**　保留本项目半米网格、怪物半径、桥面高度和服务端裁决。每个出生位都要能到达关键目标。校验失败回退已知可玩的手排版本。借用编辑器思路即可，无需引入 React 编辑端或改为它的 PeerJS 联机。

**源码索引**　[`src/zones/ZoneDef.ts`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/ZoneDef.ts)　[`src/ui/MapEditorCanvas.tsx:20–38`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/ui/MapEditorCanvas.tsx#L20-L38)　[`src/zones/mapStore.ts:12–33`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/mapStore.ts#L12-L33)　[`src/zones/generator.ts:91–106`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/generator.ts#L91-L106)　[`src/zones/generator.ts:466–485`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/generator.ts#L466-L485)　[`src/zones/generator.test.ts:102–145`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/generator.test.ts#L102-L145)　[`src/zones/random.ts`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/src/zones/random.ts)　[`README.md:18–21`](https://github.com/vkopitsa/browser-shooter/blob/64b16f06323196065cc0c8f734f16496b506a792/README.md#L18-L21)

### P0 · mshumer/Claude-of-Duty

**材质、枪模、冷启动**　3,561 星 · [MIT](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/LICENSE) · [d9b237b75c](https://github.com/mshumer/Claude-of-Duty/tree/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853) · 2026-07-25

清单中与现有技术栈最接近的综合参考。其 package.json 声明 Three.js ^0.180.0，本项目锁定 0.180.0。README 将其描述为多 Agent 编排、约 5.5 万行。按本次提交 src 下 JS 和 MJS 原始文本行重算为 66,881 行，含空行、注释和内嵌着色器。未发现常见模型、音频或图片文件。作者的创作过程没有独立验证。

**值得拆读**　19 个材质条目从混凝土到玻璃。生成器用高度生成 Sobel 法线，将遮蔽、粗糙度和金属度合并，并使用顶点色控制积垢与磨损。着色器支持三平面投影及视差遮蔽。市场街区约 120 米见方的说法来自 README。布局、室内陈设、静态批次和碰撞代理分离，装饰可以很密，门窗仍需保持真实开口。天空体积效果采用半分辨率步进和时间处理。

**在本项目中**　最高优先级是复用验证方法。每个基准镜头用新页面，固定时间，重置历史和曝光。记录实际像素数、每帧耗时和程序数量变化，冷启动保留最初 60 帧。武器部分把握持、步态、转向滞后、后坐和换弹分层，开镜按瞄具节点对正。预热分为编译与代表性真绘制两步。

**边界**　可试做一个青铜门框、一面盐蚀石墙和一个临街通道。仅近景试视差，低档保留贴图和轮廓。把户外到室内的曝光变化与敌人可读性一起录制。避免首屏全量生成材质、整图体积雾和原样复制街区。作者曾记录静态测试与实际游玩严重偏离，其帧率不作为本项目承诺。

**源码索引**　[`README.md:5–29`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/README.md#L5-L29)　[`README.md:52–63`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/README.md#L52-L63)　[`package.json:12–19`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/package.json#L12-L19)　[`src/materials/library.js:16–365`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/materials/library.js#L16-L365)　[`src/materials/generator.js:9–21`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/materials/generator.js#L9-L21)　[`src/materials/shader.js:7–20`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/materials/shader.js#L7-L20)　[`src/world/builder.js:12–22`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/world/builder.js#L12-L22)　[`src/world/interiors.js:6–15`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/world/interiors.js#L6-L15)　[`src/sky/volumetrics.js:8–22`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/sky/volumetrics.js#L8-L22)　[`src/weapons/viewmodel.js:21–35`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/weapons/viewmodel.js#L21-L35)　[`src/core/prewarm.js:155–196`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/src/core/prewarm.js#L155-L196)　[`tools/baseline.mjs:8–19`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/tools/baseline.mjs#L8-L19)　[`tools/imagediff.mjs:3–13`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/tools/imagediff.mjs#L3-L13)　[`tools/profile.mjs:104–135`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/tools/profile.mjs#L104-L135)　[`tools/playtest.mjs:9–20`](https://github.com/mshumer/Claude-of-Duty/blob/d9b237b75c9304ab8d9ef4cfa0c3568c7c11a853/tools/playtest.mjs#L9-L20)

### P0 · viettranx/3dviz-pro-max

**坏镜头识别与证据管理**　1,932 星 · [MIT](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/LICENSE) · [d077e0e689](https://github.com/viettranx/3dviz-pro-max/tree/d077e0e68915c25be8e71d74684d3144fd1c2aca) · 2026-09-11

在 skills/3dviz-pro-max/data/recipes 下数到 223 个配方 JSON，与 README 相符。范围包括教学与可视化场景，其中很多与竞技射击无关。最有价值的是如何给一张取景图做自动初筛。

**值得拆读**　画面质量脚本把视口分成 32 × 18 个网格，计算亮度、近黑比例、连片遮挡和低对比度。证据验证脚本可追溯记录内容、摘要与快照，方便判断旧图是否仍代表当前配方。

**在本项目中**　把这些规则用于触屏、极致档和室内转场。将画面分为中央瞄准区、弱点、地面预警、外围和 HUD。先验证画面可用，再比较新旧图。按版本、地图、镜头、种子、装备、质量档和像素尺寸给截图编号。

**边界**　暗室、瞄准镜边缘、爆炸闪白都可能被误报。先对已知好图和故意遮挡的坏图校准，单帧低对比只做提醒。跨显卡比较使用区域统计与容差，同环境纯性能改动才用逐像素严格对照。

**源码索引**　[`README.md:59–66`](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/README.md#L59-L66)　[`skills/3dviz-pro-max/scripts/capture_view_quality.py:14–32`](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/scripts/capture_view_quality.py#L14-L32)　[`skills/3dviz-pro-max/scripts/capture_view_quality.py:145–164`](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/scripts/capture_view_quality.py#L145-L164)　[`scripts/evidence_validation.py:19–67`](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/scripts/evidence_validation.py#L19-L67)　[`schemas/recipe.schema.json`](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/schemas/recipe.schema.json)

### P1 · corosolto/client

**第一人称武器验收**　265 星 · [AGPL-3.0](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/LICENSE) · [857c48d13d](https://github.com/corosolto/client/tree/857c48d13d594090f92cecaa1afe42c9a26c9cb4) · 2026-12-24

仓库简介仍写 5 图、44 角色和 26 武器。抽样提交的地图表有 22 个键，排除 8 张暂停图后得到 14 张菜单图。README 列 63 个可玩角色，角色表可数出 93 个不同 ID，其中 30 个带赛季通行证字段。文件树确认 74 个角色 GLB 和 27 个武器 GLB。模型文件数、登记数和当前玩家可用数不能混为一谈。

**值得拆读**　它的价值在于专门针对成品问题做测试。手持武器的环境反射与地图分开验收，防止金属变好看却洗灰整张地图。支撑手与弹匣有接触距离检测，样本不足时明确判为不可确认。还可参考给角色加辨识边光、按 XZ 网格缩小碰撞候选、限定用途并征得同意后才记录行为样本。

**在本项目中**　延续 #9 的 D 版。选蜂巢与熔脉，在暮砂锻炉和碧水花庭分别腰射、开镜、换弹。沿用独立手臂场景，先让主光方向、反射色响应环境，不改世界材质。武器在手上、切换到背包、落地作为拾取物时都要检查。

**边界**　握持误差按屏幕占比和动作阶段评估，避免照搬 24 像素规则。仓库为 AGPL-3.0，且第一人称组件注明有私有授权内容。借鉴测量方法，自行制作模型、骨骼和测试，不把公开仓库视为完整可用资产库。

**源码索引**　[`README.md:33–49`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/README.md#L33-L49)　[`public/js/maps.js:37–58`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/maps.js#L37-L58)　[`public/js/maps.js:223–241`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/maps.js#L223-L241)　[`public/js/characters.js:410–738`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/characters.js#L410-L738)　[`public/js/authoredvm.js:23–46`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/authoredvm.js#L23-L46)　[`tools/eval/ibl-vm-check.mjs:1–12`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/tools/eval/ibl-vm-check.mjs#L1-L12)　[`tools/eval/lib/vm-contact-diagnostic.mjs:1–14`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/tools/eval/lib/vm-contact-diagnostic.mjs#L1-L14)　[`public/js/collider_grid.js`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/collider_grid.js)　[`public/js/botbrain/recorder.js:1–9`](https://github.com/corosolto/client/blob/857c48d13d594090f92cecaa1afe42c9a26c9cb4/public/js/botbrain/recorder.js#L1-L9)

### P1 · majidmanzarpour/blender-game-skills

**美术资产交付**　363 星 · [MIT](https://github.com/majidmanzarpour/blender-game-skills/blob/f5a1a73aad4a75911185df76dcafd60b1a506c6d/LICENSE) · [f5a1a73aad](https://github.com/majidmanzarpour/blender-game-skills/tree/f5a1a73aad4a75911185df76dcafd60b1a506c6d) · 2026-12-03

这是 Blender 资产制作规程与检查脚本。它要求先记录真实比例、可见与推断部分、零件、运动关节和挂点。适用于武器、角色或建筑的交付管理。没有证据表明一张图输入后就必然得到可直接上线的绑定资产。

**值得拆读**　检查器覆盖负缩放、蒙皮权重、碰撞代理、三角形和可选 UV 检查。导出器能区分低模、变形骨骼、挂点及碰撞体。回读脚本在空白 Blender 场景里重新导入，检查实际交付结果。

**在本项目中**　选弦月或一只带可破部位的精英做一件样品。命名枪口、握把、瞄点、可动部件、敌人弱点与地面接触点。导出 GLB 后在浏览器再验证手臂、转动、离屏裁切及发射点。沿用现有服务端命中体。

**边界**　脚本合格不能证明真实视角好看。首件要与现有程序化方案做同机位 A/B，同时记录下载体积、解码、首见与四人同屏。只有近景优势明显的零件才转离线建模。

**源码索引**　[`skills/blender-image-to-3d/SKILL.md:84–99`](https://github.com/majidmanzarpour/blender-game-skills/blob/f5a1a73aad4a75911185df76dcafd60b1a506c6d/skills/blender-image-to-3d/SKILL.md#L84-L99)　[`skills/blender-image-to-3d/scripts/validate.py:5–16`](https://github.com/majidmanzarpour/blender-game-skills/blob/f5a1a73aad4a75911185df76dcafd60b1a506c6d/skills/blender-image-to-3d/scripts/validate.py#L5-L16)　[`skills/blender-image-to-3d/scripts/export_delivery.py:3–14`](https://github.com/majidmanzarpour/blender-game-skills/blob/f5a1a73aad4a75911185df76dcafd60b1a506c6d/skills/blender-image-to-3d/scripts/export_delivery.py#L3-L14)　[`skills/blender-image-to-3d/scripts/roundtrip.py:1–14`](https://github.com/majidmanzarpour/blender-game-skills/blob/f5a1a73aad4a75911185df76dcafd60b1a506c6d/skills/blender-image-to-3d/scripts/roundtrip.py#L1-L14)

### P1 · img2threejs/img2threejs

**可编辑道具与细节预算**　24,176 星 · [Apache-2.0](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/LICENSE) · [1f038f8865](https://github.com/img2threejs/img2threejs/tree/1f038f8865c7dfc16f14488f3317e8f058dd6c46) · 2026-12-29

项目展示了两种容易混淆的路线。程序化模式产出可编辑的 JSON、Three.js 工厂及复核图，带贴图的 GLB 草稿可以另接生成服务。单图看不到背部与内部结构，因此不能把程序推断当作准确重建。

**值得拆读**　值得看的是如何把对象分件交付，以及按屏幕占用控制几何。细节预算脚本统计提交的三角形，切换时设置两个不同门槛，避免临界距离反复跳变。浏览器截图适配器负责实际画布与取景证据。

**在本项目中**　先让一枚原创武器改造件具有清晰的装配关系，例如电容、散热片、传动杆。武器近景能看到装填动作，地面掉落只保留轮廓，队友远景再减一级。保留同一材质标识和枪口挂点。

**边界**　技术验证要检查背面、握持侧和运动极限。先用自有草图做离线样本，排除每个实例单独建材质、动态重建网格及不可控的生成服务成本。

**源码索引**　[`README.md:5–13`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/README.md#L5-L13)　[`README.md:53–72`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/README.md#L53-L72)　[`SKILL.md:20–52`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/SKILL.md#L20-L52)　[`runtime/scripts/detail-budget.mjs:1–29`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/runtime/scripts/detail-budget.mjs#L1-L29)　[`runtime/scripts/detail-budget.mjs:71–90`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/runtime/scripts/detail-budget.mjs#L71-L90)　[`scripts/capture_threejs_playwright.py:1–26`](https://github.com/img2threejs/img2threejs/blob/1f038f8865c7dfc16f14488f3317e8f058dd6c46/scripts/capture_threejs_playwright.py#L1-L26)

### P1 · gamedev-skills/awesome-gamedev-agent-skills

**射击与关卡设计审查**　19,096 星 · [Apache-2.0](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/LICENSE) · [07bce98d05](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1) · 2026-12-27

文件树中有 82 个技能目录的 SKILL.md，另有 1 个路由入口。五个指定主题均存在。它擅长给实现者列设计问题、计算和验证步骤，不能替代美术制作、实际控制器调校与玩家实验。

**值得拆读**　FPS 文档区分命中模型、射速、击杀用时、散布和后坐。镜头专题关注第一人称输入及抖动。关卡专题要求真实尺度灰盒和软锁检查。Three.js 两篇注明 r188，当前项目在 r180，相关调用要逐项核对。

**在本项目中**　给每把武器补一张试验卡，记录普通、成型和极端配置的首发延迟、弹匣内击杀时间、含换弹持续输出、开镜倍率、移动惩罚和破招收益。例子可先用风隼点射、熔脉近射、弦月蓄力，区分落空、命中和过量伤害。

**边界**　本项目已有开镜屏幕距离缩放和圆锥散布，不宜再套一个倍率。竞技 FPS 的快速 TTK 不能直接移植到四人构筑游戏。比较同一命中率下的构筑差异，允许高配快速收尾。

**源码索引**　[`README.md:14–18`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/README.md#L14-L18)　[`router/SKILL.md`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/router/SKILL.md)　[`skills/genres/fps-shooter/SKILL.md:21–47`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/genres/fps-shooter/SKILL.md#L21-L47)　[`skills/genres/fps-shooter/references/shooting-and-feel.md:67–83`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/genres/fps-shooter/references/shooting-and-feel.md#L67-L83)　[`skills/disciplines/camera-systems/SKILL.md`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/disciplines/camera-systems/SKILL.md)　[`skills/disciplines/level-design/SKILL.md:22–47`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/disciplines/level-design/SKILL.md#L22-L47)　[`skills/web-engines/threejs-scene-setup/SKILL.md:1–7`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/web-engines/threejs-scene-setup/SKILL.md#L1-L7)　[`skills/web-engines/threejs-materials-lighting/SKILL.md:1–8`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1/skills/web-engines/threejs-materials-lighting/SKILL.md#L1-L8)

### P1 · zqxmoon/freightline

**敌人反应与路径恢复**　0 星 · [MIT](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/LICENSE) · [6386a98c37](https://github.com/zqxmoon/freightline/tree/6386a98c37baca8400c239fce32769976501c83d) · 2026-11-16

小型战术 FPS。地图、机器人、武器、回合目标、表现和定机位截图分文件维护。仓库 README 关联 make.fun 的 threejs-fps-02 活动。这里关注的是可读的小型决策循环。

**值得拆读**　机器人区分当前目标、最近可见位置、反应等待、瞄准误差、重新规划与卡住时长。截图模块能把同一套角色和 HUD 布置成指定场景，便于反复检查。

**在本项目中**　保留现有多高度导航，在目标仍存活但长时间无进展时记录位置、视线与路径段。优先换落脚点和重新规划。敌人失去视线后先去最后目击点，给玩家一次有意义的绕柱机会。

**边界**　简单网格不理解本项目高架上下层。站桩施法与接敌停滞也需区别，避免让正在蓄力的敌人突然换路。诊断取景只留在测试构建。

**源码索引**　[`README.md:3–10`](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/README.md#L3-L10)　[`game/src/bots.js:1–25`](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/game/src/bots.js#L1-L25)　[`game/src/bots.js:46–101`](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/game/src/bots.js#L46-L101)　[`game/src/map.js`](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/game/src/map.js)　[`game/src/shot.js:1–21`](https://github.com/zqxmoon/freightline/blob/6386a98c37baca8400c239fce32769976501c83d/game/src/shot.js#L1-L21)

### P1 · Moh4696/open-3d-skills

**固定时间轴与动作检查**　936 星 · [MIT](https://github.com/Moh4696/open-3d-skills/blob/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e/LICENSE) · [abb53d2322](https://github.com/Moh4696/open-3d-skills/tree/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e) · 2026-11-30

九个技能中，threejs-scene 与 frame-capture 最有价值。纯代码三维场景是其中一条路线，全仓还包含其他图像与演示工具。

**值得拆读**　录制器可替换页面时钟，让每个输出帧推进固定的时间。适合比较击发、换弹和爆发光效的关键时序。

**在本项目中**　为 D 版武器做关键帧接触表，抽取压扳机、枪口喷焰、机匣后坐、复位、换弹接触五个时刻。分离游戏时间与特效时钟，使用录好的状态序列驱动独立取景页面。

**边界**　虚拟 60 fps 录像不能证明实时 60 FPS。连接权威服务器的活房间也不能任意冻结客户端时钟，真实帧时、延迟与断线恢复应独立测试。

**源码索引**　[`README.md:125–140`](https://github.com/Moh4696/open-3d-skills/blob/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e/README.md#L125-L140)　[`skills/threejs-scene/SKILL.md:1–25`](https://github.com/Moh4696/open-3d-skills/blob/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e/skills/threejs-scene/SKILL.md#L1-L25)　[`skills/frame-capture/scripts/record.py:1–16`](https://github.com/Moh4696/open-3d-skills/blob/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e/skills/frame-capture/scripts/record.py#L1-L16)　[`skills/frame-capture/scripts/compare.py`](https://github.com/Moh4696/open-3d-skills/blob/abb53d2322de84e18c644c4fb43bbddd2cb6ca7e/skills/frame-capture/scripts/compare.py)

### P2 · nexu-io/opengame

**自测契约与模板管理**　8,010 星 · [Apache-2.0](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/LICENSE) · [8b497f8fa7](https://github.com/nexu-io/opengame/tree/8b497f8fa76efedcfa763bd20bb793b12366e5a9) · 2026-12-29

README 主推 25 个内置可玩模板。该提交的 templates/games 下按子目录统计有 462 个直接包含 index.html 的目录。这是文件入口数，无法据此断言有 462 套独立或合格玩法。项目介绍里的 Unity、Unreal 表述也不足以证明每个引擎都具备同等的可交付能力。

**值得拆读**　高价值部分是模板自测和浏览器可靠性。严格模式要求自测结果合法、明确，覆盖缺失、格式错误及假通过。浏览器并发、启动入口和错误分类也有单独测试。

**在本项目中**　给局部玩法提供一套测试描述，写清进入条件、操作、必须出现的状态、要保留的图像与日志。例如四端收到相同的发令事件，打断后标记消失，服务端没有结算这次攻击。

**边界**　现有项目已经有构建、联机、无头检查和部署工具。先统一结果格式，保持当前技术栈。抽样只验证了仓库里存在的契约和断言，没有逐个启动模板或验证商业宣传。

**源码索引**　[`README.md:36–43`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/README.md#L36-L43)　[`README.md:92–97`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/README.md#L92-L97)　[`tests/game-template-selftest.test.ts:23–44`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/tests/game-template-selftest.test.ts#L23-L44)　[`tests/game-template-selftest.test.ts:110–135`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/tests/game-template-selftest.test.ts#L110-L135)　[`tests/game-playtest-reliability.test.ts:160–206`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/tests/game-playtest-reliability.test.ts#L160-L206)　[`shared/playtest-screenshots.ts`](https://github.com/nexu-io/opengame/blob/8b497f8fa76efedcfa763bd20bb793b12366e5a9/shared/playtest-screenshots.ts)

### P2 · gokayfem/blockout-to-real

**灰盒到材质与灯光**　33 星 · [MIT](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/LICENSE) · [ac82c32b00](https://github.com/gokayfem/blockout-to-real/tree/ac82c32b00b56d6221a08796176cd8036694e123) · 2026-11-11

从灰盒到目标画面再回到可重光照场景，项目针对 UV、材质与几何调整分阶段处理。README 明确目标和分解需要 fal，并列出了 Blender、图像处理和机器学习依赖。

**值得拆读**　重光照求解器拟合多盏光的贡献，再约束色调和强度。可借鉴的是逐层定位差异，并用另一台相机和另一种光照查验。

**在本项目中**　对同一扇门做三版评审，第一版统一灰色只看比例，第二版加色块和粗糙度，第三版加光。每版各看正面、侧面、开镜和逆光。拒绝用一张正面概念图覆盖整面可近看的墙。

**边界**　完整流程有外部传输与按次费用。当前仅建议在本地用自有场景和人工灯光复核，用户未授权前不向图像服务发送素材。

**源码索引**　[`README.md:55–66`](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/README.md#L55-L66)　[`README.md:104–108`](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/README.md#L104-L108)　[`README.md:146–150`](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/README.md#L146-L150)　[`skills/blockout-to-real/scripts/b2r/relight_solve.py:1–21`](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/skills/blockout-to-real/scripts/b2r/relight_solve.py#L1-L21)　[`tests/test_relight.py`](https://github.com/gokayfem/blockout-to-real/blob/ac82c32b00b56d6221a08796176cd8036694e123/tests/test_relight.py)

### P2 · op7418/guizang-game-skill

**角色动作与反馈**　700 星 · [AGPL-3.0](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/LICENSE) · [6001e56e1e](https://github.com/op7418/guizang-game-skill/tree/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2) · 2026-11-11

项目来自斜俯视角色动作游戏制作经验，覆盖概念图、模型、动作、战斗反馈和单文件交付。README 描述了即梦和 Tripo 的外部生成步骤。

**值得拆读**　最可取的是分阶段交样、单独角色展示页和局部受击响应。把已经实际验证的内容与只通过加载的内容分开，尤其适合多个 Agent 并行交付资产。

**在本项目中**　精英受击时让肩部、甲片或发光部件短促反应。让目标命中点继续对齐服务端。建立急停、被打断、重新追击的三段近景演示，检查手感是否连贯。

**边界**　第三人称格斗的停顿若直接加到第一人称联机镜头上会干扰瞄准。不要冻结模拟、吞掉换枪与闪避输入，或把全部资源内嵌进邀请页。仓库是 AGPL-3.0，外部生成内容另行核实来源。

**源码索引**　[`README.md:29–42`](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/README.md#L29-L42)　[`SKILL.md:24–34`](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/SKILL.md#L24-L34)　[`references/combat-feel.md:9–24`](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/references/combat-feel.md#L9-L24)　[`references/assets.md`](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/references/assets.md)　[`scripts/build_single_html.mjs`](https://github.com/op7418/guizang-game-skill/blob/6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2/scripts/build_single_html.mjs)

### P2 · JefaCVC/agentstrike-fps

**地点命名与视觉路标**　1 星 · [MIT](https://github.com/JefaCVC/agentstrike-fps/blob/a39cb82b851ef43b9e7688362ee05bf568b22576/LICENSE) · [a39cb82b85](https://github.com/JefaCVC/agentstrike-fps/tree/a39cb82b851ef43b9e7688362ee05bf568b22576) · 2026-11-16

项目自述为单人对 AI 的战术 FPS，包含角色能力、局间购买和短回合。README 有 make.fun 活动链接。可读的亮点集中在地图位置命名与门面生成。

**值得拆读**　按世界坐标得到位置名，用可重复的图案和招牌做局部区分。与通用小地图标记结合，比按坐标报点更易在语音中交流。

**在本项目中**　让玩家把西风集市识别成门楼、棚下、断墙三处短称呼。只在场景和标记里使用已有视觉特征，验证两名新队友能否在五秒内指出对方所说的位置。

**边界**　不引入购买、抽取和段位系统。其单机 AI 回合不能证明多人联机稳定，也没有凭活动徽章认定其获奖。

**源码索引**　[`README.md:3–14`](https://github.com/JefaCVC/agentstrike-fps/blob/a39cb82b851ef43b9e7688362ee05bf568b22576/README.md#L3-L14)　[`game/js/game.js:106–137`](https://github.com/JefaCVC/agentstrike-fps/blob/a39cb82b851ef43b9e7688362ee05bf568b22576/game/js/game.js#L106-L137)　[`game/js/game.js:173–211`](https://github.com/JefaCVC/agentstrike-fps/blob/a39cb82b851ef43b9e7688362ee05bf568b22576/game/js/game.js#L173-L211)　[`game/js/data.js`](https://github.com/JefaCVC/agentstrike-fps/blob/a39cb82b851ef43b9e7688362ee05bf568b22576/game/js/data.js)

### P3 · josazar/skill-endless-scene

**远景速度线索**　80 星 · [MIT](https://github.com/josazar/skill-endless-scene/blob/a3be493d841a4634a19d7e2b16768f00c704e85d/LICENSE) · [a3be493d84](https://github.com/josazar/skill-endless-scene/tree/a3be493d841a4634a19d7e2b16768f00c704e85d) · 2026-12-15

主体是 Spline 场景与相关工具。相机和主角可留在原位，由道路和多层景物循环移动制造速度。技能内容含精灵卡片，也有真正的三维部件。

**值得拆读**　可以参考近、中、远景的相对速度和循环接缝检查，特别是风跃台跨越山脊时的掠过感。

**在本项目中**　只在远处云带、旗帜和桥外景观试用。人物、碰撞、真实地形和目标点始终由世界坐标控制。

**边界**　原地循环无法支持自由回头、侧向移动和桥上桥下的真实视差。若降低敌人可见度或让玩家误判落点，去掉该层。

**源码索引**　[`skills/endless-scene/SKILL.md:3–26`](https://github.com/josazar/skill-endless-scene/blob/a3be493d841a4634a19d7e2b16768f00c704e85d/skills/endless-scene/SKILL.md#L3-L26)　[`skills/endless-scene/scripts/check.mjs:1–9`](https://github.com/josazar/skill-endless-scene/blob/a3be493d841a4634a19d7e2b16768f00c704e85d/skills/endless-scene/scripts/check.mjs#L1-L9)　[`README.md:1–17`](https://github.com/josazar/skill-endless-scene/blob/a3be493d841a4634a19d7e2b16768f00c704e85d/README.md#L1-L17)

### P3 · Shellishack/3d-web-game-dev-skills

**参数化占位件**　6 星 · [MIT](https://github.com/Shellishack/3d-web-game-dev-skills/blob/9eae28dd67b146e7a0471bad382b170f76b16935/LICENSE) · [9eae28dd67](https://github.com/Shellishack/3d-web-game-dev-skills/tree/9eae28dd67b146e7a0471bad382b170f76b16935) · 2026-06-07

小型三维游戏脚手架，包含程序化低多边形对象和环境技能。模型脚本给出可命名的子网格与底部居中原点约定。

**值得拆读**　借用固定轴向、接地原点、参数表和命名方式，可让策划生成的占位物与后来替换的正式件共用位置和尺寸。

**在本项目中**　用于路障、路牌、栏杆、测试靶和视线占位体。正式件替换时比对外包围盒、地面接触和移动通道宽度。

**边界**　示例的低多边形造型与现有近景武器美术目标不同。只保留数据契约，不再引入第二套运行框架。

**源码索引**　[`README.md:5–30`](https://github.com/Shellishack/3d-web-game-dev-skills/blob/9eae28dd67b146e7a0471bad382b170f76b16935/README.md#L5-L30)　[`generate-low-poly-model/SKILL.md`](https://github.com/Shellishack/3d-web-game-dev-skills/blob/9eae28dd67b146e7a0471bad382b170f76b16935/generate-low-poly-model/SKILL.md)　[`generate-low-poly-model/scripts/procedural-low-poly-models.js:5–17`](https://github.com/Shellishack/3d-web-game-dev-skills/blob/9eae28dd67b146e7a0471bad382b170f76b16935/generate-low-poly-model/scripts/procedural-low-poly-models.js#L5-L17)　[`generate-low-poly-model/scripts/procedural-low-poly-models.js:192–224`](https://github.com/Shellishack/3d-web-game-dev-skills/blob/9eae28dd67b146e7a0471bad382b170f76b16935/generate-low-poly-model/scripts/procedural-low-poly-models.js#L192-L224)

## 下一轮可执行方案

### A · 让一间店铺改变三条路线

建议接续仓库已有的 [#7 重开站位提案](issues/rematch.md)。首局保留当前教学，重开时试验两个版本。先动西风集市，将街道、店内和外侧坡道连成一个小循环。新增部分只使用原创布局，门框、柱子和货架分别标记通行与阻挡规则。

| 路线 | 看到的机会 | 对手的配合 | 玩家可选的反制 |
|---|---|---|---|
| 主街 | 快速看到目标，长枪射界好 | 旗将压住正面，弩鹞延迟截横移线 | 先破旗，或退到门柱后分割射线 |
| 店内 | 能暂时切断长枪视线，侧门通向背面 | 掠沙豺沿直通道前压，砂潜蝎稍后封退路 | 诱冲后横出，贴侧门反打，队友能从另一个入口救援 |
| 侧坡 | 能先看到发令者，队友可交叉火力 | 远程敌人看守坡口，近战敌人从地面逼近 | 点杀发令者，提前占位，或撤回主街 |

**两版只改一个关键变量。** A 版开向侧坡，让队伍先看到远端指挥者。B 版用同一面墙改变主街视线，先出现直线冲锋机会。保持敌人总量、掉落、武器配置、出生预警和可造成伤害相同。先如实跑出差异，再决定是否改变出兵顺序，避免一次改动过多导致无法归因。

**地图验收。** 验证 1–4 人、开局和中途加入、平地和桥层、步行与冲刺、玩家胶囊和最大常规敌人。检查每处必要入口、两端绕行和救援距离。强制遮住一个关键门验证失败分支。回访玩家是否改变首目标、路线和战斗分工，比地图装饰密度更值得跟踪。

### B · 让发令、预判和救援形成节奏

建议接续 [#8 协作反馈提案](issues/rescue.md)。在现有调度器上先做只记录、暂不改变决策的观察版本。用队员最高近期压力防止个别人被连续点名，结合全队位置和已有预警判断是否还存在可用的攻击方向。

| 状态 | 进入依据 | 允许 | 应避免 |
|---|---|---|---|
| 试探 | 刚接敌或刚结束救援 | 单个明确可见的压制动作 | 开局叠两个致命预警 |
| 夹击 | 前排完整，玩家持续站定，有可走出口 | 另一侧延迟施放预判技能 | 读玩家未来输入、锁定后追着闪避修正 |
| 收束 | 有人在读秒、预警重叠或受伤集中 | 已发出的攻击按原规则兑现 | 再添同目标的封路技能 |
| 恢复 | 倒地救援、全队刚破招或强攻结束 | 敌人重新站位，玩家换弹或追杀 | 后台回血、锁血或硬塞阶段 |

优先补一个可验证的交互。A 玩家被点名，B 玩家看到发令者，命中弱点后 A 的危险区立即撤销，双方收到同一条因果明确的反馈。若 A 自己移动出圈，则不把功劳误记给 B。高伤构筑提前击杀时不补发必吃伤害，普通构筑应有走位或点射两种解法。

### C · 把画质预算用在常见视角

建议延续 [#9 美术方案](issues/polish.md)的 D 版，保持武器基础轮廓和瞄具轴线。优先顺序为持枪光色、近景材质、室内外反差、最后才是新体积效果。选器械、石墙、门框各一件。手持件表现磨损和运动反馈，拾取件保留识别色，远处重复物件共享几何和材质。

1. **枪和手。** 给手部场景传入区域天空、地面反射和主光方向。进入阴影时缓动，瞄点和弹量标记保持对比度。第一版目标为零新增贴图、零新增全屏通道。
2. **建筑。** 优先在制作阶段烘焙法线和材质通道。中档用共享贴图和局部遮蔽，高档仅给镜头经常贴近的斜面试视差。所有档位使用同一套碰撞。小型装饰不遮挡敌人的关键弱点。
3. **动画。** 对照满弹腰射、半弹开镜、急停反向、换弹抓握和最后一发。记录武器投影边界、瞄点偏差以及手掌到弹匣的可见距离。资产制作先做一件重导入样本，保持程序化旧件作为回退。
4. **表现边界。** 受击抖动只能在客户端局部表现层发生，不能更改服务端弱点。预警颜色、倒计时和安全区要能穿过暗部与强光。贴图上的假深度不产生额外命中面。

### D · 把实机验证接到每轮样片

| 要回答的问题 | 采样方式 | 建议的放行条件 |
|---|---|---|
| 取景可信么 | 每镜头新页面，固定随机数、状态时间、曝光、相机与像素比例，静置到纹理就绪 | 同设备重复取景稳定，缺图、质量档不符或样本不足明确失败 |
| 可读性更好么 | 对照老图，分别检查轮廓、危险区、准星与弹量标记 | 低档与高档都能找出安全方向，无触控遮挡，坏图样本能触发检查 |
| 实际更流畅么 | 冷启动至少 5 次，普通和极致画质，记录首次射击、换枪、首只精英、首个协攻 | 保留首帧，报告 P50/P95/P99、最差帧、超过 50 ms 次数和程序增量。P95 恶化超过 2 ms 先排查 |
| 打开链接仍然快么 | 记录初始模块、引擎延迟加载与中断恢复 | 沿用首屏脚本 gzip 严格小于 64,000 B 的门槛，0.22 实测 60,465 B，距门槛仅 3,535 B |
| 四人会不会错判 | 服务端事件加编号，对照四个实际 WebSocket 客户端，包含弱点打断、断线和恢复 | 队员看到相同终态，结算无重复，跨层不穿墙，训练房和正式房有清晰边界 |

本项目上轮 145 秒极致画质抽样曾看到 283.3 ms 长帧，实际输出约 60 FPS。后来五次冷启动没有复现同一时间的停顿，其中一次在最初阶段出现 83.2 ms。不能从时间相关性断定来源。先在现有预热前后记录程序数量、贴图上传与资源解码，再决定加哪些预热动作。

### 技术依据和使用边界

- [Three.js WebGLRenderer 文档](https://threejs.org/docs/pages/WebGLRenderer.html)说明异步编译可用并行着色器编译扩展。实际还需覆盖阴影和后处理变体，具体能力以本项目锁定版本为准。
- 重复摆件在几何和材质一致时可评估 [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)。已有静态合批的部分先比较实际绘制次数与剔除代价。
- 引入离线 GLB 样本时再考虑 [GLTFLoader 的纹理加载接口](https://threejs.org/docs/pages/GLTFLoader.html)，不应仅为了参考学习就把新解析器放到首屏。

## 建议的研发顺序

| 顺序 | 试验 | 初估投入 | 交付与停止条件 |
|---|---|---|---|
| 1 | 证据与测试修正 | 1–2 人日 | 修正低档断言，补合击取消归因和冷启动跟踪。旧版能稳定复现后再做对照 |
| 2A | 西风集市灰盒 | 3–5 人日 | 两个布局、三条通道、拒绝原因和回放。出现无出口、无救援路径或穿层立即退回 |
| 2B | 蜂巢、熔脉受光 | 2–3 人日 | 与 2A 并行。只改手部光色、不改场景。若弱点辨识下降或成本超线则不扩展 |
| 3 | 双人拆招与小队节奏 | 3–5 人日 | 先观察，再启用。对比站定、绕行、主动破招和满配秒杀，保持强构筑收益 |
| 4 | 联机回归与真人验证 | 1–2 人日 | 自动回放后请回访玩家交叉体验。先看是否能说清为什么换位、谁救了自己，再决定是否扩到四图 |

以上是单区域原型的规划估算，合计 10–17 人日，任务可以并行。未计入大批量重制资产、招募时间或采购。若只能做一次短迭代，优先完成第 1 项和第 2A 项，保留第 2B 项作为独立画面对照。

**授权和资料边界。** 许可证列按根 LICENSE 文件记录，不能推断模型、贴图、品牌、外部模型产物和第三方子目录都有同样的使用条件。两项 AGPL 项目仅建议研究工作方式。两项活动项目的 API 返回 NOASSERTION，经核对根文本均为 MIT。当前没有把任何外部项目的代码、美术或音频并入游戏。后续如需实际引入，再按具体文件、依赖与发布方式逐项复核。
