import {
  connectFinalBossSupplyRooms,
  createFinalBossGuardRoom,
  createFinalBossSupplyRooms,
  createFinalBossThroneRoom,
} from './final-boss-layout.js';
import { placeRoyalGuard, placeThroneGuardian, populateFinalBossSupplies } from './final-boss-population.js';

export function generateFinalBossLevel(ports, actor) {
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

  const supplyRooms = createFinalBossSupplyRooms();
  supplyRooms.forEach((room) => {
    ports.world.房间列表.push(room);
    Reflect.apply(ports.rooms.place, undefined, [room]);
  });
  ports.world.房间列表.sort((a, b) => a.id - b.id);
  connectFinalBossSupplyRooms(ports);
  populateFinalBossSupplies(ports);

  const guardRoom = createFinalBossGuardRoom();
  ports.world.房间列表.push(guardRoom);
  Reflect.apply(ports.rooms.place, undefined, [guardRoom]);
  ports.world.房间列表.sort((a, b) => a.id - b.id);
  placeRoyalGuard(ports);

  const throneRoom = createFinalBossThroneRoom();
  ports.world.房间列表.push(throneRoom);
  Reflect.apply(ports.rooms.place, undefined, [throneRoom]);
  ports.world.房间列表.sort((a, b) => a.id - b.id);
  placeThroneGuardian(ports);

  Reflect.apply(ports.rooms.generateWalls, undefined, []);
  ports.world.房间列表.forEach((room) => Reflect.apply(ports.rooms.updateWalls, undefined, [room]));

  actor.spawnPosition.x = ports.world.房间列表[0].x + 3;
  actor.spawnPosition.y = ports.world.房间列表[0].y + 3;
  actor.position.x = actor.spawnPosition.x;
  actor.position.y = actor.spawnPosition.y;
  Reflect.apply(ports.rooms.placeStairs, undefined, [
    { x: actor.spawnPosition.x, y: actor.spawnPosition.y, w: 2, h: 2 },
    ports.stairIcons.up,
    ports.cellTypes.upstairs,
  ]);
  actor.visitedRooms.add(0);

  Reflect.apply(ports.camera.updateViewport, undefined, []);
  Reflect.apply(ports.renderer.draw, undefined, []);
}
