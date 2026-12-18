import { shuffleInPlace } from '../../core/shuffle.js';
/** Choose and release a jar's serialized contents without owning entity registration. */
export function setJarItemContent(jar, className, configuration) {
  jar.自定义数据.set('内容物类型', '物品');
  jar.自定义数据.set('内容物类名', className);
  jar.自定义数据.set('内容物配置', configuration);
}

export function decideJarContents(jar, layer, ports) {
  const actualLayer = layer === null || layer === undefined ? (jar.自定义数据.get('随机层数') ?? 999) : layer;
  if (ports.random() < 0.65) {
    jar.自定义数据.set('内容物类型', '怪物');
    const monsterPool = ports.world.monsterPool.普通房间.filter(
      (monster) => monster.最小层 <= actualLayer && monster.类.name !== '大魔法师',
    );
    if (monsterPool.length > 0) {
      const monsterConfiguration = ports.spawning.weightedRandomChoice(
        monsterPool.map((configuration) => ({ 值: configuration, 权重: 1 })),
      );
      jar.自定义数据.set('内容物类名', monsterConfiguration.类.name);
      jar.自定义数据.set('内容物配置', {
        强化: ports.random() < 0.2 + actualLayer * 0.02,
      });
    } else {
      jar.转为物品内容('金币', {
        数量: Math.floor(ports.random() * 10) + 5,
      });
    }
  } else {
    jar.自定义数据.set('内容物类型', '物品');
    const itemPool = Object.values(ports.world.itemPool)
      .flat()
      .filter(
        (item) =>
          item.最小层 <= actualLayer &&
          item.类.name !== '罐子' &&
          item.类.name !== '神秘商人' &&
          item.类.name !== '探险家' &&
          item.类.name !== '物品祭坛' &&
          item.类.name !== '耐久祭坛' &&
          item.类.name !== '背包扩容祭坛' &&
          item.类.name !== '重铸台' &&
          item.类.name !== '折跃门' &&
          item.类.name !== '寻宝戒指' &&
          item.类.name !== '配方卷轴' &&
          item.类.name !== '钥匙' &&
          item.类.name !== '调试工具',
      );
    if (itemPool.length > 0) {
      const itemConfiguration = itemPool[Math.floor(ports.random() * itemPool.length)];
      jar.自定义数据.set('内容物类名', itemConfiguration.类.name);
      jar.自定义数据.set('内容物配置', {
        强化: ports.random() < 0.1 + actualLayer * 0.02,
      });
    } else {
      jar.转为物品内容('金币', {
        数量: Math.floor(ports.random() * 10) + 5,
      });
    }
  }
}

export function breakJarAndReleaseContents(jar, triggeringMonster, actor, ports) {
  if (jar.自定义数据.get('已破碎')) return;

  // A local-only inventory ability exists only when the actual caller supplies its actor.
  const inventory = actor == null ? null : ports.actor.getInventoryCapability(actor);
  jar.自定义数据.set('已破碎', true);

  let jarX = jar.x;
  let jarY = jar.y;
  // A jar handed straight to the player (purchase, reward, recipe) has no map position; v1535 then
  // placed its contents at 地牢[null] and threw. Release them where the collector stands instead.
  if ((jarX === null || jarX === undefined || jarY === null || jarY === undefined) && actor?.position) {
    jarX = actor.position.x;
    jarY = actor.position.y;
  }

  if (jarX !== null && jarY !== null && ports.world.dungeon[jarY]?.[jarX]?.关联物品 === jar) {
    ports.world.dungeon[jarY][jarX].关联物品 = null;
    if (ports.world.dungeon[jarY][jarX].类型 === ports.data.itemCellType)
      ports.world.dungeon[jarY][jarX].类型 = null;
    ports.world.dungeon[jarY][jarX].颜色索引 = ports.data.colorPalette.length;
  }
  if (inventory?.has(jar.唯一标识)) {
    inventory.delete(jar.唯一标识);
    inventory.refresh();
  }

  ports.notifications.display('罐子破碎了！', '警告');
  ports.effects.planCellEffects([{ x: jarX, y: jarY }], 'A52A2A');

  let contentType = jar.自定义数据.get('内容物类型');
  let contentClassName = jar.自定义数据.get('内容物类名');

  if (contentType === '随机' || !contentType) {
    jar.决定罐子内容(jar.自定义数据.get('随机层数'));
    contentType = jar.自定义数据.get('内容物类型');
    contentClassName = jar.自定义数据.get('内容物类名');
  }

  const contentConfiguration = jar.自定义数据.get('内容物配置') || {};

  if (!contentClassName) {
    ports.notifications.addLog('罐子是空的...', '信息');
    ports.effects.draw();
    return;
  }

  const Constructor = ports.registry.constructors[contentClassName];
  if (!Constructor) {
    ports.notifications.addLog(`罐子里的东西不见了 (未知类型: ${contentClassName})`, '错误');
    ports.effects.draw();
    return;
  }

  let releasedItem;
  try {
    releasedItem = new Constructor({
      ...contentConfiguration,
      x: null,
      y: null,
    });
  } catch (error) {
    ports.notifications.addLog(`无法创建罐子内容物 ${contentClassName}: ${error.message}`, '错误');
    ports.effects.draw();
    return;
  }

  let placementX = jarX;
  let placementY = jarY;
  let placed = false;

  const monsterOccupiesJarCell =
    triggeringMonster && triggeringMonster.x === placementX && triggeringMonster.y === placementY;

  if (!monsterOccupiesJarCell && ports.placement.isAvailable(placementX, placementY, false)) {
    if (contentType === '怪物') {
      placed = ports.placement.placeMonster(releasedItem, placementX, placementY);
    } else {
      placed = ports.placement.placeItem(releasedItem, placementX, placementY);
    }
  }

  if (!placed) {
    const directions = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    shuffleInPlace(directions, () => ports.random());
    for (const [dx, dy] of directions) {
      const x = jarX + dx;
      const y = jarY + dy;

      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        ports.placement.isAvailable(x, y, false)
      ) {
        if (contentType === '怪物') {
          placed = ports.placement.placeMonster(releasedItem, x, y);
        } else {
          placed = ports.placement.placeItem(releasedItem, x, y);
        }
        if (placed) {
          placementX = x;
          placementY = y;
          break;
        }
      }
    }
  }

  if (placed) {
    ports.notifications.addLog(
      `从罐子中出现了: ${
        releasedItem.获取名称 ? releasedItem.获取名称() : releasedItem.类型 || contentClassName
      }!`,
      '成功',
    );
    if (contentType === '怪物') {
      releasedItem.状态 = ports.data.activeMonsterState;
      releasedItem.绘制血条();
    }
  } else {
    ports.notifications.addLog('罐子里的东西无处安放，消失了...', '信息');
  }
  ports.effects.draw();
}
