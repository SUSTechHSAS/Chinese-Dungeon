import { victimAtCell } from './effect-victim.js';

function removeThroughEntity(item, ports) {
  if (typeof item.移除自身 === 'function') Reflect.apply(item.移除自身, item, []);
  else ports.remove(item);
}

/** Resolve player or monster contact while keeping the shared gas item world-owned. */
export function collectPoisonGas(entrant, actor, item, ports) {
  const source = item.自定义数据.get('来源');
  if (
    source === '玩家' &&
    entrant instanceof ports.types.monster &&
    !(ports.types.ghostMonster && entrant instanceof ports.types.ghostMonster)
  ) {
    const StatusEffect = ports.types.statusEffect;
    new StatusEffect(
      '中毒',
      ports.getGasColor(item),
      '☠️',
      item.自定义数据.get('中毒持续'),
      null,
      null,
      entrant,
      item.自定义数据.get('中毒强度'),
    );
    ports.notifications.addLog(`${entrant.类型} 进入了毒气！`, '警告');
  } else if (source === '陷阱' && entrant === '玩家') {
    ports.assertPlayer(actor);
    const victim = victimAtCell(ports.getActors(actor), item.x, item.y);
    if (victim) ports.assertVictim(actor, victim);
    if (victim && ports.getProtection(actor).call(void 0, victim.position, victim)) {
      ports.notifications.addLog('防化服过滤了毒气。', '成功');
      return false;
    }
    const strength = item.自定义数据.get('中毒强度');
    const duration = item.自定义数据.get('中毒持续');
    const StatusEffect = ports.getPlayerStatusEffect(actor);
    new StatusEffect('中毒', ports.getPoisonColor(actor), '☠️', duration, null, null, null, strength);
  }
  return false;
}

export function updatePoisonGas(item, ports) {
  const remaining = item.自定义数据.get('倒计时') - 1;
  item.自定义数据.set('倒计时', remaining);
  if (remaining <= 0) removeThroughEntity(item, ports);
}

export function removePoisonGas(item, ports) {
  if (item.x !== null && item.y !== null && ports.world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    const cell = ports.world.dungeon[item.y][item.x];
    cell.关联物品 = null;
    if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((timer) => timer !== item);
  ports.render();
}
