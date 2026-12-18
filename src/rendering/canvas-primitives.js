import {
  setAlign as setAlignRule,
  setFill as setFillRule,
  setFont as setFontRule,
  setLineWidth as setLineWidthRule,
  setShadow as setShadowRule,
  setStroke as setStrokeRule,
  syncCtxCacheToReal,
} from '../features/rendering/canvas-primitives.js';
import { getFontPresetsWithRuntime } from '../application/canvas-primitives.js';

export const id = 'rendering/canvas-primitives';

export function install($game) {
  // Original statement 536; source retained in content-manifest.json
  $game.defineFunction('setFill', function setFill(ctx, v) {
    return setFillRule(ctx, v);
  });

  // Original statement 537; source retained in content-manifest.json
  $game.defineFunction('setStroke', function setStroke(ctx, v) {
    return setStrokeRule(ctx, v);
  });

  // Original statement 538; source retained in content-manifest.json
  $game.defineFunction('setLineWidth', function setLineWidth(ctx, v) {
    return setLineWidthRule(ctx, v);
  });

  // Original statement 539; source retained in content-manifest.json
  $game.defineFunction('setFont', function setFont(ctx, v) {
    return setFontRule(ctx, v);
  });

  // Original statement 540; source retained in content-manifest.json
  $game.defineFunction('setAlign', function setAlign(ctx, align, base) {
    return setAlignRule(ctx, align, base);
  });

  // Original statement 541; source retained in content-manifest.json
  $game.defineFunction('setShadow', function setShadow(ctx, color = 'transparent', blur = 0, ox = 0, oy = 0) {
    return setShadowRule(ctx, color, blur, ox, oy);
  });

  // Original statement 542; source retained in content-manifest.json
  $game.addInitializer(542, function () {
    $game.initialize('字体预设', { lastSize: -1, cache: null });
  });

  // Original statement 543; source retained in content-manifest.json
  $game.defineFunction('获取字体预设', function 获取字体预设(单元格大小) {
    return getFontPresetsWithRuntime($game, 单元格大小);
  });

  // Original statement 544; source retained in content-manifest.json
  $game.defineFunction('同步Ctx缓存到真实值', function 同步Ctx缓存到真实值(ctx) {
    return syncCtxCacheToReal(ctx);
  });
}
