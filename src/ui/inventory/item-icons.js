export function refreshInventoryItemIcons(ports) {
  const items = ports.document.querySelectorAll('#背包物品栏 .物品条目, .装备栏 .物品条目');

  items.forEach((element) => {
    const item = element.__物品实例;
    if (!item) return;

    const icon = element.querySelector('.物品图标');
    if (!icon) return;

    const key = item.显示图标 || item.名称;
    icon.innerHTML = ports.getIconHTML().call(void 0, key);

    if (
      !ports.getSettings().文本模式 &&
      ports.getSettings().emoji风格 !== 'local' &&
      ports.getSettings().emojiCDN是否可用
    ) {
      const image = icon.querySelector('img');
      if (image) {
        image.style.filter = `drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5)) drop-shadow(0 0 8px ${item.颜色表[item.颜色索引]})`;
      }
    } else {
      icon.style.color = item.颜色表[item.颜色索引];
      icon.style.textShadow = `0 0 8px ${item.颜色表[item.颜色索引]}`;
    }
  });
}
