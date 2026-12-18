import { createMazeGrid, stampMazeCorridors } from './maze-layout.js';
import { placeMazeBoss, populateMazeHealingPotions, populateMazeItems } from './maze-population.js';

export function generateMazeLevel(actor, ports) {
  ports.world.当前层数 = 5;
  ports.world.地牢 = Array(ports.world.地牢大小)
    .fill()
    .map((_, y) =>
      Array(ports.world.地牢大小)
        .fill()
        .map((__, x) => Reflect.construct(ports.constructors.cell, [x, y])),
    );
  ports.world.房间列表 = [];
  ports.world.上锁房间列表 = [];
  ports.world.所有怪物 = [];
  ports.world.怪物状态表 = new WeakMap();
  ports.world.门实例列表 = new Map();
  ports.world.房间地图 = Array(ports.world.地牢大小)
    .fill()
    .map(() => Array(ports.world.地牢大小).fill(-1));
  ports.world.已访问房间 = new Set();
  ports.world.所有计时器 = [];
  ports.world.当前天气效果 = [];

  const mazeGridSize = 43;
  const passageWidth = 2;
  const mazeSize = mazeGridSize * passageWidth;
  const offsetX = Math.floor((ports.world.地牢大小 - mazeSize) / 2);
  const offsetY = Math.floor((ports.world.地牢大小 - mazeSize) / 2);
  const { grid, startX, startY } = createMazeGrid(ports, mazeGridSize);

  stampMazeCorridors(ports, grid, passageWidth, offsetX, offsetY);
  Reflect.apply(ports.rooms.generateWalls, undefined, []);

  actor.spawnPosition.x = startX * passageWidth + offsetX;
  actor.spawnPosition.y = startY * passageWidth + offsetY;
  actor.position.x = actor.spawnPosition.x;
  actor.position.y = actor.spawnPosition.y;
  actor.visitedRooms.add(-1);
  Reflect.apply(ports.rooms.placeStairs, undefined, [
    { x: actor.spawnPosition.x, y: actor.spawnPosition.y, w: 2, h: 2 },
    ports.stairIcons.up,
    ports.cellTypes.upstairs,
  ]);

  placeMazeBoss(actor, ports, grid, passageWidth, offsetX, offsetY);
  populateMazeItems(ports, grid, passageWidth, offsetX, offsetY);
  populateMazeHealingPotions(ports, grid, passageWidth, offsetX, offsetY);
  Reflect.apply(ports.specialLevels.generateMonsters, undefined, [actor, 15]);

  Reflect.apply(ports.camera.updateViewport, undefined, []);
  Reflect.apply(ports.canvas.updateInterface, undefined, []);
  Reflect.apply(ports.renderer.draw, undefined, []);
}
