import { isWorldActor } from './actor-rules.js';
import { rebuildActorAttributes } from '../features/player/actor-attributes.js';
import { isCustomMapPlayerDefaults } from '../features/network/custom-map.js';

/** Same creative-start ordering as restoreCreativePlayer: profession first, author overrides next. */
export function initializeWorldActorCustomMap(runtime, actor) {
  const game = runtime.state.game;
  if (!game.联机自制地图) return false;
  if (!isWorldActor(runtime, actor) || !isCustomMapPlayerDefaults(game.联机自制地图玩家))
    throw new TypeError('Custom map birth requires its real player and authored defaults');
  const settings = game.自定义全局设置;
  Object.assign(actor.initialAttributes, structuredClone(settings.玩家属性));
  actor.initialAttributes.最大生命值加成 = settings.初始生命值 - 100;
  actor.inventoryCapacity = settings.初始背包容量;
  actor.equipmentCapacity = game.联机自制地图玩家.equipmentCapacity;
  actor.inventory = new Map();
  actor.equipment = new Map();
  actor.statuses = [];
  actor.activeScrolls = new Set();
  actor.visitedRooms = new Set(runtime.state.world.已访问房间);
  actor.revealedCells = new Set(runtime.state.world.已揭示洞穴格子);
  actor.permanentBuffs = structuredClone(game.联机自制地图玩家.permanentBuffs);
  actor.permanentBuffs.已获得效果 = new Set(actor.permanentBuffs.已获得效果);
  rebuildActorAttributes(actor);
  return true;
}
