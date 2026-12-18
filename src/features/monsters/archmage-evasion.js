function callMonster(actor, monster, name, args, ports, actorAware = false) {
  const method = ports.entities.getMethod(actor, monster, name);
  const callArgs = ports.entities.isActorBoundMethod(actor, monster, name, method)
    ? [...args, actor]
    : actorAware
      ? []
      : args;
  return Reflect.apply(method, monster, callArgs);
}

export function castArchmageInvisibility(actor, monster, ports) {
  if (monster.隐身中) return;

  monster.逃离目标 = callMonster(
    actor,
    monster,
    '选择逃离目标',
    [undefined, undefined, undefined],
    ports,
    true,
  );
  monster.隐身中 = true;
  monster.基础移动距离 = 2;
  callMonster(actor, monster, '绘制血条', [true], ports);
  ports.effects.getLog(actor).call(void 0, `${monster.类型} 使用了隐身术!`, '信息');
}

export function castArchmageClone(actor, monster, ports) {
  if (monster.技能冷却.分身术 > 0 || monster.分身?.当前生命值 > 0 || monster.isClone) return;
  if (monster.分身?.当前生命值 > 0) {
    callMonster(actor, monster.分身, '恢复背景类型', [], ports);
    monster.分身.血条元素.remove();
    ports.world.setMonsters(
      actor,
      ports.world.getMonsters(actor).filter((entry) => entry !== monster.分身),
    );
  }
  let x = monster.x;
  let y = monster.y;
  const clone = new (ports.types.getArchmage(actor))({
    x,
    y,
    当前生命值: monster.当前生命值,
    房间ID: monster.房间ID,
  });
  monster.分身 = clone;
  clone.isClone = true;
  const placed = ports.effects.getPlaceNearbyMonster(actor).call(void 0, clone, x, y);
  if (placed.x === null) monster.分身.当前生命值 = 0;
  callMonster(actor, monster, '尝试移动', [], ports, true);
  ports.effects.getLog(actor).call(void 0, `${monster.类型} 使用了分身术!`, '信息');
  monster.技能冷却.分身术 = 10;
}

export function moveArchmageWhileInvisible(actor, monster, ports) {
  if (monster.当前生命值 < monster.生命值) {
    monster.当前生命值 = Math.min(monster.生命值, monster.当前生命值 + monster.每回合恢复量);
    callMonster(actor, monster, '绘制血条', [], ports);
  } else {
    monster.隐身中 = false;
    monster.基础移动距离 = monster.原始移动距离;
    ports.effects.getLog(actor).call(void 0, `${monster.类型} 现形了!`, '信息');
    ports.effects.getNotification(actor).call(void 0, '使用分身迷惑你后，隐身的大魔法师缓缓现出真身...');
    callMonster(actor, monster, '绘制血条', [], ports);
    return;
  }

  if (
    !monster.目标路径?.length ||
    (ports.effects.getRandom(actor).call(void 0) > monster.移动率 &&
      !ports.render.getSwitchAnimation(actor)) ||
    monster.跟踪距离 < monster.目标路径.length
  ) {
    monster.追击玩家中 = false;
    return;
  }
  if (!monster.逃离目标) {
    monster.逃离目标 = callMonster(
      actor,
      monster,
      '选择逃离目标',
      [undefined, undefined, undefined],
      ports,
      true,
    );
  }
  if (!monster.逃离目标) {
    monster.追击玩家中 = false;
    return;
  }
  monster.目标路径 = callMonster(
    actor,
    monster,
    '计算目标路径',
    [monster.逃离目标.x, monster.逃离目标.y],
    ports,
  );
  if (monster.目标路径) {
    const finalPosition = callMonster(actor, monster, '规划移动路径', [], ports);
    if (!finalPosition || (monster.y === monster.逃离目标.y && monster.x === monster.逃离目标.x)) {
      monster.逃离目标 = null;
      return;
    }
    callMonster(actor, monster, '恢复背景类型', [], ports);
    callMonster(actor, monster, '保存新位置类型', [finalPosition.x, finalPosition.y], ports);
    monster.x = finalPosition.x;
    monster.y = finalPosition.y;
    ports.world.getDungeon(actor)[monster.y][monster.x].类型 = ports.data.getMonsterCellType(actor);
    ports.world.getDungeon(actor)[monster.y][monster.x].关联怪物 = monster;
  } else {
    monster.逃离目标 = null;
  }

  callMonster(actor, monster, '绘制血条', [], ports);
  monster.隐身提示计数++;
  if (monster.隐身提示计数 >= monster.隐身提示间隔) {
    monster.隐身提示计数 = 0;

    const bounds = ports.view.getCanvas(actor).getBoundingClientRect();
    const screenX = (monster.x - ports.render.getCameraTargetX(actor)) * ports.render.getCellSize(actor);
    const screenY = (monster.y - ports.render.getCameraTargetY(actor)) * ports.render.getCellSize(actor);
    if (
      screenX + ports.render.getCellSize(actor) < 0 ||
      screenX > bounds.width ||
      screenY + ports.render.getCellSize(actor) < 0 ||
      screenY > bounds.height
    ) {
      return;
    }
    ports.effects.getGridEffect(actor).call(void 0, [{ x: monster.x, y: monster.y }], '000000');
  }
}
