/** Runtime-free presentation for the treasure ring equipment row. */
export function getTreasureRingIndicatorElement(document) {
  return document.querySelector('.折跃门指示器');
}

export function appendTreasureRingFloorLabel(element, document, floor) {
  const label = document.createElement('div');
  label.className = '耐久标签';
  label.textContent = `当前层:${floor}`;
  element.appendChild(label);
  return element;
}
