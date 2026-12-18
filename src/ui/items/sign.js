/**
 * Sign popup presentation. The rule layer owns actor state and hidden-sign
 * mutation; this module only owns the existing overlay's DOM lifecycle.
 */

export function createSignElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function showSignPopup(content, onClose, ports) {
  const overlay = ports.getElementById('告示牌遮罩');
  const contentElement = ports.getElementById('告示牌内容');
  const closeButton = ports.getElementById('关闭告示牌按钮');

  contentElement.innerHTML = content.replace(/\n/g, '<br>');
  closeButton.onclick = onClose;
  overlay.onclick = (event) => {
    if (event.target === overlay) onClose();
  };

  overlay.style.display = 'flex';
  ports.requestAnimationFrame(() => {
    overlay.classList.add('show');
  });
  return overlay;
}

export function closeSignPopup(overlay, onAfterHide, ports) {
  overlay.classList.remove('show');
  ports.setTimeout(() => {
    overlay.style.display = 'none';
    onAfterHide();
  }, 300);
}
