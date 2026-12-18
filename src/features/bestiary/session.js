/**
 * features/bestiary/session
 * Bestiary mode switches. The catalog refresh, floor identity and personal resources are
 * stated here; window presentation and canvas refresh stay behind explicit capabilities.
 */
import { clearBestiaryLog } from '../../ui/bestiary/session.js';

export function beginBestiaryPartitionSelection(ports) {
  ports.game.游戏状态 = '图鉴选择';
  Reflect.apply(ports.effects.getCollectDefinitions(ports.actor), undefined, []);
}

export function enterBestiaryDungeon(ports, partitionIndex, entriesPerPartition) {
  ports.world.当前层数 = -2 - partitionIndex; // 用负数区分不同分区
  ports.actor.inventoryCapacity = 24;
  ports.world.所有地牢层 = new Map();
  clearBestiaryLog(ports.document);
  ports.actor.attributes.当前生命值 = ports.settings.初始生命值;
  ports.actor.attributes.当前能量值 = ports.settings.初始能量值;

  Reflect.apply(ports.effects.getGenerateDungeon(ports.actor), undefined, [
    partitionIndex,
    entriesPerPartition,
  ]);

  Reflect.apply(ports.effects.getUpdateInventory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateEquipment(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateInterface(ports.actor), undefined, []);
  if (ports.game.已初始化 > 0) Reflect.apply(ports.effects.getAnimationFrame(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getHideMainMenu(ports.actor), undefined, []);
  ports.game.是否为教程层 = false;
  ports.game.最高教程阶段 = 6;
  ports.game.游戏状态 = '图鉴';
  ports.world.地牢生成方式 = 'default';
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `已进入图鉴分区 ${partitionIndex + 1}`,
    '信息',
  ]);
}
