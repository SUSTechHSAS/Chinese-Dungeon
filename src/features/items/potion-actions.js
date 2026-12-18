import { normalizePotionTarget } from './potion-context.js';

const potionOwnerHealingGates = new WeakMap();

/** Only an explicitly registered owner has a healing admission policy. */
export function registerPotionOwnerHealingGate(actor, gate) {
  if (typeof gate !== 'function') throw new TypeError('Potion healing gate must be a function');
  potionOwnerHealingGates.set(actor, gate);
}

/** The base drink applies its source twice on first attachment, once on a stack. */
export function usePotion(potion, scope, useBase) {
  const {
    actor,
    ports: { effects },
  } = scope;
  if (potion.自定义数据?.get('是否冻结')) {
    effects.getNotify(actor).call(void 0, '药水被冻住了，无法使用！', '警告');
    return false;
  }
  if (potion.激活中) {
    effects.getNotify(actor).call(void 0, `${potion.自定义数据.get('效果类型')} 效果已存在`, '错误');
    return false;
  }
  potion.激活中 = true;
  const Status = scope.getStatusType();
  potion.状态效果 = new Status(
    potion.自定义数据.get('效果类型'),
    potion.获取药水颜色(),
    potion.图标,
    potion.持续时间,
    potion.持续时间,
    potion,
  );
  if (scope.owned) potion.应用效果(actor);
  else potion.应用效果();
  useBase();
  effects.getDraw(actor).call(void 0);
  effects.getNotify(actor).call(void 0, `${potion.名称} 效果生效！`, '成功');
  return true;
}

export function collectPotion(potion, entrant, scope, collectBase) {
  if (potion.是否被丢弃) {
    let target = null;
    if (entrant === '玩家') return true;
    else if (entrant instanceof scope.ports.types.monster) target = entrant;
    else if (entrant instanceof scope.ports.types.pet) target = entrant;
    if (target) {
      if (scope.owned) potion.对实体生效(scope.actor, target, potion.强度, potion.持续时间);
      else potion.对实体生效(target, potion.强度, potion.持续时间);
      potion.移除自身();
      return false;
    }
  }
  return collectBase();
}

export function applyPotionToEntity(potion, entity, strength, duration, scope) {
  const {
    actor,
    ports: { effects },
  } = scope;
  entity = normalizePotionTarget(actor, entity);
  const finalStrength = strength ?? potion.强度;
  const finalDuration = duration ?? potion.持续时间;
  const type = potion.自定义数据.get('效果类型');
  const Status = scope.getStatusType();
  new Status(
    type,
    potion.获取药水颜色(),
    potion.图标,
    finalDuration,
    null,
    null,
    entity === actor.position ? null : entity,
    finalStrength,
  );
  const name = entity === actor.position ? '你' : entity.名称 || entity.类型;
  effects.getLog(actor).call(void 0, `${name} 受到了 ${type} 效果！`, '警告');
}

export function healPotionOwner(actor, potion) {
  const canHealOwner = potionOwnerHealingGates.get(actor);
  if (canHealOwner && canHealOwner(actor) === false) return;
  const maximum = 100 + (actor.attributes.最大生命值加成 || 0);
  const amount = 15 * potion.强度;
  if (actor.attributes.当前生命值 === undefined) actor.attributes.当前生命值 = maximum;
  actor.attributes.当前生命值 = Math.min(maximum, actor.attributes.当前生命值 + amount);
}

export function energizePotionOwner(actor, potion, data) {
  const maximum = data.initialEnergy || 100;
  if (actor.attributes.当前能量值 === undefined) actor.attributes.当前能量值 = maximum;
  actor.attributes.当前能量值 = Math.min(
    100,
    actor.attributes.当前能量值 + ((3 * potion.强度) / maximum) * 100,
  );
}

export function applyHealingPotion(potion, entity, strength, duration, scope, createSource) {
  const {
    actor,
    ports: { types, effects },
  } = scope;
  entity = normalizePotionTarget(actor, entity);
  const finalStrength = strength ?? potion.强度;
  const finalDuration = duration ?? potion.持续时间;
  if (entity instanceof types.pet) {
    const maximum = entity.自定义数据.get('最大生命值');
    const current = entity.自定义数据.get('当前生命值');
    const amount = 15 * finalStrength;
    entity.自定义数据.set('当前生命值', Math.min(maximum, current + amount));
    effects.getLog(actor).call(void 0, `${entity.名称} 恢复了 ${amount} 点生命！`, '成功');
    Reflect.apply(effects.getRefreshPet(actor, entity), entity, []);
    effects.getCellEffect(actor).call(void 0, [{ x: entity.x, y: entity.y }], '00FF00');
  } else if (entity instanceof types.monster) {
    Reflect.apply(effects.getEntityDamage(actor, entity), entity, [finalStrength * 10, potion.名称]);
    effects.getLog(actor).call(void 0, `${entity.类型} 被治疗药水灼伤了！`, '警告');
  } else {
    const Status = scope.getStatusType();
    new Status(
      '治疗',
      potion.获取药水颜色(),
      potion.图标,
      finalDuration,
      null,
      scope.bindSource(createSource()),
      null,
      finalStrength,
    );
    effects.getLog(actor).call(void 0, '你获得了治疗效果！', '成功');
  }
}

export function potionEffects(scope) {
  const { actor, ports } = scope;
  return {
    isMonster: (entity) => entity instanceof ports.types.monster,
    isPet: (entity) => entity instanceof ports.types.pet,
    getLog: () => ports.effects.getLog(actor),
    log: (...args) => ports.effects.getLog(actor).call(void 0, ...args),
    notify: (...args) => ports.effects.getNotify(actor).call(void 0, ...args),
  };
}
