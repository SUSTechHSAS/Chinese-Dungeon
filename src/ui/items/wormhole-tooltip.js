export function getWormholeTooltip(item, baseTip) {
  if (!item.自定义数据.get('已触发')) return baseTip;
  if (item.自定义数据.has('目标层数')) {
    const targetFloor = item.自定义数据.get('目标层数');
    return `${baseTip}\n它似乎连接着第 ${targetFloor} 层。`;
  }
  return `${baseTip}\n一个未知的空间连接。`;
}
