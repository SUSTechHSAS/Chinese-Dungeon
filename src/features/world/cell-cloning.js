function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

/** Clone an editor item while retaining its constructor and scene-only fields. */
export function cloneEditorItem(originalItem, ports) {
  if (!originalItem || typeof originalItem.constructor !== 'function') {
    return null;
  }
  const clone = new originalItem.constructor({});

  for (const key in originalItem) {
    if (Object.hasOwnProperty.call(originalItem, key)) {
      if (key === '自定义数据' && originalItem.自定义数据 instanceof Map) {
        clone.自定义数据 = new Map(originalItem.自定义数据);
      } else if (
        key !== '唯一标识' &&
        key !== '显示元素' &&
        key !== 'isActive' &&
        key !== '已装备' &&
        key !== '装备槽位'
      ) {
        clone[key] = originalItem[key];
      }
    }
  }
  clone.唯一标识 = Symbol.for(`${ports.now().toString()}${ports.random()}`);
  return clone;
}

/** Clone ordinary editor monsters; composite footprints remain unsupported. */
export function cloneEditorMonster(originalMonster, ports) {
  if (
    !originalMonster ||
    typeof originalMonster.constructor !== 'function' ||
    originalMonster instanceof ports.types.giantMonster ||
    originalMonster instanceof ports.types.giantPart ||
    originalMonster instanceof ports.types.centipedeMonster ||
    originalMonster instanceof ports.types.centipedePart
  ) {
    return null;
  }

  const configuration = {};
  for (const key in originalMonster) {
    if (Object.hasOwnProperty.call(originalMonster, key) && key !== '掉落物') {
      configuration[key] = originalMonster[key];
    }
  }
  const clone = new originalMonster.constructor(configuration);
  for (const key in originalMonster) {
    if (Object.hasOwnProperty.call(originalMonster, key)) {
      if (key === '掉落物' && originalMonster.掉落物) {
        clone.掉落物 = invoke(ports.cloning.getItem(), ports.legacyReceiver, originalMonster.掉落物);
      } else if (originalMonster[key] && key !== '巡逻方向') {
        clone[key] = originalMonster[key];
      }
    }
  }
  return clone;
}

/** Clone a scene cell and its attached item/monster graph. */
export function cloneCell(originalCell, ports) {
  const clone = new ports.types.cell(originalCell.x, originalCell.y);
  for (const key in originalCell) {
    if (key === '关联物品' && originalCell.关联物品) {
      clone.关联物品 = invoke(ports.cloning.getItem(), ports.legacyReceiver, originalCell.关联物品);
    } else if (key === '关联怪物' && originalCell.关联怪物) {
      clone.关联怪物 = invoke(ports.cloning.getMonster(), ports.legacyReceiver, originalCell.关联怪物);
    } else if (key !== '唯一标识') {
      clone[key] = invoke(ports.cloning.getDeepClone(), ports.legacyReceiver, originalCell[key]);
    }
  }
  if (clone.关联怪物 == null && clone.类型 == ports.cellTypes.monster) clone.类型 = null;
  return clone;
}
