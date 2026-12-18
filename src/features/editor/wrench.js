import {
  applyLocalWrenchRule,
  applyLocalWrenchRules,
  renderLocalWrenchRules,
  initializeLocalWrenchTool,
  openLocalWrenchPanel,
  closeLocalWrenchPanel,
  startLocalWrenchTool,
} from '../../application/editor-wrench.js';

export const id = 'features/editor/wrench';

export function install($game) {
  // Original statement 947, HTML line 57959
  $game.defineFunction('更新扳手规则窗口', function 更新扳手规则窗口() {
    return renderLocalWrenchRules($game);
  });
  // Original statement 948, HTML line 58028
  $game.defineFunction('应用单个扳手规则', function 应用单个扳手规则(entity, rule) {
    return applyLocalWrenchRule($game, entity, rule);
  });
  // Original statement 949, HTML line 58078
  $game.defineFunction('初始化扳手工具', function 初始化扳手工具() {
    return initializeLocalWrenchTool($game);
  });
  // Original statement 950, HTML line 58099
  $game.defineFunction('打开扳手规则窗口', function 打开扳手规则窗口() {
    return openLocalWrenchPanel($game);
  });
  // Original statement 951, HTML line 58139
  $game.defineFunction('关闭扳手规则窗口', function 关闭扳手规则窗口() {
    return closeLocalWrenchPanel($game);
  });
  // Original statement 952, HTML line 58147
  $game.defineFunction('应用扳手规则', function 应用扳手规则(entity, rules) {
    return applyLocalWrenchRules($game, entity, rules);
  });
  // Original statement 953, HTML line 58158
  $game.addInitializer(953, function () {
    startLocalWrenchTool($game);
  });
}
