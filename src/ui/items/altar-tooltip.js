/** Runtime-free presentation for an altar's interaction hint. */
export function getAltarHint(item) {
  if (item.自定义数据.get('已激活')) return `${item.名称}\n力量已经耗尽。`;
  const condition = item.自定义数据.get('激活条件');
  let hint = `${item.名称}\n一个散发着微光的古老祭坛。\n激活条件：`;
  switch (condition) {
    case '献祭生命':
      hint += '献祭生命';
      break;
    case '火焰净化':
      hint += '火焰净化';
      break;
    case '冰霜封印':
      hint += '冰霜封印';
      break;
    case '力量考验':
      hint += `力量考验 (${item.自定义数据.get('当前承受伤害') || 0}/${item.自定义数据.get('需求伤害')})`;
      break;
    case '爆炸冲击':
      hint += '爆炸冲击';
      break;
    case '物品献祭':
      hint += '物品献祭';
      break;
    case '能量灌注':
      hint += `能量灌注 (${item.自定义数据.get('能量消耗')})`;
      break;
    default:
      hint += '未知';
  }
  return hint;
}
