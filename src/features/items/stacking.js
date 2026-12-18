export function compareItemData(item, otherData, ports) {
  if (item.自定义数据.size !== otherData.size) return false;

  for (const [key, value] of item.自定义数据) {
    if (!otherData.has(key)) return false;

    const otherValue = otherData.get(key);
    if (typeof value === 'object' && value !== null) {
      const 深度比较 = ports.deepCompare;
      if (!深度比较(value, otherValue)) return false;
    } else if (value !== otherValue) {
      return false;
    }
  }
  return true;
}

export function canStackItem(item, otherItem, ports) {
  if (item.堆叠数量 >= item.最大堆叠数量 || item.堆叠数量 >= ports.maximumStackCount) return false;
  const 基础相同 =
    item.类型 === otherItem.类型 &&
    item.名称 === otherItem.名称 &&
    item.图标 === otherItem.图标 &&
    item.品质 === otherItem.品质 &&
    item.强化 === otherItem.强化 &&
    item.获取名称() === otherItem.获取名称();

  const 数据相同 = item.比较自定义数据(otherItem.自定义数据);
  return 基础相同 && 数据相同;
}
