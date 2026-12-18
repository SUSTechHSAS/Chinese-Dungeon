import { mergeBuffLists } from '../features/buffs/limits.js';
import { generateFusionBuffs } from '../features/buffs/generation.js';
import { isFusionEquipment, isFusionMaterial } from '../features/crafting/item-eligibility.js';
import { formatBuffDescription } from '../ui/items/buff-description.js';

function createFusionBuffPorts(runtime) {
  return {
    getTypes: () => runtime.data.融合Buff类型,
    getMaterials: () => runtime.data.材质,
    getHash: () => runtime.rules.buffs.哈希字符串,
    getRandom: () => runtime.rules.buffs.种子伪随机数,
    isWeapon: (item) => item instanceof runtime.types.武器类,
    isArmor: (item) => item instanceof runtime.types.防御装备类,
    isBucket: (item) =>
      item instanceof runtime.types.空桶 ||
      item instanceof runtime.types.水桶 ||
      item instanceof runtime.types.岩浆桶 ||
      item instanceof runtime.types.冰桶 ||
      item instanceof runtime.types.血水桶,
    isBomb: (item) => item instanceof runtime.types.炸弹,
    isBloodBucket: (item) => item instanceof runtime.types.血水桶,
    isScroll: (item) => item instanceof runtime.types.卷轴类,
    isKey: (item) => item instanceof runtime.types.钥匙,
    isPotion: (item) => item instanceof runtime.types.药水类,
  };
}

export function mergeLocalBuffLists(runtime, first, second) {
  return mergeBuffLists(first, second, () => runtime.data.融合Buff类型);
}

export function isLocalFusionEquipment(runtime, item) {
  return isFusionEquipment(item, () => runtime.types);
}

export function isLocalFusionMaterial(runtime, item) {
  return isFusionMaterial(item, () => runtime.types);
}

export function generateLocalFusionBuffs(runtime, weapon, materials, gold) {
  return generateFusionBuffs(weapon, materials, gold, createFusionBuffPorts(runtime));
}

export function formatLocalBuffDescription(runtime, buff) {
  return formatBuffDescription(buff, () => runtime.data.融合Buff类型);
}
