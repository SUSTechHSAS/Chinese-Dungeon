function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Disguise actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function revealDisguisedMonster(actor, monster, ports) {
  assertActor(actor, ports);
  const resolved = ports.targeting.resolve(actor, monster);
  // Several players: the ambush strikes whoever stands nearest (another player's body in co-op).
  const nearest = ports.targeting.nearest?.(actor, monster);
  const target =
    nearest && nearest !== resolved?.actor
      ? { actor: nearest, position: nearest.position, pets: nearest.activePets }
      : resolved;
  if (!monster.伪装状态) return;

  invoke(ports.effects.getNotification, actor, [`一个${monster.类型}显现了！`, '警告']);
  invoke(ports.effects.getLog, actor, [`伪装的 ${monster.图标} 原来是 ${monster.类型}！`, '警告']);
  monster.伪装状态 = false;
  monster.图标 = ports.data.disguisedMonsterIcon;
  monster.移动率 = 0.7;
  monster.状态 = ports.data.activeMonsterState;

  const distance = target
    ? Math.abs(monster.x - target.position.x) + Math.abs(monster.y - target.position.y)
    : Infinity;
  if (distance <= 2) {
    invoke(ports.effects.getDamageActor, actor, [monster.偷袭伤害, monster, target.actor]);
    if (target.actor === actor)
      invoke(ports.effects.getNotification, actor, ['它对你发动了突然袭击！', '错误']);
  }

  invoke(ports.effects.getHealthBar, actor, [monster]);
  invoke(ports.effects.getRender, actor, []);
}

export function moveDisguisedMonster(actor, monster, ports, moveBase, reveal) {
  assertActor(actor, ports);
  if (monster.当前生命值 <= 0) return;

  if (monster.伪装状态) {
    // Any player coming close gives it away, not only the actor.
    const body = ports.targeting.nearest ? ports.targeting.nearest(actor, monster) : actor;
    if (!body) return;
    const distance = Math.abs(monster.x - body.position.x) + Math.abs(monster.y - body.position.y);
    if (distance <= monster.触发距离) reveal();
    else return;
  }

  if (!monster.伪装状态) moveBase();
  invoke(ports.effects.getHealthBar, actor, [monster]);
}

export function attackDisguisedMonster(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  if (!monster.伪装状态) return attackBase();
  return false;
}

export function damageDisguisedMonster(actor, monster, ports, reveal, damageBase, damage, source) {
  assertActor(actor, ports);
  if (monster.伪装状态) reveal();
  damageBase(damage, source);
}
