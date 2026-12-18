/** One real host tick has a shared sampling budget, independent of a malformed/huge spawn count. */
export const MAX_SPAWN_SAMPLES = 200;

function valid(config) {
  return (
    ['radius', 'count', 'limit'].every((key) => Number.isSafeInteger(config[key]) && config[key] >= 0) &&
    (config.bomb || typeof config.Constructor === 'function')
  );
}

export function advanceHostSpawner(spawner, ports) {
  const config = ports.config;
  if (!ports.current()) return false;
  if (!config.active) return;
  const remaining = spawner.自定义数据.get('剩余间隔');
  if (
    !valid(config) ||
    !Number.isSafeInteger(remaining) ||
    !Number.isSafeInteger(config.interval) ||
    config.interval <= 0
  )
    return false;
  let next = remaining - 1;
  if (next <= 0) {
    spawnHostEntities(spawner, ports);
    if (!ports.current()) return false;
    next = config.interval;
  }
  if (ports.current()) spawner.自定义数据.set('剩余间隔', next);
}

export function spawnHostEntities(spawner, ports) {
  if (!ports.current() || !valid(ports.config)) return false;
  const config = ports.config,
    previous = spawner.自定义数据.get('当前生成物列表'),
    alive = [...new Set((Array.isArray(previous) ? previous : []).filter(ports.isLive))];
  spawner.自定义数据.set('当前生成物列表', alive);
  const wanted = Math.min(config.count, Math.max(0, config.limit - alive.length), MAX_SPAWN_SAMPLES);
  let spawned = 0,
    attempts = 0;
  while (spawned < wanted && attempts < MAX_SPAWN_SAMPLES) {
    if (!ports.current()) return false;
    attempts++;
    const rx = ports.random(),
      ry = ports.random();
    if (!ports.current()) return false;
    if (!(rx >= 0 && rx < 1 && ry >= 0 && ry < 1)) continue;
    const dx = Math.floor(rx * (2 * config.radius + 1)) - config.radius,
      dy = Math.floor(ry * (2 * config.radius + 1)) - config.radius;
    if (Math.abs(dx) + Math.abs(dy) > config.radius) continue;
    const x = spawner.x + dx,
      y = spawner.y + dy;
    if (!ports.isAvailable(x, y)) continue;
    let instance;
    if (config.bomb) instance = new ports.types.bomb({ 能否拾起: false, 来源: '怪物', 颜色索引: 4 });
    else {
      const configuration = { 状态: ports.activeState, 强化: config.enhanced };
      if (config.Constructor === ports.types.patrolMonster) configuration.巡逻方向 = config.direction;
      instance = new config.Constructor(configuration);
    }
    if (!ports.current()) {
      ports.discardUnplaced(instance);
      return false;
    }
    // Constructors are real callbacks: recheck player/pet occupancy and the target kind afterwards.
    if (!ports.canPlace(instance, x, y)) {
      ports.discardUnplaced(instance);
      continue;
    }
    let delivered = false;
    try {
      if (instance instanceof ports.types.monster) ports.placeMonster(instance, x, y);
      else ports.placeItem(instance, x, y);
    } finally {
      delivered = ports.current() && ports.isLive(instance);
      if (delivered) {
        alive.push(instance);
        // Keep a placed entity in the cap even if a later native activation callback throws.
        spawner.自定义数据.set('当前生成物列表', alive);
        spawned++;
      } else ports.discardUnplaced(instance);
    }
    if (!ports.current()) return false;
    if (delivered && config.bomb) ports.useBomb(instance, x, y);
  }
  return { spawned, attempts };
}
