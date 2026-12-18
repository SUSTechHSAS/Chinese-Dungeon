function assertActor(actor, ports) {
  if (actor == null) throw new TypeError('Monster spawner requires an explicit actor');
  if (actor !== ports.actor) throw new TypeError('Monster spawner requires this runtime local actor');
}

function retainLiveSpawns(spawner, ports) {
  const generated = spawner.自定义数据.get('当前生成物列表') || [];
  const alive = generated.filter(
    (instance) =>
      (instance instanceof ports.types.monster && ports.world.monsters.includes(instance)) ||
      (instance instanceof ports.types.item && ports.world.timers.includes(instance)),
  );
  spawner.自定义数据.set('当前生成物列表', alive);
  return alive;
}

function nextRandom(ports) {
  return Reflect.apply(ports.random, undefined, []);
}

/** Advance one shared-world spawner timer with the local actor used for admission. */
export function updateMonsterSpawnerCountdown(actor, spawner, ports) {
  assertActor(actor, ports);
  if (!spawner.自定义数据.get('是否激活')) return;

  let remaining = spawner.自定义数据.get('剩余间隔');
  remaining--;
  if (remaining <= 0) {
    trySpawnMonsterSpawner(actor, spawner, ports);
    remaining = spawner.自定义数据.get('生成间隔');
  }
  spawner.自定义数据.set('剩余间隔', remaining);
}

/** Preserve the cage's bounded Manhattan sampling and bomb/monster branch ordering. */
export function trySpawnMonsterSpawner(actor, spawner, ports) {
  assertActor(actor, ports);
  const alive = retainLiveSpawns(spawner, ports);

  if (alive.length >= spawner.自定义数据.get('生成上限')) return;

  const count = Math.min(
    spawner.自定义数据.get('生成上限') - alive.length,
    spawner.自定义数据.get('生成数量'),
  );
  for (let index = 0; index < count; index++) {
    const radius = spawner.自定义数据.get('生成半径');
    for (let attempt = 0; attempt < 200; attempt++) {
      const dx = Math.floor(nextRandom(ports) * (2 * radius + 1)) - radius;
      const dy = Math.floor(nextRandom(ports) * (2 * radius + 1)) - radius;

      if (Math.abs(dx) + Math.abs(dy) > radius) continue;

      const x = spawner.x + dx;
      const y = spawner.y + dy;
      if (!ports.placement.isAvailable(actor, x, y, true)) continue;

      let instance;
      if (spawner.自定义数据.get('是否生成点燃的炸弹')) {
        const bomb = new ports.types.bomb({ 能否拾起: false, 来源: '怪物', 颜色索引: 4 });
        ports.placement.placeItem(bomb, x, y);
        ports.effects.useBomb(bomb, x, y);
      } else {
        const Constructor = ports.registry.constructors[spawner.自定义数据.get('生成物类名')];
        if (Constructor) {
          const configuration = { 状态: ports.data.activeMonsterState, 强化: spawner.强化 };
          if (Constructor === ports.types.patrolMonster)
            configuration.巡逻方向 = spawner.自定义数据.get('巡逻方向');
          instance = new Constructor(configuration);
          ports.placement.placeMonster(instance, x, y);
        }
      }
      if (instance) alive.push(instance);
      break;
    }
  }
  spawner.自定义数据.set('当前生成物列表', alive);
}
