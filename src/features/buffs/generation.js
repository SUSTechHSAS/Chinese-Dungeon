import { applyBuffLimit } from './limits.js';
import {
  selectMaterialPool,
  calculateMaterialValue,
  selectGoldPool,
  calculateGoldValue,
} from './generation-rules.js';

/** Seed preparation keeps input order in the base seed, then sorts a filtered copy. */
export function prepareFusionContext(weapon, materials, gold, ports) {
  let seedString = weapon.唯一标识.toString() + materials?.[0]?.实际唯一标识?.toString();
  const effectiveMaterials = materials.filter((material) => material != null);
  if (effectiveMaterials.length === 0 && gold === 0) return null;
  effectiveMaterials.sort((a, b) => a.constructor.name.localeCompare(b.constructor.name));
  effectiveMaterials.forEach((material) => (seedString += material.constructor.name));
  seedString += gold;
  const seed = ports.getHash().call(void 0, seedString);
  const boost = 1 + Math.log10(Math.max(1, (gold || 0) / 2 + 1)) * 0.45;
  const isWeapon = ports.isWeapon(weapon);
  const isArmor = ports.isArmor(weapon);
  return { weapon, gold, materials: effectiveMaterials, seedString, seed, boost, isWeapon, isArmor };
}

export function contributeMaterials(context, buffs, ports) {
  context.materials.forEach((material, index) => {
    const seed = ports.getHash().call(void 0, context.seedString + index + buffs.length);
    // Deliberately not a PRNG stream: each call uses the current result length.
    const random = () => ports.getRandom().call(void 0, seed + buffs.length);
    const pool = selectMaterialPool(context, material, buffs, ports);
    if (pool.length === 0) return;
    const type = pool[Math.floor(random() * pool.length)];
    const value = calculateMaterialValue(type, context, material, random, ports);
    if (!(value !== null && value !== undefined && !isNaN(value) && Math.abs(value) > 0.001)) return;
    const indexOfExisting = buffs.findIndex((buff) => buff.type === type);
    if (indexOfExisting > -1) {
      if (typeof buffs[indexOfExisting].value === 'number' && typeof value === 'number') {
        buffs[indexOfExisting].value += value;
        applyBuffLimit(buffs[indexOfExisting], type, ports.getTypes, {
          mode: 'material',
          weapon: context.weapon,
        });
      }
    } else {
      buffs.push({ type, value });
    }
  });
}

export function contributeGold(context, buffs, ports) {
  if (!(context.materials.length === 0 && context.gold >= 10)) return;
  const random = (offset) => ports.getRandom().call(void 0, context.seed + offset);
  const chance = random(1);
  if (!(chance < (0.45 + Math.log10(context.gold / 5 + 1) * 0.1) * context.boost)) return;
  const pool = selectGoldPool(context, ports);
  const type = pool[Math.floor(random(2) * pool.length)];
  const value = calculateGoldValue(type, context, random, ports);
  if (!(value > 0.001 && type)) return;
  const indexOfExisting = buffs.findIndex((buff) => buff.type === type);
  if (indexOfExisting > -1) {
    buffs[indexOfExisting].value += value;
    applyBuffLimit(buffs[indexOfExisting], type, ports.getTypes, { mode: 'gold', weapon: context.weapon });
  } else {
    buffs.push({ type, value });
  }
}

export function appendMaterialAndSynergy(context, buffs, ports) {
  let buffMaterialCount = 0;
  context.materials.forEach((material) => {
    if (ports.isScroll(material) || material.类型 === '药水' || ports.isKey(material)) buffMaterialCount++;
  });
  if (context.materials.some((material) => ports.isPotion(material))) {
    if (context.weapon.材质 === ports.getMaterials().木质) {
      buffs.push({ type: 'MATERIAL_CHANGE', value: ports.getMaterials().普通 });
    } else if (context.weapon.材质 === ports.getMaterials().铁质) {
      buffs.push({ type: 'RUST_INCREASE', value: Math.ceil(context.weapon.攻击力 * 0.1) });
    }
  }
  if (buffMaterialCount < 2) return;
  const seed = ports.getHash().call(void 0, context.seedString + 'Synergy' + buffs.length);
  let value = 0;
  if (context.isWeapon) value = Math.round((1 + ports.getRandom().call(void 0, seed) * 1) * context.boost);
  else if (context.isArmor)
    value = Math.round((1 + ports.getRandom().call(void 0, seed) * 0.5) * context.boost);
  if (value > 0) {
    const existing = buffs.find((buff) => buff.type === ports.getTypes().协同效应);
    if (existing) {
      existing.value += value;
      if (context.isWeapon) existing.value = Math.min(existing.value, 3);
      if (context.isArmor) existing.value = Math.min(existing.value, 2);
    } else {
      buffs.push({ type: ports.getTypes().协同效应, value });
    }
  }
}

/** Runtime-independent orchestration; the caller owns class and rule lookups. */
export function generateFusionBuffs(weapon, materials, gold, ports) {
  if (!weapon || ports.isBucket(weapon)) return [];
  const context = prepareFusionContext(weapon, materials, gold, ports);
  if (!context) return [];
  const buffs = [];
  contributeMaterials(context, buffs, ports);
  contributeGold(context, buffs, ports);
  appendMaterialAndSynergy(context, buffs, ports);
  return buffs;
}
