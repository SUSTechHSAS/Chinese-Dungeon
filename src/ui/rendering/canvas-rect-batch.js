const batches = new WeakMap();

/** One synchronous presentation batch only. Nothing is retained between turns/frames or timers. */
export function withCanvasRectBatch(canvas, run) {
  if (batches.has(canvas)) return run();
  batches.set(canvas, {});
  try {
    return run();
  } finally {
    batches.delete(canvas);
  }
}

/** Read-before-write batching prevents each absolute-positioned effect from forcing a new layout.
 * Canvas intrinsic/inline resizing inside a batch invalidates its snapshot; the next batch always
 * measures anew, including scroll, responsive/container resize and replaced canvas elements.
 */
export function readCanvasRect(canvas) {
  const batch = batches.get(canvas);
  if (!batch) return canvas.getBoundingClientRect();
  const width = canvas.width,
    height = canvas.height,
    style = canvas.style?.cssText;
  if (!batch.rect || batch.width !== width || batch.height !== height || batch.style !== style) {
    batch.rect = canvas.getBoundingClientRect();
    batch.width = width;
    batch.height = height;
    batch.style = style;
  }
  return batch.rect;
}
