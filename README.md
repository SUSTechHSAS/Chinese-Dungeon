# Chinese Dungeon · 中文地牢 v1536

浏览器地牢冒险游戏，包含随机地图、战斗、物品融合、地图编辑器和多人联机。v1536 从单文件 HTML 改为模块化源码，浏览器客户端与独立 Node.js 服务器共用游戏规则。

![游戏截图](screenshot.png)

在线单机：[开始游戏](https://sustechhsas.github.io/Chinese-Dungeon/)。原来的 [ChineseDungeon.html](https://sustechhsas.github.io/Chinese-Dungeon/ChineseDungeon.html) 地址继续可用。GitHub Pages 提供静态客户端；本地联机及存档管理使用下面的配套服务器。

下载仓库后，也可直接打开根目录的 `ChineseDungeon.html` 玩单机，预构建资源保存在 `assets/`。开发源码和启动联机服务器时使用下面的 Node.js 命令。

## 本地启动

安装 **Node.js 20 或更高版本**（建议 Node.js 24 LTS），然后运行：

```bash
git clone https://github.com/SUSTechHSAS/Chinese-Dungeon.git
cd Chinese-Dungeon
npm ci
npm start
```

打开 <http://127.0.0.1:4173/>。点击“开始新游戏”可玩单机；点击“本机联机”，填写昵称和 <http://127.0.0.1:3000>。局域网队友将这两个地址中的 `127.0.0.1` 换成服务器电脑的局域网 IP。首次进入存档时选择职业，以后用同一昵称续玩。

Windows 在首次 `npm ci`、`npm run build` 后也可双击 `启动游戏.cmd`。仓库使用本机安装的 Node.js；原可玩压缩包附带的 Windows 运行时与 `node_modules` 不放入 Git。

```bash
# 自选端口与存档目录
npm start -- --web-port 4173 --game-port 3000 --data-dir /path/to/saves

# 只启动网页（默认 4174），连接已经运行的游戏服务器
npm run client -- --game-port 3000

# 独立游戏服务器
npm run server -- --host 0.0.0.0 --port 3000

# 可选 AI 队友；参数见帮助
npm run ai:players -- --help
```

启动器的管理页为 <http://127.0.0.1:4173/server/>，支持多个存档、配置修改及存档切换。管理页仅在服务器电脑本机访问。

## 保存与升级

单机使用游戏内的“导出存档”和主菜单“读取存档”。联机在启动器窗口输入 `S` 回车保存，输入 `Q` 回车保存并正常退出。

升级旧服务器前，先 `S` 并确认保存成功，再 `Q` 退出，备份完整存档目录，然后启动新版。浏览器刷新后用原昵称连接。默认存档在包外：Windows 为 `%LOCALAPPDATA%\ChineseDungeon\R110\port-3000`，Linux 的默认回退位置为 `~/AppData/Local/ChineseDungeon/R110/port-3000`；自选端口会使用对应目录。

在线玩家存在时，启动器每五分钟尝试保存自动恢复点，每个存档保留最近三个成功记录。异常退出后，可运行：

```bash
npm start -- --recover 1
```

Windows 也可双击 `恢复进度.cmd`。恢复时沿用原端口和数据目录，会生成“恢复副本”；正常续玩继续使用普通启动入口。详细版本说明见 [上游更新记录](docs/UPSTREAM_V1536_CHANGELOG.md)。

## 开发与构建

```bash
npm run check  # 源码检查与构建
```

修改 `src/` 内的模块、样式和 HTML 片段；`npm run build` 同步更新根目录的预构建网页及 `assets/`，生成 `public/`、`dist/` 和服务器工作线程。请在源码中修改游戏逻辑。源码迁移、构建和部署说明见 [架构与 v1536 适配](docs/ARCHITECTURE.md)。

```text
src/
  core/          运行时、命令、事件与类型注册
  application/   游戏组合、玩家行为、服务器规则适配
  entities/      怪物、物品、机关与其他实体
  features/      战斗、地图、背包、联机等功能
  platform/      浏览器和 Node.js 平台
  persistence/   存档与恢复
  ui/            界面模块、HTML 模板及片段
  styles/        按顺序合并的样式
server/          联机、存档、管理页及工作线程源码
tools/           构建、启动器与 AI
```

方向键 / WASD 移动，空格等待，`F` 交互；也可使用屏幕按钮。背包、图鉴、设置和地图编辑器从游戏界面进入。原 [地图预览器](ChineseDungeon-Viewer.html)、[关卡管理器](LevelManager.html) 和自定义 NPC 示例继续保留。

此版采用压缩包的本地资源方案：GSAP 与 Socket.IO 随构建提供，地图编辑及本地 JSON 导入可用；云工坊账号上传关闭。包内缺少的音效和可选 Emoji 字体使用静音及系统字体回退。

项目许可证为 [GPL-3.0](LICENSE)。第三方组件说明见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
