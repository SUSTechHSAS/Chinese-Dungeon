import { runtimeDateNow } from './runtime-clock.js';
import { calculateEndingRating } from '../features/game/ending-rating.js';
import {
  createEndingRatingStatistics,
  createEndingStatistics,
  isHardcoreDefeat,
} from '../features/game/ending-summary.js';
import { countInventoryGold } from '../features/inventory/currency.js';
import { createEndingParticles } from '../ui/effects/ending-particles.js';
import {
  bindEndingPanelActions,
  getEndingPanelElements,
  renderEndingStatistics,
  renderHardcoreEnding,
  renderRatedEnding,
  revealEndingPanel,
} from '../ui/input/ending-panel.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/ending-presentation';

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Ending presentation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Ending presentation requires this runtime local actor');
}

function createRuntimeCapabilities(runtime) {
  return {
    getNow: () => runtimeDateNow(runtime),
    getStartTime: () => runtime.state.game.游戏开始时间,
    countGold: (actor) => countInventoryGold(actor, () => runtime.types.金币),
    getKilledCount: () => runtime.state.world.已击杀怪物数,
    getFloor: () => runtime.state.world.当前层数,
    getTimeIcon: () => runtime.state.render.图标映射.时间,
    getDeathIcon: () => runtime.state.render.图标映射.死亡图标,
    getFootIcon: () => runtime.state.render.图标映射.脚印,
    getGoldIcon: () => runtime.state.render.图标映射.金币,
    getRepairIcon: () => runtime.state.render.图标映射.修补心,
    getFlagIcon: () => runtime.state.render.图标映射.旗帜,
    isHardcore: () => runtime.state.game.自定义游戏设置.极限模式,
    getDocument: () => runtime.platform.document,
    scheduleHide: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    resetGameState: () => runtime.rules.lifecycle.重置所有游戏状态.call(void 0),
    showMainMenu: () => runtime.rules.menu.显示主菜单.call(void 0),
    exportSave: () => runtime.rules.saveFiles.导出存档.call(void 0),
    generateParticles: (container) => runtime.rules.input.生成结算粒子.call(void 0, container),
    requestAnimationFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
  };
}

export function showEndingPresentationForRuntime(runtime, actor, 是否胜利 = true, 死亡原因 = null) {
  assertLocalActor(runtime, actor);
  if (runtime.state.game.游戏状态 === '图鉴') return;

  runtime.state.game.游戏状态 = '胜利';

  const capabilities = createRuntimeCapabilities(runtime);
  const nodes = getEndingPanelElements(capabilities);
  const summary = createEndingStatistics(actor, capabilities);
  renderEndingStatistics(nodes.统计容器, summary.rows, capabilities);

  if (isHardcoreDefeat(是否胜利, capabilities)) {
    renderHardcoreEnding(nodes, 死亡原因, capabilities.getFloor);
  } else {
    const 评级数据 = runtime.rules.input.获取结局评级.call(
      void 0,
      createEndingRatingStatistics(actor, summary, capabilities),
    );
    renderRatedEnding(nodes, 评级数据, () =>
      runtime.rules.security.生成死亡凭证.call(void 0, runtime.state.world.当前层数),
    );
  }

  bindEndingPanelActions(nodes, capabilities);
  return revealEndingPanel(nodes, capabilities, !是否胜利);
}

export function install($game) {
  // Original statement 499, HTML line 34921
  $game.defineFunction('获取结局评级', function 获取结局评级(统计数据) {
    const actor = getLocalActor($game);
    return calculateEndingRating(actor, 统计数据, {
      getDeathCount: (selectedActor) => selectedActor.deathCount,
    });
  });

  // Original statement 500, HTML line 34991
  $game.defineFunction('生成结算粒子', function 生成结算粒子(容器) {
    return createEndingParticles(容器, {
      getDocument: () => $game.platform.document,
      getRandom: () => $game.state.game.prng.call(void 0),
    });
  });
}
