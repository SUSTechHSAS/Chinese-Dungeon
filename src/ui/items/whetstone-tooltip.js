import { roundDurability } from '../../features/items/durability.js';
export function formatWhetstoneTooltip(item) {
  return `${item.获取名称()}\n类型：${item.类型}\n品质：${'★'.repeat(
    item.品质,
  )}\n效果：${item.效果描述}\n剩余使用次数：${roundDurability(item.自定义数据.get('耐久'))}`;
}
