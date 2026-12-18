import { getVisibleRoomIds, refreshEerieRooms } from '../features/weather/generation.js';
import { refreshEerieRoomContents } from '../features/world/chess-room-session.js';
import { getPlayerVisionRange } from '../features/rendering/lighting.js';
import { isPositionAvailable, placeItemInRoom } from '../features/world/item-placement.js';
import { getItemPlacementPorts } from './item-placement.js';
import { runActorInventoryOperation } from './player-items.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { markLocalIlluminationStale } from './lighting.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';

const refreshing = new WeakSet();

/** Run the existing eerie departure/refresh kernels once, owned by the actual moving body. */
export function refreshWorldActorEerieRooms(runtime, actor, oldX, oldY, x, y) {
  if (
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0) ||
    ![oldX, oldY, x, y].every(Number.isSafeInteger) ||
    refreshing.has(runtime) ||
    !runtime.state.world.当前天气效果.includes('诡魅')
  )
    return false;
  const state = runtime.state,
    world = state.world,
    game = state.game,
    directory = runtime.players,
    dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    roomMap = world.房间地图,
    rooms = world.房间列表,
    position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory,
    visited = actor.visitedRooms,
    rules = runtime.rules,
    types = runtime.types,
    data = runtime.data;
  const cohort = directory.list();
  const expired = new TypeError('Native eerie refresh changed its visitor or floor');
  const current = () =>
    !runtime.disposed &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    !state.network?.联机模式 &&
    runtime.players === directory &&
    directory.list().length === cohort.length &&
    directory.list().every((body, index) => body === cohort[index]) &&
    isWorldActor(runtime, actor) &&
    isWorldActorPresent(runtime, actor) &&
    actor.attributes.当前生命值 > 0 &&
    runtime.rules === rules &&
    runtime.types === types &&
    runtime.data === data &&
    world.地牢 === dungeon &&
    world.地牢大小 === size &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    world.房间地图 === roomMap &&
    world.房间列表 === rooms &&
    actor.position === position &&
    position.x === x &&
    position.y === y &&
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.visitedRooms === visited;
  const check = () => {
    if (!current()) throw expired;
  };
  const checked =
    (method) =>
    (...args) => {
      check();
      const value = Reflect.apply(method, undefined, args);
      check();
      return value;
    };
  const visionPorts = { world, game, platform: runtime.platform, types };
  const visibleTo = (body, px, py) => {
    check();
    const range = getPlayerVisionRange(body, visionPorts);
    if (!Number.isFinite(range) || range < 0) throw new TypeError('Invalid native eerie vision range');
    const visible = getVisibleRoomIds(
      {
        world: { getDungeonSize: () => size, getRoomMap: () => roomMap },
        rules: { getVisionRange: () => () => Math.min(size, range) },
      },
      px,
      py,
    );
    check();
    return visible;
  };
  let protectedRooms = null;
  const protectLivingSources = () => {
    if (protectedRooms) return protectedRooms;
    protectedRooms = new Set();
    for (const body of directory.list()) {
      // A present downed body keeps its actual room; an away identity has no physical vision.
      if (isWorldActorPresent(runtime, body)) {
        protectedRooms.add(roomMap[body.position.y]?.[body.position.x]);
        if (body !== actor && body.attributes.当前生命值 > 0)
          for (const id of visibleTo(body, body.position.x, body.position.y)) protectedRooms.add(id);
      }
      // Private deployed pets/summons are live floor roots, not regeneratable random room contents.
      for (const pet of body.activePets)
        if (isWorldActorPetPresent(runtime, body, pet) && pet.自定义数据?.get('当前生命值') > 0)
          protectedRooms.add(roomMap[pet.y]?.[pet.x]);
      // Placed summons still belong to the native floor, even when their owner is away.
      for (const summon of body.summons)
        if (world.所有怪物.includes(summon) && dungeon[summon.y]?.[summon.x]?.关联怪物 === summon)
          protectedRooms.add(roomMap[summon.y]?.[summon.x]);
    }
    check();
    return protectedRooms;
  };
  const placementBase = getItemPlacementPorts(runtime);
  const available = checked(
    (px, py) =>
      isPositionAvailable(actor, placementBase, px, py, false, false) &&
      !directory
        .list()
        .some(
          (body) =>
            (isWorldActorPresent(runtime, body) && body.position.x === px && body.position.y === py) ||
            body.activePets.some(
              (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === px && pet.y === py,
            ),
        ),
  );
  const itemPlacement = {
    ...placementBase,
    rules: { getPositionAvailable: () => available },
    random: checked(game.prng),
  };
  const contentPorts = {
    assignment: { world },
    world: {
      getDungeon: () => dungeon,
      getVisitedRooms: () => visited,
      getMonsterStatuses: () => world.怪物状态表,
      getCurrentFloor: () => floor,
      getMonsterPlan: () => world.怪物引入计划,
      getRoomMap: () => roomMap,
      getRooms: () => rooms,
    },
    game: {
      getMode: () => game.游戏状态,
      getIsCustomLevel: () => game.是否是自定义关卡,
      getCustomSettings: () => game.自定义全局设置,
      getRandom: checked(game.prng),
    },
    data: { getColors: () => data.颜色表, getCellTypes: () => data.单元格类型 },
    types: { getKey: () => types.钥匙, getGold: () => types.金币 },
    rules: {
      getAddLog: () =>
        checked((message, level) =>
          runtime.events?.emit?.('actor:notification', { id: actor.id, message, level }),
        ),
      getDestroyItem: () =>
        checked((id, direct) => runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct)),
      getPositionAvailable: () => available,
      getPlaceMonster: () => checked(rules.placement.放置怪物到单元格),
      getPlaceItem: () =>
        checked((item, room, placedType = data.单元格类型.物品, ...rest) =>
          placeItemInRoom(itemPlacement, item, room, placedType, ...rest),
        ),
      getGenerateItems: () => checked(rules.spawning.生成物品),
    },
  };
  const ports = {
    world: {
      getRooms: () => rooms,
      getVisitedRooms: () => visited,
      getDungeonSize: () => size,
      getRoomMap: () => roomMap,
    },
    isRoomProtected: (room) => protectLivingSources().has(room.id),
    rules: {
      getVisibleRooms: () => checked((px, py) => visibleTo(actor, px, py)),
      getRefreshRoomContent: () =>
        checked((room) => {
          refreshEerieRoomContents(actor, contentPorts, room);
          // The regenerated shared room is unknown again to everyone, not a copied per-player world.
          for (const body of directory.list()) body.visitedRooms.delete(room.id);
          markLocalIlluminationStale(runtime);
        }),
    },
  };
  if (!current()) return false;
  refreshing.add(runtime);
  try {
    refreshEerieRooms(ports, oldX, oldY, x, y);
    return true;
  } catch (error) {
    if (error === expired) return false;
    throw error;
  } finally {
    refreshing.delete(runtime);
  }
}
