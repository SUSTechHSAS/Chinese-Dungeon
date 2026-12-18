/**
 * features/monsters/roster
 * Turn-start roster sweep: defeated monsters release their cell, bar, status and animation
 * entries. Nothing here needs the player.
 */

import { retireActorStatusEffect } from '../player/actor-status-effect.js';

/** Damage and transformation can remove an entity before the next roster sweep sees it. */
export function clearMonsterEffects(monster, statuses, animations) {
  retireActorStatusEffect(statuses?.get(monster));
  statuses?.delete(monster);
  animations?.delete(monster);
}

/** The sweep only runs when the roster still matches the loaded grid. */
export function sweepDefeatedMonsters(ports) {
  if (ports.world.所有怪物 && Array.isArray(ports.world.所有怪物)) {
    ports.world.所有怪物 = ports.world.所有怪物.filter((m) => {
      if (ports.shouldTickMonster?.(m) === false) return true;
      if (m.当前生命值 <= 0) {
        // 执行清理逻辑
        if (m.恢复背景类型) m.恢复背景类型(); // 从地图格子中移除关联
        if (m.血条元素) m.血条元素.remove(); // 移除UI
        clearMonsterEffects(m, ports.world.怪物状态表, ports.world.怪物动画状态);

        // 确保地图格子上没有残留引用 (双重保险)
        if (m.x !== null && m.y !== null && ports.world.地牢[m.y]?.[m.x]?.关联怪物 === m) {
          ports.world.地牢[m.y][m.x].关联怪物 = null;
          if (ports.world.地牢[m.y][m.x].类型 === ports.data.单元格类型.怪物) {
            ports.world.地牢[m.y][m.x].类型 = null;
          }
        }
        return false; // 从数组中移除
      }
      return true; // 保留存活怪物
    });
  }
}
