export function getOverlayTextMaskElement(document) {
  return document.getElementById('屏显大文字遮罩');
}

export function getOverlayTextContentElement(document) {
  return document.getElementById('屏显大文字内容');
}

export function showOverlayText(ports, content, duration = 3000, fontSize = '4rem', color = '#FFFFFF') {
  const overlay = ports.getOverlay();
  const contentElement = ports.getContent();
  if (!overlay || !contentElement) return;

  contentElement.innerHTML = content.replace(/\n/g, '<br>');
  contentElement.style.fontSize = fontSize;
  contentElement.style.color = color;
  overlay.style.display = 'flex';

  if (ports.hasGsap()) {
    ports.getGsap().fromTo(
      contentElement,
      { opacity: 0, scale: 1.2 },
      {
        opacity: 1,
        scale: 1,
        duration: 0.5,
        ease: 'power2.out',
        onComplete: () => {
          ports.getGsap().to(contentElement, {
            opacity: 0,
            scale: 0.9,
            duration: 0.5,
            delay: (duration - 1000) / 1000,
            ease: 'power2.in',
            onComplete: () => {
              overlay.style.display = 'none';
            },
          });
        },
      },
    );
  } else {
    contentElement.style.animation = 'none';
    void contentElement.offsetHeight;
    contentElement.style.animation = `屏显文字浮现 ${duration / 1000}s ease-in-out forwards`;
    ports.schedule(() => {
      overlay.style.display = 'none';
      contentElement.style.animation = '';
    }, duration);
  }
}
