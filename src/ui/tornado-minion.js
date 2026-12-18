import { removeMonsterHealthBar } from './monster-health-bar.js';

export function hideTornadoHealthBar(monster) {
  if (monster.血条元素) monster.血条元素.style.display = 'none';
}

export const removeTornadoHealthBar = removeMonsterHealthBar;
