import { getActiveEquipment } from '../player/equipment-query.js';
import { victimAtCell } from '../world/effect-victim.js';

/** Copper gear draws the lightning to the player wearing it. */
function lightningChanceFor(actor, ports) {
  const hasCopperEquipment = getActiveEquipment(actor)
    .filter((item) => item != null)
    .some((item) => item.材质 === ports.data.getCopperMaterial());
  return hasCopperEquipment ? 0.25 : 0.1;
}

export function processThunderstorm(actor, ports) {
  // Several players (application/world-actors.js): the storm gathers over one of them each turn.
  const focus = ports.actors.getFocus ? ports.actors.getFocus(actor) : actor;
  if (!focus) return;
  const lightningChance = lightningChanceFor(focus, ports);

  if (ports.game.getRandom().call(void 0) < lightningChance) {
    const roomId = ports.world.roomMap[focus.position.y][focus.position.x];
    let x = 0;
    let y = 0;
    if (roomId === -1) {
      x = focus.position.x - 7 + Math.floor(ports.game.getRandom().call(void 0) * 14);
      y = focus.position.y - 7 + Math.floor(ports.game.getRandom().call(void 0) * 14);
    } else {
      const room = ports.world.rooms[roomId];
      if (!room || room.w < 2 || room.h < 2) return;

      x = room.x + Math.floor(ports.game.getRandom().call(void 0) * (room.w - 1));
      y = room.y + Math.floor(ports.game.getRandom().call(void 0) * (room.h - 1));
    }
    const lightningCells = [
      { x, y },
      { x: x + 1, y },
      { x, y: y + 1 },
      { x: x + 1, y: y + 1 },
    ];

    ports.effects.getPlanGridEffects().call(void 0, lightningCells, 'FFFF00', 50);

    lightningCells.forEach((coordinate) => {
      if (
        coordinate.x < 0 ||
        coordinate.x >= ports.world.dungeonSize ||
        coordinate.y < 0 ||
        coordinate.y >= ports.world.dungeonSize
      )
        return;
      const cell = ports.world.dungeon[coordinate.y]?.[coordinate.x];
      if (!cell) return;

      if (
        cell.关联物品 &&
        cell.关联物品?.类型 !== '楼梯' &&
        !(cell.关联物品 instanceof ports.types.getChallengeStone())
      ) {
        const destroyedItem = cell.关联物品;
        ports.notifications.getAddLog().call(void 0, `${destroyedItem.名称} 被闪电摧毁了！`, '警告');
        const timerIndex = ports.world.timers.findIndex((timer) => timer.唯一标识 === destroyedItem.唯一标识);
        if (timerIndex !== -1) ports.world.timers.splice(timerIndex, 1);
        if (actor.inventory.has(destroyedItem.唯一标识))
          ports.actorInventory.destroyItem(actor, destroyedItem.唯一标识, true);
        cell.关联物品 = null;
        cell.类型 = null;
      }

      if (cell.关联怪物) {
        const monster = cell.关联怪物;
        let hitLog = `${monster.类型} 被闪电击中`;
        if (monster.强化) {
          monster.受伤(15, '雷暴');
          hitLog += '，损失了 15 点生命！';
        } else {
          monster.强化 = true;
          monster.绘制血条();
          ports.notifications.getShowNotification().call(void 0, `${monster.类型} 被闪电强化了！`, '警告');
          hitLog += '，并被强化了！';
          ports.renderer.getDraw().call(void 0);
        }
        const fireIntensity = 3;
        const fireDuration = 3;
        const StatusEffect = ports.types.getStatusEffect();
        new StatusEffect(
          '火焰',
          ports.data.getFireColor(),
          '火',
          fireDuration,
          null,
          null,
          monster,
          fireIntensity,
        );
        hitLog += ' 还着火了！';

        ports.notifications.getAddLog().call(void 0, hitLog, '警告');
      }

      const victim = victimAtCell(ports.actors.getCandidates(), coordinate.x, coordinate.y);
      if (victim && victim.position.x === coordinate.x && victim.position.y === coordinate.y) {
        ports.combat.getDamagePlayer().call(void 0, 15, '雷暴', victim);
        if (typeof ports.notifications.notifyPlayer === 'function')
          ports.notifications.notifyPlayer(victim, '你被闪电击中了！', '错误');
        else if (victim === actor)
          ports.notifications.getShowNotification().call(void 0, '你被闪电击中了！', '错误');

        if (ports.actorEffects.canAddFireStatus?.(victim) !== false) {
          const fireIntensity = 3;
          const fireDuration = 3;
          // The struck player burns: v1535 had one player, so it always set the local one alight.
          ports.actorEffects.addFireStatus(victim, fireIntensity, fireDuration);
          if (typeof ports.notifications.logPlayer === 'function')
            ports.notifications.logPlayer(victim, '你被闪电点燃了！', '错误');
          else if (victim === actor) ports.notifications.getAddLog().call(void 0, '你被闪电点燃了！', '错误');
        }
      }

      // A headless engine has no physical pets. Its actual players' native pets are the targets;
      // the ordinary single-player adapter continues to return exactly actor.activePets.
      (ports.actors.getPets?.(actor) ?? actor.activePets).forEach((pet) => {
        if (
          pet &&
          pet.是否已放置 &&
          !pet.自定义数据.get('休眠中') &&
          pet.x === coordinate.x &&
          pet.y === coordinate.y &&
          pet.层数 == ports.world.currentFloor
        ) {
          pet.受伤(15, '雷暴');
          ports.notifications.getShowNotification().call(void 0, `${pet.名称} 被闪电击中了！`, '错误');
        }
      });

      if (ports.placement.getIsPositionAvailable().call(void 0, coordinate.x, coordinate.y, false)) {
        const FireItem = ports.types.getFireItem();
        const fire = new FireItem({
          强化: ports.game.getRandom().call(void 0) < 0.1,
        });
        if (!ports.placement.getPlaceItem().call(void 0, fire, coordinate.x, coordinate.y)) {
          ports.platform.getConsole().warn(`未能放置火焰物品在 (${coordinate.x}, ${coordinate.y})`);
        }
      }
    });
    ports.renderer.getDraw().call(void 0);
  }
}
