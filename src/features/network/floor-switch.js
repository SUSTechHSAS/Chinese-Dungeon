export function restoreNetworkFloorPortals(ports, getPortalRecords, instances) {
  if (getPortalRecords()) {
    ports.world.所有传送门 = [];
    getPortalRecords().forEach((record) => {
      const item = instances.get(record.唯一标识符串);
      if (item) ports.world.所有传送门.push(item);
    });
  }
}

export function restoreNetworkMonsterStatuses(ports, getSerializedMonsters) {
  ports.world.怪物状态表 = new WeakMap();
  ports.world.所有怪物.forEach((monster) => {
    if (getSerializedMonsters()) {
      const savedMonster = getSerializedMonsters().find(
        (record) => monster.x === record.配置.x && monster.y === record.配置.y,
      );
      if (savedMonster?.状态效果) {
        const status = savedMonster.状态效果;
        new (ports.effects.getStatusType())(
          status.类型,
          status.颜色,
          status.图标,
          status.持续时间,
          status.剩余回合,
          null,
          monster,
          status.强度,
        );
      }
    }
  });
}

export function restoreNetworkPlayerSummons(actor, ports, getSummonIndexes) {
  if (getSummonIndexes()) {
    actor.summons = [];
    getSummonIndexes().forEach((index) => {
      const summon = ports.world.所有怪物[index];
      if (summon && !actor.summons.includes(summon)) actor.summons.push(summon);
    });
  }
}
