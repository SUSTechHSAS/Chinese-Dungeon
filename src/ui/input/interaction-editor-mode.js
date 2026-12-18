export function captureInteractionButton(document) {
  return document.getElementById('互动按钮');
}

export function clearInteractionButton(button) {
  button.style.background = '';
}

export function hideTeleportToolPanels(document) {
  document.getElementById('笔刷工具容器').style.display = 'none';
  document.getElementById('扳手工具菜单').style.display = 'none';
}

export function highlightInteractionButton(button) {
  button.style.background = '#2196F3';
}

export function clearInventoryHighlights(document) {
  document.querySelectorAll('#背包物品栏 .物品条目').forEach((element) => element.classList.remove('active'));
}
