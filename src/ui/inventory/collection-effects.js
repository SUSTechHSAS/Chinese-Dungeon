function getPool(ports, type) {
  return type === '滤镜' ? ports.pool.getFilterPool() : ports.pool.getTextPool();
}

export function acquireCollectionEffectElement(ports, type) {
  const pool = getPool(ports, type);
  const element = pool.pop();
  if (element) return element;
  const created = ports.platform.getDocument().createElement('div');
  created.className = type === '滤镜' ? '收集特效-滤镜' : '收集特效';
  return created;
}

export function recycleCollectionEffectElement(ports, element, type) {
  element.remove();
  const pool = getPool(ports, type);
  pool.push(element);
}

function displayPlan(ports, plan, manage) {
  const element = ports.rules.getAcquireElement().call(void 0, plan.type);
  const recycleType = plan.channel === 'chinese' ? '文本' : plan.type;
  const handle = manage?.(element, recycleType);
  const complete = handle?.stop ?? (() => ports.rules.getRecycleElement().call(void 0, element, recycleType));
  element.style.setProperty('--辉光颜色', plan.color);

  if (plan.type === '文本') element.style.color = plan.color;
  if (plan.channel === 'chinese') element.textContent = plan.getText();
  else element.innerHTML = plan.html;
  // Both glow layers follow the actual rendered glyph, including icon-map substitutions.
  if (plan.type === '文本' && element.dataset) element.dataset.glowGlyph = element.textContent;
  ports.platform.getDocument().body.appendChild(element);
  ports.dom.on(element, 'animationend', complete, { once: true });
  return handle;
}

/** Keep the ordinary two-argument rule's rendering and undefined return unchanged. */
export function displayCollectionEffect(ports, plan) {
  displayPlan(ports, plan);
}

/** Same pooled element and CSS animation, with an explicit lifetime only for network replay. */
export function displayManagedCollectionEffect(ports, plan, { onCreate } = {}) {
  return displayPlan(ports, plan, (element, recycleType) => {
    const stopped = new Set();
    let active = true;
    const stop = () => {
      if (!active) return;
      active = false;
      try {
        ports.dom.off?.(element, 'animationend', stop);
      } finally {
        try {
          ports.rules.getRecycleElement().call(void 0, element, recycleType);
        } finally {
          for (const callback of [...stopped]) {
            try {
              callback();
            } catch {}
          }
          stopped.clear();
        }
      }
    };
    const handle = {
      element,
      stop,
      get active() {
        return active;
      },
      onStop(callback) {
        if (typeof callback !== 'function')
          throw new TypeError('Collection cleanup observer must be a function');
        if (!active) {
          callback();
          return () => {};
        }
        stopped.add(callback);
        return () => stopped.delete(callback);
      },
    };
    onCreate?.(element);
    return handle;
  });
}
