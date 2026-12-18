export function getFusionSlotElement(document, index) {
  return document.getElementById(`融合区格子${index + 1}`);
}

export function hideFusionTooltip(document) {
  document.getElementById('浮动提示框').style.display = 'none';
}

export function deactivateFusionItem(item) {
  if (item.显示元素) item.显示元素.classList.remove('active');
}
