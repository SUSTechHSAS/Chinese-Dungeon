function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function')
    throw new TypeError(`Missing dungeon rendering capability: ${name}`);
  return ports[name];
}

export function getExplosionColor(distance) {
  const gradients = [
    'radial-gradient(circle, #ff0000 0%, #ff4500 70%, transparent 100%)',
    'radial-gradient(circle, #ff4500 0%, #ff8c00 70%, transparent 100%)',
    'radial-gradient(circle, #ff8c00 0%, #ffd700 70%, transparent 100%)',
  ];
  return gradients[Math.min(distance, 2)];
}

export function getCellTypeName(type, ports) {
  if (type === null || type === undefined) return '';
  const getCellType = requireCapability(ports, 'getCellType');
  const typeMap = {
    [getCellType('墙壁')]: '墙',
    [getCellType('房间')]: '房',
    [getCellType('走廊')]: '廊',
    [getCellType('门')]: '门',
    [getCellType('上锁的门')]: '锁',
    [getCellType('物品')]: '物',
    [getCellType('楼梯下楼')]: '下',
    [getCellType('楼梯上楼')]: '上',
    [getCellType('怪物')]: '怪',
  };
  return typeMap[type] || `?${type}`;
}
