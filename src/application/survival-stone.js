import {
  advanceSurvivalStoneWave,
  awardSurvivalStoneRewards,
  restoreSurvivalChallengeArea as restoreSurvivalChallengeAreaRule,
  startSurvivalStoneChallenge,
} from '../features/challenges/survival-stone.js';
import { interactWithSurvivalStone } from '../ui/items/challenge-stone.js';
import {
  beginWorldSurvivalStone,
  tryWorldSurvivalStoneFromSource,
  startWorldSurvivalStoneFromSource,
  advanceWorldSurvivalStoneFromSource,
  rewardWorldSurvivalStoneFromSource,
  restoreWorldSurvivalStoneAreaFromSource,
  isNativeSurvivalRuntime,
} from './world-survival-stone.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkChallengeStone } from './network-challenge-stone.js';

const runtimePorts = new WeakMap();

export function getSurvivalStonePorts(runtime) {
  if (isNativeSurvivalRuntime(runtime))
    throw new TypeError('Native survival sources require an explicit consumed actor task');
  if (!runtimePorts.has(runtime)) {
    runtimePorts.set(runtime, {
      game: {
        get survivalActive() {
          return runtime.state.game.生存挑战激活;
        },
        set survivalActive(value) {
          runtime.state.game.生存挑战激活 = value;
        },
        get survivalBackups() {
          return runtime.state.game.生存挑战备份单元格;
        },
        set survivalBackups(value) {
          runtime.state.game.生存挑战备份单元格 = value;
        },
      },
      world: {
        get dungeon() {
          return runtime.state.world.地牢;
        },
        get dungeonSize() {
          return runtime.state.world.地牢大小;
        },
        get roomMap() {
          return runtime.state.world.房间地图;
        },
        get rooms() {
          return runtime.state.world.房间列表;
        },
        get currentFloor() {
          return runtime.state.world.当前层数;
        },
        get monsterPlan() {
          return runtime.state.world.怪物引入计划;
        },
        get itemPool() {
          return runtime.state.world.物品池;
        },
      },
      data: {
        get cellTypes() {
          return runtime.data.单元格类型;
        },
        get activeMonsterState() {
          return runtime.data.怪物状态.活跃;
        },
      },
      get globalObjects() {
        return runtime.platform.window;
      },
      effects: {
        getNotify: () => runtime.rules.notifications.显示通知,
        getConfirm: () => runtime.rules.confirmation.显示自定义确认对话框,
        getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
        getRender: () => runtime.rules.renderer.绘制,
        getRandom: () => runtime.state.game.prng,
        getPlaceMonsterInRoom: () => runtime.rules.placement.放置怪物到房间,
        getPlaceItemInRoom: () => runtime.rules.placement.放置物品到房间,
      },
    });
  }
  return runtimePorts.get(runtime);
}

export function tryInteractWithSurvivalStone(runtime, stone, actor = null) {
  const native = isNativeSurvivalRuntime(runtime);
  const remote = requestNetworkChallengeStone(runtime, actor ?? getLocalActor(runtime));
  if (remote !== null) return remote;
  if (native)
    return actor === null
      ? tryWorldSurvivalStoneFromSource(runtime, stone)
      : beginWorldSurvivalStone(runtime, actor, stone);
  return interactWithSurvivalStone(stone, getSurvivalStonePorts(runtime));
}

export function startSurvivalStone(runtime, stone) {
  if (isNativeSurvivalRuntime(runtime)) return startWorldSurvivalStoneFromSource(runtime, stone);
  return startSurvivalStoneChallenge(stone, getSurvivalStonePorts(runtime));
}

export function restoreSurvivalChallengeAreaWithRuntime(runtime) {
  if (isNativeSurvivalRuntime(runtime)) return restoreWorldSurvivalStoneAreaFromSource(runtime);
  return restoreSurvivalChallengeAreaRule(getSurvivalStonePorts(runtime));
}

export function advanceSurvivalStone(runtime, stone, room) {
  if (isNativeSurvivalRuntime(runtime)) return advanceWorldSurvivalStoneFromSource(runtime, stone, room);
  return advanceSurvivalStoneWave(stone, room, getSurvivalStonePorts(runtime));
}

export function rewardSurvivalStone(runtime, stone, wave) {
  if (isNativeSurvivalRuntime(runtime)) return rewardWorldSurvivalStoneFromSource(runtime, stone, wave);
  return awardSurvivalStoneRewards(stone, wave, getSurvivalStonePorts(runtime));
}
