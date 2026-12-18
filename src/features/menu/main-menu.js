import {
  hideMainMenuContainer,
  hideModeMenuView,
  markGameInProgress,
  prepareMainMenuView,
  prepareModeMenuView,
  renderModeMenuFallback,
} from '../../ui/menu/main-menu-view.js';

function invoke(rule, args = []) {
  return Reflect.apply(rule, undefined, args);
}

export function collectDefinitions(ports) {
  const definitions = invoke(ports.rules.getCatalog());
  ports.state.setItemDefinitions(definitions.items);
  ports.world.setMonsterDefinitions(definitions.monsters);
}

export function showMainMenu(ports) {
  ports.state.setGameMode('主菜单');
  ports.world.getDungeonFloors().clear();
  const menu = prepareMainMenuView(ports.dom);
  ports.state.setDeathShown(false);
  if (typeof ports.platform.optionalGlobal('gsap') === 'undefined') return;

  const gsap = ports.platform.getGsap();
  const timeline = gsap.timeline();
  gsap.set(menu, { autoAlpha: 1 });
  gsap.set('#游戏标题', { autoAlpha: 0, y: -40, scale: 0.5 });
  gsap.set('#菜单选项 .菜单按钮', { autoAlpha: 0, y: 10 });
  timeline
    .to('#游戏标题', {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.5,
      ease: 'expo.out',
      delay: 0.3,
    })
    .to(
      '#菜单选项 .菜单按钮',
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.2,
        stagger: 0.1,
        ease: 'power2.out',
      },
      '-=0.6',
    );
}

export function hideMainMenu(ports) {
  hideMainMenuContainer(ports.dom);
  ports.state.setGameMode('游戏中');
  if (typeof ports.platform.optionalGlobal('gsap') === 'undefined') {
    ports.state.setGameMode('游戏中');
    markGameInProgress(ports.dom);
    return;
  }
  ports.platform.getGsap().to('#主菜单容器', {
    autoAlpha: 0,
    duration: 0.9,
    ease: 'power2.in',
    onComplete: () => {
      markGameInProgress(ports.dom);
    },
  });
}

export function showModeMenu(ports) {
  const menu = prepareModeMenuView(ports.dom);
  if (typeof ports.platform.optionalGlobal('gsap') === 'undefined') {
    renderModeMenuFallback(ports.dom, menu);
    return;
  }
  const gsap = ports.platform.getGsap();
  const timeline = gsap.timeline();
  gsap.set(menu, { autoAlpha: 0 });
  gsap.set('#游戏模式标题', { autoAlpha: 0, y: -30 });
  gsap.set('#游戏模式选项 .菜单按钮, #返回主菜单按钮', { autoAlpha: 0, y: 20 });
  timeline
    .to(menu, { autoAlpha: 1, duration: 0.2 })
    .to('#游戏模式标题', { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out' })
    .to(
      '#游戏模式选项 .菜单按钮, #返回主菜单按钮',
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.3,
        stagger: 0.1,
        ease: 'power2.out',
      },
      '-=0.5',
    );
}

export function hideModeMenu(ports) {
  const menu = ports.dom.getModeMenu();
  if (typeof ports.platform.optionalGlobal('gsap') === 'undefined') {
    hideModeMenuView(menu);
    return;
  }
  ports.platform.getGsap().to(menu, {
    autoAlpha: 0,
    duration: 0.3,
    ease: 'power2.in',
    onComplete: () => {
      hideModeMenuView(menu);
    },
  });
}
