import { shuffleInPlace } from '../../core/shuffle.js';
import { assertItemOwner } from './ownership.js';

function requireActor(actor, item, ports) {
  ports.actor.assertActor(actor);
  assertItemOwner(actor, item);
}

function createFire(configuration, ports) {
  return ports.world.createFireItem(configuration);
}

function removeTorchTimer(torch, ports) {
  if (ports.removeTorchTimer) return ports.removeTorchTimer(torch);
  ports.world.timers = ports.world.timers.filter((timer) => timer.唯一标识 !== torch.唯一标识);
}

/** Constructor side effects are world-only; they never infer a player from the runtime. */
export function initializeFireItem(item, configuration, ports) {
  const cell = ports.world.dungeon[item.y]?.[item.x];
  if (cell && (cell.环境 === ports.environment.water || cell.环境 === ports.environment.bloodWater)) {
    ports.platform.setTimeout(() => item.熄灭(), 0);
  } else {
    if (!ports.world.timers.some((timer) => timer.唯一标识 === item.唯一标识)) {
      if (ports.world.gameState === '地图编辑器') {
        if (configuration?.玩家放置) item.玩家放置 = configuration?.玩家放置;
        return;
      }
      ports.world.timers.push(item);
    }
    if (ports.world.weather?.includes('严寒') && !configuration.倒计时) {
      item.自定义数据.set('爆炸时间', 5);
      item.自定义数据.set('倒计时', 5);
    }
  }
}

export function fireItemColor(item, ports) {
  return ports.data.effectColors[item.颜色索引] || '#CC5500';
}

/** Contact is actor-owned even though the fire entity itself remains a shared world item. */
export function collectFireItem(enterer, item, actor, ports) {
  if (enterer !== '玩家') return;
  requireActor(actor, item, ports);
  ports.actor.applyBurningEffect(actor, item);
  assertItemOwner(actor, item);
  ports.actor.addLog(actor, '你接触了火焰，被点燃了！', '错误');
  return false;
}

/** Flame lifetime, spread, and world cleanup use only live shared-world capabilities. */
export function updateFireItem(item, ports) {
  const cell = ports.world.dungeon[item.y]?.[item.x];
  if (cell && (cell.环境 === ports.environment.water || cell.环境 === ports.environment.bloodWater)) {
    extinguishFireItem(item, ports);
    ports.world.addLog('火焰在水中熄灭了。', '信息');
    return;
  }

  const ignitionDirections = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  for (const [dx, dy] of ignitionDirections) {
    const neighborX = item.x + dx;
    const neighborY = item.y + dy;
    const neighborCell = ports.world.dungeon[neighborY]?.[neighborX];
    if (neighborCell?.关联物品 instanceof ports.types.bomb) {
      if (ports.world.triggerBomb) ports.world.triggerBomb(neighborCell.关联物品);
      else neighborCell.关联物品.触发爆炸();
    }
    if (neighborCell?.关联物品 instanceof ports.types.woodenFence) {
      neighborCell.关联物品.移除自身();
      const newFire = createFire({ 强化: item.强化 }, ports);
      ports.world.placeItem(newFire, neighborX, neighborY);
      ports.world.addLog('木栅栏被火焰烧毁了！', '警告');
      return;
    }
    if (
      neighborCell?.关联物品 instanceof ports.types.smoke ||
      neighborCell?.关联物品 instanceof ports.types.smokeBomb
    ) {
      ports.world.igniteSmokeNetwork(neighborCell?.关联物品);
      return;
    }
  }

  if (cell && cell.环境 === ports.environment.grass && ports.world.getRandom() < 0.25) {
    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    shuffleInPlace(directions, () => ports.world.getRandom());
    for (const [dx, dy] of directions) {
      const neighborX = item.x + dx;
      const neighborY = item.y + dy;
      const neighborCell = ports.world.dungeon[neighborY]?.[neighborX];
      if (neighborCell?.关联物品 instanceof ports.types.shrub) {
        if (
          neighborCell.关联物品.x !== null &&
          neighborCell.关联物品.y !== null &&
          ports.world.dungeon[neighborCell.关联物品.y]?.[neighborCell.关联物品.x]?.关联物品 === item
        ) {
          ports.world.dungeon[neighborCell.关联物品.y][neighborCell.关联物品.x].关联物品 = null;

          if (
            ports.world.dungeon[neighborCell.关联物品.y]?.[neighborCell.关联物品.x]?.类型 ===
            ports.data.itemCellType
          )
            ports.world.dungeon[neighborCell.关联物品.y][neighborCell.关联物品.x].类型 = null;
        }

        ports.world.timers = ports.world.timers.filter((timer) => timer !== neighborCell.关联物品);
      }
      if (neighborCell && neighborCell.环境 === ports.environment.grass && !neighborCell.关联物品) {
        const newFire = createFire({ 强化: item.强化, x: neighborX, y: neighborY }, ports);
        ports.world.placeItem(newFire, neighborX, neighborY);
        ports.world.addLog('火焰在草地上蔓延开来！', '警告');
        break;
      }
    }
  }

  const remainingTurns = item.自定义数据.get('倒计时') - 1;
  item.自定义数据.set('倒计时', remainingTurns);
  if (remainingTurns <= 0) extinguishFireItem(item, ports);
}

/** Fire extinguishing deliberately differs from torch burnout's cell-type cleanup. */
export function extinguishFireItem(item, ports) {
  if (item.x !== null && item.y !== null && ports.world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    ports.world.dungeon[item.y][item.x].关联物品 = null;

    if (ports.world.dungeon[item.y]?.[item.x]?.类型 === ports.data.itemCellType)
      ports.world.dungeon[item.y][item.x].类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((timer) => timer !== item);
  ports.world.draw();
}

/** Torch equip/unequip keeps its timer identity and weather side effects separate from generic slot state. */
export function equipTorch(actor, torch, ports) {
  requireActor(actor, torch, ports);
  const equipped = ports.actor.equipment.equip(actor, torch);
  assertItemOwner(actor, torch);
  if (equipped) {
    if (!ports.world.timers.some((timer) => timer.唯一标识 === torch.唯一标识))
      ports.world.timers.push(torch);
    ports.actor.inventory.thawPotions(actor);
  }
  return equipped;
}

export function unequipTorch(actor, torch, ports) {
  requireActor(actor, torch, ports);
  const unequipped = ports.actor.equipment.unequip(actor, torch);
  assertItemOwner(actor, torch);
  if (unequipped) removeTorchTimer(torch, ports);
  return unequipped;
}

export function useTorch(actor, torch, ports) {
  requireActor(actor, torch, ports);
  if (!torch.已装备) {
    const equip = ports.actor.equipment.getEquip(actor, torch);
    assertItemOwner(actor, torch);
    const equipped = Reflect.apply(equip, torch, [actor]);
    assertItemOwner(actor, torch);
    if (equipped) {
      ports.actor.notify(actor, `装备了 ${torch.名称}`, '成功');
      ports.actor.inventory.refresh(actor);
      ports.actor.equipment.refresh(actor);
      return true;
    }
    ports.actor.notify(actor, '装备槽已满！', '错误');
    return false;
  }
  ports.actor.notify(actor, '火把已装备', '信息');
  return false;
}

export function dropTorch(actor, torch, x, y, ports) {
  requireActor(actor, torch, ports);
  torch.x = x;
  torch.y = y;
  if (
    torch.自定义数据.get('耐久') > 0 &&
    !ports.world.timers.some((timer) => timer.唯一标识 === torch.唯一标识)
  ) {
    ports.world.timers.push(torch);
  }
  return true;
}

export function collectTorch(enterer, torch, actor, ports) {
  if (enterer !== '玩家') return;
  requireActor(actor, torch, ports);
  removeTorchTimer(torch, ports);
  return true;
}

/** Only the world-turn owner supplies actor; every other timer keeps its legacy zero-argument call. */
export function updateTorch(actor, torch, ports) {
  requireActor(actor, torch, ports);
  if (!ports.actor.itemLifecycle.updateCountdown(actor, torch)) return;

  const currentId = torch.唯一标识.toString();
  if (
    !ports.actor.equipment
      .getActive(actor)
      .filter((item) => item != null)
      .some((item) => item.唯一标识.toString() === currentId)
  )
    return;

  // Curses, corrosion and repairs change durability; the countdown only mirrors a completed tick.
  let durability = torch.自定义数据.get('耐久');
  if (durability === undefined) durability = torch.自定义数据.get('倒计时');
  durability--;
  if (!torch.是否被丢弃) {
    torch.x = actor.position.x;
    torch.y = actor.position.y;
  }
  if (ports.world.weather.includes('严寒')) durability--;

  const cell = ports.world.dungeon[torch.y]?.[torch.x];
  if (cell && cell.环境 === ports.environment.grass && ports.world.getRandom() < 0.15) {
    const fire = createFire({ 强化: torch.强化 }, ports);
    ports.world.placeItem(fire, torch.x, torch.y);
    ports.world.addLog('火把点燃了脚下的草地！', '警告');
  }

  const ignitionDirections = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  for (const [dx, dy] of ignitionDirections) {
    const neighborX = torch.x + dx;
    const neighborY = torch.y + dy;
    const neighborCell = ports.world.dungeon[neighborY]?.[neighborX];
    if (neighborCell?.关联物品 instanceof ports.types.bomb) {
      if (ports.world.triggerBomb) ports.world.triggerBomb(neighborCell.关联物品);
      else neighborCell.关联物品.触发爆炸();
    }
    if (neighborCell?.关联物品 instanceof ports.types.woodenFence) {
      neighborCell.关联物品.移除自身();
      const newFire = createFire({ 强化: torch.强化 }, ports);
      ports.world.placeItem(newFire, neighborX, neighborY);
      ports.world.addLog('木栅栏被火焰烧毁了！', '警告');
      return;
    }
    if (
      neighborCell?.关联物品 instanceof ports.types.smoke ||
      neighborCell?.关联物品 instanceof ports.types.smokeBomb
    ) {
      ports.world.igniteSmokeNetwork(neighborCell?.关联物品);
      extinguishTorch(actor, torch, ports);
      return;
    }
  }

  torch.自定义数据.set('倒计时', durability);
  torch.自定义数据.set('耐久', durability);

  if (durability <= 0) extinguishTorch(actor, torch, ports);

  if (torch.已装备) ports.actor.equipment.refresh(actor);
}

export function extinguishTorch(actor, torch, ports) {
  requireActor(actor, torch, ports);
  ports.actor.notify(actor, `${torch.名称} 燃尽熄灭了。`, '信息');

  if (torch.x !== null && torch.y !== null && ports.world.dungeon[torch.y]?.[torch.x]?.关联物品 === torch) {
    ports.world.dungeon[torch.y][torch.x].关联物品 = null;
    ports.world.dungeon[torch.y][torch.x].类型 = null;
  }
  removeTorchTimer(torch, ports);

  if (ports.actor.inventory.has(actor, torch.唯一标识))
    ports.actor.inventory.destroy(actor, torch.唯一标识, true);
  ports.world.draw();
}
