import { worldMapCellSize } from '../../features/world-map/metrics.js';
import { worldMapPosition, zoomWorldMapAt } from '../../features/world-map/projection.js';
import {
  selectWorldMapInformationFloor,
  updateWorldMapInformation,
} from '../../features/world-map/information.js';
import { editWorldMapMarker } from '../../features/world-map/markers.js';
import { teleportFromWorldMap } from '../../features/world-map/teleport.js';

export function showWorldMapClickInfo(ports, event) {
  const rect = ports.container.getBoundingClientRect();
  const x = (event.clientX ?? event.touches?.[0]?.clientX) - rect.left;
  const y = (event.clientY ?? event.touches?.[0]?.clientY) - rect.top;
  const floor = selectWorldMapInformationFloor(ports);
  const position = worldMapPosition(ports, x, y);
  const roomId = floor?.房间地图[position.y]?.[position.x];
  if (ports.state.信息计时器)
    Reflect.apply(ports.effects.getClearTimeout(ports.actor), undefined, [ports.state.信息计时器]);
  updateWorldMapInformation(ports, floor, roomId, position.x, position.y);
  ports.state.信息计时器 = Reflect.apply(ports.effects.getSetTimeout(ports.actor), undefined, [
    () => {
      ports.state.悬停信息 = null;
    },
    2500,
  ]);
}

export function showWorldMapHoverInfo(ports, event) {
  const rect = ports.container.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const floor = selectWorldMapInformationFloor(ports);
  // Legacy hover performs this read even though projection reads zoom again.
  const cellSize = worldMapCellSize * ports.state.缩放等级;
  const position = worldMapPosition(ports, x, y);
  const roomId = floor?.房间地图[position.y]?.[position.x];
  updateWorldMapInformation(ports, floor, roomId, position.x, position.y);
}

export function startWorldMapDrag(ports, event) {
  event.preventDefault();
  ports.state.可能是一个点击 = true;
  const rect = ports.container.getBoundingClientRect();
  const x = (event.clientX ?? event.touches?.[0]?.clientX) - rect.left;
  const y = (event.clientY ?? event.touches?.[0]?.clientY) - rect.top;
  const position = worldMapPosition(ports, x, y);
  if (ports.state.标记模式) {
    editWorldMapMarker(ports, position.x, position.y);
    return;
  }
  if (ports.state.传送模式) {
    teleportFromWorldMap(ports, position.x, position.y);
    return;
  }
  ports.state.拖拽中 = true;
  ports.state.拖拽起始X = event.clientX ?? event.touches?.[0]?.clientX;
  ports.state.拖拽起始Y = event.clientY ?? event.touches?.[0]?.clientY;
  ports.state.上次平移X = ports.state.平移X;
  ports.state.上次平移Y = ports.state.平移Y;
  ports.container.style.cursor = 'grabbing';
}

export function centerWorldMap(ports, animated) {
  const width = ports.container.clientWidth;
  const height = ports.container.clientHeight;
  const floor =
    ports.state.当前查看楼层 === ports.world.当前层数
      ? { 玩家位置: ports.actor.position }
      : ports.world.所有地牢层.get(ports.state.当前查看楼层);
  const x = width / 2 - (floor.玩家位置.x + 0.5) * worldMapCellSize * ports.state.缩放等级;
  const y = height / 2 - (floor.玩家位置.y + 0.5) * worldMapCellSize * ports.state.缩放等级;
  if (animated && typeof ports.optionalGsap() !== 'undefined') {
    ports.gsap.to(ports.state, { 平移X: x, 平移Y: y, duration: 0.4, ease: 'power2.out' });
  } else {
    ports.state.平移X = x;
    ports.state.平移Y = y;
  }
}

export function zoomWorldMap(ports, factor, centerX = null, centerY = null) {
  const container = ports.container;
  if (centerX === null) centerX = container.clientWidth / 2;
  if (centerY === null) centerY = container.clientHeight / 2;
  zoomWorldMapAt(ports, factor, centerX, centerY);
}

export function moveWorldMapDrag(ports, event) {
  if (!ports.state.拖拽中) return;
  event.preventDefault();
  if (ports.state.可能是一个点击) {
    const x = event.clientX ?? event.touches?.[0]?.clientX;
    const y = event.clientY ?? event.touches?.[0]?.clientY;
    const dx = Math.abs(x - ports.state.拖拽起始X);
    const dy = Math.abs(y - ports.state.拖拽起始Y);
    if (dx > 5 || dy > 5) ports.state.可能是一个点击 = false;
  }
  const x = event.clientX ?? event.touches?.[0]?.clientX;
  const y = event.clientY ?? event.touches?.[0]?.clientY;
  const dx = x - ports.state.拖拽起始X;
  const dy = y - ports.state.拖拽起始Y;
  ports.state.平移X = ports.state.上次平移X + dx;
  ports.state.平移Y = ports.state.上次平移Y + dy;
}

export function endWorldMapDrag(ports, event) {
  const finalEvent = event?.changedTouches?.[0] ?? event;
  try {
    if (
      ports.state.拖拽中 &&
      ports.state.可能是一个点击 &&
      !ports.state.标记模式 &&
      !ports.state.传送模式 &&
      Number.isFinite(finalEvent?.clientX) &&
      Number.isFinite(finalEvent?.clientY)
    )
      Reflect.apply(ports.effects.getClickInfo(ports.actor), undefined, [finalEvent]);
  } finally {
    ports.state.拖拽中 = false;
    ports.state.可能是一个点击 = false;
    ports.container.style.cursor = 'grab';
  }
}

export function zoomWorldMapWheel(ports, event) {
  event.preventDefault();
  const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
  const rect = ports.container.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  Reflect.apply(ports.effects.getZoom(ports.actor), undefined, [factor, x, y]);
}

export function startWorldMapTouch(ports, event) {
  if (event.touches.length === 2) {
    event.preventDefault();
    ports.state.拖拽中 = false;
    const t1 = event.touches[0];
    const t2 = event.touches[1];
    ports.state.上次触摸距离 = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
  } else if (event.touches.length === 1)
    Reflect.apply(ports.effects.getDragStart(ports.actor), undefined, [event]);
}

export function moveWorldMapTouch(ports, event) {
  if (event.touches.length === 2) {
    event.preventDefault();
    const t1 = event.touches[0];
    const t2 = event.touches[1];
    const distance = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
    const factor = distance / ports.state.上次触摸距离;
    ports.state.上次触摸距离 = distance;
    const rect = ports.container.getBoundingClientRect();
    const x = (t1.clientX + t2.clientX) / 2 - rect.left;
    const y = (t1.clientY + t2.clientY) / 2 - rect.top;
    Reflect.apply(ports.effects.getZoom(ports.actor), undefined, [factor, x, y]);
  } else if (event.touches.length === 1)
    Reflect.apply(ports.effects.getDragMove(ports.actor), undefined, [event]);
}

export function endWorldMapTouch(ports, event) {
  if (event.touches.length < 2) ports.state.上次触摸距离 = 0;
  if (event.touches.length < 1) Reflect.apply(ports.effects.getDragEnd(ports.actor), undefined, [event]);
}
