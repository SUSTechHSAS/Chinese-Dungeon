/** Resolve an arrow marker's icon from explicit item/map capabilities. */
export function getArrowIcon(item, ports) {
  const direction = item.自定义数据.get('方向') || 'N';
  return ports.icons.getArrow(direction) || '↑';
}
