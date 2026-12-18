import { getActiveEquipment } from '../player/equipment-query.js';
import { clearMonsterEffects } from './roster.js';

function clearFinalChamber(actor, monster, ports) {
  const { world } = ports;
  world.setMonsters(
    actor,
    world.getMonsters(actor).filter((entry) => entry !== monster),
  );
  clearMonsterEffects(monster, world.monsterStatuses, world.monsterAnimations);
  // Defeating a decoy removes only the decoy. The living original still owns the room
  // and its exit; clearing the chamber here would silently erase that undefeated boss.
  if (monster.isClone === true) return;
  const room = world.getRoomByName(actor, '最终秘室');
  if (!room) return;
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = world.getCell(actor, y, x);
      if (cell) {
        if (cell.关联物品) {
          const timers = world.getTimers(actor);
          const index = timers.findIndex((timer) => timer.唯一标识 === cell.关联物品.唯一标识);
          if (index !== -1) timers.splice(index, 1);
          cell.关联物品 = null;
        }
        if (cell.关联怪物) {
          clearMonsterEffects(cell.关联怪物, world.monsterStatuses, world.monsterAnimations);
          world.setMonsters(
            actor,
            world.getMonsters(actor).filter((entry) => entry !== cell.关联怪物),
          );
          cell.关联怪物 = null;
        }
        if (cell.类型 !== null) cell.类型 = null;
      }
    }
  }
}

function rewardEquippedPets(actor, monster, ports) {
  const petType = ports.types.getPet(actor);
  const pets = getActiveEquipment(actor)
    .filter((item) => item != null)
    .filter((item) => item instanceof petType);
  pets.forEach((pet) => {
    const experience = Math.floor(monster.基础生命值 / 10);
    Reflect.apply(ports.effects.getGainExperience(actor, pet), pet, [experience]);
  });
}

function collectOnActorCell(actor, position, ports) {
  if (ports.inventory.canCollectAfterDeath?.(actor) === false) return;
  const cell = ports.world.getCell(actor, position.y, position.x);
  if (cell.关联物品 && cell.类型 === ports.data.getItemCellType(actor)) {
    if (ports.inventory.getTryCollectItem(actor).call(void 0, cell.关联物品)) {
      cell.类型 = null;
      cell.关联物品 = null;
    }
  }
}

function placeFinalRewards(actor, ports) {
  const { world, types } = ports;
  const finalRoom = () => world.getRoomByName(actor, '最终秘室');
  ports.placement.getPlaceItemInRoom(actor).call(void 0, new (types.getWizardStaff(actor))({}), finalRoom());
  ports.placement
    .getPlaceItemInRoom(actor)
    .call(void 0, new (types.getMasterEnchantmentScroll(actor))({}), finalRoom());
  ports.placement.getPlaceItemInRoom(actor).call(void 0, new (types.getSmallBookPet(actor))({}), finalRoom());
  if (ports.game.getMode(actor) === '地图编辑器' || ports.game.getMode(actor) === '编辑器游玩') {
    ports.placement.getPlaceItemInRoom(actor).call(void 0, new (types.getFlag(actor))(), finalRoom());
  } else if (ports.game.getMode(actor) !== '图鉴') {
    ports.rooms
      .getPlaceStairs(actor)
      .call(
        void 0,
        finalRoom(),
        ports.render.getDownstairsIcon(actor),
        ports.data.getDownstairsCellType(actor),
      );
  }
  ports.notifications.getShow(actor).call(void 0, '大魔法师被彻底抹除了...');
}

function settleArchmageLoot(actor, monster, ports) {
  if (
    monster.isClone !== true &&
    ports.game.getRandom(actor).call(void 0) <= monster.物品掉率 * actor.attributes.掉落倍率
  ) {
    if (monster.掉落物.自定义数据.get('耐久'))
      monster.掉落物.自定义数据.set(
        '耐久',
        Math.floor(
          Math.min(
            monster.掉落物.自定义数据.get('耐久'),
            monster.掉落物.自定义数据.get('耐久') *
              actor.attributes.掉落倍率 *
              ports.game.getRandom(actor).call(void 0) *
              ports.game.getRandom(actor).call(void 0),
          ),
        ),
      );
    if (ports.world.getRoomAt(actor, monster.y, monster.x)) {
      ports.placement.getPlaceItem(actor).call(void 0, monster.掉落物, monster.x, monster.y);
      ports.rooms.getGenerateRewards(actor).call(void 0, ports.world.getRoomAt(actor, monster.y, monster.x));
      if (ports.world.getRoomByName(actor, '最终秘室')) placeFinalRewards(actor, ports);
    }
  }
}

function settleArchmageDeath(actor, position, monster, ports) {
  const { world, effects } = ports;
  world.setKillCount(actor, world.getKillCount(actor) + 1);
  actor.attributes.当前能量值 = Math.min(
    100,
    actor.attributes.当前能量值 + (7 / ports.game.getInitialEnergy(actor)) * 100,
  );
  const hint = effects.getKillHint(actor);
  Reflect.apply(effects.getUpdateKillHint(actor, hint), hint, [
    { 内容: `已击杀怪物：${world.getKillCount(actor)} ` },
  ]);
  rewardEquippedPets(actor, monster, ports);
  Reflect.apply(effects.getRestoreBackground(actor, monster), monster, []);
  clearFinalChamber(actor, monster, ports);
  settleArchmageLoot(actor, monster, ports);
  collectOnActorCell(actor, position, ports);
}

/** The archmage's hit gate and final-chamber reward policy are intentionally boss-specific. */
export function damageArchmage(target, monster, amount, source, ports) {
  const { actor, position } = target;
  if (source?.x !== position.x || source?.y !== position.y) return false;
  if (monster.当前生命值 > 0) {
    // Preserve the boss's positional immunity above, but settle an owned attack for its
    // actual caster. The credited player's own cell, not the gate's cell, owns any pickup.
    const credit = ports.effects.getDamageCredit?.(monster, source);
    monster.当前生命值 -= amount;
    if (ports.game.getChineseMode(actor))
      Reflect.apply(ports.effects.getHitAnimation(actor, monster), monster, []);

    if (monster.当前生命值 <= 0) {
      settleArchmageDeath(credit ?? actor, credit ? credit.position : position, monster, ports);
      return;
    }
    Reflect.apply(ports.effects.getHealthBar(actor, monster), monster, []);
  }
}
