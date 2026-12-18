import {
  selectWorldMapFloor,
  prepareWorldMapFloor,
  drawWorldMapCells,
  drawWorldMapWalls,
  drawWorldMapFog,
} from './world-map-floor.js';
import {
  drawWorldMapMonsters,
  drawWorldMapPets,
  drawWorldMapPlayer,
  drawWorldMapMarkers,
  drawWorldMapParty,
} from './world-map-entities.js';
export function prepareWorldMapCanvas(ports) {
  const ctx = ports.canvas.getContext('2d');
  const 容器宽度 = ports.container.clientWidth;
  const 容器高度 = ports.container.clientHeight;

  ports.canvas.width = 容器宽度 * ports.devicePixelRatio;
  ports.canvas.height = 容器高度 * ports.devicePixelRatio;
  ports.canvas.style.width = `${容器宽度}px`;
  ports.canvas.style.height = `${容器高度}px`;
  ctx.scale(ports.devicePixelRatio, ports.devicePixelRatio);

  ctx.fillStyle = Reflect.apply(ports.effects.getComputedStyle(ports.actor), undefined, [ports.rootElement])
    .getPropertyValue('--canvas-bg')
    .trim();
  ctx.fillRect(0, 0, 容器宽度, 容器高度);

  ctx.save();
  ctx.translate(ports.state.平移X, ports.state.平移Y);
  ctx.scale(ports.state.缩放等级, ports.state.缩放等级);

  return ctx;
}

export function drawWorldMapBase(ports, ctx, floorData, bounds) {
  const frame = prepareWorldMapFloor(ports, floorData);
  // The locator's exit discovery can change visibility before and during the cell pass.
  if (bounds && !frame.玩家定位器地图) frame.bounds = bounds;
  drawWorldMapCells(ports, ctx, frame);
  drawWorldMapWalls(ports, ctx, frame);
  drawWorldMapMonsters(ports, ctx, frame);
  drawWorldMapPets(ports, ctx);
  drawWorldMapFog(ports, ctx, frame);
}

export function drawWorldMapOverlays(ports, ctx, floorData) {
  drawWorldMapPlayer(ports, ctx, floorData);
  drawWorldMapMarkers(ports, ctx);
  drawWorldMapParty(ports, ctx);
}

export function updateWorldMapInfo(ports) {
  if (ports.state.悬停信息) {
    ports.info.textContent = ports.state.悬停信息;
    ports.info.style.display = 'block';
  } else {
    ports.info.style.display = 'none';
  }
}

export function drawWorldMap(ports) {
  const ctx = prepareWorldMapCanvas(ports);
  const floorData = selectWorldMapFloor(ports);
  if (!floorData) {
    ctx.restore();
    return;
  }
  drawWorldMapBase(ports, ctx, floorData);
  drawWorldMapOverlays(ports, ctx, floorData);
  ctx.restore();
  updateWorldMapInfo(ports);
}
