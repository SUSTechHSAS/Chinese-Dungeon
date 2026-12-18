/** Client-only map history. Cached floors are observer views, never native movement authority. */
const knownRun = (scope) =>
  scope.session != null &&
  typeof scope.recipientId === 'string' &&
  scope.recipientId.length > 0 &&
  typeof scope.seed === 'string' &&
  scope.seed.length > 0 &&
  Number.isSafeInteger(scope.gameStart) &&
  scope.gameStart >= 0 &&
  Number.isSafeInteger(scope.deathCount) &&
  scope.deathCount >= 0 &&
  typeof scope.generator === 'string' &&
  scope.generator.length > 0;

const sameRun = (previous, next) =>
  previous != null &&
  knownRun(previous) &&
  knownRun(next) &&
  ['session', 'world', 'recipientId', 'seed', 'gameStart', 'deathCount', 'generator'].every(
    (key) => previous[key] === next[key],
  );

function committedFloor(world, self) {
  return {
    当前层数: world.当前层数,
    地牢大小: world.地牢大小,
    地牢数组: world.地牢,
    房间列表: world.房间列表,
    房间地图: world.房间地图,
    所有怪物: world.所有怪物,
    玩家位置: { ...self.position },
    已访问房间: new Set(self.exploration.visitedRooms),
    已揭示洞穴格子: new Set(self.exploration.revealedCells),
    当前天气效果: [...world.当前天气效果],
    地牢生成方式: world.地牢生成方式,
  };
}

/** Stage only. No live map, cell, exploration set or COW root is modified before commit. */
export function prepareNetworkFloorDisplayCache(
  runtime,
  previous,
  self,
  { full, recipientId, settings, nextWorld },
) {
  const world = runtime.state.world,
    previousScope = previous?.displayCacheScope;
  const scope = {
    session: runtime.session,
    world,
    recipientId,
    // Delta identity comes from the last server header, not stale local game settings.
    seed: full ? settings.当前游戏种子 : previousScope?.seed,
    gameStart: full ? settings.游戏开始时间 : previousScope?.gameStart,
    deathCount: self.statistics.deathCount,
    generator: nextWorld.地牢生成方式,
  };
  const oldExploration = previous?.self?.exploration;
  const continuous =
    sameRun(previousScope, scope) &&
    previous.dungeon === world.地牢 &&
    oldExploration?.actorId === recipientId &&
    oldExploration.floor === world.当前层数 &&
    self.exploration != null &&
    world.所有地牢层 instanceof Map;
  let layers = continuous ? world.所有地牢层 : new Map();
  if (continuous && full) {
    layers = new Map(layers);
    if (world.当前层数 !== nextWorld.当前层数)
      layers.set(world.当前层数, committedFloor(world, previous.self));
    // The current layer always renders the newly committed live display, not an older cache.
    layers.delete(nextWorld.当前层数);
  }
  // New runs renew gameStart. Any death change also clears history conservatively, including
  // compatibility with older hosts, as do unknown headers, new sessions and recipients.
  return { layers, scope: knownRun(scope) ? scope : null };
}

export function clearNetworkFloorDisplayCache(runtime) {
  if (runtime.state?.world) runtime.state.world.所有地牢层 = new Map();
}
