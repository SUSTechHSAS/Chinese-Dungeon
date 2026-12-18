import {
  selectPropertyTarget,
  deletePropertyObject,
  deletePropertyRoom,
} from '../../features/editor/property-target.js';
import { renderPropertySections } from './property-sections.js';

function findPropertyView(ports) {
  return {
    overlay: ports.document.getElementById('编辑器属性面板遮罩'),
    panel: ports.document.getElementById('编辑器属性面板'),
    title: ports.document.getElementById('属性面板标题'),
    content: ports.document.getElementById('属性面板内容'),
    save: ports.document.getElementById('保存属性按钮'),
    remove: ports.document.getElementById('删除对象按钮'),
    close: ports.document.getElementById('关闭属性面板按钮'),
  };
}

/** A captured editing session keeps its selected object; dependencies remain live through ports. */
export function openPropertyEditor(source, x, y, ports, legacyReceiver) {
  const view = findPropertyView(ports);
  const session = { ...selectPropertyTarget(source, x, y, ports), view, ports, legacyReceiver };
  view.title.textContent = `编辑 (${x}, ${y}) ${session.target.名称 || session.target.类型 || '单元格'}`;
  ports.editor.选中实例 = session.target;
  view.overlay.style.display = 'block';
  view.remove.onclick = () => deletePropertyObject(session);
  if (session.isRoom) view.remove.onclick = () => deletePropertyRoom(session);
  view.close.onclick = ports.effects.getClose(ports.actor);
  Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
    () => renderPropertySections(session),
    10,
  ]);
}
