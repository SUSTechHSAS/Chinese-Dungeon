const retired = new WeakMap();
const generations = new WeakMap();

/** A temporary arena stash ends queued work, not the original monster's lifetime. */
export function invalidateMonsterWork(runtime, monster) {
  if (!generations.has(runtime)) generations.set(runtime, new WeakMap());
  const leases = generations.get(runtime);
  leases.set(monster, (leases.get(monster) ?? 0) + 1);
}

/** Transformation is not death. Retain a non-serializable tombstone for queued native work. */
export function retireMonsterWork(runtime, monster) {
  if (!retired.has(runtime)) retired.set(runtime, new WeakSet());
  retired.get(runtime).add(monster);
}

export function isRetiredMonsterWork(runtime, monster) {
  return retired.get(runtime)?.has(monster) ?? false;
}

export function captureMonsterWork(runtime, monster) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    statuses = world.怪物状态表,
    generation = generations.get(runtime)?.get(monster) ?? 0;
  return () =>
    !isRetiredMonsterWork(runtime, monster) &&
    (generations.get(runtime)?.get(monster) ?? 0) === generation &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.怪物状态表 === statuses &&
    monster.当前生命值 > 0 &&
    dungeon[monster.y]?.[monster.x]?.关联怪物 === monster;
}
