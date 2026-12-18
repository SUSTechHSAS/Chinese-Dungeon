import { getLocalEditorContext } from './editor-context.js';
import { fillEditorPalette } from '../ui/editor/palette.js';
import { renderEditorQuickAccess } from '../ui/editor/quick-access.js';
import { selectEditorPaletteEntry } from '../ui/editor/palette-selection.js';

const localPorts = new WeakMap();

export function getLocalEditorPalettePorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        recent: { get: () => runtime.state.editor.编辑器最近使用列表 },
        clipboard: {
          get: () => runtime.state.editor.编辑器剪贴板,
          set: (value) => {
            runtime.state.editor.编辑器剪贴板 = value;
          },
        },
        effects: {
          value: {
            getDefinitions: () => runtime.rules.catalog.获取所有可用的定义,
            getIconHTML: () => runtime.rules.icons.getIconHTML,
            getSelectEntry: () => runtime.rules.editor.设置编辑器选中项,
            getUpdateQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
            getNotify: () => runtime.rules.notifications.显示通知,
            getRender: () => runtime.rules.renderer.绘制,
            getSchedule: () => runtime.platform.setTimeout,
            getRequestFrame: () => runtime.platform.requestAnimationFrame,
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function fillLocalEditorPalette(runtime) {
  return fillEditorPalette(getLocalEditorPalettePorts(runtime));
}

export function renderLocalEditorQuickAccess(runtime) {
  return renderEditorQuickAccess(getLocalEditorPalettePorts(runtime));
}

export function selectLocalEditorPaletteEntry(runtime, instance) {
  return selectEditorPaletteEntry(getLocalEditorPalettePorts(runtime), instance);
}
