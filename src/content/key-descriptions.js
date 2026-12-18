/**
 * content/key-descriptions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/key-descriptions';

export function install($game) {
  // Original statement 96, HTML line 7468
  $game.addInitializer(96, function () {
    $game.initialize('热键绑定描述', {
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
    });
  });
}
