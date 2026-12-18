import { hideEditorReturnButton, showVictoryPanel } from '../ui/victory-panel.js';
import { getLocalActor } from './actor-directory.js';

const viewsByRuntime = new WeakMap();

function createView(runtime, actor) {
  return {
    getGameState: () => runtime.state.game.游戏状态,
    setGameState: (value) => {
      runtime.state.game.游戏状态 = value;
    },
    onVictory: (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Victory display received a foreign actor');
      if (runtime.state.game.是否是自定义关卡 && runtime.state.game.当前关卡ID) {
        runtime.platform.globals.supabase
          .rpc('increment_clearances', { level_id_to_increment: runtime.state.game.当前关卡ID })
          .then(({ error }) => {
            if (error) runtime.platform.console.error('增加通关次数失败:', error);
          });
      }
    },
    isTemporaryTest: () => runtime.state.game.临时测试,
    hideEditorReturnButton: () => hideEditorReturnButton(runtime.platform.document),
    returnToEditor: () => runtime.rules.editor.返回编辑器模式.call(void 0),
    publishLevel: () => runtime.rules.customLevels.发布关卡.call(void 0),
    resetGame: () => runtime.rules.lifecycle.重置所有游戏状态.call(void 0),
    showMainMenu: () => runtime.rules.menu.显示主菜单.call(void 0),
    getDocument: () => runtime.platform.document,
    on: (...args) => runtime.dom.on(...args),
  };
}

function getView(runtime, actor) {
  if (!viewsByRuntime.has(runtime)) viewsByRuntime.set(runtime, new WeakMap());
  const views = viewsByRuntime.get(runtime);
  if (!views.has(actor)) views.set(actor, createView(runtime, actor));
  return views.get(actor);
}

export function showLocalVictory(runtime, actor) {
  if (actor == null) throw new TypeError('Victory display requires an explicit actor');
  showVictoryPanel(getView(runtime, actor), actor);
}

export function showVictoryForRuntime(runtime) {
  return showLocalVictory(runtime, getLocalActor(runtime));
}
