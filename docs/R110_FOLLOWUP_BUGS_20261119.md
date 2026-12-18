# R110 新增玩法缺陷核查

日期：2026-11-19。范围：当前本地源码的限定只读审查。

以下是本轮最初确认的七项缺陷及原始原因记录，不是当前全部仍未修复的清单。结论来自实际入口、条件和后续回调的代码核对，没有读取用户私有存档，也没有操作现有服务器／Edge。

更新：第 1—6 项已纳入当前玩法一致性补丁；第 7 项最终离队待奖规则仍未收口。新增远射、地刺／失明、穿箱、史莱姆观察者状态和超堆叠收据问题也已修。范围与分次验证记录见 `R110_GAMEPLAY_CONSISTENCY_FIX.md`，不能由此宣称全内容矩阵通过或零 Bug。

后续新增的单机便携障碍物暂停拒绝、联机障碍物占位、充能魔杖植物／整体传送占位、诡魅天气离线房间保护及专用落点已修，见 `R110_PLACEMENT_WEATHER_FIX.md`。原七项原因记录保持不变，第 7 项仍未修。

2026-11-21 又修复吸能／水怪／旋风按离线坐标抢受击者、宠物重叠归属及药水水域接触／执行域，见 `R110_MONSTER_CONTACT_FIX.md`。第 7 项待奖离队规则仍未收口，没有用新增专项替代全玩法验收。

同日原生 WAIT 确认并修复水怪拉入倒地队友格；吸能占位／私有潜行导航及倒地重叠受击选择一并修复，见 `R110_BODY_PULL_FIX.md`。第 7 项仍未修；全内容／死亡奖励／长局不据此宣称完成。

## 1. 联机岩浆致死后，倒地身体重新获得火焰

低血量角色没有抗火／水鞋，踩入岩浆先受 10 点伤害并触发倒地清理。`src/features/player/actor-landing-environment.js` 的 `applyLava` 随后仍创建火焰状态；这份新状态不在刚结束的死亡清理集合中。

`src/application/world-turn.js` 仍将当前在场倒地身体交给 `src/features/world/turn-cycle.js` 的状态回合循环。`src/features/player/status-tick-effects.js` 的 `burnTarget` 不仅结算伤害，还烧木质装备、卷轴、耗用随机数。`src/application/world-actors.js` 的救援只恢复倒地／生命值，不移除此新状态。联机不能靠普通单机死亡后的全局停回合掩盖这条路径。

## 2. 单机从背包使用部分消耗品会被错误拒绝

普通单机也创建 `ActorDirectory`。打开背包时，`src/features/inventory/panel-toggle.js` 保留原本的本地 `允许移动 +1`；点击物品“使用”，仍经 `src/application/player-item-use.js` 传入明确本地角色。

烟雾弹、急救绷带、能量熔炉、毒气瓶、照明弹的适配器会进入 `src/application/world-actor-consumables.js`，而它要求 `允许移动 === 0`。因此正常背包开窗就会触发 `INVALID_ITEM`，效果不执行。原单机物品规则没有这项 UI 锁拒绝。这不是新联机背包 lease 的问题，不能通过取消单机暂停来掩盖。

## 3. 单机融合区满包取回金币会丢失金币

将最后一枚背包金币送到融合区，关闭背包，拾取其它物品填满背包，再打开背包点击融合金币槽，可到达此路径。

`src/features/crafting/fusion-staging.js` 的 `removeFusionItem` 在金币分支先清空融合槽和金币数量，再尝试收集新金币，忽略 `false`。满包后两处都不保留金币。非金币分支会把物品放回；联机走 `src/application/world-actor-fusion-transaction.js`，先检查实际收集成功再清槽，并有失败回滚。此项是当前单机已有缺陷，不是联机事务回归。

## 4. 联机快速连续卸下，会把装备重新穿回去

`src/ui/inventory/equipment-input.js` 的槽位右击走 `src/application/player-equipment.js` 的 `unequipLocalPlayerSlot`，发出的意图仍是 `{ type: 'equip', id }`，没有“确定卸下”的语义。

第一次卸下的私有状态尚未回到浏览器时，再次右击仍看到同一装备，协议为它分配另一个新序号。服务器允许这种较旧的确认版本，`src/application/runtime-host.js` 按处理时的 `已装备` 状态执行 toggle：第二包把刚卸下的物品再次装备。这是两个真实新输入的竞态，不是同序号重放。原单机第二次调用时槽位已经空了。

## 5. 陷阱来源毒气仍会误选离线旧身体

B 先注册，在已喷出的陷阱毒气格断线，A 再踩入同格时，`src/application/poison-gas.js` 和 `src/application/invisible-gas-trap.js` 仍返回注册身体列表。`victimAtCell` 先找到旧坐标 B，实际进入者 A 又被 foreign-victim 校验拒绝。收集入口捕获异常，可能让 A 移动成功却漏掉效果。

更严重的正常可达组合是大风把未触发陷阱移到 B 的空旧格：A 踩入后，`src/features/world/invisible-gas-trap.js` 先写“已触发”，随后在选靶校验处抛错；喷毒／揭示陷阱群没有执行，之后又被“已触发”短路。本轮修好的毒液入口没有覆盖这两个独立陷阱入口。

## 6. 离线宠物旧坐标仍阻止水／岩浆形成黑曜石

`src/application/world-actor-buckets.js` 的液体专用 `getPositionAvailable` 仍直接查看所有 `activePets` 坐标，没有物理存在／楼层过滤。正常岩浆扩散遇到该空旧格上的水时，`src/features/items/magma.js` 先清掉水，再放黑曜石；放置会被离线宠物阻止。

结果是水消失却没有形成原本应有的黑曜石阻挡。黑曜石构造函数已经登记未放置实例为计时器。通用物品放置的物理存在修复不能自动覆盖此专用入口。

## 7. 新待领奖品在最终离队后仍锁定旧昵称

这是本轮新待奖机制的已知未收口边界，不是暂时断线恢复。

`src/application/gambler-prize-delivery.js` 将 NPC 待奖绑定为 `actorId` 字符串。正式离队／会话过期会经 `runtime-host.js` 删除角色；`world-actor-fee-npc.js` 的移除监听只关闭报价，没有处理 NPC 的待奖记录。留下的队友仍被“其它付款人”拦住，无法继续抽奖。

重新建角时，原生房间可以复用已删除角色的昵称 ID；新身体因此也可能免费继承旧待奖。尚未擅自选择丢弃、退款或转给队友，需一起明确最终离队的奖励处理与角色代际身份。这一边界不应被当成已完成的多人领奖支持。

## 原核查优先级（历史）

先处理倒地后燃烧、单机金币丢失和背包消耗品拒绝；再收口确定卸下意图、陷阱选靶、专用液体占位和待奖最终离队语义。修复后只增加对应边界目标，不重跑旧全套矩阵。
