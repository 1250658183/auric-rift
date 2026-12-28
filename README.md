# 鎏沙裂境 · Auric Rift

一款原创的第一人称合作射击游戏。1 至 4 人用浏览器进入同一支远征队，在四片旷野中选择路线、搭配祝福与武器铭刻、合力击败区域首领。

## 邀请朋友

1. [进入游戏](http://8.154.21.228/rift/)，点击「创建队伍」。
2. 点击「复制邀请链接」，把这条带房间码的链接发给朋友。朋友打开后可改昵称，再点「加入队伍」。如果浏览器禁止自动复制，可以手动复制显示的地址，或告诉朋友六位房间码。
3. 在房间里选择行者和难度。房主点击「开始远征」，其他人按界面提示准备。朋友也可以中途加入尚有空位的队伍。

邀请页先连入队伍，3D 引擎和贴图在后台加载。等候期间可以改昵称或切换行者。如果遇到「战场资源加载失败」，点击「刷新重连」，浏览器会尝试恢复同一个席位。

推荐用开启硬件加速的桌面浏览器和键鼠。需要 WebGL 2。画质默认为自适应，性能充足时可以在设置中选择「极致」。手机建议横屏，左手移动，右手按住射击键拖动瞄准。主页使用 HTTP，联机使用 WebSocket。请用游戏昵称，避免填写个人隐私信息。

## 操作

| 目的 | 键鼠 |
| --- | --- |
| 移动、跳跃、冲刺 | WASD、空格、Shift |
| 射击、瞄准、换弹 | 鼠标左键、右键、R |
| 切枪 | 1 自动步枪、2 霰弹枪、3 电磁精确步枪，或滚轮 |
| 行者技能、救援 | F、靠近倒地队友长按 E |
| 标记或求援、全图 | Q 或鼠标中键、按住 Tab |
| 选择祝福及铭刻 | 1 / 2 / 3 选祝福，Z / X / C 选铭刻，回车确认 |
| 菜单、静音、性能信息 | Esc、M、F3 |

若无法捕获鼠标，可以按住右键拖动瞄准，左键开火，按 L 重新尝试捕获。单人菜单会暂停战斗。联机开菜单时敌人仍在行动。战斗画面超过半秒没有收到状态时，会出现网络波动提示。恢复瞬间会合并同一画面内的积压状态，减少枪声和命中特效堆叠。短暂断线的原席位保留 60 秒，同一标签页刷新可以尝试恢复。

F3 显示本机帧率、往返延迟、最近三秒内战斗状态更新的最大间隔和渲染分辨率。对局正常时，服务器每隔约 50 毫秒发送一次状态。往返延迟低但最大间隔高时，检查网络波动、同一网络内的下载任务和本机是否出现长帧。

远征途中加入的队员会跟随地面上的队友。如果全队都在飞跃，新队员会出现在一名队友即将降落的风跃台旁。

## 从岔路打到首领

每片区域有五处战斗地点。清完前哨后，两侧据点都要攻下，顺序由你决定。跟随光柱前往山脊，再越过山口挑战区域首领。按住 Tab 或长按右上角小地图，查看等高线、各据点的状态和金色高架路线。桥上视野开阔，桥下可以横穿，桥面能挡住子弹。每张图桥心的风泉可让全队存活成员补满弹匣并刷新冲刺和技能一次。

**绕到高处或潜入谷底**。清完前哨后，可以沿战术地图两侧的实线走。琥珀色高地适合远射，青色谷地有坡岸遮挡。两条路的前后都接回主线，途中也能随时下坡或翻过坡岸。走过钟门不会触发战斗。

**远程开战**。高地可以看到对面巡逻的哨兵。用准星直接命中他、接近他或走进据点都会触发战斗。霰弹边缘的弹片和电磁弹穿透后的余弹不会意外触发。远射时，逐光鳐会尝试从附近反击。等橙线变红后横移，或用电磁步枪击中它的光瞳。队友同时招惹第二名哨兵时，他会加入战斗，另一处据点仍需单独攻下。

**挑战猎钟**。进到侧路，离钟不到 29 米时，射中发光的钟心可主动挑战一支精英小队。高地是会锁定射线的逐光鳐，谷地是会近身横斩的刃卫。每张图全队只能选一次。击败精英后走近金色太阳核心，全队本局增加 9.5% 基础伤害。可以绕开猎钟，也可以把追兵引到下一处据点。进入首领战后无法再敲钟。

**飞越两侧据点**。全图上的青色虚线连接两座风跃台，站到圆盘上按空格或点触跳跃，约 2.5 至 3 秒飞抵另一端。途中可以转身开火、侧移微调和冲刺闪避。走过圆盘不会自动起飞，落地稍等片刻即可反向飞回。

### 翻过山脊

从第四处据点出发，三条路都能到达首领所在地。地面镶边和旗帜颜色与地图一致。队伍可以分头行动，随时横穿山坡汇合。

- **金旗高路**能俯瞰终点。用星轨开镜，距离至少 32 米时，第一枪命中首领弱点可以让它失去 4% 额外生命并硬直约 1.48 秒。第一枪命中其他部位会招来追踪弹齐射。
- **青旗低路**能借地势隐蔽。谷底有另一处全队风泉。队友在高处开战后也能拾取，给所有存活成员立即补满弹匣，刷新技能与冲刺。
- **中路**直接穿过断层，可以利用石柱和遗迹交替掩护。途中会有巡逻队迎击。留意队友位置，避免被隔在山口两边。
- 进入 83 米内的开阔地，首领可能发现你。警觉持续约 2.38 秒，炽日难度约 1.85 秒。退到掩体后可以消除警觉。倒计时结束后，首领向每位存活队员追加三枚追踪弹，能射落也能用掩体阻挡。
- 从同一处远距离持续开火会引来两次落点固定的反击。看到「阵地暴露」就移出红圈，余震结束后再返回。主动换位能避免被锁定。

| 区域 | 可行走区域约宽 × 深 | 猎钟高地 / 谷地 | 高架路线 | 首领前高路 / 低路 | 首领及打法 |
| --- | --- | --- | --- | --- | --- |
| 晨曦裂谷 | 140 × 260 米 | 赤帆高地 / 风蚀河床 | 逐风栈桥 | 金帆岗 / 流沙沟 | 赤獠。越过震波。等「扑击锁定」出现再反向跑或侧闪，回身打前额。 |
| 碧水花庭 | 156 × 284 米 | 白鹭崖 / 落英溪 | 沧浪水道 | 云瀑崖 / 镜湖滩 | 蜃后。优先射掉带菱形框的金弹，或在锁定后突然变向。石柱能挡住弹体。 |
| 暮砂锻炉 | 154 × 292 米 | 炉顶矿道 / 沉铁沟 | 铸铁飞梁 | 铁砧脊 / 冷灰道 | 熔锋。横移避开冲斩，跳过旋转火刃，瞄准面甲打断焚轮。 |
| 日蚀圣坛 | 158 × 310 米 | 观星台 / 影月谷 | 观星廊 | 月冠岭 / 星屑溪 | 蚀日神像。提防第二道震波。「蚀日裁决」蓄力时集火胸核或躲到柱后。残血时拆掉追日镜。 |

- 紫色灵链出现时先击败守卫。首领霸体期间无法靠普通弱点射击打断。
- 「震波将至」是预告。等金色起跳提示亮起再按空格。提示会参考你的移动方向和网络延迟，若中途变向，时机会随之变化。
- 赤獠会往你的前方扑。落点锁定后，地上和地图上的橙色扇面会停住。即使冲刺还在冷却，及时转向也能避开。
- 蜃后每轮对每名存活队员发射三颗追魂星。第二颗金弹会预判匀速绕圈。朝弹体开一枪就能拦截，也能帮队友打掉。金弹锁定后只沿直线飞行。
- 熔锋失去灵链保护后会施放「焚轮」。两道火刃从相反方向扫过整张地图，桥面、桥下都有危险。等「现在起跳」亮起再按空格，落地后还要提防第二次扫击。火刃开始旋转后，集中射击面甲能为全队打断焚轮。起手时霸体，留好弹药。
- 蚀日神像的灵链断开后，留意头顶的日轮。射击胸核可以累积全队破招进度。来不及破招时，往小地图上的青色方框跑，直至出现「已遮蔽」。低矮掩体可能挡不住裁决。保持遮蔽直到日轮爆发。
- 赫曜生命低于 34% 时，每名站立的玩家会被一面「追日镜」追踪。紫带会移动，变红后锁定。第一击横移，第二击会预判惯性，留意变向。冲刺可穿过交叉光带，原地跳跃无效。
- 用风隼命中镜心三次、熔脉命中三颗弹片，或用星轨命中一次，即可取消这面镜子剩下的斩击。可以替队友拆镜。每次命中都会少一片金色镜刃。
- 队友同时被施加「同灼印」时，保持超过 5.5 米的距离。不要在预警结束前站在队友的圈内。
- 空中的逐光鳐会追踪瞄准。狙线转红时方向固定，横移离开或提前射击光瞳打断它。
- 绯翎隼会在首图之后加入战斗。它压低一侧翅膀掠过时会投下三枚火羽。第二枚预判直线走位，看到落点后折向跑开，或按提示跳过爆炸。打中翅骨能造成伤害，集中射击发光的额晶能中断后续投弹。已经飞出的火羽仍会落地。
- 金色太阳核心给全队提高伤害，绿色十字补充生命和护盾。首领战结束后，选择祝福并为武器铭刻。
- 第一张地图通关后，选碧水花庭会多一次复起，选暮砂锻炉会提升一阶武器伤害。先后顺序由全队投票决定，平票听从房主。两张地图都打完再进入日蚀圣坛。

## 从源码运行

仓库的 `main` 分支收录 v14a 开发快照，`v13a` 标签对应整理时的线上版本。发布和源码同步是两项独立操作。若要单独查看旧版，可运行 `git worktree add --detach ../auric-v13a v13a`。

源码包含运行素材、原始美术与音轨、测试和部署模板。构建会生成 `public/`。依赖、测试录像和历史压缩包不纳入版本控制。部署脚本适用于原服务器的目录结构，首次本地运行只需执行下列命令。

使用 Node.js 22 和 npm。下列命令在项目根目录执行。

```sh
npm ci
npm run build
npm test
HOST=127.0.0.1 PORT=18430 PREFIX=/rift/ npm start
```

打开 <http://127.0.0.1:18430/rift/>。省略 PREFIX 时页面挂载在根目录。设置 `ASSET_KIB=720` 可在同一进程给所有大文件分批发送，优先提供战斗脚本。已有队伍战斗时，服务会按战斗人数自动降低后台文件的发送速度，给实时联机留出带宽。未设置时，单机开发不限制静态资源传输。修改客户端后重新构建并重启测试进程。服务启动时会把静态文件和压缩后的文本读入内存。

## 实现与验证

本地持续改进采用独立研究、冻结需求、开发与交叉验收，流程和证据索引见 [改进协作](docs/improvement/README.md)；本地台账不等同于 GitHub Issue 或发布批准。

- `shared/` 定义技能、枪械、关卡布局、地形、桥面、碰撞和命中规则。地图坐标以米为单位，前进方向为负 Z。
- `server/` 用 60 Hz 推进模拟，战斗状态通常每秒广播 20 次。服务器处理伤害、掉落、冲刺、救援和结算。客户端先模拟本地输入，再根据服务器确认修正位置。射击检验最多回看 250 毫秒的目标姿态。
- 支持 WebSocket 压缩的客户端可连续压缩同一连接的房间状态。欢迎消息、席位凭据和延迟测量消息独立发送。每个快照都是完整状态，客户端无需手动合并差异。房间状态不包含席位凭据。
- `src/` 包含 Three.js 场景、角色骨架、第一人称武器、操作、界面、音效和后期处理。`media/` 含运行用资源。美术与音频说明见 [ASSETS.md](ASSETS.md)。
- `tests/` 包含规则、模拟玩家、浏览器、性能和录制工具。联机命令默认使用上面的本机地址。测试需要单独启动游戏服务。浏览器测试额外需要 Playwright 对应版本的 Chromium 或本机 Chrome。
- 进度保留在当前对局的服务器内存中。主菜单战绩和偏好存储在当前浏览器。服务重启、房间释放或清除本机数据会影响对应内容。版本切换时原连接可以继续打完，刷新后只能进入新实例的房间。

```sh
npm run test:party
node tests/bandwidth.js
FULL=1 node tests/online.js
HUNT=both FULL=1 node tests/online.js
HUNT=watch PASS=both FULL=1 node tests/online.js
HUNT=both PASS=split FULL=1 node tests/online.js
PASS=both QUALITY=ultra PARTY=4 OUT=proof/crossing node tests/tour.js
VIEWS=vista,spring,salvo,overpass OUT=proof/approach node tests/reel.js
PARTIES=1,2,3,4 node tests/balance-runs.js 32 --links
PARTIES=1,2,3,4 node tests/balance-runs.js 32 --links --hard
SIM_PROFILE=regular PARTIES=4 node tests/balance-runs.js 12 --links --detail
HUNT=high PARTY=1 SECONDS_TO_TEST=65 OUT=proof/ridge node tests/tour.js
HUNT=low TOUCH=1 WIDTH=844 HEIGHT=390 SECONDS_TO_TEST=60 OUT=proof/gully node tests/tour.js
PARTY=4 OUT=proof/party node tests/browser.js
TOUCH=1 OUT=proof/touch node tests/browser.js
CHANNEL=chrome QUALITY=ultra npm run test:frames
COLD=1 node tests/frame-profile.js
node tests/balance-probes.js --full
FULL=1 node tests/balance-navigation.js full
node tests/balance-runs.js 8 --links --normal
node tests/balance-runs.js 8 --links --hard
node tests/shelter.js
node tests/wheel-dodge.js
SAMPLES=2048 node tests/prism-dodge.js
node tests/assets.js
node tests/first-load.js
NO_STILLS=1 node tests/texture-stream.js
LIMIT=3 OUT=proof/limited node tests/arrival.js
KINDS=hawk node tests/balance-probes.js --full
KINDS=hawk FULL=1 node tests/balance-navigation.js 12hawk
node tests/pressure.js
node tests/orbit.js
node tests/orbit.js --hard
node tests/orbit.js --full
OUT=proof/tour node tests/tour.js
STALL_MS=3271 SECONDS_TO_TEST=10 OUT=proof/delivery node tests/tour.js
HUNT=watch PARTY=1 SECONDS_TO_TEST=55 OUT=proof/overlook node tests/tour.js
JITTER=1 FLIGHT_CONTROL=keyboard SECONDS_TO_TEST=49 OUT=proof/keyboard node tests/tour.js
JITTER=1 FLIGHT_CONTROL=touch QUALITY=low WIDTH=844 HEIGHT=390 SECONDS_TO_TEST=49 OUT=proof/touch-flight node tests/tour.js
OUT=proof/join-air node tests/join-air.js
FILM=1 FPS=60 W=1600 H=900 VIEWS=fang,tide,cutoff OUT=proof/counters node tests/reel.js
FILM=1 FPS=60 W=1920 H=1080 VIEWS=hunt,low,outlook OUT=proof/hunt node tests/reel.js
FILM=1 FPS=60 W=1920 H=1080 VIEWS=sidestep,watch OUT=proof/lookouts node tests/reel.js
FILM=1 FPS=60 W=1920 H=1080 VIEWS=wheel,quench OUT=proof/furnace node tests/reel.js
FILM=1 FPS=60 W=1920 H=1080 VIEWS=hawk,falcon OUT=proof/flight node tests/reel.js
FILM=1 FPS=60 W=1920 H=1080 VIEWS=prism,rescue OUT=proof/mirrors node tests/reel.js
```

通关模拟使用脚本输入。模拟命中率、反应延迟和躲避概率见 `tests/balance-player.js`，不代表真人通关率。加上 `--detail` 后，`Combat` 行按每一幕的野外和首领战分列。`types` 数组依次表示出场数、起手次数、实际发招次数、至少发过一招的敌人占比和已死亡敌人的平均存活秒数。`hits` 是各招式每次到达该区域时对全队造成的平均伤害，已排除无敌时间。数据只取自本机模拟。

测量帧率时请单独运行，避免同时录屏或运行负载测试。`tests/tour.js` 在隔离的本机 Chrome 会话中加入测试控制器，与三个独立的联机客户端跑完整场战斗。它会记录八段战斗的帧间隔和渲染统计。结果及局限见 [QA.md](QA.md)。

录制演示需要系统能找到 FFmpeg，或通过 `FFMPEG` 环境变量指定可执行文件。脚本安排角色的起始位置和操作，用游戏引擎逐帧渲染战斗。省略 `VIEWS` 可录制所有章节。

## 发布和回退

服务器的 `/rift/` 由已有 Nginx 代理到回环地址。部署资料位于 `deploy/`。脚本依赖当前主机的目录、服务名与原有站点，仅适用于这套安装。首次接入使用的 `install.sh` 与 `link.sh` 已经完成职责。

日常发布使用独立版本目录和 `roll.sh`。以 SSH 标准输入传入压缩包并核对摘要，保留旧目录。新版本在 `/opt/auric-rift/releases/` 下使用新名称。目录须包含 `public/`、`server/`、`shared/`、`src/beasts/targets.js`、`deploy/`、包清单以及对应的运行依赖 `ws`。

1. 在新目录执行 `sh deploy/roll.sh prepare`。它选择 18431 或 18432 的空闲备用端口，并检查健康状态、页面、入口脚本和所有分块的摘要。会额外保留上一版入口直接引用的脚本块，供切换前已打开的页面继续加载。备用端口有旧连接时请保留原服务。
2. 从回环地址测试创建房间和进入战斗。确认通过后执行 `sh deploy/roll.sh promote`。脚本会检查 Nginx 配置、平滑重载、核对游戏资源及已有站点，验证失败时恢复原路由。
3. 需要手动回退时，在另一个全新目录解开保留的上个版本原始压缩包，按同样顺序预检和切换。退出前从公网检查 `/rift/health`、建房和加入。不要把登录资料放到源码目录或网页资源里。
