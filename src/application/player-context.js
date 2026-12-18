import { createPlayerContext } from '../features/player/context.js';
import { assignItemTargetHandler } from '../features/player/item-targeting.js';
import { refreshTargetIndicator } from '../ui/items/target-indicator.js';

// Application identity is intentionally separate from the legacy server/socket player ID.
export const localPlayerId = 'local';
export const localPlayerFields = Object.freeze(
  [
    ['position', 'player', '玩家'],
    ['playerAnimation', 'player', '玩家动画状态'],
    ['attributes', 'player', '玩家属性'],
    ['initialAttributes', 'player', '初始玩家属性'],
    ['permanentBuffs', 'player', '永久Buffs'],
    ['inventory', 'player', '玩家背包'],
    ['equipment', 'player', '玩家装备'],
    ['statuses', 'player', '玩家状态'],
    ['petStatuses', 'player', '宠物状态表'],
    ['activeScrolls', 'game', '当前激活卷轴列表'],
    ['itemTargetHandler', 'game', '物品点击监听器'],
    ['activePets', 'player', '当前出战宠物列表'],
    ['summons', 'player', '玩家仆从列表'],
    ['profession', 'player', '玩家职业'],
    ['equipmentCapacity', 'player', '最大装备槽数量'],
    ['totalTurns', 'player', '玩家总移动回合数'],
    ['visitedRooms', 'world', '已访问房间'],
    ['distanceMap', 'player', '玩家距离图'],
    ['trackingMonsterCount', 'player', '跟踪玩家怪物数'],
    ['isGrappling', 'player', '玩家正在钩索'],
    ['movementHistory', 'input', '移动历史'],
    ['lastMoveDirection', 'input', '最后移动方向'],
    ['grappleTimer', 'input', '钩索移动定时器'],
    ['spawnPosition', 'player', '玩家初始位置'],
    ['deathCount', 'player', '玩家死亡次数'],
    ['totalDamageTaken', 'player', '玩家总受到伤害'],
    ['lastDeath', 'game', '上次死亡地点'],
    ['checkpoint', 'game', '已使用存档点'],
    ['revealedCells', 'world', '已揭示洞穴格子'],
    ['isPlacingObstacle', 'player', '玩家正在放置障碍物'],
    ['inventoryCapacity', 'player', '最大背包容量'],
    ['equipmentPage', 'player', '当前装备页'],
    ['equipmentPageSize', 'player', '装备栏每页装备数'],
    ['equipmentPageLimit', 'player', '最大装备页'],
    ['isResting', 'player', '玩家正在休息'],
    ['isTeleporting', 'player', '玩家正在传送'],
    ['teleportPoints', 'world', '传送点列表'],
  ].map(Object.freeze),
);
const localContexts = new WeakMap();

/** Select the assignment owner before evaluating a saved value that may replace runtime state. */
export function getLocalPlayerFieldSetter(runtime, field) {
  const binding = localPlayerFields.find(([name]) => name === field);
  if (!binding) throw new TypeError(`Unknown player field: ${field}`);
  const owner = runtime.state[binding[1]];
  return (value) => {
    'use strict';
    if (field === 'itemTargetHandler') assignItemTargetHandler(owner, binding[2], value);
    else owner[binding[2]] = value;
  };
}

/** Lazy compatibility adapter: initialization, reset and save/network restores keep their live bindings. */
export function getLocalPlayerContext(runtime) {
  if (!localContexts.has(runtime)) {
    const fields = {};
    for (const [field, domain, key] of localPlayerFields) {
      Object.defineProperty(fields, field, {
        get: () => runtime.state[domain][key],
        set: (value) => {
          'use strict';
          if (field === 'itemTargetHandler') assignItemTargetHandler(runtime.state[domain], key, value);
          else runtime.state[domain][key] = value;
          if (field === 'itemTargetHandler' || field === 'isPlacingObstacle')
            refreshTargetIndicator(localContexts.get(runtime));
        },
      });
    }
    localContexts.set(runtime, createPlayerContext(localPlayerId, fields));
  }
  return localContexts.get(runtime);
}
