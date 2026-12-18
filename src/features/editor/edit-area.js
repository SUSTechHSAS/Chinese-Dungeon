import { visitEditorRectangle } from './edit-geometry.js';

function selectionBounds(ports, x, y) {
  return [
    Math.min(ports.editor.划区起点.x, x),
    Math.min(ports.editor.划区起点.y, y),
    Math.max(ports.editor.划区起点.x, x),
    Math.max(ports.editor.划区起点.y, y),
  ];
}

function applyWrenchArea(ports, x, y) {
  const rules = ports.wrenchRules[ports.wrenchSlot];
  if (!rules || rules.length === 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['当前快捷槽没有规则可应用。', '警告']);
  } else {
    const bounds = selectionBounds(ports, x, y);
    let count = 0;
    visitEditorRectangle(...bounds, (cellX, cellY) => {
      const cell = ports.world.地牢[cellY]?.[cellX];
      if (cell) {
        const entity = cell.关联怪物 || cell.关联物品;
        if (entity) {
          Reflect.apply(ports.effects.getApplyWrench(ports.actor), undefined, [entity, rules]);
          count++;
        }
      }
    });
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `已对 ${count} 个实体应用了规则。`,
      '成功',
    ]);
  }
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
}

/** Area edits preserve environments and walls differently from brush/fill operations. */
function applyBackgroundArea(ports, x, y) {
  const background = ports.editor.当前选中.绘制类型;
  const environment = ports.editor.当前选中.绘制环境;
  const bounds = selectionBounds(ports, x, y);
  visitEditorRectangle(...bounds, (cellX, cellY) => {
    if (environment) ports.world.地牢[cellY][cellX].环境 = environment;
    else {
      if (background === ports.data.单元格类型.墙壁)
        Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [cellX, cellY, false]);
      ports.world.地牢[cellY][cellX].背景类型 = background;
    }
  });
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
}

export function finishEditorArea(ports, x, y) {
  ports.editor.正在划区 = false;
  if (ports.editor.当前选中?.名称 === '房间工具') {
    Reflect.apply(ports.effects.getCreateRoom(ports.actor), undefined, [
      ports.editor.划区起点.x,
      ports.editor.划区起点.y,
      x,
      y,
    ]);
    Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
  } else if (ports.editor.当前选中?.名称 === '扳手') applyWrenchArea(ports, x, y);
  else if (ports.editor.当前选中?.类型 === '背景') applyBackgroundArea(ports, x, y);
  // v1535 does not schedule a history snapshot for a completed area operation.
}

export function finishEditorCopySelection(ports, x, y) {
  ports.editor.正在复制选区 = false;
  Reflect.apply(ports.effects.getCopyRegion(ports.actor), undefined, [
    ports.editor.复制起点.x,
    ports.editor.复制起点.y,
    x,
    y,
  ]);
  Reflect.apply(ports.effects.getUpdateDoorOrientations(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}
