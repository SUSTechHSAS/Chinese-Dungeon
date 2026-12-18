/** Create runtime-free HUD component classes over explicit live UI ports. */
export function createHudContainerType(ports) {
  return class 界面元素基类 {
    constructor() {
      const now = ports.now();
      const random = ports.getRandom();
      const receiver = ports.getLegacyReceiver();
      this.元素标识 = `元素_${now}_${Reflect.apply(random, receiver, []).toString(36).substr(2, 9)}`;
      this.容器元素 = ports.createElement('div');
      this.容器元素.className = 'hud-item';
      this.容器元素.dataset.元素标识 = this.元素标识;
      ports.getHudElement().appendChild(this.容器元素);
    }

    销毁() {
      this.容器元素.remove();
      this.容器元素 = null;
    }

    更新(参数) {
      throw new Error('必须实现更新方法');
    }
  };
}

export function createHudTextType(BaseType, ports) {
  return class 文本元素 extends BaseType {
    constructor(配置) {
      super();
      this.图标元素 = null;
      this.文本元素 = null;
      this.初始化(配置);
    }

    初始化({ 图标, 内容 }) {
      const 行容器 = ports.createElement('div');
      行容器.className = '界面文本行';

      if (图标) {
        this.图标元素 = ports.createElement('span');
        this.图标元素.className = 'hud-icon';
        this.图标元素.innerHTML = ports.getIconHTML(图标);
        行容器.appendChild(this.图标元素);
      }

      this.文本元素 = ports.createElement('span');
      this.文本元素.className = 'hud-label';
      this.文本元素.textContent = 内容;
      行容器.appendChild(this.文本元素);

      this.容器元素.appendChild(行容器);
      ports.show();
    }

    更新({ 内容, 图标 }) {
      if (this.文本元素.textContent == 内容) return;
      if (内容) this.文本元素.textContent = 内容;
      if (图标) this.图标元素.innerHTML = ports.getIconHTML(图标);
      ports.show();
    }
  };
}

export function createHudProgressType(BaseType, ports) {
  return class 进度条元素 extends BaseType {
    constructor(配置) {
      super();
      this.进度条元素 = null;
      this.标签元素 = null;
      this.初始化(配置);
    }

    初始化({ 图标, 颜色, 初始值, 标签 }) {
      this.容器元素.innerHTML = `
			                                                            <span class="hud-icon">${
                                                                    ports.getIconHTML(图标) || '⚡'
                                                                  }</span>
			                                                            <div class="hud-bar-container">
			                                                                <div class="hud-bar" style="width: ${
                                                                        初始值 || 100
                                                                      }%">
			                                                                    <div class="进度条标签">${
                                                                            标签 || ''
                                                                          }</div>
			                                                                </div>
			                                                            </div>
			                                                        `;

      this.进度条元素 = this.容器元素.querySelector('.hud-bar');
      this.标签元素 = this.进度条元素.querySelector('.进度条标签');

      if (颜色) {
        this.进度条元素.style.background = 颜色;
      }
      ports.show();
    }

    更新({ 数值, 标签, 颜色 }) {
      if (this.标签元素.textContent == 标签 && this.进度条元素.style.width == `${数值}%`) return;
      if (数值 !== undefined) {
        this.进度条元素.style.width = `${数值}%`;

        // Keep the frozen warning threshold and class choice.
        if (数值 <= 20) {
          this.进度条元素.classList.add('低数值警告');
        } else {
          this.进度条元素.classList.remove('低数值警告');
        }
      }

      if (标签) {
        this.标签元素.textContent = 标签;
      }

      if (颜色) {
        this.进度条元素.style.background = 颜色;
      }
      ports.show();
    }
  };
}
