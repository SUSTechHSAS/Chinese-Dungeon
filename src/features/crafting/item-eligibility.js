/** Shared fusion slot policies; material eligibility remains distinct from equipment. */
export function isFusionEquipment(item, getTypes) {
  return (
    item instanceof getTypes().武器类 ||
    item instanceof getTypes().防御装备类 ||
    item instanceof getTypes().空桶 ||
    item instanceof getTypes().水桶 ||
    item instanceof getTypes().岩浆桶 ||
    item instanceof getTypes().冰桶 ||
    item instanceof getTypes().血水桶
  );
}

export function isFusionMaterial(item, getTypes) {
  return (
    item instanceof getTypes().炸弹 ||
    item instanceof getTypes().卷轴类 ||
    item.类型 === '药水' ||
    item instanceof getTypes().钥匙 ||
    item instanceof getTypes().血水桶
  );
}
