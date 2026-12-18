import { placeGiant, placeMonsterInCell, placeMonsterInRoom } from '../features/world/monster-placement.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const legacyReceiver = runtime.compat?.thisValue?.(undefined) ?? runtime.platform?.window;
  return {
    legacyReceiver,
    world: {
      get size() {
        return runtime.state.world.地牢大小;
      },
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get roomMap() {
        return runtime.state.world.房间地图;
      },
      get monsters() {
        return runtime.state.world.所有怪物;
      },
    },
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
      get monsterCellType() {
        return runtime.data.单元格类型.怪物;
      },
    },
    types: {
      get giantMonster() {
        return runtime.types.巨人怪物;
      },
    },
    placement: {
      getPositionAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
      getPlaceMonsterInCell() {
        return runtime.rules.placement.放置怪物到单元格;
      },
      getPlaceGiant() {
        return runtime.rules.placement.放置巨人;
      },
    },
    notifications: {
      getLog() {
        return runtime.rules.notifications.添加日志;
      },
    },
    presentation: {
      getDraw() {
        return runtime.rules.renderer.绘制;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, legacyReceiver, []);
    },
    console: {
      error(...args) {
        return Reflect.apply(runtime.platform.console.error, runtime.platform.console, args);
      },
      warn(...args) {
        return Reflect.apply(runtime.platform.console.warn, runtime.platform.console, args);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function placeMonsterInCellWithRuntime(runtime, monster, x, y) {
  return placeMonsterInCell(monster, x, y, getPorts(runtime));
}

export function placeGiantWithRuntime(runtime, giant, x, y) {
  return placeGiant(giant, x, y, getPorts(runtime));
}

export function placeMonsterInRoomWithRuntime(runtime, monster, room) {
  return placeMonsterInRoom(monster, room, getPorts(runtime));
}

export function placeMonsterDroppedItemWithRuntime(runtime, item, x, y, canPickUp = false) {
  const ports = getPorts(runtime);
  const target = findNearbyPlacement({
    getOrigin: () => ({ x, y }),
    getSize: () => ports.world.size,
    isAvailable: (...args) => Reflect.apply(ports.placement.getPositionAvailable(), undefined, args),
  });
  if (!target) {
    Reflect.apply(ports.notifications.getLog(), undefined, ['怪物放置物品：没有可放置的位置']);
    return { x: null, y: null, 新物品: null };
  }
  const { x: targetX, y: targetY } = target;
  item.堆叠数量 = 1;
  item.能否拾起 = canPickUp;
  Reflect.apply(ports.placement.getPlaceMonsterInCell(), undefined, [item, targetX, targetY]);
  return { x: targetX, y: targetY, 新物品: item };
}
