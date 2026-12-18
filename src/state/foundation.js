/**
 * state/foundation
 * Contiguous initialization phases preserve legacy evaluation order.
 * These phases also own the original canvas and version-label setup.
 */
export const id = 'state/foundation';

export function install($game) {
  $game.addInitializer(0, function () {
    $game.initialize('canvas', $game.platform.document.getElementById('dungeonCanvas'));

    $game.initialize('ctx', $game.view.canvas.getContext('2d'));

    $game.initialize('创意工坊已启用', false);
  });

  // 常量 好吧有些已经变成变量了
  $game.addInitializer(4, function () {
    $game.initialize('单元格大小', 30);

    $game.initialize('已初始化', 2);

    $game.initialize(
      '画布宽度',
      Math.min($game.platform.window.innerWidth - 20, $game.platform.window.innerHeight - 20),
    );

    $game.initialize('画布高度', $game.state.render.画布宽度);

    $game.initialize('房间尺寸范围', [7, 10]);

    $game.initialize('最大房间数', 15);

    $game.initialize('相机显示边长', 15);

    $game.initialize('最大堆叠数', 64);

    $game.initialize('地牢大小', 100);

    $game.initialize('存档版本', 'v1');

    $game.initialize('游戏版本', 1536);

    $game.platform.document.querySelector('.info-version-tag').innerHTML = `v${$game.data.游戏版本}`;

    $game.platform.document.getElementById('版本信息').textContent = `v${$game.data.游戏版本}`;

    $game.initialize('MAX_EMOJI_FETCH_RETRIES', 3);

    $game.initialize('所有天气列表', ['雷暴', '诡魅', '大风', '严寒', '深夜', '深夜']);

    $game.initialize('大风吹动概率', 0.3);

    $game.initialize('互动冷却', false);

    $game.initialize('怪物移动动画时长', 300);

    $game.initialize('数据完整性密钥', 'f_SECRET_KEY_FOR_CHINESE_DUNGEON');

    $game.initialize('调试序列', ['上', '上', '下', '下', '左', '右', '左', '右']);

    $game.initialize('当前层数', 0);

    $game.initialize('所有地牢层', new Map());

    $game.initialize('命令行模式开启', false);
  });

  $game.addInitializer(31, function () {
    $game.initialize('编辑器教程阶段', 0);
  });

  $game.addInitializer(39, function () {
    $game.initialize('颜色名表', ['绿', '蓝', '黄', '品红', '红', '紫']);

    $game.initialize('楼梯图标', {
      下楼: $game.state.render.图标映射.下楼楼梯,
      上楼: $game.state.render.图标映射.上楼楼梯,
    });

    $game.initialize('环境类型', {
      水: '水',
      草地: '草地',
      冰: '冰',
      岩浆: '岩浆',
      血冰: '血冰',
      血水: '血水',
      药水水域: '药水水域',
    });
  });
}
