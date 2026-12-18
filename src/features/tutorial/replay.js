export function getPreviousTutorialStage(getTutorialText, currentStage) {
  let previousStage = currentStage;
  do {
    if (previousStage === 2.5) previousStage = 2;
    else previousStage = Math.floor(previousStage - 1);
  } while (previousStage > 0 && getTutorialText(previousStage) === '未知教程阶段');
  return Math.max(0, previousStage);
}

export function getNextTutorialStage(getTutorialText, currentStage) {
  let nextStage = currentStage;
  do {
    if (nextStage === 2) nextStage = 2.5;
    else nextStage = Math.ceil(nextStage + 1);
  } while (getTutorialText(nextStage) === '未知教程阶段' && nextStage <= 6);
  return nextStage <= 6 ? nextStage : null;
}
