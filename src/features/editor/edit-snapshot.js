/** Editor graph policy: clone Map keys, retain prototypes/cycles, and materialize array holes.
 * This is intentionally not the item/save clone policy. Recursion stays selectable for legacy hooks.
 */
export function cloneEditorGraph(source, memory, ports) {
  if (typeof source !== 'object' || source === null) return source;
  if (memory.has(source)) return memory.get(source);
  let result;
  const Constructor = source.constructor;
  if (source instanceof Map) {
    result = new Constructor();
    memory.set(source, result);
    source.forEach((value, key) => {
      result.set(
        Reflect.apply(ports.effects.getClone(ports.actor), undefined, [key, memory]),
        Reflect.apply(ports.effects.getClone(ports.actor), undefined, [value, memory]),
      );
    });
  } else if (source instanceof Set) {
    result = new Constructor();
    memory.set(source, result);
    source.forEach((value) => {
      result.add(Reflect.apply(ports.effects.getClone(ports.actor), undefined, [value, memory]));
    });
  } else if (source instanceof Array) {
    result = new Constructor();
    memory.set(source, result);
    for (let i = 0; i < source.length; i++)
      result[i] = Reflect.apply(ports.effects.getClone(ports.actor), undefined, [source[i], memory]);
  } else {
    result = Object.create(Object.getPrototypeOf(source));
    memory.set(source, result);
    for (const key of Reflect.ownKeys(source))
      result[key] = Reflect.apply(ports.effects.getClone(ports.actor), undefined, [source[key], memory]);
  }
  return result;
}

/** Ordered capture is distinct from restore: camera/player positions are recorded, not restored. */
export function captureEditorSnapshot(ports) {
  return {
    地牢: ports.world.地牢,
    房间列表: ports.world.房间列表,
    上锁房间列表: ports.world.上锁房间列表,
    门实例列表: ports.world.门实例列表,
    所有怪物: ports.world.所有怪物,
    房间地图: ports.world.房间地图,
    所有计时器: ports.world.所有计时器,
    玩家初始位置: ports.actor.spawnPosition,
    自定义全局设置: ports.settings,
    扳手规则集: ports.wrenchRules,
    相机显示边长: ports.camera.相机显示边长,
    编辑器状态数据: {
      玩家位置: { x: ports.actor.position.x, y: ports.actor.position.y },
      相机位置: { x: ports.camera.当前相机X, y: ports.camera.当前相机Y },
      模式: ports.editor.模式,
      工具栏模式: ports.toolbarMode,
      当前选中: ports.editor.当前选中,
      笔刷设置: ports.editor.笔刷设置,
      最近使用列表: ports.recent,
    },
  };
}

/** Install the snapshot graph by reference, matching the existing history ownership contract. */
export function installEditorSnapshot(snapshot, ports) {
  ports.world.地牢 = snapshot.地牢;
  ports.world.房间列表 = snapshot.房间列表;
  ports.world.上锁房间列表 = snapshot.上锁房间列表;
  ports.world.门实例列表 = snapshot.门实例列表;
  ports.world.所有怪物 = snapshot.所有怪物;
  ports.world.所有计时器 = snapshot.所有计时器;
  ports.world.房间地图 = snapshot.房间地图;
  Reflect.apply(ports.effects.getSetSpawnPosition(ports.actor), undefined, [snapshot.玩家初始位置]);
  Reflect.apply(ports.effects.getSetSettings(ports.actor), undefined, [snapshot.自定义全局设置]);
  Reflect.apply(ports.effects.getSetWrenchRules(ports.actor), undefined, [snapshot.扳手规则集]);
  ports.camera.相机显示边长 = snapshot.相机显示边长;
  if (snapshot.编辑器状态数据) {
    ports.editor.模式 = snapshot.编辑器状态数据.模式;
    Reflect.apply(ports.effects.getSetToolbarMode(ports.actor), undefined, [
      snapshot.编辑器状态数据.工具栏模式,
    ]);
    ports.editor.当前选中 = snapshot.编辑器状态数据.当前选中;
    ports.editor.笔刷设置 = snapshot.编辑器状态数据.笔刷设置;
    Reflect.apply(ports.effects.getSetRecent(ports.actor), undefined, [snapshot.编辑器状态数据.最近使用列表]);
  }
}
