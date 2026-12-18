import { triggerSwitchPulser, advanceSwitchPulserCountdown } from '../features/world/switch-pulser.js';

import { runLocalSwitchPulseMonsterActions } from './monster-switch-pulse.js';
import { getLocalActor } from './actor-directory.js';
import { prepareWorldSwitchPulsePorts } from './world-switch-pulse.js';

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Switch pulser requires this runtime local actor');
  }
}

function createPorts(runtime) {
  return {
    actor: { getLocalActor: () => getLocalActor(runtime) },
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get dungeonSize() {
        return runtime.state.world.地牢大小;
      },
      get redBlueSwitchState() {
        return runtime.state.world.红蓝开关状态;
      },
      get greenPurpleSwitchState() {
        return runtime.state.world.绿紫开关状态;
      },
    },
    types: {
      get redBlueSwitch() {
        return runtime.types.红蓝开关;
      },
      get greenPurpleSwitch() {
        return runtime.types.绿紫开关;
      },
      get sign() {
        return runtime.types.告示牌;
      },
      get generator() {
        return runtime.types.发生器;
      },
      get torch() {
        return runtime.types.火把;
      },
      get trashCan() {
        return runtime.types.垃圾桶;
      },
      get monsterSpawner() {
        return runtime.types.刷怪笼;
      },
    },
    effects: {
      showPulseCell(x, y) {
        runtime.rules.effects.计划显示格子特效.call(void 0, [{ x, y }], '00FFFF', 20);
      },
    },
    monsters: {
      run(actor, monsters) {
        requireLocalActor(runtime, actor);
        return runLocalSwitchPulseMonsterActions(runtime, actor, monsters);
      },
    },
    pulser: {
      trigger(pulser) {
        return Reflect.apply(pulser.触发脉冲, pulser, []);
      },
    },
    generator: {
      run(actor, item, code) {
        requireLocalActor(runtime, actor);
        const func = new runtime.platform.Function(
          '玩家',
          '地牢',
          '当前发生器',
          '触发单元格',
          '所有怪物',
          '所有计时器',
          '显示通知',
          '添加日志',
          '放置物品到单元格',
          '放置怪物到单元格',
          '玩家死亡',
          code,
        );
        return func(
          actor.position,
          runtime.state.world.地牢,
          item,
          runtime.state.world.地牢[item.y][item.x],
          runtime.state.world.所有怪物,
          runtime.state.world.所有计时器,
          runtime.rules.notifications.显示通知,
          runtime.rules.notifications.添加日志,
          runtime.rules.placement.放置物品到单元格,
          runtime.rules.placement.放置怪物到单元格,
          runtime.rules.lifecycle.玩家死亡,
        );
      },
      reportError(item, error) {
        runtime.platform.console.error(`发生器 (${item.x}, ${item.y}) 代码执行错误:`, error);
      },
    },
    notifications: {
      show(...args) {
        runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
    },
  };
}

export function advanceLocalSwitchPulserCountdown(runtime, pulser) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  return advanceSwitchPulserCountdown(
    pulser,
    prepareWorldSwitchPulsePorts(runtime, pulser, createPorts(runtime)),
  );
}

export function triggerLocalSwitchPulser(runtime, pulser, pulserType) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  return triggerSwitchPulser(
    pulser,
    pulserType,
    prepareWorldSwitchPulsePorts(runtime, pulser, createPorts(runtime)),
  );
}
