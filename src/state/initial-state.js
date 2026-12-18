import { createPlayerAttributes, createEditorState, createCustomGameSettings } from './defaults.js';
import { createGlobalSettings } from './global-settings.js';

/**
 * state/initial-state
 * Contiguous initialization phases preserve legacy evaluation order.
 * Shared value factories are defined in defaults.js.
 */
export const id = 'state/initial-state';

export function install($game) {
  // 全局变量
  $game.addInitializer(51, function () {
    $game.initialize('地牢', []);

    $game.initialize('房间列表', []);

    $game.initialize('临时测试', false);

    $game.initialize('玩家距离图', []);

    $game.initialize('isSifting', false);

    $game.initialize('当前天气效果', []);

    $game.initialize('编辑器剪贴板', null);

    $game.initialize('是否是自定义关卡', false);

    $game.initialize('上次放置的传送带', null);

    $game.initialize('上次放置的箭头', null);

    $game.initialize('上次放置的开关脉冲器', null);

    $game.initialize('上次放置的隐形毒气陷阱', null);

    $game.initialize('绿紫开关状态', '绿');

    $game.initialize('跳过怪物回合剩余次数', 0);

    $game.initialize('当前关卡存档数据字符串', null);

    $game.initialize('玩家装备', new Map());

    $game.initialize('玩家', { x: 0, y: 0 });

    $game.initialize('材质', {
      木质: '木质',
      铁质: '铁质',
      玻璃: '玻璃',
      铜质: '铜质',
      金质: '金质',
      普通: '普通',
    });

    $game.initialize('玩家死亡次数', 0);

    $game.initialize('红蓝开关状态', '红');

    $game.initialize('小地图Ctx', undefined);

    $game.initialize('小地图缩放', 3);

    $game.initialize('小地图Offset', 10);

    $game.initialize('视口偏移X', 0);
    $game.initialize('视口偏移Y', 0);

    $game.initialize('跟踪玩家怪物数', 0);

    $game.initialize(
      '房间地图',
      Array($game.state.world.地牢大小)
        .fill()
        .map(() => Array($game.state.world.地牢大小).fill(-1)),
    );

    $game.initialize('上锁房间列表', []);

    $game.initialize('已访问房间', new Set());

    $game.initialize('显示HUD计时器', null);

    $game.initialize('玩家正在传送', false);

    $game.initialize('所有传送门', []);

    $game.initialize('hud模式', '默认');

    $game.initialize('背包可见', false);

    $game.initialize('玩家背包', new Map());

    $game.initialize('最大背包容量', 12);

    $game.initialize('门实例列表', new Map());

    $game.initialize('通知队列', []);

    $game.initialize('移动历史', []);

    $game.initialize('传送点列表', []);

    $game.initialize('最大传送点数量', 5);

    $game.initialize('上次移动', 0);

    $game.initialize('移动状态', {
      up: false,
      down: false,
      left: false,
      right: false,
    });

    $game.initialize('hud显示', false);

    $game.initialize('界面可见性', {
      hud: false,
      背包: false,
    });

    $game.initialize('游戏设置', {
      热键绑定: {
        等待: ' ',
        装备槽1: '1',
        装备槽2: '2',
        装备槽3: '3',
        装备槽4: '4',
        装备槽5: '5',
        装备槽6: '6',
        装备槽7: '7',
        切换HUD: 'q',
        背包: 'e',
        日志: 'g',
        互动: 'f',
        导出存档: 'z',
        传送菜单: 't',
        装备页上一页: 'j',
        装备页下一页: 'k',
        自杀: 'u',
        重置关卡: 'r',
        配方书: 'c',
        编辑器游玩: 'h',
        编辑器删除工具: 'b',
        编辑器撤销: 'z',
        编辑器重做: 'y',
        编辑器确认: 'Enter',
        大地图: 'm',
      },
      热键绑定描述: {
        等待: '等待/休息',
        装备槽1: '使用装备1',
        装备槽2: '使用装备2',
        装备槽3: '使用装备3',
        装备槽4: '使用装备4',
        装备槽5: '使用装备5',
        装备槽6: '使用装备6',
        装备槽7: '使用装备7',
        切换HUD: '切换HUD',
        背包: '打开/关闭背包',
        日志: '打开/关闭日志',
        互动: '互动/攻击',
        导出存档: '导出存档',
        传送菜单: '传送菜单',
        装备页上一页: '装备页(上)',
        装备页下一页: '装备页(下)',
        自杀: '自杀',
        重置关卡: '重置关卡',
        配方书: '打开配方书',
        编辑器游玩: '开始游玩',
        编辑器删除工具: '选择删除工具',
        编辑器撤销: '撤销 (Ctrl/Cmd)',
        编辑器重做: '重做 (Ctrl/Cmd+Shift)',
        编辑器确认: '确认/应用',
        大地图: '打开/关闭大地图',
      },
      方向键大小: 13,
      显示方向键: true,
      禁用点击移动: false,
      手机模式: false,
      动画模式: false,
      emoji风格: 'microsoft-3D-fluent',
      emojiCDN是否可用: true,
      命令行模式: false,
      文本模式: false,
      画面增强: false,
      物品光晕: true,
      相机视野大小: 15,
      移动速度: 100,
      小地图大小: 150,
      受伤时击退: false,
      自动移动可打断: true,
      开启音效: false,
      显示伤害文本: true,
    });
  });

  $game.addInitializer(97, function () {
    $game.initialize('随机数状态', 0);

    $game.initialize('玩家正在休息', false);

    $game.initialize('休息定时器', null);

    $game.initialize('等待触摸定时器', null);

    $game.initialize('所有怪物', []);

    $game.initialize('玩家动画状态', { 正在动画: false });

    $game.initialize('当前出战宠物列表', []);

    $game.initialize('当前加载的关卡数据缓存', null);

    $game.initialize('当前关卡ID', null);

    $game.initialize('prng', Math.random);

    $game.initialize('当前游戏种子', null);

    $game.initialize('玩家职业', null);

    $game.initialize('怪物生成概率', 0.7);

    $game.initialize('最大怪物数', 5);

    $game.initialize('玩家初始位置', { x: 0, y: 0 });

    $game.initialize('已使用存档点', false);

    $game.initialize('死亡界面已显示', false);

    $game.initialize('单击移动定时器', null);

    $game.initialize('开始移动定时器', null);

    $game.initialize('长按移动', false);

    $game.initialize('当前激活卷轴列表', new Set());

    $game.initialize('移动间隔', 100);

    $game.initialize('首次移动延迟', 250);

    $game.initialize('最后移动时间', 0);

    $game.initialize('移动定时器', null);

    $game.initialize('教程阶段', 0);

    $game.initialize('教程提示已显示', false);

    $game.initialize('是否为教程层', false);

    $game.initialize('扳手规则集', { 1: [], 2: [], 3: [] });

    $game.initialize('当前扳手快捷槽', '1');

    $game.initialize('待绘制死亡标记', []);

    $game.initialize('宠物状态表', new WeakMap());

    $game.initialize('玩家属性', createPlayerAttributes());

    $game.initialize('初始玩家属性', createPlayerAttributes());

    $game.initialize('自定义全局设置', createGlobalSettings('initial'));

    $game.initialize('自定义游戏设置', createCustomGameSettings());

    $game.initialize('胜利条件提示元素组', {
      标题: null,
      回合: null,
      伤害: null,
      生命: null,
      死亡: null,
    });

    $game.initialize('玩家总移动回合数', 0);

    $game.initialize('玩家总受到伤害', 0);

    $game.initialize('永久Buffs', {
      已获得效果: new Set(),
    });

    $game.initialize('相机目标X', $game.state.render.视口偏移X);

    $game.initialize('相机目标Y', $game.state.render.视口偏移Y);

    $game.initialize('当前相机X', $game.state.render.视口偏移X);

    $game.initialize('当前相机Y', $game.state.render.视口偏移Y);

    $game.initialize('相机锁定', false);

    $game.initialize('玩家仆从列表', []);

    $game.initialize('相机移动速度', 0.2);

    $game.initialize('显示模式', '装备');

    $game.initialize('日志历史', []);

    $game.initialize('是否显示通知', true);

    $game.initialize('日志面板可见', false);

    $game.initialize('所有计时器', []);

    $game.initialize('玩家状态', []);

    $game.initialize('NPC互动中', false);

    $game.initialize('当前NPC', null);

    $game.initialize('已击杀怪物数', 0);

    $game.initialize('怪物状态表', new WeakMap());

    $game.initialize('彩蛋1触发', undefined);
    $game.initialize('彩蛋2触发', undefined);
    $game.initialize('彩蛋3触发', false);

    $game.initialize('待显示格子特效队列', []);

    $game.initialize('活动DOM特效', []);

    $game.initialize('待显示爆炸范围', []);

    $game.initialize('物品池', undefined);

    $game.initialize('怪物池', undefined);

    $game.initialize('所有物品定义', []);

    $game.initialize('所有怪物定义', []);

    $game.initialize('怪物动画状态', new WeakMap());

    $game.initialize('玩家正在放置障碍物', false);

    $game.initialize('编辑器工具栏模式', '常显');

    $game.initialize('moveQueue', []);

    $game.initialize('isAutoMoving', false);

    $game.initialize('最高教程阶段', 0);

    $game.initialize('当前回放阶段', 0);

    $game.initialize('中文模式', false);

    $game.initialize('游戏状态', '主菜单');

    $game.initialize('编辑器状态', createEditorState());
  });

  $game.addInitializer(175, function () {
    $game.initialize('undoStack', []);

    $game.initialize('redoStack', []);

    $game.initialize('MAX_UNDO_STEPS', 50);

    $game.initialize('编辑器最近使用列表', []);

    $game.initialize('自动回合间隔', 350);

    $game.initialize('上次自动回合时间', 0);

    $game.initialize('玩家正在钩索', false);

    $game.initialize('钩索移动定时器', null);

    $game.initialize('生存挑战激活', false);

    $game.initialize('生存挑战备份单元格', []);

    $game.initialize('物品点击监听器', null);

    $game.initialize('开发者模式', false);

    $game.initialize('versionClickCount', 0);

    $game.initialize('地牢生成方式', 'default');

    $game.initialize('其他玩家列表', []);

    $game.initialize('本地玩家ID', undefined);

    $game.initialize('已揭示洞穴格子', new Set());

    $game.initialize('当前装备页', 0);

    $game.initialize('最大装备页', 3);

    $game.initialize('最大装备槽数量', 24);

    $game.initialize('触摸起始X', 0);

    $game.initialize('触摸移动X', 0);

    $game.initialize('装备栏滑动中', false);

    $game.initialize('装备栏每页装备数', 7);

    $game.initialize('isPinching', false);

    $game.initialize('initialPinchDistance', 0);

    $game.initialize('pinchThreshold', 20);

    $game.initialize('touchStartX', 0);

    $game.initialize('touchStartY', 0);

    $game.initialize('touchCurrentX', 0);

    $game.initialize('touchCurrentY', 0);

    $game.initialize('touchStartTime', 0);

    $game.initialize('isSwiping', false);

    $game.initialize('swipeMoveInterval', null);

    $game.initialize('swipeThreshold', 15);

    $game.initialize('tapTimeThreshold', 75);

    $game.initialize('地图标记', new Map());

    $game.initialize('大地图状态', {
      可见: false,
      缩放等级: 1.0,
      最小缩放: 0.2,
      最大缩放: 5.0,
      平移X: 0,
      平移Y: 0,
      拖拽中: false,
      拖拽起始X: 0,
      拖拽起始Y: 0,
      上次平移X: 0,
      上次平移Y: 0,
      动画帧ID: null,
      悬停信息: null,
      当前查看楼层: 0,
      标记模式: false,
      传送模式: false,
      可能是一个点击: false,
      信息计时器: null,
    });
  });
}
