import { generateRoomItems } from '../features/world/item-population.js';
import { chooseWeightedOption } from '../features/world/weighted-choice.js';
import { createMonsterIntroductionPlan } from '../features/monsters/introduction-plan.js';
import { spawnDungeonMonsters } from '../features/monsters/spawning.js';

const portsByRuntime = new WeakMap();

function liveFields(fields) {
  const result = {};
  for (const [name, read] of Object.entries(fields))
    Object.defineProperty(result, name, { enumerable: true, get: read });
  return result;
}

function createPorts(runtime) {
  return {
    world: liveFields({
      currentFloor: () => runtime.state.world.当前层数,
      roomList: () => runtime.state.world.房间列表,
      lockedRooms: () => runtime.state.world.上锁房间列表,
      itemPool: () => runtime.state.world.物品池,
      monsterIntroductionPlan: () => runtime.state.world.怪物引入计划,
      dungeon: () => runtime.state.world.地牢,
      dungeonSize: () => runtime.state.world.地牢大小,
      generationMode: () => runtime.state.world.地牢生成方式,
    }),
    game: liveFields({
      mode: () => runtime.state.game.游戏状态,
      isCustomLevel: () => runtime.state.game.是否是自定义关卡,
      customSettings: () => runtime.state.game.自定义游戏设置,
    }),
    data: liveFields({
      itemGenerationConfig: () => runtime.data.物品生成配置,
      maximumMonsters: () => runtime.data.最大怪物数,
      cellTypes: () => runtime.data.单元格类型,
    }),
    types: liveFields({ patrolMonster: () => runtime.types.巡逻怪物 }),
    getRandom: () => runtime.state.game.prng.call(void 0),
    selectWeighted: (options) => runtime.rules.spawning.加权随机选择.call(void 0, options),
    createMonsterPool: () => runtime.data.创建怪物池.call(void 0),
    placeItemInRoom: (item, room) => runtime.rules.placement.放置物品到房间.call(void 0, item, room),
    placeMonster: (monster, x, y) => runtime.rules.placement.放置怪物到单元格.call(void 0, monster, x, y),
    getIcon: (name) => runtime.state.render.图标映射[name],
    get console() {
      return runtime.platform.console;
    },
    get globals() {
      return runtime.platform.globals;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateItems(runtime, rooms = null) {
  return generateRoomItems(getPorts(runtime), rooms);
}

export function generateMonsterPlan(runtime) {
  return createMonsterIntroductionPlan(getPorts(runtime));
}

export function generateMonsters(runtime) {
  return spawnDungeonMonsters(getPorts(runtime));
}

export function chooseWeighted(runtime, options) {
  return chooseWeightedOption(options, () => runtime.state.game.prng.call(void 0));
}
