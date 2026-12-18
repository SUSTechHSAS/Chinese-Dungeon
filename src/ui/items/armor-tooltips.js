export function formatLightningPendantTooltip(item, getBaseTooltip, getCharge) {
  const lines = getBaseTooltip().split('\n');
  const effectDescIndex = lines.findIndex((line) => line.startsWith('效果描述：'));
  if (effectDescIndex !== -1) lines.splice(effectDescIndex, 1);

  const chargeChance = (item.自定义数据.get('充能概率') * 100).toFixed(0);
  const attackBonus = item.自定义数据.get('充能攻击加成值');
  const duration = item.自定义数据.get('充能持续时间');
  const energyRestore = item.自定义数据.get('能量恢复量');
  const currentCharge = getCharge();
  const remaining = currentCharge ? currentCharge.剩余回合 : 0;

  let effectDetails = `效果：拦截落雷消耗 1 耐久。\n`;
  effectDetails += ` ${chargeChance}%几率获得[充能](${duration}回合, +${attackBonus}攻击力)。\n`;
  effectDetails += ` 否则恢复 ${energyRestore} 能量。`;
  if (remaining > 0) effectDetails += `\n 充能剩余：${remaining}回合`;

  let insertIndex = lines.findIndex((line) => line.startsWith('--- 强化效果 ---'));
  if (insertIndex === -1) insertIndex = lines.findIndex((line) => line.startsWith('耐久：'));
  if (insertIndex === -1) insertIndex = lines.length;
  lines.splice(insertIndex, 0, effectDetails);

  return lines.filter(Boolean).join('\n');
}

export function formatPsionicShieldTooltip(item, getBaseTooltip) {
  const lines = getBaseTooltip().split('\n');
  const effectDescIndex = lines.findIndex((line) => line.startsWith('效果描述：'));
  if (effectDescIndex !== -1) lines.splice(effectDescIndex, 1);

  const energyChance = (item.自定义数据.get('能量恢复概率') * 100).toFixed(0);
  const energyRestore = item.自定义数据.get('能量恢复量');
  const dodgeChance = (item.自定义数据.get('闪避触发概率') * 100).toFixed(0);
  const specificEffectLines = [
    `--- 特殊效果 ---`,
    `能量恢复：${energyChance}%几率恢复 ${energyRestore} 点`,
    `灵体闪避：${dodgeChance}%几率完全闪避攻击`,
  ];

  let insertIndex = lines.findIndex((line) => line.startsWith('--- 强化效果 ---'));
  if (insertIndex === -1) insertIndex = lines.findIndex((line) => line.startsWith('耐久：'));
  if (insertIndex === -1) insertIndex = lines.length;
  lines.splice(insertIndex, 0, ...specificEffectLines);

  return lines.filter(Boolean).join('\n');
}
