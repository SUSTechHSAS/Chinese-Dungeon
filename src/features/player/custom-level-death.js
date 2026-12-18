export async function processCustomLevelDeath(actor, ports, reason) {
  try {
    const { data, error } = await ports.queryDeathLocations();
    if (error) throw error;

    const left = ports.getViewportLeft();
    const top = ports.getViewportTop();
    const right = ports.getViewportRight();
    const bottom = ports.getViewportBottom();
    const visible = data.filter(
      (point) => point.x >= left && point.x < right && point.y >= top && point.y < bottom,
    );

    ports.uploadDeathLocation(actor);

    if (visible.length > 0) {
      ports.setDeathDisplayActive(true);
      ports.setDeathMarkers(
        visible.map((point) => ({
          x: point.x,
          y: point.y,
          startTime: ports.now() + ports.random() * 300,
        })),
      );

      const animationStart = ports.now();
      const animationDuration = 2500;

      function animateDeathMarkers() {
        const elapsed = ports.now() - animationStart;
        if (elapsed < animationDuration) {
          ports.draw();
          ports.requestFrame(animateDeathMarkers);
        } else {
          ports.setDeathMarkers([]);
          ports.setDeathDisplayActive(false);
          actor.attributes.允许移动--;
          actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
          ports.showDeathPanel(reason);
        }
      }

      ports.requestFrame(animateDeathMarkers);
    } else {
      actor.attributes.允许移动--;
      actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
      ports.showDeathPanel(reason);
    }
  } catch (error) {
    ports.logError(error);
    ports.recordFailureLocation(actor);
    actor.attributes.允许移动--;
    actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
    ports.showDeathPanel(reason);
  }
}
