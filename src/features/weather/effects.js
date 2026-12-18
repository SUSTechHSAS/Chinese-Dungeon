import { getActiveEquipment } from '../player/equipment-query.js';

/** Keep weather dispatch order and re-read the live weather list between phases. */
export function processWeatherEffects(actor, ports) {
  if (ports.world.currentWeather.includes('雷暴')) ports.weather.getThunderstorm().call(void 0, actor);
  if (ports.world.currentWeather.includes('大风')) ports.weather.getWind().call(void 0);
  if (!ports.localIsObserver) {
    if (ports.world.currentWeather.includes('严寒')) ports.weather.getCold().call(void 0, actor);
    else ports.weather.getThawPotions().call(void 0, actor);
  }
  // Other players in this world (application/world-actors.js) freeze and thaw by fire the same way.
  for (const other of ports.otherPlayers?.() ?? []) {
    const otherPorts = ports.forPlayer(other);
    if (ports.world.currentWeather.includes('严寒')) processColdWeatherEffect(other, otherPorts);
    else thawPotions(other, otherPorts);
  }
}

export function isNearFireSource(actor, targetX, targetY, ports) {
  if (targetX === actor.position.x && targetY === actor.position.y) {
    if (actor.statuses.some((status) => status.类型 === '火焰')) return true;
    if (
      getActiveEquipment(actor)
        .filter((item) => item != null)
        .some(
          (equipment) => equipment instanceof ports.types.getTorch() && equipment.自定义数据?.get('耐久') > 0,
        )
    )
      return true;
  }

  const directions = [
    [0, 0],
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [dx, dy] of directions) {
    const x = targetX + dx;
    const y = targetY + dy;
    if (x >= 0 && x < ports.world.dungeonSize && y >= 0 && y < ports.world.dungeonSize) {
      const cell = ports.world.dungeon[y]?.[x];
      const monster = cell?.关联怪物;
      if (cell?.关联物品 instanceof ports.types.getFireItem() && cell.关联物品.自定义数据.get('倒计时') > 0) {
        return true;
      } else if (
        cell?.关联物品 instanceof ports.types.getTorch() &&
        cell.关联物品.自定义数据.get('耐久') > 0 &&
        cell.关联物品.是否被丢弃
      ) {
        return true;
      } else if (monster && ports.world.monsterStatuses.get(monster)?.类型 === '火焰') {
        return true;
      }
    }
  }
  return false;
}

export function thawPotions(actor, ports) {
  let thawed = false;
  actor.inventory.forEach((item) => {
    if (item instanceof ports.types.getPotion() && item.自定义数据.get('是否冻结')) {
      item.自定义数据.set('是否冻结', false);
      thawed = true;
    }
  });
  if (thawed) {
    ports.notifications.getAddLog().call(void 0, '背包里的药水解冻了。', '信息');
    ports.inventory.getUpdateDisplay().call(void 0);
  }
}

export function processColdWeatherEffect(actor, ports) {
  const isNearFire = () =>
    ports.weather.getIsNearFire().call(void 0, actor.position.x, actor.position.y, actor);

  if (!actor.statuses.some((status) => status.类型 === '冻结') && !isNearFire()) {
    if (ports.game.getRandom().call(void 0) < 0.1) {
      const StatusEffect = ports.types.getStatusEffect();
      new StatusEffect('冻结', '#2196F3', ports.view.iceMonsterIcon, 2, null, null, null, 1);
      ports.notifications.getAddLog().call(void 0, '你被严寒冻结了！', '错误');
    }
  }

  let potionFrozen = false;
  actor.inventory.forEach((item) => {
    if (item instanceof ports.types.getPotion() && !item.自定义数据.get('是否冻结')) {
      if (!isNearFire()) {
        item.自定义数据.set('是否冻结', true);
        potionFrozen = true;
        ports.notifications.getAddLog().call(void 0, `${item.获取名称()} 被冻结了！`, '警告');
      }
    }
  });
  if (potionFrozen) ports.inventory.getUpdateDisplay().call(void 0);
  if (isNearFire()) ports.weather.getThawPotions().call(void 0, actor);
}
