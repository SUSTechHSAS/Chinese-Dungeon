import { createPlayerAttributes, createEditorState } from '../../state/defaults.js';
import { createGlobalSettings } from '../../state/global-settings.js';
import { fillResetPlayerResources } from '../player/reset.js';
export function prepareGameReset(ports) {
  ports.game.融合区物品 = [null, null, null, null];
  ports.game.融合结果 = null;
  ports.world.传送点列表 = [];
  ports.world.所有怪物.forEach((m) => {
    if (m.绘制血条) m.绘制血条(true);
  });
  ports.world.所有怪物.forEach((怪物) => {
    ports.world.怪物动画状态.delete(怪物);
  });
  ports.world.地牢 = [];
  ports.world.房间列表 = [];
  ports.world.上锁房间列表 = [];
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'petStatuses'), undefined, [new WeakMap()]);

  ports.game.游戏开始时间 = null;
  ports.game.联机开局配置 = null;
  ports.actor.lastDeath = null;
  ports.editor.调试无限生命 = false;
  ports.editor.调试无限能量 = false;
  ports.actor.summons = [];
  ports.world.所有怪物 = [];
  fillResetPlayerResources(ports);
  ports.world.已揭示洞穴格子 = new Set();

  ports.world.所有计时器 = [];
  ports.world.当前天气效果 = [];
  ports.actor.deathCount = 0;
  // Creative-level source and generation mode intentionally survive this reset.
  ports.world.红蓝开关状态 = '红';
  ports.world.绿紫开关状态 = '绿';
}
export function installResetState(ports) {
  ports.game.自定义全局设置 = createGlobalSettings('reset');
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'initialAttributes'), undefined, [
    createPlayerAttributes(),
  ]);
  ports.editor.编辑器状态 = createEditorState();
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'inventory'), undefined, [new Map()]);
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'equipment'), undefined, [new Map()]);
  ports.world.门实例列表 = new Map();
  ports.world.已访问房间 = new Set();
  ports.world.房间地图 = Array(ports.world.地牢大小)
    .fill()
    .map(() => Array(ports.world.地牢大小).fill(-1));
  ports.actor.spawnPosition = { x: 0, y: 0 };
  ports.actor.position.x = 0;
  ports.actor.position.y = 0;
  ports.world.当前层数 = 0; // 不进入教程
}
export function resetRunFlags(ports) {
  ports.actor.movementHistory = [];
  ports.actor.lastMoveDirection = null;
  ports.world.已击杀怪物数 = 0;
  ports.game.NPC互动中 = false;
  ports.game.当前NPC = null;
  ports.ui.死亡界面已显示 = false;
  ports.game.教程阶段 = 0;
  ports.game.最高教程阶段 = 0;
  ports.game.是否为教程层 = false;
  ports.ui.日志历史 = [];
}
export function grantResetDeveloperTool(ports) {
  if (ports.game.开发者模式) {
    try {
      Reflect.apply(ports.effects.getCollectItem(ports.actor), undefined, [
        new ports.types.调试工具({}),
        true,
      ]);
    } catch (e) {}
  }
}
