export function createMagnetCollectionContainer(getDocument) {
  const document = getDocument();
  return document.createElement('div');
}

export function getMagnetEffectsContainer(document) {
  return document.getElementById('effectsContainer');
}

export function getMagnetBackpackButton(document) {
  return document.getElementById('背包按钮');
}

export function appendMagnetCollectionVisual(parent, item, ports) {
  const document = ports.getDocument();
  const icon = document.createElement('div');
  icon.className = '物品图标';
  icon.innerHTML = ports.getIconHTML(item);
  const color = item.颜色表[item.颜色索引] || '#FFFFFF';
  const cellSize = ports.getCellSize();
  const cameraX = ports.getCameraX();
  const cameraY = ports.getCameraY();
  const canvas = ports.getCanvas();
  const start = canvas.getBoundingClientRect();
  icon.style.color = color;
  icon.style.textShadow = `0 0 8px ${color}`;
  icon.style.fontSize = `${cellSize * 0.8}px`;
  icon.style.position = 'fixed';
  icon.style.display = 'flex';
  icon.style.alignItems = 'center';
  icon.style.justifyContent = 'center';
  icon.style.width = `${cellSize}px`;
  icon.style.height = `${cellSize}px`;
  icon.style.left = `${(item.x - cameraX) * cellSize + start.left}px`;
  icon.style.top = `${(item.y - cameraY) * cellSize + start.top}px`;
  parent.appendChild(icon);
  ports.getEffectsContainer().appendChild(parent);
  return parent;
}
