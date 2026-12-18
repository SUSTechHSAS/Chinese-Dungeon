import { shuffleInPlace } from '../../core/shuffle.js';
function isInstance(value, type) {
  return typeof type === 'function' && value instanceof type;
}

function isBlastImmuneItem(item, types) {
  return (
    isInstance(item, types.runeCircle) ||
    isInstance(item, types.challengeMonument) ||
    isInstance(item, types.magicCrystal) ||
    isInstance(item, types.portal) ||
    isInstance(item, types.warpGate) ||
    isInstance(item, types.temporaryWallTimer) ||
    isInstance(item, types.sign) ||
    isInstance(item, types.textBox) ||
    isInstance(item, types.checkpoint) ||
    isInstance(item, types.conveyor) ||
    isInstance(item, types.switchPulse) ||
    isInstance(item, types.trophy) ||
    item?.类型 === '开关砖' ||
    (isInstance(item, types.spawnCage) && item.强化)
  );
}

function damageLocalEquipment(actor, ports) {
  ports.effects
    .getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((equipment) => {
      if (
        equipment.材质 === ports.data.glassMaterial &&
        equipment.自定义数据?.has('耐久') &&
        !equipment.自定义数据.get('不可破坏')
      ) {
        const newDurability = Math.floor(equipment.自定义数据.get('耐久') / 2);
        equipment.自定义数据.set('耐久', newDurability);
        ports.effects.notifyEquipmentDamage(actor, equipment);
        if (newDurability === 0) ports.effects.destroyEquipment(actor, equipment.唯一标识);
      }
    });
  ports.effects.updateEquipmentDisplay(actor);
}

function damageLocalPets(bomb, x, y, ports) {
  const owners = ports.effects.getPetOwners?.() ?? [ports.actor];
  owners.forEach((owner) =>
    owner.activePets.forEach((pet) => {
      if (
        pet &&
        (!ports.effects.canDamagePet || ports.effects.canDamagePet(owner, pet)) &&
        pet.是否已放置 &&
        !pet.自定义数据.get('休眠中') &&
        pet.x === x &&
        pet.y === y &&
        pet.层数 == ports.world.floor
      ) {
        pet.受伤(bomb.自定义数据?.get('伤害'));
        ports.effects.addLog(`${pet.名称} 被爆炸波及了！`, '警告');
      }
    }),
  );
}

function damagePlayerAtCell(bomb, upgraded, x, y, ports) {
  const victims = ports.effects.getVictimsAtCell?.(x, y) ?? [ports.effects.getVictimAtCell(x, y)];
  for (const victim of victims)
    if (!upgraded && victim && victim.position.x === x && victim.position.y === y) {
      ports.effects.damagePlayer(victim, bomb.自定义数据?.get('伤害'), bomb.名称);
      if (ports.effects.supportsPlayerEffects(victim)) {
        ports.effects.addPlayerFireStatus(victim, 5, 4);
        damageLocalEquipment(victim, ports);
      }
    }
  if (!upgraded) damageLocalPets(bomb, x, y, ports);
}

function damageMonsterAtCell(bomb, cell, ports, hitMonsters) {
  const monster = cell.关联怪物;
  if (!monster || hitMonsters.has(monster)) return;
  if (ports.effects.canDamageMonster && !ports.effects.canDamageMonster(monster)) return;
  const guardian = monster.类型 === '王座守护者';
  const boss = guardian || monster.类型 === '大魔法师' || monster.类型 === '米诺陶';
  if (monster.类型 === '炸弹怪物' || (guardian && monster.当前阶段 === 3)) return;
  if (boss && bomb.自定义数据?.get('来源') !== '玩家') return;
  // The boss damage handlers require a player source. Keep the ordinary blast label elsewhere.
  const source = boss ? ports.actor.position : '炸弹';
  // A hit can knock the target into another cell of this same expanding blast.
  hitMonsters.add(monster);
  if (ports.effects.damageMonster)
    ports.effects.damageMonster(monster, bomb.自定义数据?.get('伤害'), source);
  else monster.受伤(bomb.自定义数据?.get('伤害'), source);
  if ((cell.关联怪物 === monster || ports.world.dungeon[monster.y]?.[monster.x]?.关联怪物 === monster) &&
      (!ports.effects.canDamageMonster || ports.effects.canDamageMonster(monster))) {
    ports.effects.addMonsterFireStatus(monster, 5, 4);
    ports.effects.addLog(`${monster.类型} 被爆炸点燃了！`, '警告');
  }
}

function destroyItemAtCell(bomb, cell, x, y, upgraded, ports) {
  const item = cell.关联物品;
  if (!item) return;
  if (isInstance(item, ports.types.jar) && !item.自定义数据.get('已破碎')) {
    item.破碎并释放内容(null, ports.actor);
  } else if (
    !upgraded &&
    !isInstance(item, ports.types.jar) &&
    !isInstance(item, ports.types.altar) &&
    item.类型 !== '楼梯'
  ) {
    const timerIndex = ports.world.timers.findIndex((timer) => timer.唯一标识 === item.唯一标识);
    if (timerIndex !== -1) ports.world.timers.splice(timerIndex, 1);
    if (isInstance(item, ports.types.bomb) && item !== bomb) {
      if (ports.effects.triggerBomb) ports.effects.triggerBomb(item);
      else item.触发爆炸();
    }
    ports.effects.addLog(`${item.名称} 被炸毁了！`, '警告');
    if (cell.关联物品 === item) {
      cell.关联物品 = null;
      cell.类型 = null;
    }
  } else if (x === bomb.x && y === bomb.y) {
    const timerIndex = ports.world.timers.findIndex((timer) => timer.唯一标识 === item.唯一标识);
    if (timerIndex !== -1) ports.world.timers.splice(timerIndex, 1);
    ports.effects.addLog(`${item.名称} 被炸毁了！`, '警告');
    cell.关联物品 = null;
    cell.类型 = null;
  }
}

function settleBlastCell(bomb, blastCell, upgraded, ports, hitMonsters) {
  ports.effects.check?.();
  const { x, y } = blastCell;
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell) return;
  if (cell.环境 === ports.data.environments.water || cell.环境 === ports.data.environments.bloodWater) {
    ports.effects.planCellEffect([{ x, y }], '87CEEB', 100);
    bomb.移除自身();
    return;
  }
  if (isBlastImmuneItem(cell.关联物品, ports.types)) return;
  if (isInstance(cell.关联物品, ports.types.redBlueSwitch)) {
    cell.关联物品.使用();
    return;
  }
  if (isInstance(cell.关联物品, ports.types.greenPurpleSwitch)) {
    cell.关联物品.使用();
    return;
  }

  if (isInstance(cell.关联物品, ports.types.smoke) || isInstance(cell.关联物品, ports.types.smokeBomb))
    ports.effects.igniteSmokeNetwork(cell.关联物品);

  if (
    isInstance(cell.关联物品, ports.types.altar) &&
    cell.关联物品.自定义数据.get('激活条件') === '爆炸冲击' &&
    !cell.关联物品.自定义数据.get('已激活')
  )
    ports.effects.activateAltar(ports.actor, cell.关联物品);

  damagePlayerAtCell(bomb, upgraded, x, y, ports);
  damageMonsterAtCell(bomb, cell, ports, hitMonsters);
  destroyItemAtCell(bomb, cell, x, y, upgraded, ports);

  if (cell.背景类型 === ports.data.cellTypes.lockedDoor) cell.背景类型 = ports.data.cellTypes.door;
}

export function resolveBombBlast(bomb, blastCells, ports) {
  const upgraded = bomb.强化;
  const hitMonsters = new Set();
  blastCells.forEach((blastCell) => settleBlastCell(bomb, blastCell, upgraded, ports, hitMonsters));

  const blastRadius = bomb.爆炸范围 ?? 3;
  const flameCount = Math.floor(ports.effects.random() * (blastRadius * 2)) + 1;
  const availableCells = blastCells.filter(
    ({ x, y, 距离 }) =>
      距离 > 0 &&
      ports.world.dungeon[y]?.[x] &&
      !ports.world.dungeon[y][x].关联物品 &&
      !ports.world.dungeon[y][x].关联怪物 &&
      [ports.data.cellTypes.room, ports.data.cellTypes.corridor, ports.data.cellTypes.door].includes(
        ports.world.dungeon[y][x].背景类型,
      ),
  );

  shuffleInPlace(availableCells, () => ports.effects.random());
  const actualFlameCount = Math.min(flameCount, availableCells.length);
  for (let index = 0; index < actualFlameCount; index++) {
    const { x, y } = availableCells[index];
    const flame = ports.effects.createFlame({ 强化: upgraded });
    ports.effects.placeItem(flame, x, y);
  }
  if (actualFlameCount > 0) ports.effects.addLog(`爆炸产生了 ${actualFlameCount} 处火焰！`, '信息');
  ports.effects.render();
}
