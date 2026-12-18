# R110 伤害归属与自动拾取修复（2026-11-21）

本批包：`Chinese-Dungeon-Playable-R110-Damage-Ownership-Fix`，包含此前 Body-Pull 等补丁。仍是本地可玩增量修复，不是全内容／全部组合／长局／零 Bug 或量化高性能完成声明。

## 已修复

- 宠物与玩家同格不再被误判为玩家近战，单机和原生联机都按宠物真实类型处理。不再错误触发主人的荆棘反伤；原击退仍使用宠物攻击来源坐标，宠物武器保留其原来源规则。
- 联机低血主人不再因错误反伤倒地、打断宠物击杀结算。实测怪物被原宠物攻击击杀后立即移除，计数 +1，主人正确得到 1.5 能量，宠物得到 2 经验；不用等下一回合清尸。
- 击杀奖励归属与地面拾取资格分离。倒地、离线、观察者及非当前真实身体不能通过击杀回调拾取脚下物品；原合法伤害归属、计数和能量规则不被抹除。倒地者的 7 金币、队友新丢给离线旧坐标的 11 金币均正确留在地面。
- 大魔法师保留原版位置命中／免疫门槛，但奖励优先取真实攻击者归属。B 宠物击杀后，B 能量 90→97，A 保持 90；奖励主人的脚下拾取使用其自己的位置，不能借用命中门槛所匹配的队友位置。
- 原生大魔法师命中门槛不再把离线或倒地队友的遗留坐标当成在场站立玩家。两种状态下宠物攻击均被原免疫门槛拒绝，Boss 血量不变、仍在场，不凭遗留坐标绕过免疫。

没有调整职业、难度、费用、掉率、冷却、基础伤害、击退算法、随机数或 AI。原伤害执行帧失效检查继续保留，没有为了漏结算而允许过期回调续写。

旧 v1535 对照工具 `tests/fixtures/bugfix-references.mjs` 同步记录这个已知类型误判修正，避免旧测试将原 Bug 再钉回预期。仅做精确文本匹配／语法检查，不运行旧套件，也不把旧 PASS 重新标记为当前通过；本批执行所用的两个原生／普通房间夹具与共同准备没有因此修改。

## 本次验证范围

仅运行三个新增的修复前边界（2+1，均 FAIL），然后首次执行八个相关失败／新增目标（7 PASS、1 FAIL），只复查唯一失败的单机项（1 PASS）。原诊断里已通过的普通玩家反伤互相致死、非重叠宠物、下一回合清尸等目标没有重跑；旧矩阵、全套、压测和浏览器未运行。

八个不同目标分次通过，不声称有一次 8/8 全绿执行。首次 7/8 的整体 FAIL 和此前所有 FAIL 都保留。

单机项的击退断言最初错误要求怪物进入出生房的新格。原 `movement-planning.js` 明确禁止 room-0 非图鉴怪物入格；仅将这项失败断言改成保留原出生房安全规则，不改生产逻辑、地形、AI 或共同准备。单机实际证明的是原宠物收集／部署／攻击下，主人从原 100→99 的错误反伤变成保持 100；位置为声明的合法场景输入，不是物理浏览器走路验收。原生普通房间目标单独证明原宠物击退 29→31 和实际玩家 MOVE 同格。

Boss 原免疫、原掉落、原下楼出口都通过真实具名 10 层生成及原宠物攻击入口执行。原能量公式存在浮点相加差异；仅对先前已失败的预期增量断言使用相同公式的最终相加结果，不改变奖励数值或实战输入。

## 源码与证据

五个已有生产模块修改，一个新物理拾取资格 helper；另为此前未登记的已有大魔法师结算 helper 建立首次源码合同。源码审计首轮因此安全拒绝，FAIL 保留；补显式登记后通过，不新增或重跑游戏测试。

216 个明确来源与一次构建逐字节匹配，原兼容语句 667／683 和原拾取三份身份文件未改动；这证明构建身份，不代替全部玩法验证。

- 修复前新增边界：`.cache/codex-damage-ownership-targeted-qorbAX/receipt.json`、`.cache/codex-damage-ownership-targeted-Ry6BQi/receipt.json`。
- 修复后首次整体 FAIL：`.cache/codex-damage-ownership-targeted-gjtL7y/receipt.json`。
- 唯一失败项复查：`.cache/codex-damage-ownership-targeted-wNT4nl/receipt.json`。
- 当前八项目标及冻结来源：`.cache/codex-damage-ownership-evidence-tBLd9U/current-targets.json`。
- 首次合同拒绝：`.cache/codex-singleplayer-parity-audit-OtryL7/contract-review.json`。
- 合同审查：`.cache/codex-singleplayer-parity-audit-AB2YE0/contract-review.json`。
- 一次构建的来源核对：`.cache/codex-singleplayer-parity-audit-srOd9F/source-map.json`。
- 本批 `assets/game.js` SHA256：`c0ffd1922bac09f283c2c21c6e3ec6d0f8f8a95fb0338f07753637a4aba3a556`。

前两轮 `.cache/codex-other-bugs-review-20261121.*`、`.cache/codex-pet-damage-lifecycle-review-20261121.*`、`.cache/codex-offline-boss-credit-review-20261121.*`、`.cache/codex-offline-gold-review-20261121.*` 原脚本／JSON 未改。它们仍是原版失败或当时通过证据，不被改写为当前版本通过。

封包／ZIP 的实际清单及哈希以 `.cache/codex-damage-ownership-final-delivery.json` 为准。包刻意不携带 `.cache`、测试、私有保存、源码映射或浏览器 profile；证据位于开发工作区。

## 使用新包

旧后台不会热加载本批代码。本批没有关闭、重启或控制用户 Edge／3000／4173 服务，也没有读写、复制或封装私有存档。

准备更新时，在原服务器控制台输入 `S` 回车，确认保存成功，再输入 `Q` 回车确认正常退出。启动新包内 `启动游戏.cmd`，Edge 按 `Ctrl+F5`。入口仍是 http://127.0.0.1:4173 ，本机联机仍是 http://127.0.0.1:3000 。保存失败不要强制关窗口。

## 尚未完成

赌徒付款者正式离队后的待奖处置和昵称代际仍未收口，没有推定用户同意丢弃／删除／退款／转移奖品。其余 Boss 派生、全部玩法组合、真实多人长局和当前版量化流畅度仍未完成验收；原 17 声音和两份可选字体缺失仍保留，没有下载或制造替代素材。完整目标继续 active。
