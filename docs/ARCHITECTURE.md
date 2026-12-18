# v1536 架构与仓库适配

本次更新来源为 `Chinese-Dungeon-v1536.zip`，SHA-256：

```text
724f1184827967238cda142be799dbc8a63b0ed4aaf37fc3f3908aadaab42a9d
```

输入是 Windows 可玩发行包，包含模块源码、预构建客户端、已打包的原生工作线程、依赖和 Node.js。原包没有附带开发工具及测试，但 `package.json` 保留了原开发项目的命令。仓库保留其游戏源码、服务器、启动器和更新文档，并提供实际可运行的构建入口。

[原包 manifest](upstream-v1536-manifest.json) 和 [原包第三方说明](UPSTREAM_V1536_THIRD_PARTY_NOTICES.md) 仅记录输入压缩包；其中的运行时、依赖路径和哈希不用于校验构建后的仓库。原包 README 保存在 [更新记录](UPSTREAM_V1536_CHANGELOG.md)。

## 运行时

`src/application/create-game.js` 组合 `GameRuntime`、平台、内容模块、命令及网络会话。每个运行时拥有自己的状态和类型注册，功能通过显式传入的接口访问平台。`src/generated/bindings.js` 与 `modules.js` 保留原来的声明和安装顺序；构建不会重新拆分或生成这些源码。

浏览器入口为 `src/main.js`，暴露 `window.ChineseDungeon` 的命令、事件和运行时接口。Node.js 服务器通过 `server/native-runtime.mjs` 使用同一组游戏模块；`src/platform/node.js` 提供原生运行所需的 DOM、计时器和平台能力。

`server/game-server.mjs` 管理 Socket.IO 连接与房间。原生房间通过 `server/native-worker-room.mjs` 运行在独立工作线程中。`server/native-worker-entry.mjs` 从输入包未压缩的工作线程入口段恢复，改为显式导入模块并移除打包器的名称包装；游戏规则仍从 `src/` 导入。工作线程与浏览器客户端每次都从当前源码一起构建。

## 构建

`npm run build` 执行以下步骤：

1. 从 `src/ui/index.template.html` 展开本地 HTML 片段，转换为包内的本地资源入口。
2. 按文件名顺序合并 `src/styles/*.css`，处理未提供的可选字体。
3. 用 esbuild 打包 `src/main.js` 为浏览器脚本，复制本地 GSAP 和离线资源设置。
4. 打包 `server/native-worker-entry.mjs` 为 `server/native-worker.mjs`，保留 Node.js 内置模块与 npm 生产依赖的导入。
5. 同步更新根目录的预构建网页及 `assets/`，生成 `dist/` 的静态网站，包含游戏、旧网址兼容入口及原来的地图辅助工具。

浏览器脚本和工作线程构建都保留函数及类型名称，因为游戏类型注册和存档恢复依赖这些名称。HTML、CSS 和脚本均使用相对资源路径，支持 `/Chinese-Dungeon/` 这样的 Pages 项目路径。

`public/`、`dist/` 和 `server/native-worker.mjs` 是忽略的构建产物。`node_modules/` 和 `runtime/` 也被忽略，使用锁文件安装依赖。原发行包中的 Windows Node.js 为 102,592,328 字节，不作为项目源码提交。

本次适配接在远端 `8ea0428`（Major update）之后，保留其根目录的 `ChineseDungeon.html` 和 `assets/` 预构建单机入口。构建从模块源码同步更新这些文件；下载仓库后可直接打开 HTML 玩单机。Pages 构建中的同名文件使用同一页面，旧书签可直接加载新资源。Pages 只发布 `dist/`；服务器、源码、npm 依赖及存档不进入网站。

## 启动与存档

`npm start` 先构建，然后运行 `tools/play-game.mjs`，同时启动网页、原生服务器和存档管理页。`npm run client` 只启动客户端，`npm run server` 只启动原生服务器。Windows 的三个 `.cmd` 启动入口优先使用可玩包附带的运行时，仓库中则回退到本机 Node.js。

启动器将存档放在外部私有目录中。手动保存、自动恢复点、多个存档和旧版本恢复流程沿用输入包。游戏版本从输入包遗留的 1534 统一为 1536，客户端与原生服务器接受一致的存档版本上限。

在线 Pages 是静态单机入口。局域网联机使用本地 HTTP 网页与配套服务器，可在启动器输出中查看实际地址。输入包的云工坊关闭策略、缺失音效和系统字体回退保持有效。

## 检查与部署

`npm run verify` 解析源码、服务器和工具的 JavaScript，检查模块依赖路径、CSS 语法和 npm 命令引用。`npm run check` 完成源码检查和构建。原可玩包中指向未附带开发工具及测试的 npm 命令已移除。

GitHub Actions 使用 Node.js 24 检查和构建模块化项目。Pages 工作流使用锁文件安装依赖、构建并发布 `dist/`。CodeQL 扫描源码及服务器入口，排除生成的工作线程与浏览器包。
