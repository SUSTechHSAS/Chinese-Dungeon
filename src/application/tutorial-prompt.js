import { getTutorialText } from '../ui/tutorial/text.js';
import {
  beginTutorialPromptClose,
  displayTutorialPrompt,
  finishTutorialPromptClose,
  getTutorialPromptElements,
  getTutorialPromptWindow,
  hideTutorialPrompt,
} from '../ui/tutorial/prompt.js';
import { getLocalActor } from './actor-directory.js';

function requireLocalActor(runtime, actor, operation) {
  if (actor == null) throw new TypeError(`${operation} requires an explicit actor`);
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError(`${operation} only has the existing local-player capability`);
  }
  return actor;
}

function localActorForLegacyCall(runtime, actor, operation) {
  return actor === undefined ? getLocalActor(runtime) : requireLocalActor(runtime, actor, operation);
}

export function getTutorialTextForRuntime(runtime, stage) {
  const isMobile = runtime.platform.window.innerWidth < 769;
  const icons = {};
  for (const name of ['背包按钮', '装备按钮', 'HUD智能', '互动按钮', '卷轴按钮', '下楼楼梯']) {
    Object.defineProperty(icons, name, {
      get: () => runtime.state.render.图标映射[name],
    });
  }
  return getTutorialText(stage, { isMobile, icons });
}

export function showLocalTutorialPrompt(runtime, actor, force = false) {
  requireLocalActor(runtime, actor, 'Tutorial prompt');
  if (runtime.state.ui.教程提示已显示 && !force) return;

  const { window, content } = getTutorialPromptElements(runtime.platform.document);

  if (runtime.state.game.教程阶段 > runtime.state.game.最高教程阶段) {
    runtime.state.game.最高教程阶段 = runtime.state.game.教程阶段;
  }

  const promptText = runtime.rules.tutorial.获取教程文本.call(void 0, runtime.state.game.教程阶段);

  if (promptText === '未知教程阶段') {
    hideTutorialPrompt(window);
    return;
  }

  displayTutorialPrompt(window, content, promptText);
  actor.attributes.允许移动++;
  runtime.state.ui.教程提示已显示 = true;
}

export function closeLocalTutorialPrompt(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial prompt close');
  const window = getTutorialPromptWindow(runtime.platform.document);
  if (window) {
    beginTutorialPromptClose(window);
    runtime.state.ui.教程提示已显示 = false;
    runtime.platform.setTimeout.call(
      void 0,
      () => {
        finishTutorialPromptClose(window);
        actor.attributes.允许移动 -= 1;
        actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
      },
      300,
    );
  }
}

export function showTutorialPromptFromLegacy(runtime, force = false, actor) {
  return showLocalTutorialPrompt(runtime, localActorForLegacyCall(runtime, actor, 'Tutorial prompt'), force);
}

export function closeTutorialPromptFromLegacy(runtime, actor) {
  return closeLocalTutorialPrompt(runtime, localActorForLegacyCall(runtime, actor, 'Tutorial prompt close'));
}
