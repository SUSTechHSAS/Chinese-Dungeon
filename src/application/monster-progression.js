import {
  calculateMonsterAttack,
  calculateMonsterDropRate,
  calculateMonsterHealth,
  initializeMonsterProgression,
  resolveMonsterColor,
} from '../features/monsters/progression.js';

const localPorts = new WeakMap();

/** Local runtime assembly for monster growth and derived attributes; these rules need no actor. */
function getLocalMonsterProgressionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getSkillPool: () => runtime.data.怪物技能池,
      random: () => runtime.state.game.prng.call(void 0),
      getCurrentFloor: () => runtime.state.world.当前层数,
      getGameStatus: () => runtime.state.game.游戏状态,
      isCustomLevel: () => runtime.state.game.是否是自定义关卡,
      getStrengthCoefficient: () => runtime.state.game.自定义游戏设置.怪物强度系数,
      getDropRateMultiplier: () => runtime.state.game.自定义游戏设置.物品掉落率,
      getStatusTable: () => runtime.state.world.怪物状态表,
    });
  }
  return localPorts.get(runtime);
}

export function initializeLocalMonsterProgression(runtime, monster, configuration) {
  return initializeMonsterProgression(monster, configuration, getLocalMonsterProgressionPorts(runtime));
}

export function getLocalMonsterHealth(runtime, monster) {
  return calculateMonsterHealth(monster, getLocalMonsterProgressionPorts(runtime));
}

export function getLocalMonsterAttack(runtime, monster) {
  return calculateMonsterAttack(monster, getLocalMonsterProgressionPorts(runtime));
}

export function getLocalMonsterColor(runtime, monster) {
  return resolveMonsterColor(monster, getLocalMonsterProgressionPorts(runtime));
}

export function getLocalMonsterDropRate(runtime, monster) {
  return calculateMonsterDropRate(monster, getLocalMonsterProgressionPorts(runtime));
}
