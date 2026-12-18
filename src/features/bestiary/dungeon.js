/**
 * features/bestiary/dungeon
 * Bestiary exhibit floor generation. World capabilities and actor resources arrive through
 * explicit ports; the layout rules below are the ones the partition selector sizes against.
 */
import {
  bestiaryCorridorStart,
  bestiaryCorridorWidth,
  bestiaryPartitionCount,
  bestiaryPartitionRange,
  bestiaryRoomSize,
  bestiaryRoomStride,
} from './partition.js';

/** Every cell is rebuilt, so a fresh wall record per cell is required; sharing one would alias them. */
function createBestiaryWallFlags() {
  return { 上: false, 下: false, 左: false, 右: false };
}

function resetBestiaryWorld(ports) {
  ports.world.地牢 = Array(ports.world.地牢大小)
    .fill()
    .map((_, y) =>
      Array(ports.world.地牢大小)
        .fill()
        .map((_, x) => new ports.types.单元格(x, y)),
    );
  ports.world.房间列表 = [];
  ports.world.上锁房间列表 = [];
  ports.world.所有怪物 = [];
  ports.world.怪物状态表 = new WeakMap();
  ports.world.门实例列表 = new Map();
  ports.world.房间地图 = Array(ports.world.地牢大小)
    .fill()
    .map(() => Array(ports.world.地牢大小).fill(-1));
  ports.world.已访问房间 = new Set();
}

/** Items and monsters share one catalog here; only the exhibit kind separates their rules. */
function collectBestiaryEntries(ports) {
  return [
    ...ports.game.所有物品定义.map((def) => ({
      ...def,
      图鉴类型: '物品',
    })),
    ...ports.world.所有怪物定义.map((def) => ({
      ...def,
      图鉴类型: '怪物',
    })),
  ];
}

function resetBestiarySpawnToCenter(ports, centerY) {
  ports.actor.spawnPosition.x = Math.floor(ports.world.地牢大小 / 2);
  ports.actor.spawnPosition.y = centerY;
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  Reflect.apply(ports.effects.getUpdateViewport(ports.actor), undefined, []);
}

function carveBestiaryCorridor(ports, centerY, partitionEntryCount) {
  const corridorStartX = bestiaryCorridorStart;
  const corridorEndX = Math.min(
    ports.world.地牢大小 - 2,
    corridorStartX + partitionEntryCount * bestiaryRoomStride + 4,
  );
  for (let x = corridorStartX; x <= corridorEndX; x++) {
    for (let dy = -Math.ceil(bestiaryCorridorWidth / 2); dy <= Math.floor(bestiaryCorridorWidth / 2); dy++) {
      const y = centerY + dy;
      if (y >= 0 && y < ports.world.地牢大小 && ports.world.地牢[y]?.[x]) {
        ports.world.地牢[y][x].背景类型 = ports.data.单元格类型.走廊;
      }
    }
  }
  return corridorEndX;
}

/** Item and monster exhibits differ in construction and kind, not in placement. */
function placeBestiaryExhibit(ports, entryDefinition, kind, x, y) {
  if (kind === '物品') {
    try {
      const instance = new entryDefinition.类({});
      instance.堆叠数量 = 1;
      if (instance instanceof ports.types.卷轴类) {
        instance.自定义数据.set('已解锁', true);
      }
      Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [instance, x, y]);
    } catch (错误) {
      ports.console.error(`图鉴：无法实例化物品 ${entryDefinition.类?.name}:`, 错误);
    }
  } else if (kind === '怪物') {
    try {
      const instance = new entryDefinition.类({
        x,
        y,
        状态: ports.data.怪物状态.休眠,
      });
      instance.状态 = ports.data.怪物状态.休眠;
      Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [instance, x, y]);
    } catch (错误) {
      ports.console.error(`图鉴：无法实例化怪物 ${entryDefinition.类?.name}:`, 错误);
    }
  }
}

function placeBestiaryRoom(ports, state, entryDefinition, kind) {
  const roomOffsetY = Math.floor(bestiaryCorridorWidth / 2) + 2;
  const roomStartY =
    state.centerY + (state.placedCount % 2 === 0 ? -(roomOffsetY + bestiaryRoomSize) : roomOffsetY);
  const roomStartX = state.currentX;

  if (
    roomStartX + bestiaryRoomSize >= ports.world.地牢大小 ||
    roomStartY < 0 ||
    roomStartY + bestiaryRoomSize >= ports.world.地牢大小
  ) {
    ports.console.warn(
      `图鉴房间 ${state.roomId} (类型: ${kind}) 在 (${roomStartX}, ${roomStartY}) 超出边界，跳过。`,
    );
    state.currentX += bestiaryRoomStride;
    return false;
  }

  const room = {
    x: roomStartX,
    y: roomStartY,
    w: bestiaryRoomSize,
    h: bestiaryRoomSize,
    id: state.roomId,
    门: [],
    类型: '图鉴展示',
  };
  ports.world.房间列表.push(room);
  Reflect.apply(ports.effects.getPlaceRoom(ports.actor), undefined, [room]);
  ports.world.房间列表.sort((a, b) => a.id - b.id);

  const doorX = roomStartX + Math.floor(bestiaryRoomSize / 2);
  let doorRoomSideY, doorCorridorSideY;
  if (state.placedCount % 2 === 0) {
    doorRoomSideY = roomStartY + bestiaryRoomSize - 1;
    doorCorridorSideY = doorRoomSideY + 1;
  } else {
    doorRoomSideY = roomStartY;
    doorCorridorSideY = doorRoomSideY - 1;
  }

  if (ports.world.地牢[doorRoomSideY]?.[doorX] && ports.world.地牢[doorCorridorSideY]?.[doorX]) {
    const door = new ports.types.门({
      关联房间ID: room.id,
      位置: { x: doorX, y: doorRoomSideY },
    });
    ports.world.地牢[doorRoomSideY][doorX].背景类型 = ports.data.单元格类型.门;
    ports.world.地牢[doorCorridorSideY][doorX].背景类型 = ports.data.单元格类型.门;
    ports.world.地牢[doorRoomSideY][doorX].标识 = door.唯一标识;
    ports.world.地牢[doorCorridorSideY][doorX].标识 = door.唯一标识;
    ports.world.门实例列表.set(door.唯一标识, door);
    room.门.push({ x: doorX, y: doorRoomSideY });
    room.门.push({ x: doorX, y: doorCorridorSideY });

    ports.world.地牢[doorRoomSideY][doorX].墙壁 = createBestiaryWallFlags();
    ports.world.地牢[doorCorridorSideY][doorX].墙壁 = createBestiaryWallFlags();

    // Both corridor-facing sides of each door cell open up; the order matches the original
    // four guards, including the repeated live cell lookup.
    for (const [y, side] of [
      [doorRoomSideY + 1, '上'],
      [doorRoomSideY - 1, '下'],
      [doorCorridorSideY + 1, '上'],
      [doorCorridorSideY - 1, '下'],
    ]) {
      if (ports.world.地牢[y]?.[doorX]) ports.world.地牢[y][doorX].墙壁[side] = false;
    }
  } else {
    ports.console.warn(
      `无法为图鉴房间 ${room.id} 在 (${doorX}, ${doorRoomSideY}) 和 (${doorX}, ${doorCorridorSideY}) 放置门。`,
    );
  }

  const exhibitX = roomStartX + Math.floor(bestiaryRoomSize / 2);
  const exhibitY = roomStartY + Math.floor(bestiaryRoomSize / 2);
  placeBestiaryExhibit(ports, entryDefinition, kind, exhibitX, exhibitY);

  state.currentX += bestiaryRoomStride;
  state.roomId++;
  state.placedCount++;
  return true;
}

function placeBestiaryExhibits(ports, entries, range, centerY) {
  const state = { currentX: bestiaryCorridorStart + 4, roomId: 0, placedCount: 0, centerY };
  for (let i = range.start; i < range.end; i++) {
    const entry = entries[i];
    placeBestiaryRoom(ports, state, entry, entry.图鉴类型);
  }
}

/** Both partition stairs share one record; only their icon, target and label differ. */
function createBestiaryStairs(ports, { icon, targetPartition, entriesPerPartition, label, symbolLabel }) {
  return {
    图标: ports.render.楼梯图标[icon],
    显示图标: ports.render.楼梯图标[icon],
    类型: '楼梯',
    使用: () => {
      ports.world.所有计时器 = [];
      Reflect.apply(ports.effects.getEnterDungeon(ports.actor), undefined, [
        targetPartition,
        entriesPerPartition,
      ]);
    },
    获取名称: () => label,
    唯一标识: Symbol(symbolLabel),
    自定义数据: new Map(),
    品质: 1,
    颜色索引: ports.data.颜色表.length,
    堆叠数量: 1,
    最大堆叠数量: 1,
    能否拾起: false,
    是否正常物品: false,
    是否隐藏: false,
    是否为隐藏物品: false,
    效果描述: null,
    已装备: false,
    装备槽位: null,
    颜色表: ports.data.颜色表,
  };
}

function placeBestiaryStairs(ports, stairs, x, y, cellType, label) {
  if (ports.world.地牢[y]?.[x] && ports.world.地牢[y][x].背景类型 === ports.data.单元格类型.走廊) {
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
      stairs,
      x,
      y,
      ports.data.单元格类型[cellType],
    ]);
  } else {
    ports.console.warn(`无法在 (${x}, ${y}) 放置${label}`);
  }
}

function placeBestiaryStartingKit(ports) {
  const weapon = new ports.types.钢制长剑({ 不可破坏: true });
  Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
    weapon,
    ports.actor.position.x + 2,
    ports.actor.position.y,
  ]);
  Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
    new ports.types.迅捷卷轴({
      数量: 1,
      已解锁: true,
      能量消耗: 0,
    }),
    ports.actor.position.x + 1,
    ports.actor.position.y,
  ]);
}

export function generateBestiaryDungeon(ports, partitionIndex = 0, entriesPerPartition = 9) {
  resetBestiaryWorld(ports);

  const entries = collectBestiaryEntries(ports);
  const totalEntries = entries.length;
  const centerY = Math.floor(ports.world.地牢大小 / 2);

  const range = bestiaryPartitionRange(partitionIndex, entriesPerPartition, totalEntries);
  const partitionEntryCount = range.end - range.start;
  if (partitionEntryCount <= 0) {
    ports.console.warn(`图鉴分区 ${partitionIndex + 1} 没有条目可显示。`);

    resetBestiarySpawnToCenter(ports, centerY);
    return;
  }

  const corridorEndX = carveBestiaryCorridor(ports, centerY, partitionEntryCount);
  placeBestiaryExhibits(ports, entries, range, centerY);

  ports.actor.spawnPosition.x = bestiaryCorridorStart + 1;
  ports.actor.spawnPosition.y = centerY;
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  const partitionCount = bestiaryPartitionCount(totalEntries, entriesPerPartition);

  if (partitionIndex > 0) {
    placeBestiaryStairs(
      ports,
      createBestiaryStairs(ports, {
        icon: '上楼',
        targetPartition: partitionIndex - 1,
        entriesPerPartition,
        label: '上一个分区',
        symbolLabel: '图鉴上楼梯',
      }),
      bestiaryCorridorStart,
      centerY,
      '楼梯上楼',
      '上楼梯',
    );
  }

  if (partitionIndex < partitionCount - 1) {
    placeBestiaryStairs(
      ports,
      createBestiaryStairs(ports, {
        icon: '下楼',
        targetPartition: partitionIndex + 1,
        entriesPerPartition,
        label: '下一个分区',
        symbolLabel: '图鉴下楼梯',
      }),
      corridorEndX,
      centerY,
      '楼梯下楼',
      '下楼梯',
    );
  }

  placeBestiaryStartingKit(ports);

  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  ports.world.房间列表.forEach((room) =>
    Reflect.apply(ports.effects.getUpdateRoomWalls(ports.actor), undefined, [room]),
  );

  Reflect.apply(ports.effects.getUpdateViewport(ports.actor), undefined, []);
}
