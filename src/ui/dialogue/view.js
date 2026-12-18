/**
 * ui/dialogue/view
 * The galgame overlay: DOM construction, the typewriter interval, option rendering and the
 * optional gsap transitions. Node selection and world actions come from the feature layer.
 */
import {
  findDialogueNode,
  resolveDialogueSubmission,
  applyDialogueOption,
  lockDialogueMovement,
  unlockDialogueMovement,
} from '../../features/dialogue/session.js';
import { runDialogueActions } from '../../features/dialogue/actions.js';

const exitButtonStyle =
  'position: absolute; top: 10px; left: 10px; padding: 5px 10px; z-index: 10; font-size: 0.8rem; background: rgba(200, 0, 0, 0.5); border: 1px solid #ff4444;';

export function getDialogueOverlayElement(document) {
  return document.querySelector('.galgame-overlay');
}

/** Text nodes render one wrapper with an input; option nodes render one button per option. */
function renderDialogueInteractions(ports, node, interactions, { runActions, advance, animate }) {
  if (interactions.hasChildNodes()) return; // 防止重复渲染

  if (node.inputType === 'text') {
    const inputWrapper = ports.document.createElement('div');
    inputWrapper.className = 'galgame-input-wrapper';

    const 输入框 = ports.document.createElement('input');
    输入框.type = 'text';
    输入框.className = 'galgame-input';
    输入框.placeholder = '在此输入...';

    const 确认按钮 = ports.document.createElement('button');
    确认按钮.className = 'galgame-btn';
    确认按钮.textContent = '确认';

    const 处理提交 = () => {
      advance(resolveDialogueSubmission(node, 输入框.value.trim(), runActions));
    };

    确认按钮.onclick = 处理提交;
    输入框.onkeypress = (e) => {
      if (e.key === 'Enter') 处理提交();
    };

    inputWrapper.appendChild(输入框);
    inputWrapper.appendChild(确认按钮);
    interactions.appendChild(inputWrapper);
  } else {
    interactions.className = 'galgame-options-container';
    (node.options || []).forEach((选项) => {
      const 按钮 = ports.document.createElement('button');
      按钮.className = 'galgame-btn';
      按钮.textContent = 选项.text;
      按钮.onclick = () => {
        advance(applyDialogueOption(选项, runActions));
      };
      interactions.appendChild(按钮);
    });

    // 纯文本节点添加继续按钮
    if (!node.options || node.options.length === 0) {
      const 继续按钮 = ports.document.createElement('button');
      继续按钮.className = 'galgame-btn';
      继续按钮.textContent = '▼';
      继续按钮.onclick = () => {
        animate.close();
      };
      interactions.appendChild(继续按钮);
    }
  }

  // 简单的显现动画
  if (typeof ports.optionalGsap() !== 'undefined') {
    ports.gsap.fromTo(interactions, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 });
  }
}

/** The 30 ms typewriter clears its own interval before showing the controls and the full text. */
function startDialogueTypewriter(ports, { textArea, fullText, finished }) {
  let textIndex = 0;
  let handle = null;
  handle = Reflect.apply(ports.effects.getSetInterval(ports.actor), undefined, [
    () => {
      textArea.innerHTML = fullText.slice(0, textIndex);
      textIndex++;
      if (textIndex >= fullText.length) {
        Reflect.apply(ports.effects.getClearInterval(ports.actor), undefined, [handle]);
        finished();
        textArea.innerHTML = fullText;
      }
    },
    30,
  ]);
  return handle;
}

/** The editor play-test exit button shares the timer slot with the normal close path. */
function createDialogueOverlay(ports, npc实例, exitDialogue) {
  const 遮罩 = ports.document.createElement('div');
  if (ports.document.body.classList.contains('编辑器游玩模式')) {
    const 退出按钮 = ports.document.createElement('button');
    退出按钮.className = '菜单按钮';
    退出按钮.textContent = '强制退出对话';
    退出按钮.style.cssText = exitButtonStyle;
    退出按钮.onclick = () => exitDialogue(遮罩);
    遮罩.appendChild(退出按钮);
  }
  遮罩.className = 'galgame-overlay';

  const 容器 = ports.document.createElement('div');
  容器.className = 'galgame-container';

  const 名字标签 = ports.document.createElement('div');
  名字标签.className = 'galgame-name-tag';
  名字标签.textContent = npc实例.名称 || '神秘人';

  const 文本区域 = ports.document.createElement('div');
  文本区域.className = 'galgame-text';

  const 交互区域 = ports.document.createElement('div');

  容器.appendChild(名字标签);
  容器.appendChild(文本区域);
  容器.appendChild(交互区域);
  遮罩.appendChild(容器);
  ports.document.body.appendChild(遮罩);

  // 动画进场
  if (typeof ports.optionalGsap() !== 'undefined') {
    ports.gsap.fromTo(容器, { y: 100, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' });
  }

  return { 遮罩, 容器, 文本区域, 交互区域 };
}

export function showDialogue(ports, 对话配置, npc实例) {
  let 当前打字机定时器 = null;
  const { 遮罩, 容器, 文本区域, 交互区域 } = createDialogueOverlay(ports, npc实例, (overlay) => {
    if (当前打字机定时器)
      Reflect.apply(ports.effects.getClearInterval(ports.actor), undefined, [当前打字机定时器]);
    overlay.remove();
    unlockDialogueMovement(ports);
  });

  let 当前节点ID = 'start';

  const 执行动作列表 = (actions) => {
    runDialogueActions(ports, actions, npc实例);
  };

  const 关闭对话 = () => {
    if (当前打字机定时器)
      Reflect.apply(ports.effects.getClearInterval(ports.actor), undefined, [当前打字机定时器]);
    if (typeof ports.optionalGsap() !== 'undefined') {
      ports.gsap.to(容器, {
        y: 100,
        opacity: 0,
        duration: 0.3,
        onComplete: () => {
          遮罩.remove();
          unlockDialogueMovement(ports);
        },
      });
    } else {
      遮罩.remove();
      unlockDialogueMovement(ports);
    }
  };

  const 渲染节点 = () => {
    const 节点 = findDialogueNode(对话配置, 当前节点ID);
    if (!节点 || 当前节点ID === 'end') {
      关闭对话();
      return;
    }

    // 重置界面状态
    文本区域.innerHTML = '';
    交互区域.innerHTML = '';
    交互区域.className = '';
    if (当前打字机定时器)
      Reflect.apply(ports.effects.getClearInterval(ports.actor), undefined, [当前打字机定时器]);

    const fullText = 节点.text;

    // 定义交互渲染逻辑 (延迟调用)
    const 显示交互控件 = () => {
      renderDialogueInteractions(ports, 节点, 交互区域, {
        runActions: 执行动作列表,
        advance: (nextId) => {
          当前节点ID = nextId;
          渲染节点();
        },
        animate: { close: 关闭对话 },
      });
    };

    // 启动打字机效果
    当前打字机定时器 = startDialogueTypewriter(ports, {
      textArea: 文本区域,
      fullText,
      finished: () => {
        当前打字机定时器 = null;
        显示交互控件(); // 文字播放完毕，显示选项/输入框
      },
    });

    // 点击遮罩加速（跳过打字）
    遮罩.onclick = (e) => {
      // 忽略点击按钮或输入框的情况
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return;

      if (当前打字机定时器) {
        Reflect.apply(ports.effects.getClearInterval(ports.actor), undefined, [当前打字机定时器]);
        当前打字机定时器 = null;
        文本区域.innerHTML = fullText;
        显示交互控件();
      }
    };
  };

  lockDialogueMovement(ports);
  渲染节点();
}
