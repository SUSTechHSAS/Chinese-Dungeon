import { victimAtCell } from './effect-victim.js';

function removeThroughEntity(item, ports) {
  if (typeof item.移除自身 === 'function') Reflect.apply(item.移除自身, item, []);
  else ports.remove(item);
}

export function collectPoisonLiquid(actor, entrant, item, ports) {
  if (entrant !== '玩家') return false;
  ports.assertPlayer(actor);

  const victim = victimAtCell(ports.getActors(actor), item.x, item.y);
  if (!victim || item.x !== victim.position.x || item.y !== victim.position.y) return false;
  ports.assertVictim(actor, victim);

  if (ports.getProtection(actor).call(void 0, victim.position, victim)) {
    ports.notify(actor, '防化服抵挡了毒液！', '成功');
    removeThroughEntity(item, ports);
    return false;
  }

  const StatusEffect = ports.getStatusEffectType(actor);
  new StatusEffect(
    '中毒',
    ports.getPoisonColor(actor, item),
    '☠️',
    item.自定义数据.get('中毒持续'),
    null,
    null,
    null,
    item.自定义数据.get('中毒强度'),
  );
  if (typeof ports.logFor === 'function') ports.logFor(actor, '你踩到了毒液，中毒了！', '错误');
  else ports.log('你踩到了毒液，中毒了！', '错误');
  removeThroughEntity(item, ports);
  return false;
}

export function updatePoisonLiquid(item, ports) {
  const remaining = item.自定义数据.get('倒计时');
  if (remaining <= 0) removeThroughEntity(item, ports);
  else item.自定义数据.set('倒计时', remaining - 1);
}

export function removePoisonLiquid(item, ports) {
  if (item.x !== null && item.y !== null && ports.world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    const cell = ports.world.dungeon[item.y][item.x];
    cell.关联物品 = null;
    if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((timer) => timer !== item);
  ports.render();
}

export function registerPoisonLiquid(item, configuration, ports) {
  if (ports.world.timers.some((timer) => timer.唯一标识 === item.唯一标识)) return;
  if (ports.world.gameState === '地图编辑器') {
    if (configuration?.玩家放置) item.玩家放置 = configuration.玩家放置;
    return;
  }
  ports.world.timers.push(item);
}
