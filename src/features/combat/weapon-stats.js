import { assertItemOwner } from '../items/ownership.js';

function check(scope, weapon) {
  if (scope?.actor) assertItemOwner(scope.actor, weapon);
  scope?.check?.();
}

function read(scope, weapon, readValue) {
  check(scope, weapon);
  const value = readValue();
  check(scope, weapon);
  return value;
}

export function getFinalWeaponAttackRange(weapon, scope) {
  const { ports } = scope;
  let range = read(scope, weapon, () => weapon.自定义数据.get('攻击范围') || 1);
  const buffs = read(scope, weapon, () => weapon.自定义数据.get('fusedBuffs') || []);
  const rangeBuff = read(scope, weapon, () =>
    buffs.find((buff) => buff.type === ports.getBuffType('范围加成')),
  );
  if (rangeBuff && typeof rangeBuff.value === 'number') range += rangeBuff.value;
  return Math.max(1, Math.round(range));
}

export function getFinalWeaponCooldown(weapon, scope) {
  const { ports } = scope;
  let cooldown = read(scope, weapon, () => weapon.自定义数据.get('冷却回合') || 0);
  if (read(scope, weapon, () => weapon.强化)) cooldown = Math.max(0, cooldown - 1);
  const buffs = read(scope, weapon, () => weapon.自定义数据.get('fusedBuffs') || []);
  const sharpenedBuff = read(scope, weapon, () =>
    buffs.find((buff) => buff.type === ports.getBuffType('磨刀石冷却缩减')),
  );
  if (sharpenedBuff) cooldown -= sharpenedBuff.value;
  read(scope, weapon, () =>
    buffs.forEach((buff) => {
      if (buff.type === ports.getBuffType('冷却缩减')) cooldown -= buff.value;
      else if (buff.type === ports.getBuffType('冷却倍率'))
        cooldown *= 1 - Math.min(1, Math.max(0, buff.value));
    }),
  );
  return Math.max(1, Math.round(cooldown));
}

export function getWeaponAttackPower(weapon, scope) {
  const { ports } = scope;
  let attack =
    (read(scope, weapon, () => weapon.自定义数据.get('基础攻击力')) || 0) +
    (read(scope, weapon, () => weapon.强化) ? 2 : 0) +
    (read(scope, weapon, () => ports.getPlayerAttributes().攻击加成) || 0);
  const corrosion = read(scope, weapon, () => weapon.自定义数据.get('锈蚀度')) || 0;
  const material = read(scope, weapon, () => weapon.材质);
  const iron = read(scope, weapon, () => ports.getIron());
  if (material === iron && corrosion > 0) attack = Math.max(1, attack - corrosion);
  const buffs = read(scope, weapon, () => weapon.自定义数据.get('fusedBuffs') || []);
  read(scope, weapon, () =>
    buffs.forEach((buff) => {
      if (buff.type === ports.getBuffType('攻击加成')) attack += buff.value;
      else if (buff.type === ports.getBuffType('攻击倍率')) attack *= 1 + buff.value;
    }),
  );
  const synergy = read(scope, weapon, () =>
    buffs.find((buff) => buff.type === ports.getBuffType('协同效应')),
  );
  if (synergy) attack += synergy.value;
  const enchantments = read(scope, weapon, () => weapon.自定义数据.get('附魔'));
  attack += enchantments?.find((entry) => entry.种类 === '锋利附魔')?.等级 * 2 || 0;
  return Math.max(1, attack);
}

export function getWeaponDurabilityCost(weapon, scope) {
  const { ports } = scope;
  if (read(scope, weapon, () => weapon.自定义数据.get('不可破坏'))) return 0;
  const enchantments = read(scope, weapon, () => weapon.自定义数据.get('附魔'));
  const level = enchantments?.find((entry) => entry.种类 === '耐久附魔')?.等级 || 0;
  let cost = level > 0 ? 1 / (level + 1) : 1;
  if (read(scope, weapon, () => weapon.强化)) cost *= 0.5;
  cost *= 1 - (read(scope, weapon, () => ports.getPlayerAttributes().耐久消耗减免) || 0);
  return Math.max(0.1, cost);
}

export function weaponSettlementOptions(scope, weapon, options = {}) {
  return {
    ...options,
    getDurabilityCost: () => readWeaponStat(scope, weapon, 'getWeaponDurabilityCost', '耐久消耗'),
    getCooldown: () => readWeaponStat(scope, weapon, 'getFinalWeaponCooldown', '最终冷却回合'),
  };
}

export function readWeaponStat(scope, weapon, portName, propertyName) {
  if (!scope?.actor) return weapon[propertyName];
  check(scope, weapon);
  const select = scope.ports?.[portName];
  check(scope, weapon);
  if (typeof select !== 'function') throw new TypeError(`Missing owned weapon port: ${portName}`);
  const value = Reflect.apply(select, scope.ports, [weapon]);
  check(scope, weapon);
  return value;
}
