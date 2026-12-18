/** Player-independent rules for the pressure, color, and block parts of switch puzzles. */
export function getColorSwitchPaletteIndex(colors, indices, getState) {
  return indices[getState() === colors[0] ? 0 : 1];
}

export function interactWithColorSwitch(actor, item, use) {
  if (actor.position.x !== item.x || actor.position.y !== item.y) return false;
  use.call(item);
  return true;
}

export function useColorSwitch(item, colors, ports) {
  const durability = item.自定义数据.get('耐久');
  if (durability === 0) return true;
  if (durability > 0) {
    item.自定义数据.set('耐久', durability - 1);
    if (item.自定义数据.get('耐久') <= 0) {
      ports.notify(`${item.名称} 的能量耗尽了！`, '警告');
    }
  }
  ports.setState(ports.getState() === colors[0] ? colors[1] : colors[0]);
  ports.log(`开关已切换为 ${ports.getState() === colors[0] ? colors[0] : colors[1]}色 状态！`, '信息');
  ports.onToggle(item);
  return true;
}

/** Scan row-major, then fire pulse groups by distance; range stays live between groups. */
export function propagateSwitchChange(source, ports, visitCell) {
  const groups = new Map();
  for (let y = 0; y < ports.getSize(); y++) {
    for (let x = 0; x < ports.getSize(); x++) {
      const cell = ports.getCell(x, y);
      const item = cell?.关联物品;
      const pulser = ports.isPulser(item);
      if (pulser) {
        const distance = Math.abs(x - source.x) + Math.abs(y - source.y);
        if (!groups.has(distance)) groups.set(distance, []);
        groups.get(distance).push(item);
      }
      visitCell(item, cell, x, y, pulser);
    }
  }
  for (const distance of [...groups.keys()].sort((a, b) => a - b)) {
    if (distance > source.自定义数据.get('广播距离')) continue;
    for (const pulser of groups.get(distance)) {
      if (!pulser.正在触发) pulser.触发脉冲();
    }
  }
}

/** Red/blue pulse, creature-push, and conveyor ordering is intentionally distinct. */
export function applyRedBlueSwitchToggle(source, ports) {
  const activeBlock = ports.getSwitchState('redBlue') === '红' ? '红砖块' : '蓝砖块';
  const conveyors = [];
  propagateSwitchChange(source, ports, (item, cell, x, y) => {
    if (ports.isConveyor(item)) conveyors.push(item);
    if (cell?.关联物品?.名称 === activeBlock && cell.关联怪物) ports.pushCreature(x, y);
  });
  const reverse = { N: 'S', S: 'N', E: 'W', W: 'E' };
  for (const belt of conveyors) {
    const direction = belt.自定义数据.get('方向');
    if (belt.自定义数据.get('开关控制')) belt.自定义数据.set('方向', reverse[direction]);
  }
  ports.draw();
}

/** Green/purple keeps the mutually-exclusive pulse, switch, block, and wall branches. */
export function applyGreenPurpleSwitchToggle(source, switchType, ports) {
  const activeBlock = ports.getSwitchState('greenPurple') === '绿' ? '绿砖块' : '紫砖块';
  propagateSwitchChange(source, ports, (item, cell, x, y, pulser) => {
    if (pulser) return;
    if (item instanceof switchType && item.图标 !== '切') {
      item.图标 = ports.getSwitchState('greenPurple') === '绿' ? '🟢' : '🟣';
    } else if (cell?.关联物品?.名称 === activeBlock && cell.关联怪物) {
      ports.pushCreature(x, y);
    } else if (item instanceof ports.getScrollWallType() && item.图标 !== '停') {
      item.图标 = ports.getSwitchState('greenPurple') === '绿' ? '🚫' : '';
    }
  });
  ports.updateViewport();
}

export function triggerPressureSwitch(pressureSwitch, isActive, ports) {
  const switchFamily = pressureSwitch.自定义数据.get('关联开关');
  let targetState;

  if (isActive) {
    const previousState = ports.getSwitchState(switchFamily === '红蓝' ? 'redBlue' : 'greenPurple');
    pressureSwitch.自定义数据.set('压下前状态', previousState);
    targetState = pressureSwitch.自定义数据.get('激活状态');
  } else {
    const resetState = pressureSwitch.自定义数据.get('复原状态');
    if (resetState === '不变') {
      targetState = pressureSwitch.自定义数据.get('压下前状态');
      if (!targetState) return;
    } else {
      targetState = resetState;
    }
  }

  let changed = false;
  if (switchFamily === '红蓝') {
    if (ports.getSwitchState('redBlue') !== targetState) {
      ports.setSwitchState('redBlue', targetState);
      changed = true;
    }
  } else if (switchFamily === '绿紫') {
    if (ports.getSwitchState('greenPurple') !== targetState) {
      ports.setSwitchState('greenPurple', targetState);
      changed = true;
    }
  }

  if (!changed) return;
  ports.notify(`${switchFamily}开关已${isActive ? '压下' : '复原'}为 ${targetState}！`, '信息');

  const activeBlock =
    switchFamily === '红蓝'
      ? ports.getSwitchState('redBlue') === '红'
        ? '红砖块'
        : '蓝砖块'
      : ports.getSwitchState('greenPurple') === '绿'
        ? '绿砖块'
        : '紫砖块';

  for (let y = 0; y < ports.getSize(); y++) {
    for (let x = 0; x < ports.getSize(); x++) {
      const cell = ports.getCell(x, y);
      const item = cell?.关联物品;
      if (ports.isPulser(item)) item.更新倒计时();
      if (ports.isConveyor(item)) {
        const direction = item.自定义数据.get('方向');
        if (item.自定义数据.get('开关控制')) {
          const reverse = { N: 'S', S: 'N', E: 'W', W: 'E' };
          item.自定义数据.set('方向', reverse[direction]);
        }
      }
      if (cell?.关联物品?.名称 === activeBlock && cell.关联怪物) ports.pushCreature(x, y);
    }
  }
  ports.updateViewport();
  ports.draw();
}

export function switchBlockBlocksMonster(color, state) {
  return state === color;
}

export function switchBlockIsHidden(color, state) {
  return state !== color;
}

export function switchBlockCanBeCollected() {
  return false;
}

/** Scroll walls are fixed barriers unless their green/purple control is open. */
export function isScrollWallBlockingSight(item, greenPurpleState) {
  if (item.自定义数据.get('开关控制')) return greenPurpleState !== '紫';
  return true;
}
