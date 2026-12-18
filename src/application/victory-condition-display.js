import { updateVictoryConditionPanel } from '../ui/victory-condition-panel.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      getConditions: () => runtime.state.game.自定义全局设置.胜利条件,
      getGameMode: () => runtime.state.game.游戏状态,
      getHintGroup: () => runtime.state.game.胜利条件提示元素组,
      getTextElementConstructor: () => runtime.types.文本元素,
      getProgressElementConstructor: () => runtime.types.进度条元素,
      getIcon: (name) => runtime.state.render.图标映射[name],
    });
  }
  return portsByRuntime.get(runtime);
}

export function updateLocalVictoryConditionDisplay(runtime, actor) {
  if (actor == null) throw new TypeError('Victory display requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Victory display is only assembled for the local actor');
  if (runtime.headless === true) return;
  updateVictoryConditionPanel(actor, getPorts(runtime));
}
