/**
 * Format the text-display item tooltip without depending on a runtime or actor.
 * The item remains the source of truth for all field and custom-data reads.
 */
export function getTextDisplayTooltip(item) {
  return `【文本展示框】\n内容: ${item.自定义数据.get('内容')}\n字体: ${item.自定义数据.get('字体大小')}px\n颜色: ${item.自定义数据.get('颜色')}`;
}
