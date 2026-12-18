import { getLocalEditorContext } from './editor-context.js';
import { bindLocalCellReset } from './cell-reset.js';
import { copyEditorRegion, pasteEditorRegion } from '../features/editor/edit-clipboard.js';
import { createEditorRoom } from '../features/editor/edit-rooms.js';

const localContexts = new WeakMap();

function regionEffects(runtime) {
  return {
    getCloneCell: () => runtime.rules.cloning.克隆单元格,
    getDeepClone: () => runtime.rules.cloning.deepClone,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getResetCell: (actor) => bindLocalCellReset(runtime, actor),
    getSaveHistoryAsync: () => runtime.rules.editorInput.异步保存编辑器状态,
    getNotify: () => runtime.rules.notifications.显示通知,
    getRender: () => runtime.rules.renderer.绘制,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getOpenProperties: () => runtime.rules.editorProperties.打开属性编辑器,
  };
}

/** The clipboard belongs to the local editor, never to an entity inferred from a copied cell. */
export function getLocalEditorRegionContext(runtime) {
  if (!localContexts.has(runtime))
    localContexts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        clipboard: {
          get: () => runtime.state.editor.编辑器剪贴板,
          set: (value) => {
            runtime.state.editor.编辑器剪贴板 = value;
          },
        },
        effects: { value: regionEffects(runtime) },
      }),
    );
  return localContexts.get(runtime);
}

export function copyLocalEditorRegion(runtime, x1, y1, x2, y2) {
  return copyEditorRegion(x1, y1, x2, y2, getLocalEditorRegionContext(runtime));
}

export function pasteLocalEditorRegion(runtime, x, y) {
  return pasteEditorRegion(x, y, getLocalEditorRegionContext(runtime));
}

export function createLocalEditorRoom(runtime, x1, y1, x2, y2) {
  return createEditorRoom(x1, y1, x2, y2, getLocalEditorRegionContext(runtime));
}
