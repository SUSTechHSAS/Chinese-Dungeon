import { roundDurability } from '../items/durability.js';
import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner } from '../items/ownership.js';

function callOwnedItem(actor, item, method, args) {
  assertItemOwner(actor, item);
  return Reflect.apply(method, item, args);
}

/** Strength trials intentionally use raw attack, their own durability settlement, and first weapon. */
export function strikeInteractionAltar(actor, cell, effects) {
  if (
    !(cell.关联物品 instanceof effects.getAltarType()) ||
    cell.关联物品.自定义数据.get('激活条件') !== '力量考验'
  )
    return false;
  const settled = effects.strikeAltar?.(actor, cell.关联物品);
  if (settled !== undefined) return settled === true;
  const weapon = getActiveEquipment(actor)
    .filter((item) => item != null)
    .find((item) => {
      assertItemOwner(actor, item);
      return item?.类型 === '武器' && item?.堆叠数量 > 0 && item?.自定义数据.get('冷却剩余') == 0;
    });
  if (!weapon) return false;
  const altar = cell.关联物品;
  Reflect.apply(effects.getAltarAttack(actor, altar), altar, [
    assertItemOwner(actor, weapon).攻击力,
    actor.position,
  ]);
  assertItemOwner(actor, weapon);
  weapon.自定义数据.set('耐久', roundDurability(weapon.自定义数据.get('耐久') - weapon.耐久消耗));
  if (weapon.自定义数据.get('耐久') <= 0) {
    effects.getDestroy(actor).call(void 0, assertItemOwner(actor, weapon).唯一标识, true);
  } else {
    assertItemOwner(actor, weapon);
    weapon.自定义数据.set('冷却剩余', weapon.最终冷却回合);
  }
  effects.getRefreshEquipment().call(void 0);
  return true;
}

/** No early return for an empty weapon list: the original still performs the target query. */
export function attackInteractionTargets(actor, effects) {
  const weapons = getActiveEquipment(actor)
    .filter((item) => item != null)
    .filter((item) => {
      assertItemOwner(actor, item);
      return (
        item?.类型 === '武器' &&
        item?.堆叠数量 > 0 &&
        item?.自定义数据.get('冷却剩余') == 0 &&
        item?.自定义数据.get('攻击目标数') > 0 &&
        !(item instanceof effects.getChargedWandType())
      );
    });
  let maxCount = 0;
  let maxRange = 0;
  let interacted = false;
  weapons.forEach((weapon) => {
    assertItemOwner(actor, weapon);
    maxCount = Math.max(maxCount, weapon.自定义数据.get('攻击目标数'));
    if (!(weapon instanceof effects.getCoinPistolType()))
      maxRange = Math.max(maxRange, assertItemOwner(actor, weapon).最终攻击范围);
  });
  let { 怪物: monsters, 路径: paths } = effects.getTargets(actor).call(void 0, maxCount, maxRange);
  if (monsters && paths) {
    weapons.forEach((weapon) => {
      assertItemOwner(actor, weapon);
      paths = paths.filter((path, index) => monsters[index].当前生命值 > 0);
      monsters = monsters.filter((monster) => monster.当前生命值 > 0);
      const targetPaths = [];
      const targets = [];
      paths.forEach((path, index) => {
        if (path.length <= assertItemOwner(actor, weapon).最终攻击范围 + 1) {
          targetPaths.push(path);
          targets.push(monsters[index]);
        }
      });
      if (targets.length > 0) {
        assertItemOwner(actor, weapon);
        const burst = weapon.自定义数据.get('附魔')?.find((enchantment) => enchantment.种类 === '连发附魔');
        if (burst && burst.等级 > 0) {
          interacted = true;
          effects.getBurst(actor).call(void 0, assertItemOwner(actor, weapon), burst.等级 + 1);
        } else if (
          callOwnedItem(actor, weapon, effects.getWeaponUse(actor, weapon), [
            targets,
            targetPaths,
            actor.position,
          ])
        ) {
          getActiveEquipment(actor)
            .filter((item) => item != null)
            .forEach((item) => {
              assertItemOwner(actor, item);
              if (
                item instanceof effects.getPetType() &&
                !assertItemOwner(actor, item).自定义数据.get('休眠中')
              ) {
                callOwnedItem(actor, item, effects.getPetAttack(actor, item), [targets]);
              }
            });
          interacted = true;
        }
      }
    });
  }
  return interacted;
}
