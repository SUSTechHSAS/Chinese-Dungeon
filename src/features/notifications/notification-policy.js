/**
 * Notification admission rules. Presentation and history remain behind ports
 * so callers can replace the runtime-bound UI without changing the policy.
 */
export function showNotification(
  content,
  type = '信息',
  force = false,
  duration = 1500,
  fromServer = false,
  ports,
) {
  if (ports.isMultiplayer() && !fromServer) return;

  ports.addLog(content, type);
  if (!ports.isVisible() && !force) return;

  ports.render(content, type, force, duration);
}
