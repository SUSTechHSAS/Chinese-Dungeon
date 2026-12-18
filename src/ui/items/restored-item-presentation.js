export function restoreItemPresentation(item, ports) {
  if (item.名称 && ports.icons[item.名称]) {
    item.图标 = ports.icons[item.名称];
  }
  if (item instanceof ports.types.药水类 && !(item instanceof ports.types.神秘药水)) {
    item.图标 = ports.icons.药水;
  } else if (item instanceof ports.types.祭坛类) {
    const native = ['祭坛类', '物品祭坛', '耐久祭坛', '背包扩容祭坛'].some(
      (name) =>
        typeof ports.types[name] === 'function' &&
        Object.getPrototypeOf(item) === ports.types[name].prototype,
    );
    if (native && item.自定义数据?.get('已激活') === true) {
      item.图标 = '◎';
      item.颜色索引 = ports.data.颜色表.length;
      item.效果描述 = '祭坛的力量已经耗尽。';
    } else item.图标 = ports.icons.祭坛;
  }
}

export function restoreInvisibleGasTrapPresentation(item, ports) {
  if (item instanceof ports.types.隐形毒气陷阱) {
    item.自定义数据.set('激活后图标', ports.icons.毒气);
  }
}
