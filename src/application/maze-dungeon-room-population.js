import {
  generateMazeJarRoomContents,
  generateMazeLibraryRoomContents,
  generateMazePlantRoomContents,
  generateMazePotionRoomContents,
} from '../features/world/maze-dungeon-room-population.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    get world() {
      return {
        get itemPools() {
          return runtime.state.world.物品池;
        },
      };
    },
    constructors: liveSelectors(runtime, {
      emptyJar: (current) => current.types.空罐子,
      jar: (current) => current.types.罐子,
      spring: (current) => current.types.泉水,
      thornSeed: (current) => current.types.荆棘种子,
      guardianSeed: (current) => current.types.护卫种子,
      rangedSeed: (current) => current.types.远射种子,
      energySeed: (current) => current.types.吸能种子,
      bookshelf: (current) => current.types.书架,
      disguisedMonster: (current) => current.types.伪装怪物,
    }),
    spawning: liveSelectors(runtime, {
      chooseWeighted: (current) => current.rules.spawning.加权随机选择,
    }),
    placement: liveSelectors(runtime, {
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
      placeMonsterInRoom: (current) => current.rules.placement.放置怪物到房间,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateMazeJarRoomContentsWithRuntime(runtime, room) {
  return generateMazeJarRoomContents(getPorts(runtime), room);
}

export function generateMazePlantRoomContentsWithRuntime(runtime, room) {
  return generateMazePlantRoomContents(getPorts(runtime), room);
}

export function generateMazePotionRoomContentsWithRuntime(runtime, room) {
  return generateMazePotionRoomContents(getPorts(runtime), room);
}

export function generateMazeLibraryRoomContentsWithRuntime(runtime, room) {
  return generateMazeLibraryRoomContents(getPorts(runtime), room);
}
