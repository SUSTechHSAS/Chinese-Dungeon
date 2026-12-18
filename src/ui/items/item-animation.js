/**
 * Render the short-lived inventory item flight without owning runtime state.
 * The application adapter supplies live DOM and GSAP capabilities.
 */
const consumedSources = new WeakSet();

/** Keep the old displayed icon/position before an authoritative graph replaces its DOM. */
export function captureItemMovementSource(ports, startElement) {
  if (typeof ports.optionalGlobal('gsap') === 'undefined' || ports.terminalMode()) return null;
  if (!startElement) return null;
  const iconElement = startElement.querySelector('.物品图标');
  if (!iconElement) return null;
  const rect = iconElement.getBoundingClientRect();
  return Object.freeze({
    icon: iconElement.cloneNode(true),
    rect: Object.freeze({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }),
    color: iconElement.style.color,
  });
}

/** A captured source is a one-shot display object, never an optimistic item operation. */
export function playCapturedItemMovementAnimation(ports, source, getTargetElement, options = {}) {
  if (!source || consumedSources.has(source) || typeof getTargetElement !== 'function') return;
  consumedSources.add(source);
  const startRect = source.rect;
  const flyingIcon = source.icon;
  const gsap = ports.gsap;
  let active = true;
  const stop = () => {
    if (!active) return;
    active = false;
    try {
      gsap?.killTweensOf?.(flyingIcon);
    } finally {
      flyingIcon.remove();
      options.onStop?.();
    }
  };
  Object.defineProperty(stop, 'active', { get: () => active });
  const current = () => active && (!options.isCurrent || options.isCurrent());
  if (!gsap || typeof gsap.to !== 'function' || !current()) {
    stop();
    return stop;
  }
  flyingIcon.style.cssText = `
			        position: fixed;
			        left: ${startRect.left}px;
			        top: ${startRect.top}px;
			        width: ${startRect.width}px;
			        height: ${startRect.height}px;
			        color: ${source.color};
			        margin: 0;
			        z-index: 10010;
			        pointer-events: none;
			        opacity: 1;
			        transform-origin: center center;
			    `;
  ports.document.body.appendChild(flyingIcon);

  const targetElement = getTargetElement();
  if (!targetElement || !current()) {
    stop();
    return stop;
  }

  const targetRect = targetElement.getBoundingClientRect();
  let finalScale = 0.65;
  const targetItemElement = targetElement.querySelector('.物品条目');
  if (targetItemElement) {
    const computedStyle = ports.window.getComputedStyle(targetItemElement);
    const transformMatrix = new ports.DOMMatrixReadOnly(computedStyle.transform);
    finalScale = transformMatrix.a;
  }

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;
  const finalX = targetCenterX - startRect.width / 2 + 3;
  const finalY = targetCenterY - startRect.height / 2 + 7;

  if (!current()) {
    stop();
    return stop;
  }
  gsap.to(flyingIcon, {
    left: finalX,
    top: finalY,
    scale: finalScale,
    duration: 0.25,
    ease: 'power2.inOut',
    onComplete: () => {
      if (!current()) return stop();
      gsap.to(flyingIcon, {
        opacity: 0,
        duration: 0.05,
        onComplete: stop,
      });
    },
  });
  return stop;
}

export function createItemMovementAnimation(ports, startElement, getTargetElement) {
  const source = captureItemMovementSource(
    ports,
    typeof getTargetElement === 'function' ? startElement : null,
  );
  if (!source) return;
  return playCapturedItemMovementAnimation(ports, source, getTargetElement);
}
