import { normalizePotionTarget } from './potion-context.js';

const immuneTypes = [
  '大魔法师',
  '米诺陶',
  '王座守护者',
  '皇家守卫',
  '巨人怪物',
  '巨人部位',
  '蜈蚣怪物',
  '蜈蚣部位',
  '骷髅仆从',
];

function returnStolenItems(actor, monster, { types, effects }) {
  if (!(monster instanceof types.thief)) return;
  if (monster.偷到的金币 > 0) {
    const coins = new types.coin({ 数量: monster.偷到的金币 });
    if (effects.getPlaceItem(actor).call(void 0, coins, monster.x, monster.y))
      effects.getLog(actor).call(void 0, `${monster.类型} 变形前掉落了 ${monster.偷到的金币} 金币！`, '成功');
    else {
      effects.getCollect(actor).call(void 0, coins, true);
      effects.getLog(actor).call(void 0, `${monster.偷到的金币} 金币已返还给你！`, '成功');
    }
  }
  monster.偷到的武器列表.forEach((weapon) => {
    if (effects.getPlaceItem(actor).call(void 0, weapon, monster.x, monster.y))
      effects
        .getLog(actor)
        .call(
          void 0,
          `${monster.类型} 变形前掉落了 ${Reflect.apply(effects.getItemName(actor, weapon), weapon, [])}！`,
          '成功',
        );
    else if (effects.getCollect(actor).call(void 0, weapon, true))
      effects
        .getLog(actor)
        .call(
          void 0,
          `${Reflect.apply(effects.getItemName(actor, weapon), weapon, [])} 已返回你的背包！`,
          '成功',
        );
    else
      effects
        .getLog(actor)
        .call(
          void 0,
          `背包已满，${Reflect.apply(effects.getItemName(actor, weapon), weapon, [])} 消失了...`,
          '错误',
        );
  });
}

function transformMonster(actor, monster, { world, data, effects }, getReplacementType) {
  const x = monster.x;
  const y = monster.y;
  const roomId = monster.房间ID;
  const healthFraction = monster.当前生命值 / monster.生命值;
  const enhanced = monster.强化;
  Reflect.apply(effects.getRestoreBackground(actor, monster), monster, []);
  world.monsters = world.monsters.filter((value) => value !== monster);
  world.monsterStatuses.delete(monster);
  const Monster = getReplacementType();
  const replacement = new Monster({ x, y, 房间ID: roomId, 状态: data.monsterStates.活跃, 强化: enhanced });
  replacement.当前生命值 = Math.round(replacement.生命值 * healthFraction);
  effects.getPlaceMonster(actor).call(void 0, replacement, x, y);
  effects.getLog(actor).call(void 0, `${monster.类型} 被硫酸腐蚀，退化成了普通怪物！`, '警告');
  effects.getCellEffect(actor).call(void 0, [{ x, y }], '8FBC8F');
}

export function useAcidPotion(potion, scope, useBase) {
  const { actor, ports } = scope;
  const { world, effects } = ports;
  if (potion.堆叠数量 <= 0) return false;
  if (potion.自定义数据?.get('是否冻结')) {
    effects.getNotify(actor).call(void 0, '药水被冻住了，无法使用！', '警告');
    return false;
  }
  let transformed = false;
  for (const [dx, dy] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]) {
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    const cell = world.dungeon[y]?.[x];
    const monster = cell?.关联怪物;
    if (monster && monster.当前生命值 > 0 && !immuneTypes.includes(monster.类型)) {
      returnStolenItems(actor, monster, ports);
      // v1535 shadowed the 怪物 class with the adjacent instance here, so drinking next to a
      // monster removed it from the world and then threw; it now degrades like a thrown potion.
      transformMonster(actor, monster, ports, () => ports.types.monster);
      transformed = true;
      break;
    }
  }
  if (!transformed) {
    // The base potion use applies the effect and consumes one unit itself; v1535 consumed a second
    // unit below and also logged the drink when the base use refused an already-active effect.
    if (!useBase()) return false;
    effects.getLog(actor).call(void 0, '你喝下了硫酸药水，装备受到了腐蚀！', '错误');
  } else {
    potion.堆叠数量--;
    // Transforming creates no new lasting source, but a previous self-drink may
    // still reference this stack. Keep active source identity/data until expiry.
    if (potion.堆叠数量 <= 0 && !potion.激活中)
      effects.getDestroy(actor).call(void 0, potion.唯一标识, true);
  }
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getDraw(actor).call(void 0);
  return true;
}

export function applyAcidPotion(potion, entity, strength, duration, scope) {
  const { actor, ports } = scope;
  entity = normalizePotionTarget(actor, entity);
  const { types, effects } = ports;
  const finalStrength = strength ?? potion.强度;
  const finalDuration = duration ?? potion.持续时间;
  if (entity === actor.position || entity instanceof types.pet) {
    const Status = scope.getStatusType();
    new Status(
      '腐蚀',
      '#8FBC8F',
      '☠️',
      finalDuration,
      null,
      scope.bindSource(new types.corrosionMonster({})),
      entity === actor.position ? null : entity,
      finalStrength,
    );
    const name = entity === actor.position ? '你' : entity.名称;
    effects.getLog(actor).call(void 0, `${name} 的装备开始被腐蚀！`, '错误');
  } else if (entity instanceof types.monster && !immuneTypes.includes(entity.类型)) {
    transformMonster(actor, entity, ports, () => types.monster);
  }
}
