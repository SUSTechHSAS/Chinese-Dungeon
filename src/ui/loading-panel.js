export function getLoadingOverlayElement(document) {
  return document.getElementById('等待界面遮罩');
}

export function getLoadingInfoElement(document) {
  return document.getElementById('等待信息');
}

export function showLoading(ports, message) {
  const overlay = ports.getOverlay();
  const info = ports.getInfo();
  if (!overlay || !info) return;

  info.textContent = message || '请稍候...';
  overlay.style.display = 'flex';
  ports.requestFrame(() => {
    overlay.classList.add('显示');
  });
}

export function hideLoading(ports) {
  const overlay = ports.getOverlay();
  if (!overlay) return;

  overlay.classList.remove('显示');
  ports.schedule(() => {
    overlay.style.display = 'none';
  }, 400);
}
