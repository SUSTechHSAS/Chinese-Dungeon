import {
  resetEditorSetup,
  initializeEditorGrid,
  initializeEditorServices,
  finishEditorSetup,
} from '../../features/editor/editor-setup.js';
import { switchEditorCanvasBindings } from './canvas-bindings.js';

export function enterEditor(ports) {
  ports.document.getElementById('全局设置窗口').style.display = 'none';
  ports.gameMode = '地图编辑器';
  ports.document.body.classList.add('地图编辑器模式');
  ports.document.body.classList.remove('游戏进行中', '编辑器游玩模式');
  Reflect.apply(ports.effects.getHideMenu(ports.actor), undefined, []);
  resetEditorSetup(ports);
  ports.document.body.classList.add('地图编辑器模式');
  initializeEditorGrid(ports);
  initializeEditorServices(ports);
  const canvasElement = ports.document.getElementById('dungeonCanvas');
  switchEditorCanvasBindings(ports, true);
  finishEditorSetup(ports);
}
