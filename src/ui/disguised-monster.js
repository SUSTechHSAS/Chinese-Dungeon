export function drawDisguisedMonsterHealthBar(monster, hiddenHealthBar, drawBaseHealthBar) {
  if (!monster.伪装状态) drawBaseHealthBar(hiddenHealthBar);
  else if (monster.血条元素) monster.血条元素.style.display = 'none';
}
