# R110：大魔法师分身死亡修复与新缺陷核查（2026-11-21）

本批包：`Chinese-Dungeon-Playable-R110-Archmage-Clone-Fix`，包含此前伤害归属与自动拾取等补丁。本次只收尾已开始的分身死亡修复；其它新发现列为未修，不代表全内容、长局、零 Bug 或量化高性能验收。

## 已修复

击败原 AI 生成的大魔法师分身，原先会无条件清空最终秘室。本体仍有 39 生命却从名单和格子中消失，房内金币一并消失，原生出口来源报 `BOSS_EXIT_SOURCE_INVALID`。当时 Host 未关闭、错误监听为空，不能将此记录说成已发生 `ROOM_CLOSED`。

现在分身死亡只移除分身自己；仍存活的本体、其它房内物品和本体的出口来源保留。击败本体仍按原规则清场、移除活分身、产生奖励和出口。原击杀计数、能量、宠物经验和脚下拾取等既有分身死亡结算没有被提前返回跳过。

仅修改 `src/features/monsters/archmage-damage.js` 的房间清理条件；不改变职业、难度、掉率、冷却、随机数、基础伤害、地形或 AI。分身身份及父子关系的原保存／恢复实现本来正确，本批没有修改这些代码。

## 有限验证与证据

修复前唯一新原生复现 0/1 FAIL 保留。修复后第一次四项目标为 3 PASS、1 准备失败，整体 FAIL 保留；只纠正失败的单机准备，复查 1/1 PASS，没有重跑已通过的三项。

四个不同目标分次通过：原生分身死亡保留本体与出口；普通单机分身死亡保留本体与金币；原生内存检查点冷恢复保留原分身身份与父子关系；本体死亡正常清场并产生出口。不存在一次 4/4 全绿的执行声明。

单机准备曾错误地仅向原着陆入口传入 actor，缺少旧／新坐标。修正仅为单机失败项增加专用准备，调用原着陆规则记录探索；先前通过的原生共同夹具、全局支持和三个测试体保持原字节。定位和真实伤害造成的低血量是声明的场景输入，不是物理浏览器自然走路或完整 AI 概率验收。

- 修复前：`.cache/codex-archmage-clone-targeted-f3pk8w/receipt.json`。
- 首次修复后整体 FAIL：`.cache/codex-archmage-clone-targeted-k4mJAC/receipt.json`。
- 唯一单机失败项复查：`.cache/codex-archmage-clone-targeted-DMoHmD/receipt.json`。
- 合同审查：`.cache/codex-singleplayer-parity-audit-KGF4fM/contract-review.json`。
- 四项冻结身份核对：`.cache/codex-archmage-clone-evidence-r4s18Z/current-targets.json`。
- 一次构建的源码映射核对：`.cache/codex-singleplayer-parity-audit-KFKR3M/source-map.json`，216 来源一致、兼容语句改动 0。
- 本批 `assets/game.js` SHA256：`05d36a03ee18cdf627d2ea1af8bf8969b6536be22a01b85d24cde7251cb0efd8`。
- 首次审计准备拒绝：`.cache/codex-archmage-clone-audit-first-failure.json`。旧复现快照当时只有三个测试声明，后加的本体死亡目标不能要求在该旧快照中存在；后续所有通过体和依赖仍逐字节核对，没有降低游戏断言或重跑成功目标。

旧对照测试仅对原 HTML 提取的大魔法师房间双循环增加同样的精确条件，防止将原 Bug 重新钉回预期；原 HTML 不改，旧测试套件不执行。216 个明确生产来源、兼容语句 667／683 和原拾取身份按已建立的范围核对；本批实际构建／封包／ZIP 信息见 `.cache/codex-archmage-clone-final-delivery.json`。

## 本轮另发现，尚未修复（历史状态）

后续状态（2026-12-09）：以下两项已在后续版本修复，详见 `R110_BOSS_AREA_FIX.md`、`R110_FROST_DORMANT_PET_FIX.md`。当前源码定向复核 `tests/archmage-spells.test.mjs`、`tests/native-archmage-frost-area.test.mjs`、`tests/native-boss-area-followup.test.mjs` 共 12 项通过，包括冰冻术双身体、王座脉冲／重劈范围与真实宠物归属。下述 FAIL 是原始发现记录，保留作历史证据，不代表当前源码仍有相同遗漏；不能据此认定全部技能或自然战斗已经验收。

1. **大魔法师冰冻术遗漏非索敌队友。** 原生双人在原最终秘室内分别站在 Boss 左右相邻格，原冰冻术成功释放、冷却正常为 6。被索敌 B 生命 100→75.04 并冻结；同在原 5×5 范围内的 A 保持 100、未冻结。`archmage-spells.js` 逐格处理时仅比较所选 target 的坐标／宠物，遗漏其它在场身体。唯一新目标实际 FAIL、来源身份核对通过，原件为 `.cache/codex-boss-area-review-uX17uB/receipt.json`。这是直接调用原具名技能的效果边界诊断，不冒称真实 WAIT 中 AI 随机选中了冰冻术；未改 AI、概率或数值，也没有为消除 FAIL 修改生产源码。
2. **王座守护者范围／路径技能同类遗漏。** `throne-guardian-combat.js` 的领域脉冲对环内只有所选 target 的坐标结算伤害和击退；三连重劈也只结算路径内 target 及其宠物。其它队友即使位于可见攻击环或重劈路径，未进入受击遍历。该项为源码核查，尚未运行对应真实技能链，不能冒称已实测或已修。

上述新发现属于多人命中遗漏，不应通过改变原伤害、AI、攻击范围、冷却或强行选择概率来解决。新包仍包含这些未修边界。

赌徒付款者正式离队／会话过期的待奖处置与昵称代际仍未得到用户选择，本批没有推定同意丢弃、退款、转让或落地。其它剩余组合／长局／量化流畅度以及原缺 17 声音／两份可选字体仍未完成。完整目标继续 active。

## 使用新包

本批没有控制、关闭或重启现有 Edge、3000／4173 服务，没有读取、修改、复制或封装私有存档，没有覆盖旧包或外部发布。

旧后台不会热加载。准备更新时在原服务器控制台输入 `S` 回车，确认保存成功，再 `Q` 回车确认正常退出。启动新包内 `启动游戏.cmd`，Edge 按 `Ctrl+F5`。入口仍为 http://127.0.0.1:4173 ，本机联机为 http://127.0.0.1:3000 。保存失败不要强制关窗口。
