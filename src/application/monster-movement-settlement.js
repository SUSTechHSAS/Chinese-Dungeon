import { runtimeDateNow } from './runtime-clock.js';
import { moveMonsterOnGrid } from '../world/monster-movement.js';
import { settleMonsterStep, slideMonsterAcrossIce } from '../features/monsters/movement-settlement.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      roomMap: { get: () => runtime.state.world.房间地图 },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
    });
    world.moveMonster = (monster, oldX, oldY, x, y, afterGridCommit) =>
      moveMonsterOnGrid(
        monster,
        oldX,
        oldY,
        x,
        y,
        {
          getWorld: () => runtime.state.world,
          getCellTypes: () => runtime.data.单元格类型,
          getNow: () => runtimeDateNow(runtime),
        },
        afterGridCommit,
      );

    localPorts.set(runtime, {
      world,
      data: {
        get environments() {
          return runtime.data.环境类型;
        },
        get cellTypes() {
          return runtime.data.单元格类型;
        },
      },
      movement: {
        isPossible(fromX, fromY, toX, toY) {
          const check = runtime.rules.movement.检查移动可行性;
          return Reflect.apply(check, undefined, [fromX, fromY, toX, toY]);
        },
      },
      effects: {
        getPositionValidity(monster) {
          return monster.位置合法;
        },
        getPlanCellEffects() {
          return runtime.rules.effects.计划显示格子特效;
        },
        getGenerateWalls() {
          return runtime.rules.rooms.生成墙壁;
        },
        isJar(item) {
          return item instanceof runtime.types.罐子;
        },
        isJarBroken(item) {
          return item.自定义数据.get('已破碎');
        },
        getBreakJar(jar) {
          return jar.破碎并释放内容;
        },
        isArchmage(monster) {
          return monster instanceof runtime.types.大魔法师;
        },
        getHealthBar(monster) {
          return monster.绘制血条;
        },
        getTerrainEffect(monster) {
          return monster.处理地形效果;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export function slideLocalMonsterAcrossIce(runtime, monster, destination, dx, dy) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return slideMonsterAcrossIce(monster, destination, dx, dy, getPorts(runtime));
}

export function settleLocalMonsterStep(runtime, monster, oldX, oldY, destination) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return settleMonsterStep(monster, oldX, oldY, destination, getPorts(runtime));
}
