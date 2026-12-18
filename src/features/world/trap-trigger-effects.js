import { shuffleInPlace } from '../../core/shuffle.js';
function invoke(callback, args) {
  return Reflect.apply(callback, undefined, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Trap trigger requires the runtime local actor');
}

/** Keep summon-trap room and open-cell policies separate, including their candidate exclusions. */
export function summonTrapMonsters(actor, trap, ports) {
  assertActor(actor, ports);
  let summoned = 0;
  for (let index = 0; index < trap.自定义数据.get('召唤数量'); index++) {
    const roomId = ports.world.getRoomId(trap.y, trap.x);
    if (roomId && roomId !== -1) {
      const candidates = ports.world
        .getMonsterPool()
        .filter((entry) => trap.自定义数据.get('怪物层级') >= entry.最小层 && entry.类.name !== '大魔法师');
      if (candidates.length > 0) {
        const selected = candidates[Math.floor(ports.random() * candidates.length)];
        const monster = new selected.类({
          强化: ports.random() < 0.2 + ports.world.getCurrentFloor() * 0.03,
          状态: ports.types.getActiveMonsterState(),
        });
        if (invoke(ports.placement.getMonsterInRoom(), [monster, ports.world.findRoom(roomId)])) summoned++;
      }
    } else {
      const candidates = ports.world
        .getMonsterPool()
        .filter(
          (entry) =>
            trap.自定义数据.get('怪物层级') >= entry.最小层 &&
            entry.类.name !== '巨人怪物' &&
            entry.类.name !== '蜈蚣怪物',
        );
      if (candidates.length > 0) {
        const selected = candidates[Math.floor(ports.random() * candidates.length)];
        const position = invoke(ports.placement.getFindPosition(), [actor.position.x, actor.position.y]);
        const monster = new selected.类({
          强化: ports.random() < 0.2 + ports.world.getCurrentFloor() * 0.03,
          状态: ports.types.getActiveMonsterState(),
          x: position.x,
          y: position.y,
        });
        if (invoke(ports.placement.getMonsterInCell(), [monster, position.x, position.y])) summoned++;
      }
    }
  }
  if (summoned > 0) invoke(ports.effects.getNotify(), [`陷阱召唤了 ${summoned} 只怪物！`, '警告']);
}

/** Ignite one trap room while retaining the open-area fallback around the selected actor. */
export function igniteTrapRoom(actor, trap, ports) {
  assertActor(actor, ports);
  const roomId = ports.world.getRoomId(trap.y, trap.x);
  let room = ports.world.findRoom(roomId);
  if (!room) {
    room = {
      id: -1,
      x: actor.position.x - 4,
      y: actor.position.y - 4,
      w: 8,
      h: 8,
      类型: '房间',
    };
  }

  const floorCells = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (invoke(ports.placement.getPositionAvailable(), [x, y, false])) floorCells.push({ x, y });
    }
  }

  const burnCount = Math.floor(floorCells.length * trap.自定义数据.get('引燃比例'));
  shuffleInPlace(floorCells, () => ports.random());
  for (let index = 0; index < Math.min(burnCount, floorCells.length); index++) {
    const { x, y } = floorCells[index];
    const fire = new (ports.types.getFireType())({
      强化: trap.自定义数据.get('强化'),
      倒计时: 9999,
    });
    invoke(ports.placement.getPlaceItem(), [fire, x, y]);
  }
  invoke(ports.effects.getNotify(), ['周围燃起了熊熊大火！', '错误']);
}
