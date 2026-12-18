function placeRoomItem(ports, getRoom, type, makeConfiguration, roomName) {
  return Reflect.apply(ports.placement.placeItemInRoom, undefined, [
    Reflect.construct(ports.constructors[type], [makeConfiguration()]),
    getRoom(roomName),
  ]);
}

function placeRoomMonster(ports, getRoom, type, makeConfiguration, roomName) {
  return Reflect.apply(ports.placement.placeMonsterInRoom, undefined, [
    Reflect.construct(ports.constructors[type], [makeConfiguration()]),
    getRoom(roomName),
  ]);
}

function placeCellItem(ports, type, makeConfiguration, x, y) {
  return Reflect.apply(ports.placement.placeItemInCell, undefined, [
    Reflect.construct(ports.constructors[type], [makeConfiguration()]),
    x,
    y,
  ]);
}

export function placeSunkenMazeKeys(ports, getRoom) {
  placeRoomItem(
    ports,
    getRoom,
    'key',
    () => ({ 对应门ID: getRoom('东翼大门').id, 颜色索引: 1, 地牢层数: ports.world.当前层数 }),
    '北翼_宝库',
  );
  placeRoomItem(
    ports,
    getRoom,
    'key',
    () => ({ 对应门ID: getRoom('南翼大门').id, 颜色索引: 2, 地牢层数: ports.world.当前层数 }),
    '东翼_宝库',
  );
  placeRoomItem(
    ports,
    getRoom,
    'key',
    () => ({ 对应门ID: getRoom('西翼大门').id, 颜色索引: 3, 地牢层数: ports.world.当前层数 }),
    '南翼_宝库',
  );
  placeRoomItem(
    ports,
    getRoom,
    'key',
    () => ({ 对应门ID: getRoom('最终秘室').id, 颜色索引: 4, 地牢层数: ports.world.当前层数 }),
    '西翼_宝库',
  );
}

export function populateSunkenMaze(ports, getRoom) {
  placeRoomItem(ports, getRoom, 'explorer', () => ({}), '中央大厅');
  placeRoomItem(ports, getRoom, 'itemAltar', () => ({}), '中央大厅');

  placeRoomMonster(ports, getRoom, 'frozenMonster', () => ({ 强化: true }), '北翼_冰封大殿');
  placeRoomMonster(ports, getRoom, 'armoredMonster', () => ({}), '北翼_冰封大殿');
  placeRoomMonster(ports, getRoom, 'armoredMonster', () => ({ 强化: true }), '北翼_守卫室');
  placeRoomItem(ports, getRoom, 'frostStaff', () => ({ 强化: true }), '北翼_宝库');
  placeRoomMonster(ports, getRoom, 'frozenMonster', () => ({}), '北翼_宝库');

  placeRoomMonster(ports, getRoom, 'bombMonster', () => ({ 强化: true }), '东翼_爆裂熔炉');
  placeRoomItem(ports, getRoom, 'flamethrower', () => ({ 强化: true }), '东翼_爆裂熔炉');
  placeRoomMonster(ports, getRoom, 'armoredMonster', () => ({ 强化: true }), '东翼_守卫室');
  placeRoomItem(ports, getRoom, 'bomb', () => ({ 数量: 5, 强化: true }), '东翼_宝库');
  placeRoomMonster(ports, getRoom, 'bombMonster', () => ({}), '东翼_宝库');

  placeRoomMonster(ports, getRoom, 'cactusMonster', () => ({ 强化: true }), '南翼_毒沼之心');
  placeRoomMonster(ports, getRoom, 'corrosionMonster', () => ({}), '南翼_毒沼之心');
  placeRoomMonster(ports, getRoom, 'armoredMonster', () => ({ 强化: true }), '南翼_守卫室');
  placeRoomItem(ports, getRoom, 'poisonDagger', () => ({ 强化: true }), '南翼_宝库');
  placeRoomMonster(ports, getRoom, 'corrosionMonster', () => ({}), '南翼_宝库');

  placeRoomMonster(ports, getRoom, 'teleportMonster', () => ({ 强化: true }), '西翼_诡诈大厅');
  placeRoomMonster(ports, getRoom, 'agileMonster', () => ({}), '西翼_诡诈大厅');
  placeRoomMonster(ports, getRoom, 'armoredMonster', () => ({ 强化: true }), '西翼_守卫室');
  placeRoomItem(ports, getRoom, 'invisibilityPotion', () => ({ 数量: 2 }), '西翼_宝库');
  placeRoomMonster(ports, getRoom, 'disguiseMonster', () => ({}), '西翼_宝库');

  placeCellItem(ports, 'item', () => ({ 名称: '绿色锁孔', 图标: '🟢', 能否拾起: false }), 27, 27);
  placeCellItem(ports, 'item', () => ({ 名称: '蓝色锁孔', 图标: '🔵', 能否拾起: false }), 31, 27);
  placeCellItem(ports, 'item', () => ({ 名称: '黄色锁孔', 图标: '🟡', 能否拾起: false }), 27, 31);
  placeCellItem(ports, 'item', () => ({ 名称: '品红锁孔', 图标: '🟣', 能否拾起: false }), 31, 31);

  placeRoomMonster(ports, getRoom, 'archmage', () => ({ 强化: true }), '最终秘室');
  placeRoomItem(ports, getRoom, 'trueWordScroll', () => ({ 强化: true, 已解锁: true }), '最终秘室');
}
