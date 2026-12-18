import { normalizePotionTarget } from './potion-context.js';
import { applyHealingPotion, energizePotionOwner, healPotionOwner, potionEffects } from './potion-actions.js';

/** Ordinary potion construction policies are data, while effect rules remain per type. */
export const standardPotionPresets = Object.freeze({
  治疗药水: { 名称: '治疗药水', 效果类型: '治疗', 持续时间: 5, 效果强度: 2 },
  能量药水: { 名称: '能量药水', 效果类型: '能量', 持续时间: 5, 效果强度: 2 },
  狂暴药水: { 名称: '狂暴药水', 效果类型: '狂暴', 持续时间: 10, 效果强度: 1 },
  神龟药水: {
    名称: '神龟药水',
    效果类型: '神龟',
    持续时间: 20,
    效果强度: 1,
    效果描述: '给予你赛尔达飞艇级别的防御',
  },
  隐身药水: {
    名称: '隐身药水',
    效果类型: '隐身',
    持续时间: 35,
    效果强度: 1,
    效果描述: '悄悄滴进村，打枪滴不要。怪物视距全部变为 1',
  },
  透视药水: {
    名称: '透视药水',
    效果类型: '透视',
    持续时间: 50,
    效果强度: 1,
    效果描述: '透过迷雾，看清房内的陷阱',
  },
  中毒药水: {
    名称: '中毒药水',
    效果类型: '中毒',
    品质: 1,
    持续时间: 8,
    效果强度: 2,
    效果描述: '饮用后会中毒，持续受到伤害。',
    配置策略: 'override',
  },
  失明药水: {
    名称: '失明药水',
    效果类型: '失明',
    品质: 2,
    持续时间: 10,
    效果强度: 1,
    效果描述: '使目标失明，无法辨别方向并随机移动。',
    配置策略: 'counted-override',
  },
  冰冻药水: {
    名称: '冰冻药水',
    效果类型: '冻结',
    品质: 2,
    持续时间: 4,
    效果强度: 1,
    效果描述: '饮用后会被冻结，无法行动。',
    配置策略: 'override',
  },
  抗火药水: {
    名称: '抗火药水',
    效果类型: '抗火',
    品质: 2,
    持续时间: 50,
    效果描述: '饮用后免疫火焰和岩浆伤害。',
    配置策略: 'override',
  },
});

/** Keep counted-only, full-override, and counted-then-override contracts distinct. */
export function createPotionConfiguration({ 配置策略 = 'counted', ...defaults }, configuration) {
  if (配置策略 === 'override') return { ...defaults, ...configuration };
  const counted = {
    ...defaults,
    堆叠数量: configuration.数量 || 1,
    强化: configuration.强化 || false,
  };
  return 配置策略 === 'counted-override' ? { ...counted, ...configuration } : counted;
}

/** A permanent monster gift replaces temporary status application; pets are excluded. */
export function grantPotionBuff(entity, ports, type, createBuff, message, level) {
  if (!ports.isMonster(entity) || ports.isPet(entity)) return false;
  if (!entity.永久增益.some((buff) => buff.类型 === type)) {
    entity.永久增益.push(createBuff());
    ports.getLog().call(void 0, message(entity), level);
  }
  return true;
}

/** The legacy harmful drink logs even when base use rejects an already-active effect. */
export function drinkHarmfulPotion(potion, useBase, ports, message) {
  if (potion.自定义数据?.get('是否冻结')) {
    ports.notify('药水被冻住了，无法使用！', '警告');
    return false;
  }
  useBase();
  ports.log(message, '错误');
  return true;
}

export function applyStandardPotionEffect(kind, potion, scope) {
  const { actor, ports } = scope;
  if (kind === '治疗') return healPotionOwner(actor, potion);
  if (kind === '能量') return energizePotionOwner(actor, potion, ports.data);
  if (kind === '狂暴') actor.attributes.攻击加成 = 2 + 5 * potion.强度;
  else if (kind === '神龟') actor.attributes.防御加成 = 2 + 5 * potion.强度;
  else if (kind === '透视') {
    actor.attributes.透视 = true;
    ports.effects.getDraw(actor).call(void 0);
  }
}

export function removeStandardPotionEffect(kind, potion, scope, removeBase) {
  if (kind === '狂暴') scope.actor.attributes.攻击加成 = 0;
  else if (kind === '神龟') scope.actor.attributes.防御加成 = 0;
  else if (kind === '透视') scope.actor.attributes.透视 = false;
  return removeBase();
}

function applyPermanentOrBase(kind, potion, entity, strength, duration, scope, baseApply) {
  const finalStrength = strength ?? potion.强度;
  const finalDuration = duration ?? potion.持续时间;
  if (kind === '狂暴') {
    if (
      !grantPotionBuff(
        entity,
        potionEffects(scope),
        '永久力量',
        () => ({ 类型: '永久力量', 值: 5, 图标: scope.ports.data.icons.永久力量 }),
        (target) => `${target.类型} 因狂暴药水变得更强了！`,
        '警告',
      )
    )
      return baseApply(entity, finalStrength, finalDuration);
    return;
  }
  if (kind === '隐身') {
    if (
      !grantPotionBuff(
        entity,
        potionEffects(scope),
        '周期隐身',
        () => ({ 类型: '周期隐身', 图标: scope.ports.data.icons.隐身 }),
        (target) => `${target.类型} 在隐身药水中消失了！`,
        '信息',
      )
    )
      return baseApply(entity, finalStrength, finalDuration);
    return;
  }
  if (kind === '抗火') {
    if (
      !grantPotionBuff(
        entity,
        potionEffects(scope),
        '永久抗火',
        () => ({ 类型: '永久抗火', 图标: scope.ports.data.icons.永久抗火 }),
        (target) => `${target.类型} 获得了火焰免疫能力！`,
        '信息',
      )
    )
      return baseApply(entity, finalStrength, finalDuration);
    return;
  }
  return baseApply(entity, finalStrength, finalDuration);
}

/** Preserve the type-specific getter order before the generic entity application. */
export function applyStandardPotionToEntity(
  kind,
  potion,
  actor,
  entity,
  strength,
  duration,
  scope,
  baseApply,
) {
  entity = normalizePotionTarget(actor, entity);
  if (kind === '治疗')
    return applyHealingPotion(potion, entity, strength, duration, scope, () => new potion.constructor({}));

  if (kind === '狂暴' || kind === '隐身' || kind === '抗火')
    return applyPermanentOrBase(kind, potion, entity, strength, duration, scope, baseApply);

  if (kind === '中毒') {
    const finalStrength = strength ?? potion.强度;
    const finalDuration = duration ?? potion.持续时间;
    baseApply(entity, finalStrength, finalDuration);
    const name = entity === actor.position ? '你' : entity.名称 || entity.类型;
    scope.ports.effects.getLog(actor).call(void 0, `${name} 剧烈中毒了！`, '错误');
    return;
  }

  if (kind === '失明') {
    const finalDuration = duration ?? potion.持续时间;
    const finalStrength = strength ?? potion.强度;
    return baseApply(entity, finalStrength, finalDuration);
  }

  if (kind === '冻结') {
    const finalDuration = duration ?? potion.持续时间;
    baseApply(entity, 1, finalDuration);
    const name = entity === actor.position ? '你' : entity.名称 || entity.类型;
    scope.ports.effects.getLog(actor).call(void 0, `${name} 被冻结了！`, '警告');
    return;
  }

  return baseApply(entity, strength, duration);
}
