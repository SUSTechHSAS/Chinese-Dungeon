import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner } from '../items/ownership.js';

function poisonTarget(actor, status, { types, effects }) {
  if (!status.关联怪物) {
    effects.getDamage(actor).call(void 0, status.强度 || 1, '中毒');
    effects.getLog(actor).call(void 0, `你受到 ${status.强度 || 1} 点中毒伤害`, '错误');
  } else if (status.关联怪物 instanceof types.pet) {
    const target = status.关联怪物;
    Reflect.apply(effects.getEntityDamage(actor, target), target, [status.强度 || 1, '中毒']);
    effects
      .getLog(actor)
      .call(void 0, `${status.关联怪物.名称} 受到了 ${status.强度 || 1} 点中毒伤害`, '警告');
  }
}

function corrodePetEquipment(actor, status, effects) {
  const pet = status.关联怪物;
  assertItemOwner(actor, pet);
  const equipment = pet.自定义数据.get('装备');
  if (!equipment) return;
  let corroded = false;
  for (const slot in equipment) {
    const item = equipment[slot];
    assertItemOwner(actor, item);
    if (item && item.自定义数据?.has('耐久') && !item.自定义数据.get('不可破坏')) {
      const before = item.自定义数据.get('耐久');
      const after = Math.max(0, before - status.强度);
      item.自定义数据.set('耐久', after);
      corroded = true;
      if (before > 0 && after <= 0) {
        effects
          .getLog(actor)
          .call(
            void 0,
            `${pet.名称}的${Reflect.apply(effects.getItemName(actor, item), item, [])}被腐蚀损坏了！`,
            '错误',
          );
        equipment[slot] = null;
      }
    }
  }
  if (corroded) {
    effects.getLog(actor).call(void 0, `${pet.名称}的装备被腐蚀了！`, '警告');
    Reflect.apply(effects.getRefreshPet(actor, pet), pet, []);
  }
}

function igniteGrass(actor, status, { world, data, types, effects }) {
  const target = status.关联怪物 || actor.position;
  if (!target) return;
  const x = target.x;
  const y = target.y;
  const cell = world.dungeon[y]?.[x];
  if (cell && cell.环境 === data.environments.草地 && effects.getRandom(actor).call(void 0) < 0.25) {
    const fire = new types.fireItem({ 强化: status.强化 });
    effects.getPlaceItem(actor).call(void 0, fire, x, y);
    effects
      .getLog(actor)
      .call(
        void 0,
        `${target.名称 || (target instanceof types.monster ? target.类型 : '你')}点燃了脚下的草地！`,
        '警告',
      );
  }
}

function burnPlayerEquipment(actor, status, { data, effects }) {
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      if (
        item.材质 === data.materials.木质 &&
        item.自定义数据?.has('耐久') &&
        !item.自定义数据.get('不可破坏')
      ) {
        effects.getDamage(actor).call(void 0, status.强度 || 1, '火焰');
        const before = item.自定义数据.get('耐久');
        const after = Math.max(0, before - 1);
        item.自定义数据.set('耐久', after);
        if (before > 0 && after === 0) {
          effects.getDestroyItem(actor).call(void 0, item.唯一标识, true);
          effects
            .getNotify(actor)
            .call(
              void 0,
              `${Reflect.apply(effects.getItemName(actor, item), item, [])} 被火焰烧毁了！`,
              '错误',
            );
        }
      }
    });
}

function dryPlayerItems(actor, status, effects) {
  // Equipped items are also in the inventory; v1535 dried them twice per tick.
  const items = [...new Set([...actor.inventory.values(), ...actor.equipment.values()])].filter(
    (item) => item != null,
  );
  items.forEach((item) => {
    assertItemOwner(actor, item);
    if (item.自定义数据.has('静默回合') && item.自定义数据.get('静默回合') > 0) {
      const before = item.自定义数据.get('静默回合');
      const decrease = 3 + (status.强度 || 1);
      item.自定义数据.set('静默回合', Math.max(0, before - decrease));
      if (item.自定义数据.get('静默回合') === 0)
        Reflect.apply(effects.getUpdateCountdown(actor, item), item, []);
    }
  });
}

function burnTarget(actor, status, ports) {
  const { effects, types } = ports;
  igniteGrass(actor, status, ports);
  if (!status.关联怪物) {
    burnPlayerEquipment(actor, status, ports);
    effects.getBurnWoodenScrolls(actor).call(void 0);
    dryPlayerItems(actor, status, effects);
    effects.getDamage(actor).call(void 0, status.强度 || 1, '火焰');
    effects.getLog(actor).call(void 0, `你被火焰灼烧，受到 ${status.强度 || 1} 点伤害`, '错误');
    effects.getRefreshEquipment(actor).call(void 0);
  } else {
    const target = status.关联怪物;
    Reflect.apply(effects.getEntityDamage(actor, target), target, [status.强度 || 1, '火焰']);
    if (status.关联怪物 instanceof types.pet)
      effects
        .getLog(actor)
        .call(void 0, `${status.关联怪物.名称} 被火焰灼烧，受到 ${status.强度 || 1} 点伤害`, '警告');
  }
}

/** Periodic rules only: attachment, stacking, progress and expiration live in the lifecycle. */
export function applyStatusTickEffects(actor, status, ports) {
  if (status.类型 === '中毒') poisonTarget(actor, status, ports);
  else if (status.类型 === '腐蚀' && status.关联怪物 instanceof ports.types.pet)
    corrodePetEquipment(actor, status, ports.effects);
  // Independent of poison/corrosion: their callbacks may change the live type.
  if (status.类型 === '火焰') burnTarget(actor, status, ports);
}
