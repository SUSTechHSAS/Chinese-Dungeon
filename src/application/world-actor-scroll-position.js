import { isMonsterPositionValid } from '../features/monsters/movement-planning.js';
import { isGhostPositionLegal } from '../features/monsters/ghost-navigation.js';
import { isMinotaurPositionLegal } from '../features/monsters/minotaur-navigation.js';
import { isWaterMonsterPositionValid } from '../features/monsters/water-monster.js';
import { isFreezingMonsterPositionValid } from '../features/monsters/special-effects.js';
import { isPositionAvailable } from '../features/world/item-placement.js';

/** Reuse each native placement policy with the caster's exploration, never the observer's. */
export function worldScrollMonsterPosition(runtime, actor, monster, x, y, check) {
  const state = runtime.state.world;
  const ports = {
    world: {
      dungeon: state.地牢,
      dungeonSize: state.地牢大小,
      roomMap: state.房间地图,
      rooms: state.房间列表,
      visitedRooms: actor.visitedRooms,
      gameStatus: runtime.state.game.游戏状态,
    },
    data: { cellTypes: runtime.data.单元格类型, environments: runtime.data.环境类型 },
    types: { smoke: runtime.types.烟雾, fireItem: runtime.types.火焰物品 },
  };
  const base = (nx, ny) => isMonsterPositionValid(monster, nx, ny, ports);
  const method = monster.位置合法;
  check();
  let result = false;
  if (method === runtime.types.水怪?.prototype.位置合法)
    result = isWaterMonsterPositionValid(monster, x, y, false, ports, base);
  else if (method === runtime.types.冰冻怪物?.prototype.位置合法)
    result = isFreezingMonsterPositionValid(monster, x, y, ports, base);
  else if (method === runtime.types.幽灵怪物?.prototype.位置合法)
    result = isGhostPositionLegal(monster, x, y, ports);
  else if (method === runtime.types.米诺陶?.prototype.位置合法)
    result = isMinotaurPositionLegal(monster, x, y, false, ports);
  else if (method === runtime.types.怪物.prototype.位置合法) result = base(x, y);
  check();
  return result;
}

export function worldScrollItemPosition(runtime, actor, x, y, check) {
  const types = runtime.data.单元格类型;
  const result = isPositionAvailable(
    actor,
    {
      world: { dungeon: runtime.state.world.地牢, dungeonSize: runtime.state.world.地牢大小 },
      cellTypes: { room: types.房间, corridor: types.走廊, door: types.门 },
    },
    x,
    y,
    false,
  );
  check();
  return result;
}
