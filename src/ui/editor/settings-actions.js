import { editorTemplateActions } from '../../features/editor/settings-schema.js';
import {
  routeEditorSettingsFile,
  toggleEditorSpawnSelection,
  configureEditorTemplate,
} from '../../features/editor/settings-actions.js';

function chooseEditorSettingsFile(ports) {
  const input = ports.document.getElementById('存档文件输入');
  input.value = '';
  input.onchange = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new ports.FileReader();
      reader.onload = (readEvent) => {
        const serialized = readEvent.target.result;
        routeEditorSettingsFile(serialized, ports);
      };
      reader.readAsText(file);
    }
  };
  input.click();
  Reflect.apply(ports.effects.getCloseSettings(ports.actor), undefined, []);
}

function startEditorTemplate(ports, method, roomCount) {
  configureEditorTemplate(ports, method, roomCount);
  const interact = ports.document.getElementById('互动按钮');
  if (interact) interact.style.background = '';
  Reflect.apply(ports.effects.getCloseSettings(ports.actor), undefined, []);
}

export function installGlobalSettingsActions(ports) {
  ports.document.getElementById('编辑器保存按钮').onclick = ports.effects.getDownloadMap(ports.actor);
  ports.document.getElementById('编辑器加载按钮').onclick = () => chooseEditorSettingsFile(ports);
  ports.document.getElementById('编辑器设置起点按钮').onclick = () => toggleEditorSpawnSelection(ports);
  for (const [id, method, roomCount] of editorTemplateActions)
    ports.document.getElementById(id).onclick = () => startEditorTemplate(ports, method, roomCount);
  ports.document.getElementById('关闭全局设置按钮').onclick = ports.effects.getCloseSettings(ports.actor);
  ports.document.getElementById('保存全局设置按钮').onclick = ports.effects.getSaveSettings(ports.actor);
}
