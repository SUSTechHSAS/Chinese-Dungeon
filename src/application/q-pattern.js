import { checkQPattern, triggerQPatternReward } from '../features/easter-eggs/q-pattern.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/q-pattern';

function localActor(runtime, actor, operation) {
  const local = getLocalActor(runtime);
  if (actor == null) return local;
  if (actor !== local) throw new TypeError(`${operation} only has the existing local-player capability`);
  return actor;
}

function createPorts(runtime) {
  return {
    getTriggered: () => runtime.state.game.彩蛋1触发,
    setTriggered: (_actor, value) => {
      runtime.state.game.彩蛋1触发 = value;
    },
    getPattern: () => runtime.data.Q字形图案,
    getWorldSize: () => runtime.state.world.地牢大小,
    getDungeon: () => runtime.state.world.地牢,
    getTriggerRule: () => runtime.rules.easterEggs.触发Q字形彩蛋,
    getSetTimeout: () => runtime.platform.setTimeout,
    getCompassType: () => runtime.types.时空罗盘,
    getCollectItem: () => runtime.rules.inventory.尝试收集物品,
    getPlanGridEffect: () => runtime.rules.effects.计划显示格子特效,
    getNotify: () => runtime.rules.notifications.显示通知,
  };
}

export function install($game) {
  // Original statement 1020, HTML line 66408
  $game.defineFunction('检查Q字形彩蛋', function 检查Q字形彩蛋(丢弃X, 丢弃Y, actor = null) {
    const targetActor = localActor($game, actor, 'Q-pattern detection');
    return checkQPattern(targetActor, 丢弃X, 丢弃Y, createPorts($game));
  });

  // Original statement 1021, HTML line 66454
  $game.defineFunction('触发Q字形彩蛋', function 触发Q字形彩蛋(格子列表, actor = null) {
    const targetActor = localActor($game, actor, 'Q-pattern reward');
    return triggerQPatternReward(targetActor, 格子列表, createPorts($game));
  });
}
