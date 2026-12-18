import { isPlayerContext } from '../../features/player/context.js';

function requireActor(actor, operation) {
  if (!isPlayerContext(actor)) throw new TypeError(`${operation} requires an explicit player actor`);
}

function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function')
    throw new TypeError(`Missing in-game settings capability: ${name}`);
  return ports[name];
}

export function toggleSettingsMenu(actor, ports) {
  requireActor(actor, 'Toggling settings menu');
  const isDeathScreenVisible = requireCapability(ports, 'isDeathScreenVisible');
  const getMenu = requireCapability(ports, 'getMenu');
  const getButton = requireCapability(ports, 'getButton');
  const schedule = requireCapability(ports, 'schedule');
  const adjustMovement = requireCapability(ports, 'adjustMovement');

  if (isDeathScreenVisible(actor)) return;
  const menu = getMenu(actor);
  const resetButton = getButton(actor, '重置关卡按钮');
  const exportButton = getButton(actor, '导出存档按钮');
  const exportCurrentStateButton = getButton(actor, '导出当前状态按钮');
  const copyScreenButton = getButton(actor, '复制画面按钮');

  if (menu.classList.contains('显示')) {
    if (
      ports.closePrivatePause?.(
        actor,
        menu,
        () => {
          menu.classList.remove('显示');
          menu.classList.add('隐藏');
        },
        () => menu.classList.remove('隐藏'),
        300,
      )
    )
      return;
    menu.classList.remove('显示');
    menu.classList.add('隐藏');
    schedule(
      actor,
      () => {
        menu.classList.remove('隐藏');
        adjustMovement(actor, -1);
      },
      300,
    );
    return;
  }

  if (resetButton) resetButton.style.display = ports.isCustomLevel(actor) ? 'block' : 'none';
  if (exportButton) {
    exportButton.style.display = ports.isCustomLevel(actor) ? 'none' : 'block';
    if (ports.isTutorialFloor(actor)) exportButton.style.display = 'none';
    if (ports.getGameState(actor) === '图鉴') exportButton.style.display = 'none';
  }
  if (exportCurrentStateButton) {
    exportCurrentStateButton.style.display =
      ports.getGameState(actor) === '编辑器游玩' && ports.isDeveloperMode(actor) ? 'block' : 'none';
  }
  if (copyScreenButton) {
    copyScreenButton.style.display = ports.isTerminalMode(actor) ? 'block' : 'none';
  }
  menu.classList.remove('隐藏');
  menu.classList.add('显示');
  if (!ports.openPrivatePause?.(actor, menu)) adjustMovement(actor, 1);
}

export function copyTerminalScreen(actor, ports) {
  requireActor(actor, 'Copying the terminal screen');
  const notify = requireCapability(ports, 'notify');
  if (!ports.isTerminalMode(actor)) {
    notify(actor, '此功能仅在命令行模式下可用。', '警告');
    return;
  }

  const viewSize = ports.getViewSize(actor);
  const lines = [];
  for (let y = 0; y < viewSize; y++) {
    let line = '';
    for (let x = 0; x < viewSize; x++) {
      const worldX = ports.getViewportOffsetX(actor) + x;
      const worldY = ports.getViewportOffsetY(actor) + y;
      line += ports.getCellCharacter(actor)(worldX, worldY);
    }
    lines.push(line);
  }

  ports.copyText(actor, lines.join('\n'));
  notify(actor, '当前画面已复制到剪贴板！', '成功');
  ports.closeSettings(actor);
}

export function closeSettingsMenu(actor, ports) {
  requireActor(actor, 'Closing settings menu');
  const menu = requireCapability(ports, 'getMenu')(actor);
  if (
    ports.closePrivatePause?.(
      actor,
      menu,
      () => {
        menu.classList.remove('显示');
        menu.classList.add('隐藏');
      },
      () => menu.classList.remove('隐藏'),
      300,
    )
  )
    return;
  menu.classList.remove('显示');
  menu.classList.add('隐藏');
  ports.schedule(
    actor,
    () => {
      menu.classList.remove('隐藏');
      ports.adjustMovement(actor, -1);
      if (!ports.usesPrivatePause?.(actor))
        actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
    },
    300,
  );
}
