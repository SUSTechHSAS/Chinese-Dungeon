export function formatEnergyFurnaceTooltip(item, getBaseTooltip) {
  let baseTooltip = getBaseTooltip();
  baseTooltip = baseTooltip.replace(/堆叠：.*\n/, '');
  const energyCost = item.自定义数据.get('能量消耗');
  const repairRatio = (item.自定义数据.get('修复比例') * 100).toFixed(0);
  const fixedRepair = item.自定义数据.get('固定修复量');

  return [
    baseTooltip,
    `---`,
    `能量消耗：${energyCost}`,
    `修复效果：恢复最大耐久${repairRatio}% (至少${fixedRepair}点)`,
  ].join('\n');
}
