import {
  carveWizardFinalRoom,
  carveWizardIceLibrary,
  connectWizardLibraryRooms,
  createWizardLibraryRooms,
} from './wizard-library-layout.js';
import {
  populateWizardLibraryArcaneWing,
  populateWizardLibraryBossRoom,
  populateWizardLibraryHallAndFire,
  populateWizardLibraryIceWing,
  populateWizardLibraryPoisonWing,
} from './wizard-library-population.js';

export function generateWizardLibrary(ports, actor) {
  ports.world.当前层数 = 10;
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
  ports.world.房间列表 = createWizardLibraryRooms();
  ports.world.房间列表.forEach((room) => Reflect.apply(ports.rooms.place, undefined, [room]));
  connectWizardLibraryRooms(ports, getRoom);
  Reflect.apply(ports.rooms.placeStairs, undefined, [
    getRoom('中央大厅'),
    ports.stairIcons.up,
    ports.cellTypes.upstairs,
  ]);

  populateWizardLibraryHallAndFire(ports, getRoom);
  carveWizardIceLibrary(ports, getRoom('冰霜书库'));
  populateWizardLibraryIceWing(ports, getRoom);
  populateWizardLibraryArcaneWing(ports, getRoom);
  populateWizardLibraryPoisonWing(ports, getRoom);
  carveWizardFinalRoom(ports, getRoom('最终秘室'));

  Reflect.apply(ports.rooms.generateWalls, undefined, []);
  ports.world.房间列表.forEach((room) => Reflect.apply(ports.rooms.updateWalls, undefined, [room]));
  populateWizardLibraryBossRoom(ports, getRoom);

  const startRoom = getRoom('中央大厅');
  actor.spawnPosition.x = startRoom.x + Math.floor(startRoom.w / 2);
  actor.spawnPosition.y = startRoom.y + Math.floor(startRoom.h / 2);
  actor.position.x = actor.spawnPosition.x;
  actor.position.y = actor.spawnPosition.y;
  actor.visitedRooms.add(startRoom.id);

  Reflect.apply(ports.camera.updateViewport, undefined, []);
  Reflect.apply(ports.canvas.updateInterface, undefined, []);
  Reflect.apply(ports.renderer.draw, undefined, []);
}
