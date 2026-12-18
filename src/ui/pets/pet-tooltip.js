/** Runtime-free pet tooltip projection. Callbacks keep view policy outside UI text formatting. */
export function formatPetTooltip(pet, getPetName, getItemName) {
  const data = pet.自定义数据;
  const equipment = data.get('装备');
  const weapon = equipment?.武器 ? getItemName(equipment.武器) : '无';
  const armor = equipment?.防具 ? getItemName(equipment.防具) : '无';
  const accessories = [];
  for (let i = 1; i <= (data.get('饰品栏数量') || 0); i++) {
    const item = equipment?.[`饰品${i}`];
    if (item) accessories.push(getItemName(item));
  }
  const accessoryText = accessories.length > 0 ? accessories.join(', ') : '无';
  return [
    `${getPetName()} (等级 ${data.get('等级')})`,
    `类型：${pet.类型}`,
    `品质：${'★'.repeat(pet.品质)}`,
    `生命值: ${data.get('当前生命值')} / ${data.get('最大生命值')}`,
    `武器: ${weapon}`,
    `防具: ${armor}`,
    `饰品: ${accessoryText}`,
    `${pet.效果描述}`,
  ].join('\n');
}
