# Changelog

本文件补录截至 2026-12-28 的已提交功能历史，按功能提交倒序排列。功能 SHA 用于核对实际 diff，不是本次文档提交的 SHA；各分支保留共同历史，只追加本分支已提交的变更。

- 关联 Issue 表示对应需求范围，不表示整项 Issue 已完成或关闭；公开 Issue #1、#2、#3 在本次核对时仍为 OPEN。
- 审查顺序：Issue/冻结需求 → 本文件 → 功能提交 diff → 验收记录。Changelog 不能代替代码审查或测试。
- 部署状态为 2026-12-28 的实际记录。本次仅维护文档，不修改游戏、不重新执行游戏验收、不重新部署；未提交的本地开发与研究不列为交付。

## 2026-12-28 — RSI 第 1 轮：多触点射击所有权

- 功能提交：`9291c5ed089fec309a22e9b3c9b54ad0ec9763ad`。
- 功能分支：`rsi`；继承公开 P0 `41719926…`，不替换公开交付分支。
- 关联本地 Issue：`ARL-0001`；需求见 `docs/improvement/requirements/ARL-0001.md`，Issue 见 `docs/improvement/issues/ARL-0001.md`。这是独立 RSI 修复，不宣称关闭 GitHub #1、#2 或 #3。

### 修复

- 同一射击按钮由所有仍存活的射击触点共同持有：首个触点产生一次按下边沿，后续触点不重复触发；非最后触点释放不打断持续射击或提前结束蓄力。
- 最后正常 pointerup 才产生一次释放；cancel/lostpointercapture 只取消、不补射。兼容鼠标事件不能绕过触屏所有权，桌面行为、移动和 ADS 范围保持。
- 生产 diff 仅涉及 `src/controls.js` 的触点处理；`tests/inputs.test.js` 补足边沿、武器 cycle、取消及局部回归。

### 留痕与验收

- 随功能提交纳入研究角色、协作流程、需求/开发/验收台账、清单与协作资产校验；这些资产不能代替游戏验收。
- `ARL-0001` 的冻结 AC1–AC5 已 accepted；regression、combat、buildcraft 独立审查通过，协调结论见 `docs/improvement/acceptance/ARL-0001/coordinator-v1.md`。该提交台账完成轮数为 1，不把后续本地轮次写为分支交付。
- 冻结源码 229 项，SHA-256 `04d5c2fb8b2e3559e4d1aca1e0f4db7231a6daa5249da46ae14bb2a785385e22`；构建 26 项，SHA-256 `1623a94e06151a0500ae441cac8d1786edf68b9fa6435c12bb1eec99ff2a9b94`。已提交清单位于 `docs/improvement/releases/rsi-round-01/`，原始证据位于协调工作区，不在公网 Git 中。
- 原开发/独立全量均 1092 pass、0 fail、1 既有 GPU skip；另行独立 GPU 14/14、零跳过。四席短程/FULL 和前后三轮性能预算通过；这些是原验收结果，不是本次文档维护重新执行。
- 部署机交付时额外执行输入测试 50/50 和构建，不冒称重跑全部 GPU/FULL/性能。交付摘要见 `docs/improvement/releases/delivery-2026-12-28.md`。
- 限制：原 FAIL/NT/GPU skip 与方法修正保留；自然 GUI 实体拾取优先仍 not-tested，已有对应单测不能代替它。没有真机触屏/Safari、自然四真人或稳定 60 FPS 证明。第一轮包不含后来第二轮的 FORGE 冷重载初始化修复，也不含第二、三轮其他本地变更。
- 部署状态：此功能提交已在部署机提交并推送，未部署；当前线上仍是公开 P0 `41719926…`。本次只新增 changelog 文档提交。

## 2026-12-28 — 0.15.0-p0：公开 Issue P0 稳定版

- 功能提交：`41719926e93db793a7afc14b0202aae87c85f946`。
- 功能分支：`qoder/issue-1-expedition`；RSI 分支继承此版本，但 RSI 后续变更不等于已部署。
- 关联需求：GitHub #1 的系统升级方向、#2 的阶段验收准入项、#3 的 3C/VFX 合理修改项；仅记录已实现的 P0 范围，不宣称全部商业级目标完成。

### 构筑与掉落（#1、#2）

- 地面掉落增加实体表现与比较/领取界面，服务端保持掉落、席位与领取状态的权威处理。主要 diff：`shared/ground-loot.js`、`server/loot.js`、`src/ground-loot.js`、`src/quartermaster.js`。
- 六条职业觉醒路线支持三阶成长及逐阶效果说明；同一职业路线选择、升级上限与选择可用性保持一致。主要 diff：`shared/buildcraft.js`、`server/awakening.js`、`tests/awakening-ranks.test.js`。
- 扩充带收益和代价的遗物、构筑主题与有限重抽，补足选择、稀有武器及实际战斗效果回归。主要 diff：`shared/buildcraft.js`、`shared/loot.js`、`server/run.js`；核对 `tests/build-draft.test.js`、`tests/relics.test.js`、`tests/legendary.test.js`、`tests/supply.test.js`。

### 手感与可读性（#2、#3）

- 调整 ADS/瞄准、第一人称武器表现、移动/镜头反馈与触屏输入；对应 `src/aiming.js`、`src/motion.js`、`src/controls.js` 及相关测试。
- 增强命中反馈、复合特效、画面后处理与枪械音效，保留效果资源有界的约束；对应 `src/fx-composite.js`、`src/fx.js`、`src/cinema.js`、`src/sound.js` 及 `tests/feedback.test.js`、`tests/vfx.test.js`、`tests/cinema.test.js`、`tests/sound.test.js`。
- 增加武器变体和敌人角色造型的辨识度；对应 `src/armory/variants.js`、`src/beasts/role-forms.js`、`tests/weapon-visual.test.js`、`tests/role-visual.test.js`。

### 版本、验收与交付

- 增加页面版本标注和构建提交 SHA，应用版本为 `0.15.0-p0`，联机协议为 22；对应 `shared/version.js`、`build.mjs`、`tests/version.test.js`。
- 此功能版本已完成既定本机 P0 验收；部署机交付时核对 223 项源码，并在固定有头 Chrome/Metal 中实际单人入局，权威推进 72 ticks，未记录 pageerror 或 console error。线上 28 项 HTTP 资产摘要与发布包一致。
- 部署状态：此功能提交已推送并上线。文档提交不会改变当前运行版本；旧版本和回滚材料保留。
- 限制：自动化/辅助驱动不等于自然四真人体验；不承诺稳定 60 FPS、真机触屏/Safari、长期 GPU 无泄漏或全部商业级目标。原验收失败、跳过、方法修正及限制记录保持。
- 证据位置：部署与原始验收证据保存在协调工作区的 `proof/delivery/` 等目录，不随公网 Git 发布；RSI 分支中的 `docs/improvement/releases/delivery-2026-12-28.md` 保存该功能版本的交付摘要。`QA.md` 提供基础验证方法和局限，不将其旧结果冒充本次 P0 原始证据。

## 2026-12-27 — 合作远征与分支路线

- 功能提交：`2caa086c8ef31451f1d140d3c43525ae212b6eb6`。
- 功能分支：`qoder/issue-1-expedition`，后被公开 P0 版和 RSI 分支继承。
- 关联需求：GitHub #1；GitHub #2 是针对这一提交提出的后续验收评审，不作为该提交已解决 #2 的声明。
- 变更：扩展武器与构筑选择、战术角色、区域路线选择和合作反馈，增加四席回归覆盖。
- 验收/限制：以该提交实际 diff、当时的测试与验收记录为准；本次不重新验证，不从提交标题推导全部需求通过。
- 部署状态：此前已发布，当前线上已由 `41719926…` 的 P0 版替代。

## 2026-12-27 — v14a 开发快照

- 功能提交：`ecb843f9493fbafbf28740a68ed94f8d780e3b55`。
- 关联需求：历史源码整理基线，不追溯声称解决后续 GitHub Issue。
- 变更：保存带扩展路线与守卫遭遇的 v14a 开发快照，作为后续分支共同基线。
- 验收/限制：开发快照不是生产认证；本次只核对历史提交，不重新测试。
- 部署状态：保留为源码基线，不是当前线上版本；本次不修改 `main`。

## 2026-12-27 — v13a 源码与原始资产导入

- 功能提交：`ed2493ff139da75fcff5489026d9c970181dfe32`；历史标签：`v13a`。
- 关联需求：历史源码与资产整理，不追溯关联后续 Issue 的完成状态。
- 变更：导入 v13a 生产源码和原始资产。
- 验收/限制：保留历史基线；本次没有对旧版本重做验收。
- 部署状态：历史线上版本，不是当前运行版本。
