export function getJarTooltip(jar) {
  if (jar.自定义数据.get('已破碎')) return '破碎的罐子';
  const tooltip = `${jar.名称}\n品质：${'★'.repeat(jar.品质)}\n${jar.效果描述}`;
  return tooltip;
}
