import { assertItemOwner } from '../items/ownership.js';
import { getWeaponStatusType } from './weapon-domain.js';
import { settleWeaponUse } from './weapon-usage.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';

/** Fear is an area status cast, not a standard hit: no damage, proc or target-list pipeline. */
export function useFearWand(weapon, user, scope) {
  const { actor } = scope;
  assertItemOwner(actor, weapon);
  const { ports } = scope;
  if (weapon.堆叠数量 <= 0 || weapon.自定义数据.get('冷却剩余') > 0) return 0;

  let affected = 0;
  const range = readWeaponStat(scope, weapon, 'getFinalWeaponAttackRange', '最终攻击范围');
  const duration = weapon.自定义数据.get('恐惧持续时间');
  const cells = [];
  assertItemOwner(actor, weapon);
  // Keep column-major traversal and repeated occurrences of the same monster.
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const x = user.x + dx;
      const y = user.y + dy;
      if (x >= 0 && x < ports.getSize() && y >= 0 && y < ports.getSize()) {
        const cell = ports.getDungeon()[y][x];
        if (
          cell?.关联怪物 &&
          cell.关联怪物.当前生命值 > 0 &&
          !(cell.关联怪物 instanceof ports.getArchmageType()) &&
          cell.关联怪物.状态 === ports.getActiveMonsterState()
        ) {
          assertItemOwner(actor, weapon);
          const lineOfSight = ports.getLineOfSight();
          assertItemOwner(actor, weapon);
          const visible = lineOfSight.call(void 0, user.x, user.y, x, y, range);
          assertItemOwner(actor, weapon);
          if (visible) {
            const monster = cell.关联怪物;
            const Status = getWeaponStatusType(weapon, scope);
            assertItemOwner(actor, weapon);
            new Status(
              '恐惧',
              ports.getEffectColor('恐惧'),
              ports.getEffectIcon('恐惧'),
              duration,
              null,
              null,
              monster,
              1,
            );
            assertItemOwner(actor, weapon);
            affected++;
            cells.push({ x, y });
          }
        }
      }
    }
  }
  assertItemOwner(actor, weapon);
  if (cells.length > 0) {
    const showCells = ports.getCellEffect();
    assertItemOwner(actor, weapon);
    showCells.call(void 0, cells, ports.getEffectColor('恐惧').slice(1), 50);
    assertItemOwner(actor, weapon);
  }

  // Even a cast with no target consumes durability and starts cooldown.
  settleWeaponUse(
    weapon,
    ports.getDestroyItem,
    ports.getNotify,
    actor,
    weaponSettlementOptions(scope, weapon),
  );
  assertItemOwner(actor, weapon);
  const notify = ports.getNotify();
  assertItemOwner(actor, weapon);
  if (affected > 0) {
    notify.call(void 0, `${weapon.名称} 使 ${affected} 个怪物陷入恐惧！`, '成功');
  } else {
    notify.call(void 0, `${weapon.名称} 未影响任何目标。`, '信息');
  }
  assertItemOwner(actor, weapon);
  const refresh = ports.getRefreshEquipment();
  assertItemOwner(actor, weapon);
  refresh.call(void 0);
  assertItemOwner(actor, weapon);
  return affected > 0 ? 1 : 0;
}
