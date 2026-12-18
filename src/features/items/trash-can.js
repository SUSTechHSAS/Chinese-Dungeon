/** Resolve the trash-can countdown against one explicitly selected local actor. */
export function updateTrashCan(actor, trashCan, ports) {
  ports.assertActor(actor);
  if (ports.current?.() === false) return;
  const cell = ports.world.dungeon[trashCan.y]?.[trashCan.x];
  if (!cell) return;

  const monster = cell.关联怪物;
  if (monster && ports.monsterCurrent?.(monster) !== false) {
    ports.notifications.getLog(actor).call(void 0, `${monster.类型} 进入了垃圾桶并被销毁了！`, '警告');
    if (ports.current?.() === false) return;
    if (ports.monsterCurrent?.(monster) !== false) {
      Reflect.apply(monster.受伤, monster, [99999, '垃圾桶']);
      if (ports.current?.() === false) return;
      if (monster.当前生命值 <= 0) {
        ports.effects.getCellEffect(actor).call(void 0, [{ x: trashCan.x, y: trashCan.y }], 'c62828');
      }
    }
  }

  for (const target of ports.actorTargets?.() ?? [{ actor }]) {
    const selected = target.actor;
    if (
      target.current?.() === false ||
      selected.position.x !== trashCan.x ||
      selected.position.y !== trashCan.y
    )
      continue;
    ports.notifications.getLog(selected).call(void 0, '你掉进了垃圾桶！', '错误');
    if (ports.current?.() === false) return;
    if (target.current?.() === false) continue;
    ports.lifecycle.getPlayerDeath(selected).call(void 0, '掉进了垃圾桶');
    if (ports.current?.() === false) return;
    ports.effects.getCellEffect(selected).call(void 0, [{ x: trashCan.x, y: trashCan.y }], 'f44336');
  }
}
