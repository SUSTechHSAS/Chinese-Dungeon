import { shuffleInPlace } from '../../core/shuffle.js';
export function generateMazeRoomTraps(ports, room) {
  if (room.id === 0 || room.类型 !== '房间') return;
  const trapPool = [
    { 类: ports.types.invisibleBoulderTrap, 权重: 20 },
    { 类: ports.types.invisibleSpikeTrap, 权重: 20 },
    { 类: ports.types.rangedTrap, 权重: 8 },
    { 类: ports.types.invisibleBlindnessTrap, 权重: 12 },
    { 类: ports.types.summonMonsterTrap, 权重: 10 },
    { 类: ports.types.flameTriggerTrap, 权重: 5 },
    { 类: ports.types.invisibleWormholeTrap, 权重: 10 },
  ].filter((trap) => trap.类 !== null);

  const isLocked = ports.world.lockedRooms.some((lockedRoom) => lockedRoom.id === room.id);
  if (ports.game.prng.call(void 0) < 0.15) ports.traps.generatePoisonGasGroup.call(void 0, room);

  const availableCells = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y]?.[x];
      if (
        cell &&
        (cell.背景类型 === ports.cellTypes.room || cell.背景类型 === ports.cellTypes.corridor) &&
        !cell.关联物品 &&
        !cell.关联怪物
      ) {
        availableCells.push({ x, y });
      }
    }
  }
  shuffleInPlace(availableCells, () => ports.game.prng.call(void 0));

  const density = { 无: 0, 稀少: 0.3, 普通: 1, 致命: 2.5 }[ports.game.settings.trapDensity] || 1;
  const trapCount =
    ports.game.prng.call(void 0) < 0.5 * density ? Math.ceil(ports.game.prng.call(void 0) * 5 * density) : 0;

  for (let index = 0; index < trapCount; index++) {
    if (availableCells.length === 0) break;
    const { x, y } = availableCells.pop();
    const selected = ports.spawning.chooseWeighted.call(
      void 0,
      trapPool.map((trap) => ({ 值: trap, 权重: trap.权重 })),
    );
    if (selected) {
      const reinforced = isLocked || ports.game.prng.call(void 0) < 0.1 + ports.world.currentFloor * 0.025;
      const trap = new selected.类({ 强化: reinforced });
      if (selected.类 === ports.types.rangedTrap) {
        ports.placement.placeMonsterInCell.call(void 0, trap, x, y);
      } else {
        ports.placement.placeItemInCell.call(void 0, trap, x, y);
      }
    }
  }
}
