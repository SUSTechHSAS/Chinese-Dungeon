/** Existing entries keep their position; this is a first-use list, not an LRU queue. */
export function rememberEditorPaletteEntry(ports, instance) {
  const index = ports.recent.findIndex(
    (item) =>
      (item.名称 || item.类型 || item.获取名称()) === (instance.名称 || instance.类型 || instance.获取名称()),
  );
  if (index !== -1) return;
  ports.recent.unshift(instance);
  if (ports.recent.length > ports.actor.equipmentPageSize) ports.recent.pop();
}
