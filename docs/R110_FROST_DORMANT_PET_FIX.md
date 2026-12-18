# 冰冻术部署宠物一致性修复（2026-12-09）

核查发现，共用范围索引排除了休眠宠物，但原单机冰冻术会对当前楼层仍部署的休眠宠物调用受伤。冰冻术现在显式允许该类宠物进入范围索引，其它技能继续使用默认的非休眠规则。离线主人、收回宠物和跨层宠物的排除不变；没有改伤害、冷却、范围或随机数。

单机对照夹具补齐存活属性，并在原版和当前版均登记施法怪物的真实占格；不修改原 HTML 对照算法。保留清醒／休眠／跨层宠物、冰盾、炸弹熄灭、火焰清除和格子特效的顺序对照。

将冰冻术双人范围检查从 `.cache` 移到正式 `tests/native-archmage-frost-area.test.mjs`，不再由另一测试隐式导入缓存文件。检查范围内两人均受伤并冻结，且 Host 错误为空。

验证：`node --test tests/archmage-spells.test.mjs tests/native-archmage-frost-area.test.mjs tests/native-minotaur-area.test.mjs tests/monster-minotaur.test.mjs tests/native-boss-area-followup.test.mjs`，27 项通过；`node tools/build.mjs` 成功。两个修改生产模块的当前契约哈希同步更新，历史登记保留。双人冰冻术两人均从 100 降到约 75.04，均冻结，Host 保持运行且错误列表为空。

本批仅短回归，不代表全内容矩阵、浏览器自然战斗、长局或性能验收完成。未操作用户运行中的服务器、浏览器和私有存档。源码及根目录构建已更新，既有 dist 包未更新。
