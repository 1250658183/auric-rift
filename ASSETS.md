# 鎏沙裂境的美术与音频

## 场景与角色

- 山口的道路与起伏由 `shared/pass.js` 生成。`src/scenery/causeway.js` 用几何体绘制金旗、青旗、日轮瞄具、风帆、双瀑、吊轮和月环。旗帜沿用本作原有织纹并用着色器染色。道路在地形顶点记录所属路线，与全图共用路标和坐标。

- 关卡、台阶、桥梁、市场、拱门、起伏地面和远景由 Three.js 运行时构建。地形高度与游戏碰撞共享同一张高度网格。桥面单独判断通行、射线命中和伤害投影。
- 四张图的高地、谷地和钟门布局由 `shared/flanks.js` 生成，钟身、悬索、旗布及钟心由 `src/scenery/bells.js` 构建。战术地图与场景读取同一份地形、路线和钟心坐标。
- 武器和手臂在 `src/armory/`，敌人与首领在 `src/beasts/`。角色骨骼、蒙皮权重、步态、预备动作、命中反馈和死亡动画由代码生成。发光弱点与服务器判定共用 `src/beasts/targets.js`。
- 绯翎隼的分片翼、翼尖和尾羽在 `src/beasts/hawk.js` 里创建。客户端蒙皮和服务端回溯都用 `shared/flightpose.js` 计算振翅、侧倾和关节位置。三枚火羽的抛物线、爆炸高度和遮挡判定见 `shared/feather.js`。
- 追日镜的晶体、三片金色镜刃和刻痕由 `src/prism.js` 构建。`src/fx.js` 负责空中碎片和地面光带。客户端预警、弹道和服务器落击共同使用 `shared/prism.js` 里的朝向、宽度与蓄力时间。
- 为本作使用 ImageGen 生成了五张原创视觉素材。源图在 `studio/`，网页使用 `media/` 中的 WebP。场景、武器和敌人共用同一份金属贴图。设备未能加载贴图时，场景仍可用基础色绘制。

| 素材 | 源图尺寸 | 用途 |
| --- | --- | --- |
| title | 1672 × 941 | 主菜单的远征场景 |
| squad | 1536 × 1024 | 三位行者立绘与头像 |
| stone | 1254 × 1254 | 岩石、沙地、遗迹饰面 |
| metal | 1254 × 1254 | 上釉、金属、鎏金、陶质表面 |
| sky | 1983 × 793 | 四个区域的天空远景 |

浏览器先显示由同一源图编码的小尺寸 WebP，高清贴图就绪后替换对应的纹理。素材已经打包，日常构建无需重新编码。若更换原始资源，可用安装了 `cwebp` 的开发机执行 `sh studio/web-mips.sh` 生成五张启动贴图。

## 声音

游戏用 Sound 生成原创器乐配乐、风声、步枪、霰弹、电磁步枪、装填与兽吼。音频会在用户交互后初始化，环境和音乐各自循环。技能、命中、锁定提醒和 UI 音效由 `src/sound.js` 即时合成。菜单中的音乐和战斗音量可独立调节。

源码压缩包在 `studio/各素材名/source.wav` 保存各音轨的初始素材。`studio/mix.py` 可使用 Python、NumPy 和原始 WAV 重新整理短音效并接合风声首尾。打包和运行游戏只需 `media/`。以下是重新制作风声时使用的命令。

```sh
python3 studio/mix.py
ffmpeg -i studio/wind-loop.wav -codec:a libmp3lame -b:a 64k -ar 16000 -ac 1 media/wind.mp3
```

## 演示录像

`tests/sequence.js` 为每段指定起点和玩家按键。每次移动、跳跃、开火、前摇和伤害均经过游戏模拟。`tests/reel.js` 逐帧录制真实 WebGL 画面和界面，用离线音频上下文混合游戏素材，再交给 FFmpeg 输出 H.264 与 AAC。演示是脚本操控、分段录制的游戏画面，不能用视频帧率估计实时性能。

```sh
W=1600 H=900 FPS=60 FILM=1 OUT=proof/expedition node tests/reel.js
```

可用 FFMPEG 环境变量指定可执行文件。录像和调试工具都在 `tests/`，不随网页发送给玩家。

## 第三方库

网页使用 Three.js，服务器使用 ws。打包使用 esbuild，浏览器测试使用 Playwright Core。准确版本见 `package-lock.json`，源码包的 `licenses/` 目录保留了各库的许可证。
