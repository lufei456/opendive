# 发布清单：把 dsh-opendive 上架到 DSH 插件市场

DSH 的插件市场没有中心化上传接口：市场就是一个**索引 JSON**（格式 1）指向 npm 包或固定 Git 提交。要让大家在「插件 → 发现」里搜到并安装，路径是：

1. 把 `dsh-opendive` 发布到 **npm**（或推到一个公开 GitHub 仓库并记下 40 位 commit SHA）
2. 把 `market/index.json` 放到任意 https 静态地址（或提交给已有市场收录）
3. 在 DSH「发现 → 添加索引源」填这个地址，或让 dshopen.org 这类社区市场收录

## 0. 先填占位符

把下面几处 `CHANGE_ME` 换成你的 GitHub 用户名（仓库名沿用 `dsh-opendive`）：

- `package.json` 的 `repository.url` / `homepage` / `bugs.url`
- `market/index.json` 的 `homepage` / `repository.url`
- 可选：`package.json` 的 `author` 当前是 `fat-dragon`，按需要改

```bash
grep -rn "CHANGE_ME" --include=package.json --include=index.json .
sed -i 's|CHANGE_ME|你的GitHub用户名|g' package.json market/index.json
```

## 1. 发布到 npm

包名 `dsh-opendive` 目前未被占用（2026-12-27 查 npm 返回 404）。先看打包内容：

```bash
cd dsh-opendive
npm pack --dry-run
npm login            # 或导出 NPM_TOKEN
npm publish --access public
```

发布后再确认：

```bash
npm view dsh-opendive version dist.unpackedSize
```

说明：包内约 56 个文件、约 195 kB（压缩后）；`@modelcontextprotocol/sdk`、`zod`、`dbus-next` 作为 dependencies 由 pnpm 安装。若包名被抢注，改成 `@你的scope/dsh-opendive`，同时改 `market/index.json` 的 `name`，并把 `cordis.patch.yml` 里两处 `/node_modules/dsh-opendive/` 改成 `/node_modules/@你的scope/dsh-opendive/`。

## 2. 推 GitHub（公开源码仓库）

```bash
cd dsh-opendive
git init -b main
git add .
git commit -m "dsh-opendive 0.1.0: OpenDive desktop control for DeepSeek Harness"
git remote add origin git@github.com:lufei456/opendive.git
git push -u origin main
```

提交给市场审核需要：公开仓库、`license` 字段和 LICENSE 文件（MIT 已带）、`dsh.bundle.patch`（已有）、构建产物（`opendive/dist` 与 `opendive-mcp` 已带）。

## 3. 让它出现在 DSH 里

### 方式 A：自托管索引（最快，立即可用）

仓库推送后，索引和图标可以直接用 raw 地址提供，无需额外部署：

```
https://raw.githubusercontent.com/lufei456/opendive/main/market/index.json
```

验证它返回 200 且不重定向：

```bash
curl -sI https://raw.githubusercontent.com/lufei456/opendive/main/market/index.json | head -1
```

然后打开 DSH：**插件 → 实验性插件 → 打开「自定义插件市场」（或「自定义插件索引」）→ 发现 → 添加索引源**，填入上面的 URL。索引里的 `icon` 是相对路径 `icon.png`，会解析为 `.../main/market/icon.png`。

### 方式 B：提交到开放插件市场 dshopen.org（被更多人搜到）

在该仓库开一个「插件收录」issue：https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml

可直接复制：

- **插件地址 / Plugin link**：`dsh-opendive`（repo: `https://github.com/lufei456/opendive`）
- **简短说明 / Summary**：让 DeepSeek Harness 操控 Linux 桌面：截图、点击、输入、拖拽、滚轮、启动应用与 AT-SPI 控件查找。基于 OpenDive 的 DSH bundle，支持 X11 与 GNOME Wayland portal。
- **插件实际效果**：1–6 张真实使用截图（可选，遮盖敏感信息）
- **补充信息**：Logo 见仓库 `icon.png`；已测试 DSH 0.2.1-rc.2 / Node 24.22 / Ubuntu X11；`engines.dsh: >=0.2.0-rc.1 <0.3.0-0`；工具 `status/screenshot/act/find/apps/open`。

收录要求（摘自其贡献指南）：公开 npm 版本（或固定 GitHub 提交 SHA + 路径）、带 `dsh.bundle.patch`、公开源码仓库和明确许可证。本包已满足后三项，npm 发布（第 1 步）后满足第一项。

### 方式 C：其他市场

- https://www.dshplugin.store （同样按插件卡片提交）
- https://github.com/yujc94/dsh-plugin-market （提 PR/issue 加进索引）

## 4. 安装与验证

用户侧安装：

```bash
# npm 发布后
dsh plugin --profile web add dsh-opendive
# 或在 DSH 的「插件 → 发现」中安装（会显示来源：npm 包 + 注册表）
```

本机已经验证过的链路（临时 profile，不改动现有配置）：

- `npm pack` → 56 文件 / 195.2 kB（压缩）/ 687.9 kB（解包）
- `npm install --omit=dev` 干净安装 → 服务器启动，MCP `listTools` 返回 6 个工具，`status` 返回 `opendive-mcp` 与 portal 能力（screenCastVersion 5）
- 用临时 `DSH_HOME` 执行 `dsh plugin --profile test add dsh-opendive-0.1.0.tgz` → 成功装入 `dsh.profile.bundles`
- `dsh --profile test --dump-config` 合成树包含 `id: mcp-opendive / name: '@deepseek-ai/dsh-mcp-client'`，路径是 `!!js` 表达式，装到哪个 profile 就指向哪里
- 补丁用 DSH 自带的 `js-yaml` + `cordis-plugin-loader.interpolate` 求值后，按 `config.command/args/cwd` 直接连上 MCP 服务器
- 单元测试 3/3

## 5. 注意

- 本机现有 profile 里那条手工 `mcp-opendive` 配置和本 bundle 的 row 同 id；若在本机同时启用会出现两个 `serverName: opendive`。安装 bundle 前请删掉 `~/.dsh/profiles/web/cordis.patch.yml` 里旧的 `# OpenDive 桌面控制（MCP）` 那段手工 insert。
- pnpm 安装时会提示 `Ignored build scripts: usocket@0.3.0`（dbus-next 的传递依赖）。已实测忽略它不影响启动与 portal 能力探测。
- 当前环境没有 npm 登录态，也没有 GitHub 凭据：上面第 1–3 步需要你执行 `npm login` 与 `git push`，或把 token / 仓库地址给我继续。
