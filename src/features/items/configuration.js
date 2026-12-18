/**
 * The common, ordered prefix of item-copy configurations and v1 item saves.
 * Remaining fields and custom data stay with callers so getters run in the
 * legacy order. Saves name the quantity field 数量; constructors use 堆叠数量.
 */
export function createItemConfiguration(item, quantityKey = '堆叠数量') {
  return {
    类型: item.类型,
    名称: item.名称,
    图标: item.图标,
    品质: item.品质,
    [quantityKey]: item.堆叠数量,
    最大堆叠数量: item.最大堆叠数量,
    颜色索引: item.颜色索引,
    强化: item.强化,
    能否拾起: item.能否拾起,
    是否正常物品: item.是否正常物品,
    是否隐藏: item.是否隐藏,
    是否为隐藏物品: item.是否为隐藏物品,
    效果描述: item.效果描述,
  };
}
