function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

const excludedResurrections = new Set([
  '大魔法师',
  '米诺陶',
  '墓碑',
  '王座守护者',
  '皇家守卫',
  '复活怪物',
  '巨人怪物',
  '追踪风弹弹头',
  '蜈蚣怪物',
  '蜈蚣部位',
]);

function getResurrectableType(record, ports) {
  const type = ports.registry.constructors[record.类名];
  return type && !excludedResurrections.has(record.类名) ? type : null;
}

function assertActor(actor, ports) {
  if (actor !== ports.actor) throw new TypeError('Monster resurrection actor does not match ports');
}

export function recordResurrectionTarget(monster, record) {
  if (monster.最近击杀列表.length > 10) monster.最近击杀列表.shift();
  monster.最近击杀列表.push(record);
}

export function advanceResurrectionCooldown(actor, monster, ports, moveBase) {
  assertActor(actor, ports);
  if (monster.最近击杀列表.length > 0) {
    const record = monster.最近击杀列表.slice(-1)[0];
    if (getResurrectableType(record, ports)) {
      if (record.冷却 > 0) record.冷却 -= monster.强化 ? 2 : 1;
    } else {
      monster.最近击杀列表.pop();
    }
  }
  moveBase();
}

export function attackResurrectionMonster(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  const result = attackBase();
  if (monster.最近击杀列表.length > 0 && result) {
    const record = monster.最近击杀列表.slice(-1)[0];
    const ResurrectedType = getResurrectableType(record, ports);
    if (ResurrectedType) {
      if (record.冷却 > 0) return;
      const position = invoke(ports.effects.getFindPosition, actor, [monster.x, monster.y]);
      if (position) {
        const revived = new ResurrectedType({ ...record.配置, 状态: ports.data.activeMonsterState });
        invoke(ports.effects.getPlaceMonster, actor, [revived, position.x, position.y]);
        invoke(ports.effects.getShowNotification, actor, [`${monster.类型} 复活了 ${revived.类型}!`, '警告']);
        invoke(ports.effects.getPlanCellEffects, actor, [[{ x: position.x, y: position.y }], '8A2BE2']);
        monster.最近击杀列表.pop();
        return true;
      }
    } else {
      monster.最近击杀列表.pop();
    }
  }
  return result;
}

export function damageResurrectionMonster(actor, monster, amount, source, ports, damageBase) {
  assertActor(actor, ports);
  const originalHealth = monster.当前生命值;
  damageBase(amount, source);
  if (originalHealth > 0 && monster.当前生命值 <= 0) {
    const Doll = ports.types.doll;
    const doll = new Doll({
      x: monster.x,
      y: monster.y,
      房间ID: monster.房间ID,
      状态: ports.data.activeMonsterState,
      强化: monster.强化,
    });
    invoke(ports.effects.getPlaceMonster, actor, [doll, monster.x, monster.y]);
  }
}

export function transformDollMonster(actor, monster, ports) {
  assertActor(actor, ports);
  invoke(ports.effects.getRestoreBackground, actor, [monster]);
  ports.world.monsters = ports.world.monsters.filter((entry) => entry !== monster);
  const Resurrector = ports.types.resurrector;
  const resurrector = new Resurrector({
    x: monster.x,
    y: monster.y,
    房间ID: monster.房间ID,
    状态: ports.data.activeMonsterState,
    强化: monster.强化,
  });
  invoke(ports.effects.getPlaceMonster, actor, [resurrector, monster.x, monster.y]);
  invoke(ports.effects.getShowNotification, actor, [`${monster.类型} 变回了 ${resurrector.类型}!`, '警告']);
  invoke(ports.effects.getPlanCellEffects, actor, [[{ x: monster.x, y: monster.y }], 'FF00FF']);
}

export function attackMonsterTransmuter(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余--;
    attackBase();
    return;
  }

  const nearby = [];
  for (let dy = -monster.变形范围; dy <= monster.变形范围; dy++) {
    for (let dx = -monster.变形范围; dx <= monster.变形范围; dx++) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const target = ports.world.dungeon[y]?.[x]?.关联怪物;
      if (
        target &&
        target !== monster &&
        monster.普通怪物类名列表.includes(target.constructor.name) &&
        target.状态 === ports.data.activeMonsterState &&
        ports.world.monsters.includes(target)
      )
        nearby.push(target);
    }
  }

  if (nearby.length > 0) {
    monster.攻击冷却回合剩余 = monster.攻击冷却;
    const target = nearby[Math.floor(invoke(ports.effects.getRandom, actor, []) * nearby.length)];
    const typeName =
      monster.普通怪物类名列表[
        Math.floor(invoke(ports.effects.getRandom, actor, []) * monster.普通怪物类名列表.length)
      ];
    const TransformedType = ports.registry.constructors[typeName];

    if (TransformedType) {
      const healthRatio = target.当前生命值 / target.生命值;
      const { 强化: enhanced, 等级: level, x, y, 房间ID: roomId } = target;
      invoke(ports.effects.getRestoreBackground, actor, [target]);
      ports.world.monsters = ports.world.monsters.filter((entry) => entry !== target);
      ports.world.monsterStatuses.delete(target);

      const transformed = new TransformedType({
        x,
        y,
        房间ID: roomId,
        强化: enhanced,
        状态: ports.data.activeMonsterState,
        等级: level,
      });
      transformed.当前生命值 = Math.round(healthRatio * transformed.生命值);
      invoke(ports.effects.getPlaceMonster, actor, [transformed, x, y]);
      invoke(ports.effects.getLog, actor, [
        `${monster.类型} 将 ${target.类型} 变成了 ${transformed.类型}！`,
        '警告',
      ]);
      invoke(ports.effects.getPlanCellEffects, actor, [[{ x, y }], '8A2BE2', 50]);
      return true;
    }
  }
  return attackBase();
}
