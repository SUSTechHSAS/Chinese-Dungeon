/** Delay coordinate reads until after both type dispatch and selection of the placement effect. */
function placeDraggedEntity(ports, entity, readCoordinates) {
  if (entity instanceof ports.types.怪物)
    Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [entity, ...readCoordinates()]);
  else if (entity instanceof ports.types.物品)
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [entity, ...readCoordinates()]);
}

export function restoreEditorEntityDrag(ports) {
  if (ports.editor.正在拖拽) {
    const entity = ports.editor.拖拽对象;
    const origin = ports.editor.拖拽起始坐标;
    if (entity && origin) placeDraggedEntity(ports, entity, () => [origin.x, origin.y]);
  }
}

export function startEditorEntityDragOnMove(ports, x, y) {
  if (ports.editor.拖拽对象 && !ports.editor.正在拖拽) {
    const distance = Math.abs(x - ports.editor.拖拽起始坐标.x) + Math.abs(y - ports.editor.拖拽起始坐标.y);
    if (distance > 0) {
      ports.editor.正在拖拽 = true;
      const entity = ports.editor.拖拽对象;
      const origin = ports.editor.拖拽起始坐标;
      const cell = ports.world.地牢[origin.y]?.[origin.x];
      if (cell) {
        if (entity instanceof ports.types.怪物) {
          const monsters = ports.world.所有怪物.filter((monster) => monster !== entity);
          ports.world.所有怪物 = monsters;
          cell.关联怪物 = null;
        } else if (entity instanceof ports.types.物品) {
          cell.关联物品 = null;
        }
        if (cell.类型 === ports.data.单元格类型.物品 || cell.类型 === ports.data.单元格类型.怪物)
          cell.类型 = null;
      }
      Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    }
  }
}

/** Dragging transfers a whole stack; it is not the editor's add-one placement rule. */
function mergeDraggedStack(ports, entity, target) {
  if (entity && target && entity.可堆叠于 && entity.可堆叠于(target) && target.最大堆叠数量 > 1) {
    const count = Math.min(entity.堆叠数量, target.最大堆叠数量 - target.堆叠数量);
    if (count > 0) {
      target.堆叠数量 += count;
      entity.堆叠数量 -= count;
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        `合并了 ${count} 个 ${target.名称}。`,
        '成功',
      ]);
      if (entity.堆叠数量 <= 0) ports.editor.拖拽对象 = null;
      Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    }
  }
}

export function finishEditorEntityDrag(ports, x, y) {
  const entity = ports.editor.拖拽对象;
  const cell = ports.world.地牢[y]?.[x];
  const item = cell?.关联物品;
  mergeDraggedStack(ports, entity, item);
  if (ports.editor.拖拽对象) {
    if (cell && cell.关联怪物 && entity instanceof ports.types.物品) {
      cell.关联怪物.掉落物 = Reflect.apply(ports.effects.getCloneSceneItem(ports.actor), undefined, [entity]);
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        `已将 ${entity.名称} 设置为 ${cell.关联怪物.类型} 的掉落物。`,
        '成功',
      ]);
      Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
        entity,
        ports.editor.拖拽起始坐标.x,
        ports.editor.拖拽起始坐标.y,
      ]);
    } else if (
      Reflect.apply(ports.effects.getPositionAvailable(ports.actor), undefined, [x, y, false, true])
    ) {
      placeDraggedEntity(ports, entity, () => [x, y]);
    } else {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        '目标位置不可用，操作已取消。',
        '警告',
      ]);
      placeDraggedEntity(ports, entity, () => [ports.editor.拖拽起始坐标.x, ports.editor.拖拽起始坐标.y]);
    }
  }
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}
