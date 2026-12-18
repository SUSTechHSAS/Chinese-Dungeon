export const editorFloorNumber = -1;

const conversions = [
  ['寻宝戒指', (cell) => cell.关联物品.自定义数据.set('生效层数', editorFloorNumber)],
  [
    '隐形虫洞陷阱',
    (cell) => {
      cell.关联物品 = null;
      cell.类型 = null;
    },
  ],
  ['召唤怪物陷阱', (cell, ports) => cell.关联物品.自定义数据.set('怪物层级', ports.world.当前层数)],
  ['钥匙', (cell) => cell.关联物品.自定义数据.set('地牢层数', editorFloorNumber)],
  [
    '神秘商人',
    (cell, ports) => {
      cell.关联物品.自定义数据.set('商品层数', ports.world.当前层数);
      cell.关联物品.生成库存(Math.max(cell.关联物品.自定义数据.get('商品层数'), 0));
    },
  ],
  [
    '探险家',
    (cell, ports) => {
      cell.关联物品.自定义数据.set('需求层数', ports.world.当前层数);
      cell.关联物品.生成收购需求(cell.关联物品.自定义数据.get('需求层数'));
    },
  ],
];

export function markEditorStartRoomExplored(ports) {
  const room = ports.world.房间列表.find((candidate) => candidate.id === 0);
  if (room) room.已探索 = true;
}

/** Read each constructor only when reached; conversion may replace the next cell/world/type binding. */
export function convertEditorFloorCell(cell, x, y, ports) {
  if (
    cell.关联物品 &&
    (cell.类型 === ports.data.单元格类型.楼梯下楼 || cell.类型 === ports.data.单元格类型.楼梯上楼)
  ) {
    let flagPosition;
    if (cell.类型 === ports.data.单元格类型.楼梯下楼) flagPosition = { x, y };
    cell.关联物品 = null;
    cell.类型 = null;
    return flagPosition;
  }
  for (const [type, convert] of conversions) {
    if (cell.关联物品 instanceof ports.types[type]) {
      // The action receives the cell, not a cached item: item getters remain live within the branch.
      convert(cell, ports);
      return;
    }
  }
}

/** Generated templates and imported non-editor floors use exactly the same row-major conversion. */
export function convertFloorToEditor(ports) {
  let flagPosition = null;
  for (let y = 0; y < ports.world.地牢大小; y++) {
    for (let x = 0; x < ports.world.地牢大小; x++) {
      const cell = ports.world.地牢[y][x];
      const position = convertEditorFloorCell(cell, x, y, ports);
      if (position) flagPosition = position;
    }
  }
  if (flagPosition)
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
      new ports.types.旗帜(),
      flagPosition.x,
      flagPosition.y,
    ]);
}
