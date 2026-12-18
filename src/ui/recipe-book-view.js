import { collectKnownRecipes } from '../features/crafting/recipe-book.js';

const nativeSessions = new WeakMap();

/** A retired online book releases only its local UI pause, never authoritative attributes. */
export function retireNativeRecipeBook(view) {
  const session = nativeSessions.get(view);
  if (!session) return false;
  nativeSessions.delete(view);
  session.pause?.release();
  session.mask.style.display = 'none';
  return true;
}

function recipeDescription(recipe) {
  return recipe.说明 || `${recipe.输入.join(' + ')} → ${recipe.输出类名称 || recipe.输出类}`;
}

function recipeEntryText(recipe) {
  return `${recipeDescription(recipe)}${recipe.输出配置?.强化 ? ' [强]' : ''}`;
}

export function createRecipeBookElementPorts(getDocument) {
  return {
    getMask: () => getDocument().getElementById('配方书遮罩'),
    getWindow: () => getDocument().getElementById('配方书窗口'),
    getContent: () => getDocument().getElementById('配方书内容容器'),
    getCloseButton: () => getDocument().getElementById('关闭配方书按钮'),
    createElement: (tag) => getDocument().createElement(tag),
  };
}

function renderRecipeBookContent(view, content = view.getContent()) {
  content.innerHTML = '';

  const known = collectKnownRecipes(view.getRecipes(), view.getGeneratedRecipes());
  if (view.isCommandLine()) {
    content.innerHTML = '--- 已知配方 ---\n';
    if (known.size === 0) {
      content.innerHTML += '无\n';
    } else {
      known.forEach((recipe) => {
        const entry = view.createElement('div');
        entry.className = '命令行条目';
        entry.textContent = `> ${recipeEntryText(recipe)}`;
        content.appendChild(entry);
      });
    }
  } else if (known.size === 0) {
    content.innerHTML = "<p style='text-align: center; color: #888;'>尚未发现任何配方。</p>";
  } else {
    known.forEach((recipe) => {
      const entry = view.createElement('div');
      entry.style.cssText = `
							background: rgba(255, 255, 255, 0.05);
							padding: 10px 15px;
							border: 1px solid rgba(76, 175, 80, 0.3);
							border-radius: 6px;
							font-size: 0.95em;
							line-height: 1.5;
							color: #e0e0e0;
							text-align: left;
						`;
      entry.textContent = recipeEntryText(recipe);
      content.appendChild(entry);
    });
  }
}

export function refreshRecipeBook(view) {
  if (view.getMask()?.style.display !== 'block') return false;
  renderRecipeBookContent(view);
  return true;
}

export function openRecipeBook(actor, view) {
  if (actor == null) throw new TypeError('Recipe book requires an explicit actor');
  const native = view.isNativeAuthority?.() === true;
  let nativeSession;
  if (native) {
    const previous = nativeSessions.get(view);
    if (
      previous?.actor === actor &&
      previous.mask === view.getMask() &&
      previous.mask.style.display === 'block'
    )
      return;
    retireNativeRecipeBook(view);
    if (view.isNativeInputBlocked?.() || view.getGameState() !== '游戏中') return;
  }
  if (
    view.getGameState() === '游戏中' &&
    actor.attributes.允许移动 > 0 &&
    view.getMask().style.display === 'block'
  )
    return;
  if (['地图编辑器', '死亡界面', '胜利', '图鉴选择'].includes(view.getGameState())) return;
  if (!native && view.getGameState() === '游戏中') actor.attributes.允许移动++;

  const mask = view.getMask();
  const windowElement = view.getWindow();
  const content = view.getContent();
  const closeButton = view.getCloseButton();
  if (native) {
    const pause = view.acquireNativeInputPause?.();
    if (!pause) return;
    nativeSession = { actor, mask, windowElement, pause, closing: false };
    nativeSessions.set(view, nativeSession);
  }
  try {
    renderRecipeBookContent(view, content);
  } catch (error) {
    if (nativeSession) retireNativeRecipeBook(view);
    throw error;
  }

  // DOM supplies a MouseEvent; the actor-aware rule must receive the book's real owner.
  closeButton.onclick = () => Reflect.apply(view.getCloseRecipeBook(), void 0, [actor]);
  mask.style.display = 'block';
  windowElement.style.opacity = 0;
  windowElement.style.transform = 'translate(-50%, -50%) scale(0.9)';
  view.requestAnimationFrame(() => {
    if (nativeSession && (nativeSessions.get(view) !== nativeSession || !nativeSession.pause.current()))
      return;
    windowElement.style.transition =
      'opacity 0.3s ease, transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
    windowElement.style.opacity = 1;
    windowElement.style.transform = 'translate(-50%, -50%) scale(1)';
  });
}

export function closeRecipeBook(actor, view) {
  if (actor == null) throw new TypeError('Recipe book requires an explicit actor');

  const mask = view.getMask();
  const windowElement = view.getWindow();
  if (!mask || !windowElement || mask.style.display === 'none') return;
  const native = view.isNativeAuthority?.() === true;
  let session = nativeSessions.get(view);
  if (native && !session) {
    // A book opened before negotiation can be closed after authority changes. Fence its delayed
    // hide as well, without decrementing a now-server-owned movement field.
    session = { actor, mask, windowElement, pause: null, closing: false };
    nativeSessions.set(view, session);
  }
  if (session?.closing) return;
  if (session) session.closing = true;

  windowElement.style.transition = 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
  windowElement.style.opacity = 0;
  windowElement.style.transform = 'translate(-50%, -50%) scale(0.9)';
  view.setTimeout(() => {
    if (session) {
      if (nativeSessions.get(view) !== session) return;
      retireNativeRecipeBook(view);
      return;
    }
    mask.style.display = 'none';
    if (!native && view.getGameState() === '游戏中') {
      actor.attributes.允许移动--;
      actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
    }
  }, 300);
}
