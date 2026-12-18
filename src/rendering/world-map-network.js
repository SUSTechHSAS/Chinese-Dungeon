import { selectWorldMapFloor } from './world-map-floor.js';
import { drawWorldMapBase, drawWorldMapOverlays, updateWorldMapInfo } from './world-map.js';
import { worldMapCellSize } from './world-map-style.js';

const same = (a, b) => a?.length === b.length && b.every((value, index) => a[index] === value);

function mapProjection(ports) {
  const ratio = ports.devicePixelRatio;
  const width = ports.container.clientWidth;
  const height = ports.container.clientHeight;
  const { 平移X: offsetX, 平移Y: offsetY, 缩放等级: zoom } = ports.state;
  const background = Reflect.apply(ports.effects.getComputedStyle(ports.actor), undefined, [ports.rootElement])
    .getPropertyValue('--canvas-bg')
    .trim();
  return { ratio, width, height, offsetX, offsetY, zoom, background };
}

function setMapProjection(ctx, { ratio, offsetX, offsetY, zoom }) {
  const scale = ratio * zoom;
  ctx.setTransform(scale, 0, 0, scale, ratio * offsetX, ratio * offsetY);
}

function visibleMapBounds({ width, height, offsetX, offsetY, zoom }) {
  const cell = zoom * worldMapCellSize;
  // Include the ends of walls and large icons that enter from just outside the canvas.
  return {
    left: Math.max(0, Math.floor(-offsetX / cell) - 2),
    top: Math.max(0, Math.floor(-offsetY / cell) - 2),
    right: Math.max(0, Math.ceil((width - offsetX) / cell) + 2),
    bottom: Math.max(0, Math.ceil((height - offsetY) / cell) + 2),
  };
}

/** Native packets replace their terrain, actor graphs and exploration roots on commit. */
export function drawNetworkWorldMap(ports, cache, createLayer, iconAppearance) {
  const canvas = ports.canvas;
  const projection = mapProjection(ports);
  const { width, height, ratio, background } = projection;
  const physicalWidth = Math.floor(width * ratio);
  const physicalHeight = Math.floor(height * ratio);
  if (physicalWidth < 1 || physicalHeight < 1) return;
  const floor = selectWorldMapFloor(ports);
  const actor = ports.actor;
  const baseKey = [
    ...Object.values(projection),
    ports.state.当前查看楼层,
    ports.mode,
    ports.terminal,
    ports.developer,
    ports.data.绘图常量,
    ports.icons,
    ...iconAppearance,
    floor?.地牢 ?? floor?.地牢数组,
    floor?.地牢生成方式,
    floor?.房间列表,
    floor?.房间地图,
    floor?.已访问房间,
    floor?.已揭示洞穴格子,
    floor?.所有怪物,
    actor.equipment,
    actor.equipmentPage,
    actor.equipmentCapacity,
    actor.equipmentPageSize,
    actor.activePets,
  ];
  const overlayKey = [
    floor?.玩家位置?.x,
    floor?.玩家位置?.y,
    ...(ports.state.当前查看楼层 === ports.world.当前层数 ? [ports.partyPlayers, ports.world.地牢大小] : []),
  ];
  for (const marker of ports.markers.get(ports.state.当前查看楼层) ?? [])
    overlayKey.push(marker.x, marker.y, marker.icon);

  const resize = canvas.width !== physicalWidth || canvas.height !== physicalHeight;
  const baseChanged = !same(cache.baseKey, baseKey);
  if (baseChanged) {
    const layer = (cache.layer ??= createLayer());
    layer.width = physicalWidth;
    layer.height = physicalHeight;
    const ctx = layer.getContext('2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, physicalWidth, physicalHeight);
    setMapProjection(ctx, projection);
    if (floor) drawWorldMapBase(ports, ctx, floor, visibleMapBounds(projection));
    cache.baseKey = baseKey;
  }
  if (resize || baseChanged || !same(cache.overlayKey, overlayKey)) {
    if (resize) {
      canvas.width = physicalWidth;
      canvas.height = physicalHeight;
    }
    const cssWidth = `${width}px`;
    const cssHeight = `${height}px`;
    if (canvas.style.width !== cssWidth) canvas.style.width = cssWidth;
    if (canvas.style.height !== cssHeight) canvas.style.height = cssHeight;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, physicalWidth, physicalHeight);
    ctx.drawImage(cache.layer, 0, 0);
    setMapProjection(ctx, projection);
    if (floor) drawWorldMapOverlays(ports, ctx, floor);
    cache.overlayKey = overlayKey;
  }
  const hover = ports.state.悬停信息;
  if (cache.info !== ports.info || cache.hover !== hover) {
    updateWorldMapInfo(ports);
    cache.info = ports.info;
    cache.hover = hover;
  }
}
