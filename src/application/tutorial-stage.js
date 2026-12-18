import { getNextTutorialStage, getPreviousTutorialStage } from '../features/tutorial/replay.js';

export function getPreviousTutorialStageForRuntime(runtime, currentStage) {
  return getPreviousTutorialStage(
    (stage) => runtime.rules.tutorial.获取教程文本.call(void 0, stage),
    currentStage,
  );
}

export function getNextTutorialStageForRuntime(runtime, currentStage) {
  return getNextTutorialStage(
    (stage) => runtime.rules.tutorial.获取教程文本.call(void 0, stage),
    currentStage,
  );
}
