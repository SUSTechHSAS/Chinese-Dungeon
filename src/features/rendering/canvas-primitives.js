/** Canvas state helpers are pure over the supplied context/cache ports. */

export function setFill(ctx, value) {
  if (ctx.__fill !== value) {
    ctx.fillStyle = value;
    ctx.__fill = value;
  }
}

export function setStroke(ctx, value) {
  if (ctx.__stroke !== value) {
    ctx.strokeStyle = value;
    ctx.__stroke = value;
  }
}

export function setLineWidth(ctx, value) {
  if (ctx.__lw !== value) {
    ctx.lineWidth = value;
    ctx.__lw = value;
  }
}

export function setFont(ctx, value) {
  if (ctx.__font !== value) {
    ctx.font = value;
    ctx.__font = value;
  }
}

export function setAlign(ctx, align, baseline) {
  if (ctx.__align !== align) {
    ctx.textAlign = align;
    ctx.__align = align;
  }
  if (ctx.__base !== baseline) {
    ctx.textBaseline = baseline;
    ctx.__base = baseline;
  }
}

export function setShadow(ctx, color = 'transparent', blur = 0, offsetX = 0, offsetY = 0) {
  if (ctx.__shadowC !== color) {
    ctx.shadowColor = color;
    ctx.__shadowC = color;
  }
  if (ctx.__shadowB !== blur) {
    ctx.shadowBlur = blur;
    ctx.__shadowB = blur;
  }
  if (ctx.__shadowX !== offsetX) {
    ctx.shadowOffsetX = offsetX;
    ctx.__shadowX = offsetX;
  }
  if (ctx.__shadowY !== offsetY) {
    ctx.shadowOffsetY = offsetY;
    ctx.__shadowY = offsetY;
  }
}

export function getFontPresets(cellSize, state) {
  if (state.lastSize === cellSize && state.cache) return state.cache;
  const round = (value) => Math.round(value);
  state.cache = {
    mono: `${cellSize}px 'Courier New', monospace`,
    monoBold: `bold ${round(cellSize * 0.9)}px 'Courier New', monospace`,
    arrowMono: `${round(cellSize * 0.7)}px 'Courier New', monospace`,
    arrowSans: `${round(cellSize * 0.7)}px Arial`,
    smallSans: `${round(cellSize * 0.4)}px Arial`,
    badge: `bold ${round(cellSize * 0.25)}px "Microsoft YaHei", sans-serif`,
    emojiOf: (size) => `${round(size)}px color-emoji`,
    yaheiOf: (size) => `${round(size)}px "Microsoft YaHei", sans-serif`,
  };
  state.lastSize = cellSize;
  return state.cache;
}

export function syncCtxCacheToReal(ctx) {
  // Called before every icon. Fixed fields avoid rebuilding/iterating a table while retaining
  // every live read, including the second real-property read on a mismatch. Never hoist these
  // values across a setter, save/restore, resize, reentrant callback or another context.
  if (ctx.__fill !== ctx.fillStyle) ctx.__fill = ctx.fillStyle;
  if (ctx.__stroke !== ctx.strokeStyle) ctx.__stroke = ctx.strokeStyle;
  if (ctx.__lw !== ctx.lineWidth) ctx.__lw = ctx.lineWidth;
  if (ctx.__font !== ctx.font) ctx.__font = ctx.font;
  if (ctx.__align !== ctx.textAlign) ctx.__align = ctx.textAlign;
  if (ctx.__base !== ctx.textBaseline) ctx.__base = ctx.textBaseline;
  if (ctx.__shadowC !== ctx.shadowColor) ctx.__shadowC = ctx.shadowColor;
  if (ctx.__shadowB !== ctx.shadowBlur) ctx.__shadowB = ctx.shadowBlur;
  if (ctx.__shadowX !== ctx.shadowOffsetX) ctx.__shadowX = ctx.shadowOffsetX;
  if (ctx.__shadowY !== ctx.shadowOffsetY) ctx.__shadowY = ctx.shadowOffsetY;
}
