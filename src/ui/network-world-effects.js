function applyGridEffectEvent(ports, event) {
  ports.effects.getPlanGridEffect().call(void 0, event.路径, event.颜色, event.间隔);
}

export function applyGridEffectEvents(ports, events) {
  events.forEach((event) => applyGridEffectEvent(ports, event));
}

export function applyGridEffectMessage(ports, event) {
  applyGridEffectEvent(ports, event);
}

export function enqueueExplosionEvents(ports, events) {
  events.forEach((event) => {
    ports.pendingExplosionAreas.push({
      范围: event.范围,
      爆炸范围: event.爆炸点列表,
    });
  });
}
