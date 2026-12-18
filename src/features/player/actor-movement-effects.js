import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner } from '../items/ownership.js';

export function useMovementPortal(actor, terrain, types, effects, travel) {
  const cell = terrain.dungeon[actor.position.y]?.[actor.position.x];
  const portal = cell?.关联物品;
  if (!(portal instanceof types.portal)) return;
  // Local landing already offered terrain gates. Only item cells took the collection branch.
  // Native movement opens its own confirmation and does not pass a local travel record.
  if (travel && (!travel.moved || cell.类型 !== terrain.cellTypes.物品 || portal.是否被丢弃)) return;
  Reflect.apply(effects.getUsePortal(actor, portal), portal, []);
}

export function activateMovementEquipment(actor, terrain, types, effects) {
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      const isRing = item instanceof types.treasureRing;
      assertItemOwner(actor, item);
      if (isRing) {
        const activates =
          item.自定义数据.get('生效层数') === terrain.floor && !item.自定义数据.get('已生成折跃门');
        assertItemOwner(actor, item);
        if (activates) {
          const activate = effects.getActivateTreasure(actor, item);
          assertItemOwner(actor, item);
          Reflect.apply(activate, item, []);
          assertItemOwner(actor, item);
        }
      }
    });
}

export function dropMovementItem(actor, effects) {
  if (actor.attributes.随机掉落 && effects.getRandom(actor).call(void 0) < 0.09) {
    const droppable = [...actor.inventory.values()].filter((item) => !item.是否隐藏 && !item.已装备);
    if (droppable.length > 0) {
      const item = droppable[Math.floor(effects.getRandom(actor).call(void 0) * droppable.length)];
      if (effects.getDropItem(actor).call(void 0, item.唯一标识)) {
        effects
          .getNotify(actor)
          .call(
            void 0,
            `【诅咒】你的 ${Reflect.apply(effects.getItemName(actor, item), item, [])} 不小心掉了出来！`,
            '警告',
          );
      }
    }
  }
}
