const EFFECT_TYPES = Object.freeze(['狂暴', '神龟', '缓慢', '中毒']);

/** Constructor registration is shared-world state and deliberately keeps duplicate pushes. */
export function registerRuneCircleTimer(item, ports) {
  ports.world.timers.push(item);
}

function rotateEffect(item, ports) {
  const currentEffect = item.自定义数据.get('效果类型');
  const currentIndex = EFFECT_TYPES.indexOf(currentEffect);
  const nextEffect = EFFECT_TYPES[(currentIndex + 1) % EFFECT_TYPES.length];
  item.自定义数据.set('效果类型', nextEffect);
  item.名称 = `${nextEffect}符文圈`;
  item.颜色索引 = ports.data.effectNameIds[nextEffect] || 0;
  item.自定义数据.set('剩余周期', item.自定义数据.get('周期'));
}

/** Apply one circle tick while keeping the player protection short-circuit and monster order. */
export function applyRuneCircleEffect(actor, item, ports) {
  ports.actor.assertActor(actor);
  const effectType = item.自定义数据.get('效果类型');
  const color = ports.data.effectColors[item.颜色索引];
  const icon = item.图标;
  const duration = item.自定义数据.get('持续时间');
  const strength = item.自定义数据.get('强度');
  const definition = { type: effectType, color, icon, duration, strength };

  const victim = ports.world.getVictimAtCell(item.x, item.y);
  if (victim && victim.position.x === item.x && victim.position.y === item.y) {
    ports.actor.assertActor(victim);
    if (ports.actor.isProtected(victim, victim.position)) return false;
    ports.actor.createPlayerStatus(victim, definition);
  }

  ports.world.monsters.forEach((monster) => {
    if (monster.x === item.x && monster.y === item.y) {
      ports.actor.createMonsterStatus(actor, monster, definition);
    }
  });
}

/** Advance one timer and let the entity entry retain dynamic 应用效果 receiver dispatch. */
export function updateRuneCircle(actor, item, ports, applyEffect = null) {
  ports.actor.assertActor(actor);
  let remaining = item.自定义数据.get('剩余周期') - 1;
  if (remaining <= 0) rotateEffect(item, ports);
  else item.自定义数据.set('剩余周期', remaining);
  if (applyEffect) applyEffect(actor);
  else applyRuneCircleEffect(actor, item, ports);
}

export function getRuneCircleColorTable(ports) {
  return ports.data.effectColors;
}
