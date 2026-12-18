import {
  connectSunkenMazeRooms,
  createSunkenMazeRoomLayout,
  lockSunkenMazeRoomDoors,
} from './sunken-maze-layout.js';
import { placeSunkenMazeKeys, populateSunkenMaze } from './sunken-maze-population.js';

export function generateSunkenMaze(ports) {
  ports.world.地牢 = Array(ports.world.地牢大小)
    .fill()
    .map((_, y) =>
      Array(ports.world.地牢大小)
        .fill()
        .map((_, x) => Reflect.construct(ports.constructors.cell, [x, y])),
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

  const getRoom = (name) => ports.world.房间列表.find((room) => room.名称 === name);
  ports.world.房间列表 = createSunkenMazeRoomLayout();
  ports.world.房间列表.forEach((room) => {
    Reflect.apply(ports.rooms.place, undefined, [room]);
  });

  connectSunkenMazeRooms(ports, getRoom);
  lockSunkenMazeRoomDoors(ports, getRoom);
  placeSunkenMazeKeys(ports, getRoom);
  populateSunkenMaze(ports, getRoom);

  Reflect.apply(ports.rooms.generateWalls, undefined, []);
  ports.world.房间列表.forEach((room) => {
    Reflect.apply(ports.rooms.updateWalls, undefined, [room]);
  });

  const startRoom = getRoom('中央大厅');
  ports.actor.spawnPosition.x = startRoom.x + Math.floor(startRoom.w / 2);
  ports.actor.spawnPosition.y = startRoom.y + Math.floor(startRoom.h / 2);
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  ports.world.已访问房间.add(startRoom.id);

  Reflect.apply(ports.rooms.placeStairs, undefined, [
    getRoom('最终秘室'),
    ports.stairIcons.down,
    ports.cellTypes.downstairs,
  ]);

  Reflect.apply(ports.updateViewport, undefined, []);
  Reflect.apply(ports.updateInterface, undefined, []);
}
