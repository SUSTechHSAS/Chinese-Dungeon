function installPaletteScroll(ports, container) {
  let frame = 0;
  container.onscroll = () => {
    if (frame) return;
    frame = Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
      () => {
        frame = 0;
        const containerRect = container.getBoundingClientRect();
        const children = container.children;
        for (let i = 0; i < children.length; i++) {
          const element = children[i];
          if (!element.classList.contains('物品条目')) continue;
          const rect = element.getBoundingClientRect();
          if (rect.bottom >= containerRect.top && rect.top <= containerRect.bottom) {
            void element.offsetWidth;
            element.style.willChange = 'transform';
            Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
              () => {
                element.style.willChange = 'auto';
              },
            ]);
          }
        }
      },
    ]);
  };
}

function filterPalette(container, input) {
  const keyword = (input?.value || '').toLowerCase().trim();
  container.querySelectorAll('.物品条目').forEach((element) => {
    const name = (element.querySelector('.物品名称')?.textContent || '').toLowerCase();
    // Preserve this legacy sibling read even though the heading pass below does the filtering.
    void element.previousElementSibling;
    if (!keyword || name.includes(keyword)) element.style.display = '';
    else element.style.display = 'none';
  });
  container.querySelectorAll('h4').forEach((heading) => {
    let next = heading.nextElementSibling;
    let visible = false;
    while (next && next.tagName !== 'H4') {
      if (next.classList.contains('物品条目') && next.style.display !== 'none') {
        visible = true;
        break;
      }
      next = next.nextElementSibling;
    }
    heading.style.display = visible || !keyword ? '' : 'none';
  });
}

/** Callbacks capture the rendered container/input, but select each later scheduling capability live. */
export function installEditorPaletteInteractions(ports, container, input) {
  installPaletteScroll(ports, container);
  const filter = () => filterPalette(container, input);
  if (input) input.oninput = filter;
  container._执行搜索过滤 = filter;
  Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [() => filter(), 50]);
  let count = 0;
  function repaintChildren() {
    const children = container.children;
    for (let i = 0; i < children.length; i++) void children[i].offsetWidth;
    if (count < 3) {
      count++;
      Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [repaintChildren]);
    }
  }
  Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [repaintChildren]);
}
