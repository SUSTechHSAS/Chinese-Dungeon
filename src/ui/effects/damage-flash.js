function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') throw new TypeError(`Missing damage flash capability: ${name}`);
  return ports[name];
}

export function getDamageFlashElement(document) {
  return document.getElementById('扣血特效');
}

export function triggerDamageFlash(ports) {
  const getEffect = requireCapability(ports, 'getEffect');
  const effect = getEffect();
  effect.style.animation = 'none';
  effect.offsetHeight;
  effect.style.animation = '扣血脉冲 0.8s ease-out';
}
