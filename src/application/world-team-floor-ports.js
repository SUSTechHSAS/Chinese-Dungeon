import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';
import { createWorldActorMercenaryTravel } from './world-actor-mercenaries.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { generateWorldDungeon, getWorldDungeonGenerationMode } from './world-dungeon-generation.js';
import { generateWorldSpecialFloor } from './world-special-floor-generation.js';
import { presentWorldActors } from './world-actor-presence.js';

const noop = () => undefined;

/** Bind original floor kernels to one real body without borrowing observer player effects. */
export function createWorldTeamFloorPorts(runtime, actor, hostCurrent) {
  if (!isWorldActor(runtime, actor) || typeof hostCurrent !== 'function')
    throw new TypeError('Native floor ports require an owned body and authority');
  const directory = runtime.players;
  const current = () => runtime.players === directory && isWorldActor(runtime, actor) && hostCurrent();
  const requireActor = (selected = actor) => {
    if (selected !== actor || !current()) throw new TypeError('Native floor actor expired');
  };
  const notify = (content, type = '信息') => {
    requireActor();
    runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
  };
  const schedule = (callback, delay) => {
    requireActor();
    const world = runtime.state.world,
      dungeon = world.地牢,
      floor = world.当前层数,
      epoch = getWorldFloorEpoch(runtime);
    return runtime.platform.setTimeout.call(
      undefined,
      () => {
        if (
          current() &&
          getWorldFloorEpoch(runtime) === epoch &&
          runtime.state.world === world &&
          world.地牢 === dungeon &&
          world.当前层数 === floor
        )
          return callback();
      },
      delay,
    );
  };
  const effects = {
    getNotify: () => notify,
    getLog: () => notify,
    getSchedule: () => schedule,
    getFindPlacement: () => (x, y) => {
      requireActor();
      return findMazeDungeonPlacement(
        {
          world: {
            dungeonSize: runtime.state.world.地牢大小,
            roomMap: runtime.state.world.房间地图,
            visitedRooms: actor.visitedRooms,
          },
          placement: {
            isAvailable: (px, py) =>
              runtime.rules.placement.位置是否可用.call(undefined, px, py, false) &&
              !presentWorldActors(runtime).some((body) => body.position.x === px && body.position.y === py),
          },
        },
        x,
        y,
      );
    },
    getUpdateIndicators: () => noop,
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getClone: () => runtime.rules.cloning.deepClone,
    getInitializeRandom: () => runtime.rules.random.初始化随机数生成器,
    getRandom: () => runtime.state.game.prng,
    getGenerateWeather: () => runtime.rules.weather.生成天气效果,
    getGenerateDungeon: (selected) => () => {
      requireActor(selected);
      runtime.state.world.地牢生成方式 = getWorldDungeonGenerationMode(runtime);
      return generateWorldDungeon(runtime, actor, { current });
    },
    getSpecialGenerator: (selected, name) => () => {
      requireActor(selected);
      return generateWorldSpecialFloor(runtime, actor, name, { current });
    },
    getDestroyItem: (selected) => (id, direct) => {
      requireActor(selected);
      return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
    },
    getUpdateInventory: () => noop,
    getUpdateEquipment: () => noop,
    getDraw: () => noop,
    getSetSpawnPosition: (selected) => (position) => {
      requireActor(selected);
      if (!Number.isInteger(position?.x) || !Number.isInteger(position?.y))
        throw new TypeError('Native floor spawn is invalid');
      Object.assign(actor.spawnPosition, { x: position.x, y: position.y });
    },
  };
  const ports = {
    actor,
    effects,
    get world() {
      return runtime.state.world;
    },
    get game() {
      return runtime.state.game;
    },
    get types() {
      return runtime.types;
    },
    get data() {
      return runtime.data;
    },
    get console() {
      return runtime.platform.console;
    },
  };
  ports.mercenary = {
    actor,
    effects,
    get world() {
      return runtime.state.world;
    },
    get types() {
      return runtime.types;
    },
    get data() {
      return runtime.data;
    },
  };
  ports.mercenary.owned = createWorldActorMercenaryTravel(
    runtime,
    actor,
    current,
    effects.getFindPlacement(actor),
    notify,
  );
  return ports;
}
