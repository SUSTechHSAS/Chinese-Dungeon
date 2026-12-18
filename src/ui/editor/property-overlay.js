export function getPropertyEditorOverlayElement(document) {
  return document.getElementById('编辑器属性面板遮罩');
}

export function hidePropertyEditorOverlay(overlay) {
  overlay.style.display = 'none';
}
