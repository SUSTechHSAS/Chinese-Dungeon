export function formatThornBushTooltip(item) {
  return [
    `${item.获取名称()}`,
    `类型：${item.类型}`,
    `剩余时间：${item.自定义数据.get('倒计时')} 回合`,
    `进入伤害：${item.自定义数据.get('伤害')} 点`,
    `减速几率：${(item.自定义数据.get('减速概率') * 100).toFixed(0)}% (${item.自定义数据.get(
      '减速回合',
    )}回合)`,
    `${item.效果描述}`,
  ].join('\n');
}
