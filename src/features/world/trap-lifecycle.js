export function triggerTrapCollection(enteredBy, actor, trap, ports) {
  if (enteredBy !== '玩家' || trap.自定义数据.get('冷却剩余') > 0 || trap.自定义数据.get('已发现'))
    return false;
  if (!actor) return false;
  if (actor.position.x !== trap.x || actor.position.y !== trap.y) return false;

  const firstTrigger = !trap.自定义数据.get('已触发');
  if (firstTrigger) {
    trap.自定义数据.set('已触发', true);
    trap.是否为隐藏物品 = false;
    trap.图标 = trap.自定义数据.get('激活后图标');
    ports.notify('你触发了一个陷阱！', '警告');
  }

  trap.触发效果(enteredBy, actor);

  trap.自定义数据.set('冷却剩余', trap.自定义数据.get('冷却回合'));
  ports.planCellEffects([{ x: trap.x, y: trap.y }], 'FF0000');
  ports.draw();
  return false;
}

export function updateTrapCooldown(trap) {
  const cooldown = trap.自定义数据.get('冷却剩余');
  if (cooldown > 0) trap.自定义数据.set('冷却剩余', cooldown - 1);
}
