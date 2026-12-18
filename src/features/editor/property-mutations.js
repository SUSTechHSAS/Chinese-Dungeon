import {
  setRoomLocked,
  setRoomColor,
  linkDoorToRoom,
  setDoorProperty,
  changeRoomId,
} from './room-properties.js';

function rememberPlacedItem(target, ports) {
  if (target instanceof ports.types.传送带) ports.lastPlaced.conveyor = target;
  if (target instanceof ports.types.开关脉冲器) ports.lastPlaced.pulser = target;
  if (target instanceof ports.types.隐形毒气陷阱) ports.lastPlaced.gasTrap = target;
  if (target instanceof ports.types.箭头) ports.lastPlaced.arrow = target;
}

function setCustomProperty(target, key, value, ports) {
  if (key === '对应门ID') value = parseInt(value, 10);
  if (!['内容物类型', '内容物类名', '随机层数'].includes(key)) {
    target.自定义数据.set(key, value);
    rememberPlacedItem(target, ports);
  }
}

/** Field metadata is a scalar read model; no DOM, runtime singleton, or control traversal enters here. */
export function mutatePropertyField(target, cell, field, isRoom, ports) {
  const { key, value, isCustom } = field;
  if (key === '环境') target.环境 = value === '' ? null : value;
  else if (['上', '下', '左', '右'].includes(key)) cell.墙壁[key] = value;
  else if (isCustom) setCustomProperty(target, key, value, ports);
  else if (key === '是否强制墙壁') cell.是否强制墙壁 = value;
  else if (field.parent === 'isLockedFlag') setRoomLocked(target, value, ports);
  else if (field.parentKey === '挑战状态' && target.id !== undefined) {
    if (!isNaN(value) || typeof value === 'boolean' || typeof value === 'string')
      target.挑战状态[key] = value;
  } else if (key === '颜色索引') {
    const color = parseInt(value);
    if (isRoom) setRoomColor(target, color, ports);
    else if (target instanceof ports.types.门) cell.颜色索引 = color;
    else target[key] = color;
  } else if (key === '关联房间ID' && target instanceof ports.types.门) linkDoorToRoom(target, value, ports);
  else if (
    (key === '是否上锁' || key === 'isOneWay' || key === 'oneWayAllowedDirection') &&
    ([ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(cell.背景类型) ||
      target instanceof ports.types.门)
  )
    setDoorProperty(target, key, value, ports);
  else if (key === 'id' && isRoom) changeRoomId(target, value, ports);
  else {
    if (key === '类型' && isRoom) return false;
    if (key) target[key] = value;
  }
  return true;
}
