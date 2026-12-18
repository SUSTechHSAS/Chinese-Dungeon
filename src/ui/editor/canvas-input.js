import { cancelBlockedEditorGesture, handleEditorGesture } from '../../features/editor/edit-input.js';
import { projectCanvasCell } from '../input/cell-projection.js';

export const editorInteractionOverlays = Object.freeze([
  '编辑器属性面板遮罩',
  '背包弹窗',
  '编辑器工具栏',
  '笔刷工具容器',
  '扳手工具菜单',
  '全局设置窗口',
]);

function isEditorOverlayTarget(ports, event) {
  return editorInteractionOverlays.some((id) => {
    const element = ports.document.getElementById(id);
    return (
      element &&
      (element.style.display !== 'none' || element.classList.contains('显示')) &&
      event.target.closest(`#${id}`)
    );
  });
}

export function handleEditorCanvasInput(ports, clientX, clientY, phase, event) {
  if (ports.gameMode !== '地图编辑器') return;
  if (event.buttons === 2 && phase !== 'end') return;
  if (isEditorOverlayTarget(ports, event)) {
    cancelBlockedEditorGesture(ports, phase);
    return;
  }
  event.preventDefault();
  const { x: gridX, y: gridY } = projectCanvasCell(ports, clientX, clientY);
  handleEditorGesture(ports, gridX, gridY, phase, {
    clientX,
    clientY,
    // Read only when an ordinary move reaches painting; event getters can be observable.
    get pressed() {
      return event.buttons === 1 || event.touches;
    },
    suppressDefault: () => event.preventDefault(),
  });
}
