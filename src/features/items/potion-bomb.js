import { runBombDetonation } from './bomb-lifecycle.js';

export function getConnectedPotionWater(startX, startY, processed, ports) {
  const connected = [];
  const queue = [{ x: startX, y: startY }];
  const visited = new Set([`${startX},${startY}`]);

  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    connected.push({ x, y });

    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dx, dy] of directions) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;

      if (
        nx >= 0 &&
        nx < ports.world.dungeonSize &&
        ny >= 0 &&
        ny < ports.world.dungeonSize &&
        !visited.has(key) &&
        !processed.has(key)
      ) {
        const cell = ports.world.getCell(nx, ny);
        if (
          cell &&
          (cell.环境 === ports.data.environments.water ||
            cell.环境 === ports.data.environments.bloodWater ||
            cell.环境 === ports.data.environments.potionWater)
        ) {
          visited.add(key);
          processed.add(key);
          queue.push({ x: nx, y: ny });
        }
      }
    }
  }
  return connected;
}

export function removePotionBomb(bomb, ports) {
  if (bomb.x !== null && bomb.y !== null && ports.world.dungeon[bomb.y]?.[bomb.x]?.关联物品 === bomb) {
    ports.world.dungeon[bomb.y][bomb.x].关联物品 = null;
    if (ports.world.dungeon[bomb.y][bomb.x].类型 === ports.data.cellTypes.item)
      ports.world.dungeon[bomb.y][bomb.x].类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((item) => item !== bomb);
  ports.effects.render();
}

export function triggerPotionBomb(actor, bomb, ports) {
  ports.effects.assertActor(actor);
  return runBombDetonation(bomb, () => resolvePotionBomb(actor, bomb, ports));
}

function collectWorldPotionTargets(x, y, affectedEntities, ports) {
  const participants = ports.effects.getParticipants();
  for (const body of participants) {
    if (body.position.x === x && body.position.y === y) {
      const suit = ports.effects
        .getActiveEquipment(body)
        .find((item) => item instanceof ports.types.chemicalSuit);
      if (!suit) affectedEntities.add(body);
      else if (!ports.effects.isSuitIndestructible(body, suit)) {
        const durability = ports.effects.decrementSuitDurability(body, suit);
        if (durability <= 0) {
          ports.effects.destroyEquipment(body, suit.唯一标识);
          ports.effects.notify(body, '防化服在酸性环境中损坏了！', '错误');
        } else ports.effects.updateEquipmentDisplay(body);
      }
    }
    for (const pet of body.activePets) {
      if (
        !pet?.是否已放置 ||
        pet.x !== x ||
        pet.y !== y ||
        pet.层数 != ports.world.floor ||
        pet.自定义数据.get('休眠中')
      )
        continue;
      const equipment = pet.自定义数据.get('装备') || {};
      const suit = Object.values(equipment).find((item) => item instanceof ports.types.chemicalSuit);
      if (!suit) affectedEntities.add(pet);
      else if (
        !ports.effects.isSuitIndestructible(body, suit) &&
        ports.effects.decrementSuitDurability(body, suit) <= 0
      ) {
        for (const slot in equipment)
          if (equipment[slot] === suit) {
            equipment[slot] = null;
            break;
          }
        ports.effects.updatePetManagement(body, pet);
        ports.effects.addLog(body, `${pet.名称} 的防化服损坏了！`, '警告');
      }
    }
  }
  const monster = ports.world.getCell(x, y)?.关联怪物;
  if (monster && ports.effects.canAffectMonster(monster)) affectedEntities.add(monster);
}

function resolvePotionBomb(actor, bomb, ports) {
  const blastCells = bomb.计算爆炸范围();
  bomb.显示爆炸效果(blastCells);

  const potionName = bomb.自定义数据.get('药水名称');
  let Potion = ports.registry.constructors[potionName];
  if (Potion && ports.effects.isPotionType && !ports.effects.isPotionType(Potion)) Potion = null;

  if (!Potion) {
    const potionsByEffect = {
      治疗: ports.types.healingPotion,
      腐蚀: ports.types.acidPotion,
      狂暴: ports.types.ragePotion,
      隐身: ports.types.invisibilityPotion,
      抗火: ports.types.fireResistancePotion,
      中毒: ports.types.poisonPotion,
      冻结: ports.types.freezePotion,
      失明: ports.types.blindnessPotion,
    };
    Potion = potionsByEffect[bomb.自定义数据.get('药水效果')];
  }

  if (!Potion) {
    // A bomb's own explosion damage is 处理爆炸效果; v1535 called a 造成基础爆炸伤害 that no class
    // defines, so a potion bomb without a usable potion threw when it went off.
    bomb.处理爆炸效果(blastCells);
    ports.effects.removeBomb(bomb);
    return;
  }

  const potion = new Potion({});
  potion.自定义数据.set('效果类型', bomb.自定义数据.get('药水效果'));

  const duration = bomb.自定义数据.get('药水持续');
  const strength = bomb.自定义数据.get('药水强度');

  const affectedCoordinates = new Set();
  const processedWater = new Set();

  blastCells.forEach((point) => {
    const key = `${point.x},${point.y}`;
    affectedCoordinates.add(key);

    const cell = ports.world.getCell(point.x, point.y);
    if (
      cell &&
      (cell.环境 === ports.data.environments.water ||
        cell.环境 === ports.data.environments.bloodWater ||
        cell.环境 === ports.data.environments.potionWater)
    ) {
      if (!processedWater.has(key)) {
        const connectedWater = getConnectedPotionWater(point.x, point.y, processedWater, ports);
        connectedWater.forEach((waterPoint) => {
          affectedCoordinates.add(`${waterPoint.x},${waterPoint.y}`);
        });
      }
    }
  });

  const affectedEntities = new Set();
  const affectedCells = [];

  affectedCoordinates.forEach((coordinate) => {
    const [x, y] = coordinate.split(',').map(Number);
    affectedCells.push({ x, y });

    if (ports.effects.getParticipants) {
      collectWorldPotionTargets(x, y, affectedEntities, ports);
      return;
    }

    if (actor.position.x === x && actor.position.y === y) {
      const suit = ports.effects
        .getActiveEquipment(actor)
        .find((item) => item instanceof ports.types.chemicalSuit);
      if (suit) {
        if (!suit.自定义数据.get('不可破坏')) {
          const durability = suit.自定义数据.get('耐久') - 1;
          suit.自定义数据.set('耐久', durability);

          if (durability <= 0) {
            ports.effects.destroyEquipment(actor, suit.唯一标识);
            ports.effects.notify(actor, '防化服在酸性环境中损坏了！', '错误');
          } else {
            ports.effects.updateEquipmentDisplay(actor);
          }
        }
        return;
      }
      affectedEntities.add(actor);
    }
    const cell = ports.world.getCell(x, y);
    if (cell?.关联怪物) affectedEntities.add(cell.关联怪物);
    actor.activePets.forEach((pet) => {
      if (pet.是否已放置 && pet.x === x && pet.y === y) {
        const equipment = pet.自定义数据.get('装备') || {};
        const suit = Object.values(equipment).find((item) => item instanceof ports.types.chemicalSuit);
        if (suit) {
          if (!ports.effects.isSuitIndestructible(actor, suit)) {
            const durability = ports.effects.decrementSuitDurability(actor, suit);

            if (durability <= 0) {
              for (const slot in equipment) {
                if (equipment[slot] === suit) {
                  equipment[slot] = null;
                  ports.effects.updatePetManagement(actor, pet);
                  break;
                }
              }
              ports.effects.addLog(actor, `${pet.名称} 的防化服损坏了！`, '警告');
            }
          }
          return;
        }

        affectedEntities.add(pet);
      }
    });
  });

  if (affectedCells.length > blastCells.length) {
    ports.effects.planCellEffect(actor, affectedCells, bomb.自定义数据.get('药水颜色') || '#FFFFFF', 0);
  }

  affectedEntities.forEach((entity) => {
    if (!entity) return;
    ports.effects.applyPotion(actor, potion, entity, strength, duration);
  });

  ports.effects.removeBomb(bomb);
}
