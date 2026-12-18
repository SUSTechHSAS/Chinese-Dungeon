function getSwitchState(monitoredState, ports) {
  return monitoredState === '红' || monitoredState === '蓝'
    ? ports.world.redBlueSwitchState
    : ports.world.greenPurpleSwitchState;
}

export function advanceSwitchPulserCountdown(pulser, ports) {
  if (ports.current?.() === false) return;
  const cooldown = pulser.自定义数据.get('脉冲冷却剩余');
  if (cooldown > 0) {
    pulser.自定义数据.set('脉冲冷却剩余', cooldown - 1);
    return;
  }

  const monitoredState = pulser.自定义数据.get('监测状态');
  if (getSwitchState(monitoredState, ports) === monitoredState) {
    ports.pulser.trigger(pulser);
    if (ports.current?.() === false) return;
    pulser.自定义数据.set('脉冲冷却剩余', pulser.自定义数据.get('脉冲冷却'));
  }
}

export function triggerSwitchPulser(pulser, pulserType, ports) {
  if (
    ports.current?.() === false ||
    ports.world.dungeon[pulser.y]?.[pulser.x]?.关联物品 !== pulser ||
    !(pulser instanceof pulserType) ||
    pulser.正在触发
  )
    return;

  const monitoredState = pulser.自定义数据.get('监测状态');
  const activeState = getSwitchState(monitoredState, ports);
  if (activeState !== monitoredState) return;

  pulser.正在触发 = true;
  try {
    let range = pulser.自定义数据.get('脉冲范围');
    if (!Number.isSafeInteger(range) || range < 0) return;
    // A range beyond the complete native square floor cannot reach any additional cell.
    // Bound pathological map configuration without changing ordinary scan/getter order.
    if (range > 256) range = Math.min(range, ports.world.dungeon.length);
    const affectedMonsters = new Set();
    const affectedItems = new Set();

    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const targetX = pulser.x + dx;
        const targetY = pulser.y + dy;
        if (
          targetX < 0 ||
          targetX >= ports.world.dungeonSize ||
          targetY < 0 ||
          targetY >= ports.world.dungeonSize
        )
          continue;

        if (!pulser.自定义数据.get('禁用特效')) ports.effects.showPulseCell(targetX, targetY);

        const cell = ports.world.dungeon[targetY]?.[targetX];
        if (!cell) continue;

        if (cell.关联怪物 && cell.关联怪物.当前生命值 > 0) affectedMonsters.add(cell.关联怪物);
        if (
          cell.关联物品 &&
          cell.关联物品 !== pulser &&
          !(cell.关联物品 instanceof pulserType && cell.关联物品?.正在触发)
        ) {
          affectedItems.add(cell.关联物品);
        }
      }
    }

    const actor = ports.actor.getLocalActor();
    ports.monsters.run(actor, affectedMonsters);

    affectedItems.forEach((item) => {
      if (ports.itemCurrent?.(item) === false) return;
      const torchType = ports.types.torch;
      if (torchType && item instanceof torchType) item.更新倒计时?.(actor);
      else {
        const trashCanType = ports.types.trashCan;
        if (trashCanType && item instanceof trashCanType) item.更新倒计时?.(actor);
        else {
          const monsterSpawnerType = ports.types.monsterSpawner;
          if (monsterSpawnerType && item instanceof monsterSpawnerType) item.更新倒计时?.(actor);
          else item.更新倒计时?.();
        }
      }
      if (ports.itemCurrent?.(item) === false) return;
      if (item instanceof ports.types.redBlueSwitch || item instanceof ports.types.greenPurpleSwitch) {
        if (!item.自定义数据.get('隐藏')) item.使用();
      } else if (item instanceof ports.types.sign) {
        if (ports.sign) ports.sign.show(item);
        else item.显示内容(actor);
      } else if (item instanceof ports.types.generator) {
        if (item.自定义数据.get('激发开关') === activeState) {
          const code = item.自定义数据.get('JS代码');
          try {
            ports.generator.run(actor, item, code);
          } catch (error) {
            ports.generator.reportError(item, error);
            ports.notifications.show(`发生器脚本错误: ${error.message}`, '错误');
          }
        }
      }
    });
  } finally {
    pulser.正在触发 = false;
  }
}
