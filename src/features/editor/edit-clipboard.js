import { visitEditorRectangle } from './edit-geometry.js';

/** Copying owns cloning; subsequent pastes deliberately place the captured entity instances. */
export function copyEditorRegion(x1, y1, x2, y2, ports) {
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const right = Math.max(x1, x2);
  const bottom = Math.max(y1, y2);
  const entries = [];
  let onlyEntities = true;

  visitEditorRectangle(left, top, right, bottom, (x, y) => {
    const cell = ports.world.地牢[y]?.[x];
    if (cell) {
      entries.push({
        相对X: x - left,
        相对Y: y - top,
        单元格克隆: Reflect.apply(ports.effects.getCloneCell(ports.actor), undefined, [cell]),
      });
      if (!cell.关联物品 && !cell.关联怪物) onlyEntities = false;
    }
  });
  if (entries.length === 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['选区为空，未复制任何内容。', '警告']);
    return;
  }
  ports.clipboard = {
    宽度: right - left + 1,
    高度: bottom - top + 1,
    数据: entries,
    只包含实体: onlyEntities,
  };
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `已复制 ${ports.clipboard.宽度}x${ports.clipboard.高度} 的区域。再次点击以粘贴。`,
    '成功',
  ]);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

export function placeClipboardEntities(source, x, y, ports) {
  if (source.关联物品)
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [source.关联物品, x, y]);
  if (source.关联怪物)
    Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [source.关联怪物, x, y]);
}

/** Entity-only paste leaves terrain intact and applies the copied cell type after placement. */
export function pasteEditorEntities(target, source, x, y, ports) {
  placeClipboardEntities(source, x, y, ports);
  target.类型 = source.类型;
}

/** Background paste retains the selected target even if reset replaces the live world. */
export function pasteEditorBackground(target, source, x, y, ports) {
  Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y, false]);
  target.背景类型 = source.背景类型;
  target.类型 = source.类型;
  target.墙壁 = Reflect.apply(ports.effects.getDeepClone(ports.actor), undefined, [source.墙壁]);
  target.颜色索引 = source.颜色索引;
  target.是否强制墙壁 = source.是否强制墙壁;
  target.阻碍视野 = source.阻碍视野;
  placeClipboardEntities(source, x, y, ports);
}

/** One pasted selection shares doors by the original string identity, not by cell or Symbol. */
export function mapClipboardDoor(target, source, x, y, doors, ports) {
  if (source.标识) {
    if (!doors.has(source.标识.toString())) {
      doors.set(source.标识.toString(), new ports.types.门({ 关联房间ID: null, 位置: { x, y } }));
    }
    const door = doors.get(source.标识.toString());
    target.标识 = door.唯一标识;
    ports.world.门实例列表.set(door.唯一标识, door);
  }
}

export function pasteEditorRegion(left, top, ports) {
  if (!ports.clipboard) return;
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
  // Width/height are intentionally read: clipboard accessors are observable at this boundary.
  const { 宽度, 高度, 数据, 只包含实体 } = ports.clipboard;
  const doors = new Map();
  for (const entry of 数据) {
    const x = left + entry.相对X;
    const y = top + entry.相对Y;
    if (x < 0 || x >= ports.world.地牢大小 || y < 0 || y >= ports.world.地牢大小) continue;
    const target = ports.world.地牢[y][x];
    const source = entry.单元格克隆;
    if (只包含实体) pasteEditorEntities(target, source, x, y, ports);
    else {
      pasteEditorBackground(target, source, x, y, ports);
      mapClipboardDoor(target, source, x, y, doors, ports);
    }
  }
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['粘贴完成。', '成功']);
}
