export function formatCheckpointTooltip(item, getBaseTooltip) {
  const targetX = item.自定义数据.get('目标X');
  const targetY = item.自定义数据.get('目标Y');
  let tooltip = getBaseTooltip();
  if (targetX !== null && targetY !== null) {
    tooltip += `\n重生坐标: (${targetX}, ${targetY})`;
  } else {
    tooltip += `\n重生坐标: (当前位置)`;
  }
  return tooltip;
}
