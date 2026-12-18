# R110：首领最后一击、死亡反击与奖杯修复（2026-11-21）

本批包：`Chinese-Dungeon-Playable-R110-Throne-Death-Fix`，包含此前三种圣光、首领范围、分身、协作及动画补丁。只修改 `src/features/monsters/throne-guardian-damage.js`：原伤害结算后，只有仍存活的首领才能请求强制随机反击。

## 真实缺陷与修复

原代码在生命归零后仍先调用强制随机技能，再进入死亡清场和奖杯生成。反击可能进入要求“活首领来源”的技能，导致死亡结算被异常打断；这不是需要放宽来源权限的理由。

原生复现使用原建角战士实际背包武器引用，经原首领受伤入口击杀。低血量由原伤害产生，原阶段二转变与王座崩坏自然执行；没有改生命值、阶段、随机数、技能池或概率来指定反击。

修复前首领生命为 0、已从列表移除，却没有奖杯，Host 关闭，抛 `ENDING_THRONE_SOURCE_INVALID`。修复后同一入口正常移除首领，生成一个原奖杯，`snapshotWorldFinalEnding` 标记原最终来源 `dead: true`，Host 仍运行、无异常。

原存活时反击条件、技能池、概率、冷却、伤害、阶段转变、皇家守卫结算、清场和奖杯权限均保留。死亡后不再请求反击，也就不再消费原来的死亡后反击随机选择；没有重置／替换 RNG、调整活首领 AI 或放宽死亡来源权限。

## 有限验证与证据

两个新目标修复前 0/2 FAIL、修复后一次 2/2 PASS，源码／测试体／共同准备逐字节保留。没有重跑此前圣光、范围或其它已通过目标。

- 原纯死亡规则端口：生命归零后曾请求一次反击；修复后反击 0 次，原奖杯 1 次、怪物移除 1 次。
- 原生伤害入口：实际持有武器、原伤害产生 1 生命与原阶段转变后，最后一击正确完成原最终来源及奖杯结算。
- 修复前：`.cache/codex-throne-death-targeted-tSiGhH/receipt.json`。
- 修复后：`.cache/codex-throne-death-targeted-QjWqYv/receipt.json`。
- 当前两个目标的冻结源码：`.cache/codex-throne-death-evidence-gawAkE/current-targets.json`。
- 合同核对：`.cache/codex-singleplayer-parity-audit-xcHSsu/contract-review.json`，221 个明确来源，一个已有死亡 helper 首次显式登记，兼容语句改动 0。

纯规则控制台诊断被 Node TAP 转义为 `# \# {…}`，审计从保留的原 stdout 提取该观察；没有为日志解析重新运行或改写两个测试。原生复现使用原受伤入口和真实武器引用，不是普通武器使用按键、消耗／冷却或完整自然战斗的验收声明。

没有新生产 helper，也没有修改原 HTML、语句 667／683、拾取身份或注册类型。前批证据保留为其原版本；本批实际一次构建、封包、ZIP 清单和 SHA256 见 `.cache/codex-throne-death-final-delivery.json`。

一次构建来源核对：`.cache/codex-singleplayer-parity-audit-0H3RAa/source-map.json`，221 来源与构建一致、兼容语句改动 0。当前 `assets/game.js` SHA256：`2346e52a2b33cef4545815cc1b070415f30d2676bad68de70575ae7f62b51de4`；构建阶段冻结证据复核：`.cache/codex-throne-death-evidence-k9aq5I/current-targets.json`。

## 使用与尚未完成

本批未操作现有服务器、Edge 或私有存档，未覆盖旧包、下载原缺媒体或外部发布。没有运行旧全套、矩阵、浏览器或压力测试。

旧后台不热加载。准备更新时在原控制台 `S` 回车，确认保存成功，再 `Q` 回车确认正常退出；启动新包 `启动游戏.cmd`，Edge 按 `Ctrl+F5`。入口 http://127.0.0.1:4173 ，联机 http://127.0.0.1:3000 。保存失败不要强制关窗。

混沌风暴的临时爆炸来源／宠物／遗留坐标，裂隙／无尽回响等余下技能、全部组合、真正长局及量化流畅度仍需核查。赌徒最终离队／会话过期待奖处置和昵称代际仍需明确，未擅自选择删除、退款、转让或落地。原缺 17 声音和两份可选字体仍保留。完整目标 active，不作零 Bug 或全部玩法完成声明。
