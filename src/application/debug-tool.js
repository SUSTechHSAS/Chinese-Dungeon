import { bindLocalFloorTransition } from './floor-transition.js';
import { openDebugTool } from '../ui/debug/tool-panel.js';
import { executeDebugCommand } from '../features/debug/commands.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkDeveloper } from './network-developer.js';
import { isTitleDeveloperUnlocked } from './title-developer.js';
import { holdNetworkPlayerInputPause } from './network-player-lifecycle.js';
import { debugModes, debugModeLabel, debugModeEnabled } from '../features/debug/tool-ui-rules.js';

const localPorts = new WeakMap();
const networkViews = new WeakMap();

/** Debug sessions are local adapters, not entity ownership or remote command authorization. */
export function getLocalDebugToolPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get document() {
        return runtime.platform.document;
      },
      get console() {
        return runtime.platform.console;
      },
      get constructors() {
        return runtime.registry.constructors;
      },
      get types() {
        return runtime.types;
      },
      get data() {
        return runtime.data;
      },
      get debug() {
        return runtime.state.editor;
      },
      get visibility() {
        return runtime.state.ui.界面可见性;
      },
      get settings() {
        return runtime.state.game.自定义全局设置;
      },
      effects: {
        getToggleInventory: () => runtime.rules.inventory.切换背包显示,
        getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
        getNotify: () => runtime.rules.notifications.显示通知,
        getCollectItem: () => runtime.rules.inventory.尝试收集物品,
        getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
        getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
        getSwitchFloor: (actor) => bindLocalFloorTransition(runtime, actor),
      },
    });
  return localPorts.get(runtime);
}

export function openLocalDebugTool(runtime, tool) {
  if (runtime.state.network?.联机模式) {
    if (
      !runtime.session?.ready ||
      !isTitleDeveloperUnlocked(runtime) ||
      runtime.state.game.开发者模式 !== true
    )
      return false;
    networkViews.get(runtime)?.();
    const local = getLocalDebugToolPorts(runtime);
    const hold = holdNetworkPlayerInputPause(runtime);
    let close;
    const offs = [];
    const ports = Object.create(local, {
      omitBlankNumeric: { value: true },
      preservePreview: {
        value: (render) => {
          const state = runtime.state.game.随机数状态;
          try {
            return render();
          } finally {
            runtime.state.game.随机数状态 = state;
          }
        },
      },
      holdMovement: { value: () => true },
      releaseMovement: {
        value: () => {
          hold.release();
          for (const off of offs) off?.();
          if (networkViews.get(runtime) === close) networkViews.delete(runtime);
          runtime.platform.document.activeElement?.blur?.();
          runtime.view?.dungeonCanvas?.focus?.();
        },
      },
      requestMode: {
        value: (mode) =>
          requestNetworkDeveloper(runtime, {
            command: 'mode',
            flag: mode.key,
            enabled: !runtime.state.editor[mode.key],
          }),
      },
      onOpened: {
        value: (closeView, view) => {
          close = closeView;
          networkViews.set(runtime, close);
          offs.push(
            runtime.events.on('protocol:reset', close),
            runtime.events.on('session:disconnected', close),
          );
          offs.push(
            runtime.events.on('protocol:state', () => {
              if (runtime.state.game.游戏状态 !== '游戏中') {
                close();
                return;
              }
              debugModes.forEach((mode, i) => {
                view.modes[i].textContent = debugModeLabel(ports, mode);
                view.modes[i].style.borderColor = debugModeEnabled(ports, mode) ? mode.color : '';
              });
            }),
          );
        },
      },
    });
    const random = runtime.state.game.随机数状态;
    try {
      return openDebugTool(
        tool ?? { 解析并执行命令: (text) => executeLocalDebugCommand(runtime, text) },
        ports,
      );
    } catch (error) {
      close?.();
      hold.release();
      runtime.platform.document.getElementById('调试输入遮罩')?.remove();
      throw error;
    } finally {
      runtime.state.game.随机数状态 = random;
    }
  }
  return openDebugTool(tool, getLocalDebugToolPorts(runtime));
}

export function executeLocalDebugCommand(runtime, text) {
  if (runtime.state.network?.联机模式) return requestNetworkDeveloper(runtime, { command: 'execute', text });
  return executeDebugCommand(text, getLocalDebugToolPorts(runtime));
}
