# 基线：2026-12-28

## 版本与保护状态

本地开发树 `auric-issue-1` 的旧 HEAD 为 `ecb843f9493fbafbf28740a68ed94f8d780e3b55`，分支 `qoder/local-issue-1`；当前 P0 含大量历史未提交工作，不能从旧 HEAD 重建或丢弃。原始 `auric` 主树干净、只读。

远端同一交付分支 `qoder/issue-1-expedition` 已有正常提交 `41719926e93db793a7afc14b0202aae87c85f946`，尚未推送/部署；线上仍是历史 `2caa086`、协议19。新本地 P0 为 `0.15.0-p0`、协议22；发布页 SHA 显示 development 是诚实的未提交状态。本流程不操作远端，不替代发布门禁。

## 已验收 P0 内容

GitHub #1 为历史远征基础，#2 前三批 P0 和 #3 合理的3C/VFX建议已合并本地：十二枪/七敌人辨识、区域分级、复合反馈与独立后坐力、ADS/触控选项；私有实体掉落、六种有界传奇、元素/弹药共鸣；三十普通遗物、六条三阶互斥觉醒、每局有限重抽。勿把这些重新作为未实现功能。

当前恢复快照：`proof/improvement/baseline-p0/source/`，223项源码/依赖清单及26项public构建。`node_modules` 链接仅复用本机已有同版本依赖，不包含在指纹中；独立恢复需按 package-lock 安装。

- source digest：`1f6e3833920417b303cdb25f65544dc603ee98f5156a6eb81f070d511d394c98`
- build digest：`2ef155d2dc46fa47792723dd716abc4d3f82f983e6fc38995887e199f56b2538`
- 清单：`proof/improvement/baseline-p0/{source,build}-manifest.json`

## 已有真实结果与限制

精选原始日志保留于 `proof/improvement/baseline-p0/historical-evidence/`，原临时证据未删除。

- 单测720项：719 pass、0 fail、1 GPU skip；构建通过。
- 实际桌面、触屏竖/横屏完成重抽、觉醒升阶、私有掉落比较/领取、重连；已有截图在原证据目录，未默认搬入全部图片。
- 公共WebSocket四席短程/FULL通过；FULL四区、20据点、同步结局、七项祝福/三枪升级及困难重开。它是输入驱动的模拟玩家，不是未经辅助的真人通关。
- 历史串行前后三轮：RAF p95中位34.7ms、p99 35.2ms；snapshot p95基线66.058ms/当前54.503ms，当前保留85.065ms异常样本；gzip3488311→3518439字节。预算通过，不能据此声称稳定因果延迟提升或60FPS。
- 设备为本机 headed Chrome/Metal，桌面1280×800、触屏模拟390×844及844×390；未证明物理手机/Safari、物理1080p、主观音效全项满意或自然真人通关。

## 首期研究资料

已读取官方正文，不代表实玩《枪火重生》：

- https://qh.duoyi.com/news/news_36345.shtm（2026-12-25）：计数/描述修正、关卡回收通知、选择详情、武器技能与场景UI修复。
- https://qh.duoyi.com/news/news_36162.shtm（2026-12-08）：武器/技能联动、可选终幕、Boss联动与队友秘卷请求/赠送。
- https://qh.duoyi.com/news/news_33734.shtm（2026-01-01）：基础FPS/Roguelite/RPG、随机掉落/关卡、最多四人合作的官方介绍。

Steam公告曾只返回导航壳，海外官网403，不当成全文证据，也不绕过访问限制。研究者可补充可读取资料并明确日期、可信度与适配范围。