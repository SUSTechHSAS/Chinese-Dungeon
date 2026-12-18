import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { getNativeColorSwitch, useColorSwitch } from './switch-mechanisms.js';

const active = new WeakMap();
export function isWorldSwitchBusy(runtime) {
  return active.has(runtime);
}

/** The authenticated actor must stand on the actual native lever. Seq deduplication stays with the server. */
export function toggleWorldActorSwitch(runtime, actor, request) {
  if (
    !isWorldActor(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    active.has(runtime) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 > 0
  )
    return { used: false, code: 'INVALID_ACTOR' };
  const world = runtime.state.world,
    position = actor.position,
    attributes = actor.attributes,
    dungeon = world.地牢;
  if (
    !request ||
    request.floor !== world.当前层数 ||
    !Number.isSafeInteger(request.x) ||
    !Number.isSafeInteger(request.y) ||
    request.x !== position.x ||
    request.y !== position.y
  )
    return { used: false, code: 'INVALID_TARGET' };
  const item = dungeon[request.y]?.[request.x]?.关联物品,
    kind = getNativeColorSwitch(runtime, item);
  if (
    !kind ||
    request.switchType !== kind.type ||
    String(item.唯一标识) !== request.id ||
    item.x !== position.x ||
    item.y !== position.y ||
    (getItemOwner(item) && getItemOwner(item) !== actor)
  )
    return { used: false, code: 'INVALID_TARGET' };
  if (!kind.colors.includes(request.expectedState) || request.expectedState !== world[kind.key])
    return { used: false, code: 'STALE_SWITCH' };
  const durability = item.自定义数据.get('耐久');
  if (!Number.isSafeInteger(durability)) return { used: false, code: 'INVALID_DURABILITY' };
  if (durability === 0) return { used: false, code: 'EXHAUSTED' };
  const current = () =>
    isWorldActor(runtime, actor) &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === request.floor &&
    actor.position === position &&
    actor.attributes === attributes &&
    position.x === request.x &&
    position.y === request.y &&
    dungeon[request.y]?.[request.x]?.关联物品 === item;
  if (!current()) return { used: false, code: 'EXPIRED' };
  active.set(runtime, true);
  try {
    useColorSwitch(runtime, item, kind.colors, kind.family, kind.Type, actor);
    if (!current()) return { used: false, code: 'EXPIRED' };
    return {
      used: true,
      switchType: kind.type,
      state: world[kind.key],
      durability: item.自定义数据.get('耐久'),
      switches: { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 },
    };
  } finally {
    active.delete(runtime);
  }
}
