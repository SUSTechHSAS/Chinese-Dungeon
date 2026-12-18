import {
  backupEditorSession,
  clearEditorInventory,
  resetPlaytestActor,
  positionPlaytestActor,
  activatePlaytestWorld,
  refreshPlaytestWorld,
  restoreEditorSession,
  finishEditorReturn,
} from '../../features/editor/playtest-session.js';
import { switchEditorCanvasBindings } from './canvas-bindings.js';

function showPlaytestView(ports, fromSpawn) {
  ports.gameMode = '编辑器游玩';
  ports.document.body.classList.remove('地图编辑器模式');
  ports.document.body.classList.add('编辑器游玩模式');
  ports.document.body.classList.add('游戏进行中');
  ports.document.getElementById('编辑器工具栏').style.display = 'none';
  ports.document.getElementById('笔刷工具容器').style.display = 'none';
  if (fromSpawn) ports.document.getElementById('扳手工具菜单').style.display = 'none';
  ports.document.getElementById('返回编辑器按钮').style.display = 'block';
}

function resetPlaytestInventoryView(ports) {
  ports.document.getElementById('背包物品栏').innerHTML = '';
  clearEditorInventory(ports);
  const inventory = ports.document.querySelector('.背包弹窗');
  const title = inventory.querySelector(':scope > .弹窗头部 > h3');
  if (title)
    title.innerHTML = `背包 (容量：<span id="当前容量">0</span>/<span id="最大容量">${ports.actor.inventoryCapacity}</span>)`;
  const interact = ports.document.getElementById('互动按钮');
  if (interact) interact.style.background = '';
}

/** Shared UI/domain phases retain the distinct current-position and spawn-based play policies. */
export function beginEditorPlaytest(ports, fromSpawn) {
  const search = ports.document.getElementById('背包搜索栏');
  if (search) search.style.display = 'none';
  if (!fromSpawn) ports.temporary = true;
  if (!backupEditorSession(ports)) return;
  showPlaytestView(ports, fromSpawn);
  switchEditorCanvasBindings(ports, false);
  resetPlaytestInventoryView(ports);
  resetPlaytestActor(ports, fromSpawn);
  positionPlaytestActor(ports, fromSpawn);
  if (fromSpawn) activatePlaytestWorld(ports);
  refreshPlaytestWorld(ports, fromSpawn);
}

export function returnToEditor(ports) {
  const search = ports.document.getElementById('背包搜索栏');
  if (search) search.style.display = 'block';
  restoreEditorSession(ports);
  ports.document.body.classList.add('地图编辑器模式');
  ports.document.body.classList.remove('游戏进行中');
  ports.document.body.classList.remove('编辑器游玩模式');
  ports.document.getElementById('编辑器工具栏').style.display = 'flex';
  ports.document.getElementById('返回编辑器按钮').style.display = 'none';
  Reflect.apply(ports.effects.getToolbarMode(ports.actor), undefined, []);
  switchEditorCanvasBindings(ports, true);
  finishEditorReturn(ports);
}
