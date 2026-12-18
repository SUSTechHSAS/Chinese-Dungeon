/** Fire-item tooltip formatting is presentation; the entity only keeps its legacy entry. */
export function getFireItemTooltip(item) {
  return [
    `${item.获取名称()}`,
    `类型：${item.类型}`,
    `剩余时间：${item.自定义数据.get('倒计时')} 回合`,
    `${item.效果描述}`,
  ].join('\n');
}
