export function renderTrackingHint(getTrackingHint, getCount) {
  const hint = getTrackingHint();
  const label = hint.容器元素.querySelector('.hud-label');
  const count = getCount();
  if (count > 3) label.classList.add('怪物数量警告');
  else label.classList.remove('怪物数量警告');
  getTrackingHint().更新({ 内容: `追踪怪物：${count}` });
}
