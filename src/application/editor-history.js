import { getLocalEditorContext } from './editor-context.js';

const localPorts = new WeakMap();

function selectBindingWriter(runtime, domain, key) {
  const target = runtime.state[domain];
  return (value) => {
    target[key] = value;
  };
}

/** History is a per-editor capability. Its actor is explicit; the adapter alone binds the local UI. */
export function getLocalEditorHistoryPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const fields = {
      camera: { get: () => runtime.state.render },
      logger: { get: () => runtime.platform.console },
      undoLimit: { get: () => runtime.data.MAX_UNDO_STEPS },
      undoStack: { get: () => runtime.state.editor.undoStack },
      redoStack: {
        get: () => runtime.state.editor.redoStack,
        set: (value) => {
          runtime.state.editor.redoStack = value;
        },
      },
      effects: {
        value: {
          getClone: () => runtime.rules.editorHistory.深度克隆,
          getCreateSnapshot: () => runtime.rules.editorHistory.创建编辑器快照,
          getRestoreSnapshot: () => runtime.rules.editorHistory.恢复编辑器快照,
          getRefreshButtons: () => runtime.rules.editorHistory.updateUndoRedoButtons,
          getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
          getRefreshQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
          getRender: () => runtime.rules.renderer.绘制,
          getNotify: () => runtime.rules.notifications.显示通知,
          getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
          getUpdateCamera: () => runtime.rules.camera.更新视口,
          // Select the assignment target before evaluating a snapshot getter on the RHS.
          getSetSpawnPosition: () => selectBindingWriter(runtime, 'player', '玩家初始位置'),
        },
      },
    };
    for (const [name, domain, key, writer] of [
      ['settings', 'game', '自定义全局设置', 'getSetSettings'],
      ['wrenchRules', 'editor', '扳手规则集', 'getSetWrenchRules'],
      ['toolbarMode', 'editor', '编辑器工具栏模式', 'getSetToolbarMode'],
      ['recent', 'editor', '编辑器最近使用列表', 'getSetRecent'],
    ]) {
      fields[name] = { get: () => runtime.state[domain][key] };
      fields.effects.value[writer] = () => selectBindingWriter(runtime, domain, key);
    }
    localPorts.set(runtime, Object.create(getLocalEditorContext(runtime), fields));
  }
  return localPorts.get(runtime);
}
