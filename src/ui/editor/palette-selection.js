import { rememberEditorPaletteEntry } from '../../features/editor/palette-selection.js';

/** The controller interleaves state writes with control lookup exactly when each transition needs it. */
export function selectEditorPaletteEntry(ports, instance) {
  if (ports.editor.模式 === '传送') {
    ports.editor.模式 = '编辑';
    const interaction = ports.document.getElementById('互动按钮');
    if (interaction) interaction.style.background = '';
  }
  const wrench = ports.document.getElementById('扳手工具菜单');
  if (instance.名称 === '扳手') wrench.style.display = 'flex';
  else wrench.style.display = 'none';
  if (instance.名称 === '手形/编辑') {
    ports.editor.当前选中 = null;
    ports.editor.模式 = '编辑';
    ports.document.getElementById('笔刷工具容器').style.display = 'none';
    ports.document.getElementById('扳手工具菜单').style.display = 'none';
  } else {
    ports.editor.当前选中 = instance;
    ports.editor.模式 = '绘制';
    if (instance.类型 === '背景') ports.document.getElementById('笔刷工具容器').style.display = 'flex';
    else {
      if (instance.名称 === '复制工具') ports.clipboard = null;
      ports.document.getElementById('笔刷工具容器').style.display = 'none';
    }
  }
  rememberEditorPaletteEntry(ports, instance);
  Reflect.apply(ports.effects.getUpdateQuickAccess(ports.actor), undefined, []);
}
