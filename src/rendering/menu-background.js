import {
  animateBackgroundWithRuntime,
  bindMenuBackgroundResizeWithRuntime,
  getMenuBackgroundCanvasWithRuntime,
  getMenuBackgroundContextWithRuntime,
  initParticlesWithRuntime,
  runInitialAnimateBackgroundWithRuntime,
  runInitialParticlesWithRuntime,
  runInitialResizeBackgroundWithRuntime,
  resizeBackgroundCanvasWithRuntime,
} from '../application/menu-background.js';

/**
 * rendering/menu-background
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/menu-background';

export function install($game) {
  // Original statement 1085, HTML line 68678
  $game.addInitializer(1085, function () {
    $game.initialize('backgroundCanvas', getMenuBackgroundCanvasWithRuntime($game));
  });

  // Original statement 1086, HTML line 68679
  $game.addInitializer(1086, function () {
    $game.initialize('bgCtx', getMenuBackgroundContextWithRuntime($game));
  });

  // Original statement 1087, HTML line 68681
  $game.addInitializer(1087, function () {
    $game.initialize('particles', []);
  });

  // Original statement 1088, HTML line 68682
  $game.addInitializer(1088, function () {
    $game.initialize('particleCount', 100);
  });

  // Original statement 1089, HTML line 68684
  $game.defineFunction('resizeBackgroundCanvas', function resizeBackgroundCanvas() {
    return resizeBackgroundCanvasWithRuntime($game);
  });

  // Original statement 1090, HTML line 68689
  $game.defineFunction('initParticles', function initParticles() {
    return initParticlesWithRuntime($game);
  });

  // Original statement 1091, HTML line 68702
  $game.defineFunction('animateBackground', function animateBackground() {
    return animateBackgroundWithRuntime($game);
  });

  // Original statement 1092, HTML line 68723
  $game.addInitializer(1092, function () {
    bindMenuBackgroundResizeWithRuntime($game);
  });

  // 初始化
  // Original statement 1093, HTML line 68729
  $game.addInitializer(1093, function () {
    runInitialResizeBackgroundWithRuntime($game);
  });

  // Original statement 1094, HTML line 68730
  $game.addInitializer(1094, function () {
    runInitialParticlesWithRuntime($game);
  });

  // Original statement 1095, HTML line 68731
  $game.addInitializer(1095, function () {
    runInitialAnimateBackgroundWithRuntime($game);
  });
}
