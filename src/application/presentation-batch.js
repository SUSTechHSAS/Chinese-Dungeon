import { hasOtherPlayers } from './actor-rules.js';
import { withCanvasRectBatch } from '../ui/rendering/canvas-rect-batch.js';

/** Single-player/v1 timing stays unchanged. Multiplayer phases share only their canvas geometry,
 * never gameplay state or cross-runtime/next-frame caches. Headless rules hosts need no canvas.
 */
export function withMultiplayerPresentationBatch(runtime, run) {
  if (!(runtime.session?.protocol?.enabled || hasOtherPlayers(runtime))) return run();
  const canvas = runtime.view?.canvas;
  return canvas ? withCanvasRectBatch(canvas, run) : run();
}
