import { damageMinotaur } from '../features/monsters/minotaur-damage.js';
import { captureWorldBossExitDamage, runWorldBossExitDamage } from './world-boss-exits.js';

const localPorts = new WeakMap();
const refuse = () => false;

function createPorts(runtime, getGenerateMazeExit) {
  const game = {};
  Object.defineProperties(game, {
    chineseMode: { get: () => runtime.state.game.中文模式 },
    mode: { get: () => runtime.state.game.游戏状态 },
  });

  const world = {
    removeMonster(monster) {
      const assignmentWorld = runtime.state.world;
      assignmentWorld.所有怪物 = runtime.state.world.所有怪物.filter((entry) => entry !== monster);
    },
  };

  const types = {};
  for (const [name, key] of [
    ['getFlag', '旗帜'],
    ['getChargeHorn', '冲撞牛角'],
    ['getBloodthirstyAxe', '嗜血战斧'],
  ]) {
    Object.defineProperty(types, name, { value: () => runtime.types[key] });
  }

  const effects = {};
  for (const [name, key] of [
    ['getPositionAvailable', '位置是否可用'],
    ['getPlaceItem', '放置物品到单元格'],
  ]) {
    Object.defineProperty(effects, name, {
      value: () => runtime.rules.placement[key],
    });
  }
  Object.defineProperties(effects, {
    getGenerateMazeExit: { value: getGenerateMazeExit },
    getNotify: { value: () => runtime.rules.notifications.显示通知 },
  });

  return { game, world, types, effects };
}

function getPorts(runtime, ticket = null) {
  if (runtime.players?.localIsObserver === true) {
    const generateMazeExit = ticket ? (x, y) => ticket.generateMazeExit(x, y) : refuse;
    return createPorts(runtime, () => generateMazeExit);
  }
  if (!localPorts.has(runtime)) {
    localPorts.set(
      runtime,
      createPorts(runtime, () => runtime.rules.specialLevels.生成迷宫出口),
    );
  }
  return localPorts.get(runtime);
}

/** Bare compatibility ports never acquire native exit authority outside a damage transaction. */
export function getLocalMonsterMinotaurDamagePorts(runtime) {
  return getPorts(runtime);
}

/** Capture the living source before the original damage leaf can remove its body. */
export function damageLocalMinotaur(runtime, monster, amount, source = null) {
  const ticket = captureWorldBossExitDamage(runtime, monster, 'maze');
  return runWorldBossExitDamage(runtime, ticket, (scope) =>
    damageMinotaur(monster, amount, source, getPorts(runtime, scope)),
  );
}
