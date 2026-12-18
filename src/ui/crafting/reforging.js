/** DOM-only boundary for the legacy reforge workflow. */

export function getSelectedRepairableItem(getDocument) {
  return getDocument().querySelector('#repairableItemsContainer .selected');
}

export function getSelectedFusionItems(getDocument) {
  const document = getDocument();
  return {
    source: document.querySelector('#sourceItems .selected'),
    material: document.querySelector('#materialItems .selected'),
  };
}

// A close animation is pending; repeated close clicks must not release the movement hold twice.
const closingReforgeOverlays = new WeakSet();

export function closeReforgeOverlay(overlay, ports, onClosed) {
  if (!overlay || closingReforgeOverlays.has(overlay)) return false;

  const dialog = overlay.querySelector('.重铸弹窗');
  if (!dialog) return false;
  closingReforgeOverlays.add(overlay);

  dialog.style.transform = 'translate(-50%, -50%) scale(0.9)';
  dialog.style.opacity = 0;

  dialog.querySelectorAll('.重铸物品').forEach((element) => {
    element.__物品实例 = null;
  });

  ports.setTimeout(() => {
    overlay.remove();
    onClosed();
  }, 300);
  return true;
}
