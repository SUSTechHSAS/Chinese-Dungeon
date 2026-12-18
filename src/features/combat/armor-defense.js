import { assertItemOwner } from '../items/ownership.js';
import { captureArmorBreak } from './armor-break.js';

/** Per-item defense is distinct from the actor's flat defense, applied later by damageActor. */
export function calculateArmorDefense(armor, data) {
  let defense = (armor.自定义数据.get('防御力') || 0) + (armor.强化 ? 2 : 0);
  const buffs = armor.自定义数据.get('fusedBuffs') || [];
  buffs.forEach((buff) => {
    if (buff.type === data.buffTypes.防御加成) defense += buff.value;
    else if (buff.type === data.buffTypes.防御倍率) defense *= 1 + buff.value;
  });
  const synergy = buffs.find((buff) => buff.type === data.buffTypes.协同效应);
  if (synergy) defense += synergy.value;
  defense += armor.自定义数据.get('附魔')?.find((item) => item.种类 === '保护附魔')?.等级 || 0;
  return Math.max(0, defense);
}

/** Armor durability is independent from weapon-only actor reductions. */
export function getArmorDurabilityCost(armor) {
  if (armor.自定义数据.get('不可破坏')) return 0;
  const durabilityEnchantmentLevel =
    armor.自定义数据.get('附魔')?.find((item) => item.种类 === '耐久附魔')?.等级 || 0;
  let coefficient = 1;
  if (durabilityEnchantmentLevel > 0) coefficient = 1 / (durabilityEnchantmentLevel + 1);
  if (armor.强化) coefficient *= 0.5;
  return Math.max(0.1, coefficient);
}

/** Reflection is an armor enchantment projection, not an actor-side combat effect. */
export function getArmorReflection(armor) {
  const thornsEnchantmentLevel =
    armor.自定义数据.get('附魔')?.find((item) => item.种类 === '荆棘附魔')?.等级 || 0;
  return thornsEnchantmentLevel > 0 ? thornsEnchantmentLevel * 1.5 : 0;
}

function reduceArmorDamage(armor, damage, source, buffs, data) {
  const flatReduction = buffs.find((buff) => buff.type === data.buffTypes.固定伤害减免);
  if (flatReduction) damage = Math.max(0, damage - flatReduction.value);
  damage = Math.max(0, damage - armor.最终防御力);
  if (
    source === '炸弹' &&
    armor.自定义数据.get('附魔').some((item) => item.种类 === '爆炸保护附魔' && item.等级 > 0)
  ) {
    damage = Math.max(
      0,
      damage - armor.自定义数据.get('附魔').find((item) => item.种类 === '爆炸保护附魔')?.等级 * 5,
    );
  }
  return damage;
}

/** Retaliatory fire precedes dodge; poison still rolls after a successful dodge. */
function applyArmorReactiveEffects(armor, damage, source, buffs, scope) {
  const {
    actor,
    ports: { data, types, effects },
  } = scope;
  if (
    source instanceof types.monster &&
    armor.自定义数据.get('附魔').some((item) => item.种类 === '火焰附魔' && item.等级 > 0)
  ) {
    const level = armor.自定义数据.get('附魔').find((item) => item.种类 === '火焰附魔').等级;
    new (scope.getStatusType())('火焰', '#CC5500', '火', level, null, null, source);
  }
  assertItemOwner(actor, armor);
  const dodge = buffs.find((buff) => buff.type === data.buffTypes.闪避几率);
  if (dodge && effects.getRandom(actor).call(void 0) < dodge.value) {
    effects
      .getLog(actor)
      .call(void 0, `${Reflect.apply(effects.getItemName(actor, armor), armor, [])} 触发闪避！`, '成功');
    damage = 0;
  }
  assertItemOwner(actor, armor);
  const poison = buffs.find((buff) => buff.type === data.buffTypes.中毒几率);
  if (
    poison &&
    source instanceof types.monster &&
    source.当前生命值 > 0 &&
    effects.getRandom(actor).call(void 0) < poison.value
  ) {
    new (scope.getStatusType())(
      '中毒',
      data.effectColors[data.effectNames.中毒],
      '☠️',
      3,
      null,
      null,
      source,
      1 + Math.floor(armor.品质 / 2),
    );
    effects
      .getLog(actor)
      .call(
        void 0,
        `${Reflect.apply(effects.getItemName(actor, armor), armor, [])} 使 ${source.类型} 中毒了！`,
        '成功',
      );
  }
  return damage;
}

function consumeArmorHit(armor, source, buffs, { actor, ports: { data, types, effects } }) {
  // Armor does not apply the weapon-only player reduction. v1535 stored the result as a toFixed()
  // string, so later additions (reforging, durability buffs) concatenated instead of adding.
  armor.自定义数据.set('耐久', Math.round((armor.自定义数据.get('耐久') - armor.耐久消耗) * 100) / 100);
  if (armor.反伤 > 0 && source instanceof types.monster && !(source instanceof types.cactus)) {
    const damageTarget = effects.getTargetDamage(actor, source);
    assertItemOwner(actor, armor);
    Reflect.apply(damageTarget, source, [armor.反伤, '荆棘']);
    assertItemOwner(actor, armor);
    effects.getLog(actor).call(void 0, `${armor.名称} 因荆棘造成了 ${armor.反伤} 点伤害！`, '成功');
  }
  assertItemOwner(actor, armor);
  const energyOnHit = buffs.find((buff) => buff.type === data.buffTypes.受击回能);
  if (energyOnHit) {
    const amount = Math.ceil(energyOnHit.value);
    actor.attributes.当前能量值 = Math.min(
      100,
      actor.attributes.当前能量值 + (amount / effects.getInitialEnergy(actor)) * 100,
    );
    effects
      .getLog(actor)
      .call(
        void 0,
        `${Reflect.apply(effects.getItemName(actor, armor), armor, [])} 受到攻击，恢复了 ${amount} 点能量！`,
        '信息',
      );
    effects.getShowHUD(actor).call(void 0);
  }
}

function settleArmorDefense(armor, { actor, ports: { effects } }) {
  const data = armor.自定义数据;
  if (data.get('耐久') <= 0) {
    captureArmorBreak(armor, data);
    effects.getDestroyItem(actor).call(void 0, armor.唯一标识, true);
    assertItemOwner(actor, armor);
    effects.getNotify(actor).call(void 0, `${armor.名称} 已损坏！`, '警告');
  }
  effects.getRefreshEquipment(actor).call(void 0);
}

/** Explicit phases preserve the original RNG, mutation and callback order. */
export function defendWithArmor(armor, originalDamage, source, scope) {
  const {
    actor,
    ports: { data, effects },
  } = scope;
  assertItemOwner(actor, armor);
  const buffs = armor.自定义数据.get('fusedBuffs') || [];
  let damage = reduceArmorDamage(armor, originalDamage, source, buffs, data);
  assertItemOwner(actor, armor);
  damage = applyArmorReactiveEffects(armor, damage, source, buffs, scope);
  assertItemOwner(actor, armor);
  if (damage <= 0 && originalDamage > 0)
    damage = Math.round(effects.getRandom(actor).call(void 0) * 100) / 100;
  assertItemOwner(actor, armor);
  if (damage > 0) consumeArmorHit(armor, source, buffs, scope);
  assertItemOwner(actor, armor);
  settleArmorDefense(armor, scope);
  assertItemOwner(actor, armor);
  return damage;
}

/** These subclass reactions occur after base settlement, even when it destroyed the armor. */
export function freezeArmorAttacker(armor, source, scope) {
  const { actor } = scope;
  assertItemOwner(actor, armor);
  const { types, effects } = scope.ports;
  if (
    effects.getRandom(actor).call(void 0) < armor.自定义数据.get('冻结概率') &&
    source instanceof types.monster
  ) {
    assertItemOwner(actor, armor);
    if (source)
      new (scope.getStatusType())(
        '冻结',
        '#2196F3',
        '冻',
        armor.自定义数据.get('冻结回合'),
        null,
        null,
        source,
      );
  }
  assertItemOwner(actor, armor);
}

export function applyPsionicDefense(armor, damage, source, scope) {
  const { actor } = scope;
  assertItemOwner(actor, armor);
  const { types, effects } = scope.ports;
  if (effects.getRandom(actor).call(void 0) < armor.自定义数据.get('能量恢复概率')) {
    assertItemOwner(actor, armor);
    const amount = armor.自定义数据.get('能量恢复量');
    actor.attributes.当前能量值 = Math.min(
      100,
      actor.attributes.当前能量值 + (amount / effects.getInitialEnergy(actor)) * 100,
    );
    effects.getShowHUD(actor).call(void 0);
  }
  assertItemOwner(actor, armor);
  if (effects.getRandom(actor).call(void 0) < armor.自定义数据.get('闪避触发概率')) {
    assertItemOwner(actor, armor);
    effects.getNotify(actor).call(void 0, '灵能盾牌闪避！', '成功');
    effects
      .getLog(actor)
      .call(
        void 0,
        `成功闪避了来自 ${source instanceof types.monster ? source.类型 : source || '未知来源'} 的攻击！`,
        '成功',
      );
    effects.getShowHUD(actor).call(void 0);
    assertItemOwner(actor, armor);
    return 0;
  }
  assertItemOwner(actor, armor);
  return damage;
}
