export function formatThornSeedTooltip(item) {
  return [
    `${item.获取名称()} `,
    `类型：${item.类型}`,
    `品质：${'★'.repeat(item.品质)}`,
    `材质：${item.材质}`,
    `堆叠：${item.堆叠数量} / ${item.最大堆叠数量}`,
    `效果：${item.效果描述}`,
    `荆棘持续：${item.自定义数据.get('荆棘持续时间')} 回合`,
    `进入伤害：${item.自定义数据.get('荆棘伤害')} 点`,
    `减速几率：${(item.自定义数据.get('减速概率') * 100).toFixed(0)}% (${item.自定义数据.get(
      '减速回合',
    )}回合)`,
  ].join('\n');
}
