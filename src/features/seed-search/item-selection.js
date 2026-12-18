export function selectSeedSearchItems(allItems) {
  const uniqueItems = new Map();
  allItems.forEach((itemDef) => {
    try {
      const instance = new itemDef.类({});
      if (instance.是否正常物品 && !uniqueItems.has(instance.名称) && itemDef.最小层 !== undefined) {
        uniqueItems.set(instance.名称, itemDef);
      }
    } catch (error) {}
  });

  if (!uniqueItems.has('钥匙')) uniqueItems.set('钥匙', { 最小层: 0 });

  return Array.from(uniqueItems.entries()).sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'));
}
