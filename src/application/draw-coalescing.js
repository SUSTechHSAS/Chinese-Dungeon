/**
 * 绘制 repaints the whole dungeon. One player step called it about five times (movement, turn,
 * camera, effects), and the render loop and the held-key loop each painted again in the same frame,
 * but the browser shows the canvas only once per frame, so all but one paint per frame were wasted:
 * the largest cost of held-key movement. Calls are coalesced into one paint per frame: inside an
 * animation frame the paint runs after the frame's last callback; a call from an input or timer
 * task paints in the next animation frame, which is when the browser would show it anyway. Nothing
 * reads the main canvas back synchronously, so what the player sees is unchanged.
 */
export function coalesceDraws(draw, platform, queueInGameFrame) {
  let pending = false;
  let receiver;
  const flush = () => {
    pending = false;
    Reflect.apply(draw, receiver, []);
  };
  const coalesced = function 绘制() {
    receiver = this;
    if (pending) return;
    pending = true;
    // The native display loop already owns a frame. Register now: waiting for a browser
    // callback before invalidating the loop would miss its next flush on an idle screen.
    if (queueInGameFrame?.(flush)) return;
    if (platform.inAnimationFrame) platform.afterFrame(flush);
    else platform.requestAnimationFrame(flush);
  };
  /** Paint now, for callers that inspect the canvas right away (render checks, tools). */
  coalesced.immediate = function () {
    return Reflect.apply(draw, this, []);
  };
  return coalesced;
}
