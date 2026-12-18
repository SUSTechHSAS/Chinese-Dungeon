import {
  bindTutorialReplayNavigation,
  closeTutorialReplayWindow,
  getTutorialReplayWindow,
  renderTutorialReplayPage,
  showTutorialReplayWindow,
} from '../ui/tutorial/replay.js';
import { getLocalActor } from './actor-directory.js';

export function openTutorialReplay(runtime, actor) {
  if (runtime.state.ui.教程提示已显示) runtime.rules.tutorial.关闭教程提示.call(void 0, actor);
  const replayWindow = getTutorialReplayWindow(runtime.platform.document);
  runtime.state.game.当前回放阶段 = 0;
  runtime.rules.tutorial.显示回放教程页.call(void 0, runtime.state.game.当前回放阶段);
  showTutorialReplayWindow(replayWindow);
  actor.attributes.允许移动 += 1;

  bindTutorialReplayNavigation(
    runtime.platform.document,
    () => {
      if (runtime.state.game.当前回放阶段 > 0) {
        runtime.state.game.当前回放阶段 = runtime.rules.tutorial.获取上一个有效阶段.call(
          void 0,
          runtime.state.game.当前回放阶段,
        );
        runtime.rules.tutorial.显示回放教程页.call(void 0, runtime.state.game.当前回放阶段);
      }
    },
    () => {
      const nextStage = runtime.rules.tutorial.获取下一个有效阶段.call(
        void 0,
        runtime.state.game.当前回放阶段,
      );
      if (nextStage !== null && nextStage <= runtime.state.game.最高教程阶段) {
        runtime.state.game.当前回放阶段 = nextStage;
        runtime.rules.tutorial.显示回放教程页.call(void 0, runtime.state.game.当前回放阶段);
      }
    },
  );
}

export function closeTutorialReplay(runtime, actor) {
  closeTutorialReplayWindow(runtime.platform.document, (callback, delay) =>
    runtime.platform.setTimeout.call(void 0, callback, delay),
  );
  actor.attributes.允许移动--;
  actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
}

export function openCurrentLocalTutorialReplay(runtime) {
  return openTutorialReplay(runtime, getLocalActor(runtime));
}

export function closeCurrentLocalTutorialReplay(runtime) {
  return closeTutorialReplay(runtime, getLocalActor(runtime));
}

export function renderTutorialReplayPageWithRuntime(runtime, stage) {
  return renderTutorialReplayPage(
    runtime.platform.document,
    stage,
    (currentStage) => runtime.rules.tutorial.获取教程文本.call(void 0, currentStage),
    () => runtime.state.game.最高教程阶段,
    (currentStage) => runtime.rules.tutorial.获取下一个有效阶段.call(void 0, currentStage),
  );
}
