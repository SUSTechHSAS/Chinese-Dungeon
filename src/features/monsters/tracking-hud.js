/**
 * features/monsters/tracking-hud
 * The tracking hint only mirrors the personal counter; the container belongs to the HUD.
 */
import { renderTrackingHint } from '../../ui/hud/tracking-hint.js';

/** More than three trackers switches the label into its warning style. */
export function updateTrackingHint(ports) {
  if (ports.headless) return;
  renderTrackingHint(
    () => ports.data.怪物追踪提示,
    () => ports.actor.trackingMonsterCount,
  );
}
