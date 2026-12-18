import { getLocalGameEventForRuntime } from './game-events.js';
import { announceActorDeath, beginActorDeath } from '../features/player/actor-death.js';
import {
  showTerminalDeathPanel,
  showRestrictedDeathPanel,
  showStandardDeathPanel,
} from '../ui/player/death-panels.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority, isNativePlayerInputBlocked } from './network-player-lifecycle.js';

const localAdapters = new WeakMap();

/** Private live bridges: cloud, DOM and lifecycle callbacks still belong to this local runtime. */
function adapters(runtime) {
  if (!localAdapters.has(runtime))
    localAdapters.set(runtime, {
      actor: {
        playDeathSound: () => runtime.data.音效管理器.播放音效('玩家死亡'),
        getEmit: (actor) => getLocalGameEventForRuntime(runtime, actor),
      },
      view: {
        isNativePlayerAuthority: () => hasNativePlayerAuthority(runtime),
        getDocument: () => runtime.platform.document,
        on: (...args) => runtime.dom.on(...args),
        normalizeThis: (receiver) => runtime.compat.thisValue(receiver),
        getTimeout: () => runtime.platform.setTimeout,
        getConfirm: () => runtime.platform.confirm,
        getRespawn: () => runtime.rules.lifecycle.处理重生,
        getMonsters: () => runtime.state.world.所有怪物,
        getGameState: () => runtime.state.game.游戏状态,
        setGameState: (value) => {
          runtime.state.game.游戏状态 = value;
        },
        setDeathShown: (value) => {
          runtime.state.ui.死亡界面已显示 = value;
        },
        isCustomLevel: () => runtime.state.game.是否是自定义关卡,
        getDeathIcon: () => runtime.state.render.图标映射.死亡图标,
        isTutorial: () => runtime.state.game.是否为教程层,
        getFloor: () => runtime.state.world.当前层数,
        getCertificate: () => runtime.rules.security.生成死亡凭证,
        getLog: () => runtime.rules.notifications.添加日志,
        getCopy: () => runtime.rules.clipboard.CopyTextToClipboard,
        getParticles: () => runtime.rules.lifecycle.生成死亡粒子,
        getCloseSettings: () => runtime.rules.settings.关闭设置菜单,
      },
    });
  return localAdapters.get(runtime);
}

export function runLocalPlayerDeath(runtime, reason = '未知原因') {
  if (hasNativePlayerAuthority(runtime)) {
    // Ordinary damage/death arrives in the private committed lifecycle; only the deliberate
    // hotkey is an intent. Never kill or acquire a movement lock on a client-owned copy.
    if (reason !== '自杀' || isNativePlayerInputBlocked(runtime)) return false;
    if (runtime.state.game.自定义游戏设置?.极限模式 === true) {
      runtime.rules.notifications.显示通知.call(void 0, '不支持在极限模式自杀', '错误');
      return false;
    }
    runtime.rules.automove?.停止自动移动?.call(void 0);
    runtime.session.send('playerAction', { type: 'selfDestruct' });
    return true;
  }
  if (runtime.state.ui.死亡界面已显示 || runtime.state.game.游戏状态 === '图鉴') return;
  beginActorDeath(getLocalActor(runtime), adapters(runtime).actor);
  if (runtime.state.game.是否是自定义关卡 && runtime.state.game.当前关卡ID) {
    runtime.rules.lifecycle.处理创意关卡死亡事件.call(void 0, reason);
    return;
  }
  runtime.rules.lifecycle.显示死亡界面.call(void 0, reason);
}

/** A loaded death is not another death event, sound, statistic or resource lock. */
export function presentCheckpointDeathPanel(runtime) {
  if (hasNativePlayerAuthority(runtime)) return false;
  const { view } = adapters(runtime);
  if (runtime.state.game.命令行模式开启) showTerminalDeathPanel(view);
  else if (runtime.state.game.是否是自定义关卡) showRestrictedDeathPanel(view);
  else showStandardDeathPanel(view, false);
}

/** Guard order differs from runLocalPlayerDeath and must not be merged with it. */
export function showLocalDeathPanel(runtime, reason = '未知原因') {
  if (hasNativePlayerAuthority(runtime)) return false;
  if (runtime.state.game.自定义游戏设置.极限模式) {
    if (reason === '自杀') {
      runtime.rules.notifications.显示通知.call(void 0, '不支持在极限模式自杀', '错误');
      return;
    }
    runtime.rules.input.显示结算界面.call(void 0, false, reason, getLocalActor(runtime));
    return;
  }
  if (runtime.state.ui.死亡界面已显示 || runtime.state.game.游戏状态 === '图鉴') return;
  if (runtime.state.game.游戏状态 === '地图编辑器') {
    runtime.rules.notifications.显示通知.call(void 0, '不支持在地图编辑器自杀', '错误');
    return;
  }
  if (
    runtime.state.game.游戏状态 === '地图编辑器' ||
    runtime.state.game.游戏状态 === '死亡界面' ||
    runtime.state.game.游戏状态 === '胜利' ||
    runtime.state.game.游戏状态 === '图鉴选择' ||
    runtime.state.game.游戏状态 === '图鉴'
  )
    return;
  const { actor, view } = adapters(runtime);
  announceActorDeath(getLocalActor(runtime), actor);
  if (runtime.state.game.命令行模式开启) {
    if (runtime.state.ui.死亡界面已显示) return;
    showTerminalDeathPanel(view);
    return;
  }
  if (
    runtime.state.game.游戏状态 === '编辑器游玩' ||
    runtime.state.game.是否是自定义关卡 ||
    runtime.state.network.联机模式
  ) {
    showRestrictedDeathPanel(view);
    return;
  }
  showStandardDeathPanel(view);
}
