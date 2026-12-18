import { replaceEditorBackgroundDoor } from './edit-placement-doors.js';

/** Single clicks toggle an environment; brush/fill deliberately do not use this policy. */
export function placeEditorBackground(ports, cell, selected, x, y) {
  if (selected.绘制环境) {
    const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
    if (now - ports.lastSwitch > ports.switchCooldown) {
      if (cell.环境 === selected.绘制环境) {
        cell.环境 = null;
        ports.lastSwitch = now;
      } else {
        cell.环境 = selected.绘制环境;
        if (cell.背景类型 === ports.data.单元格类型.墙壁) cell.背景类型 = ports.data.单元格类型.房间;
        ports.lastSwitch = now;
      }
    }
  } else {
    cell.背景类型 = selected.绘制类型;
    cell.环境 = null;
  }
  if (ports.editor.笔刷模式 === '油漆桶') {
    Reflect.apply(ports.effects.getFillTerrain(ports.actor), undefined, [x, y, selected]);
    Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    return;
  }
  if (ports.editor.上次放置的背景) cell.阻碍视野 = ports.editor.上次放置的背景.阻碍视野;
  ports.editor.上次放置的背景 = cell;
  replaceEditorBackgroundDoor(ports, cell, selected, x, y);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateDoorOrientations(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

export function toggleEditorForcedWalls(ports, cell, x, y) {
  const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  if (now - ports.lastSwitch > ports.switchCooldown) {
    cell.是否强制墙壁 = !cell.是否强制墙壁;
    if (cell.是否强制墙壁) {
      cell.墙壁.上 = false;
      cell.墙壁.下 = false;
      cell.墙壁.左 = false;
      cell.墙壁.右 = false;
      if (y > 0 && ports.world.地牢[y - 1]?.[x]) ports.world.地牢[y - 1][x].墙壁.下 = false;
      if (y < ports.world.地牢大小 - 1 && ports.world.地牢[y + 1]?.[x])
        ports.world.地牢[y + 1][x].墙壁.上 = false;
      if (x > 0 && ports.world.地牢[y]?.[x - 1]) ports.world.地牢[y][x - 1].墙壁.右 = false;
      if (x < ports.world.地牢大小 - 1 && ports.world.地牢[y]?.[x + 1])
        ports.world.地牢[y][x + 1].墙壁.左 = false;
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        `(${x}, ${y}) 已强制移除墙壁。`,
        '信息',
      ]);
    } else {
      Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
    }
    Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    ports.lastSwitch = now;
  }
}
