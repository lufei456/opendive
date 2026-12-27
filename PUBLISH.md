# 发布清单：dsh-opendive → DSH 插件市场

仓库：https://github.com/lufei456/opendive （公开，已创建，目前为空）
本地：`dsh-opendive/` 已是 git 仓库（main 分支），已提交全部内容。
**当前唯一待办：把本地 main 推到远端（本机没有 GitHub 凭据，push 未执行）。**

市场源采用**固定 Git 提交**，不依赖 npm：

- 版本：`0.1.0`
- 市场安装 spec：`git+https://github.com/lufei456/opendive.git#a8a4ab618cdf64db617a13023f7cd32395836a13`
- 索引（push 后生效）：`https://raw.githubusercontent.com/lufei456/opendive/main/market/index.json`
- 包位于仓库根目录，`package.json`、`cordis.patch.yml`、`opendive/dist`、`opendive-mcp` 都已提交

## 1. 推送（唯一待办）

```bash
cd dsh-opendive
git push -u origin main
```

远端需要认证：GitHub 用户名 `lufei456` + 具有 `repo` 权限的 PAT（或改用 SSH remote）。

验证推送成功：

```bash
git ls-remote origin main
curl -sI https://raw.githubusercontent.com/lufei456/opendive/main/market/index.json | head -1   # HTTP/2 200
```

## 2. 在 DSH 里添加索引（立刻可装）

1. 插件 → 实验性插件 → 打开「自定义插件市场 / 自定义插件索引」
2. 插件 → 已安装 → **发现** → 添加索引源，填入：

```
https://raw.githubusercontent.com/lufei456/opendive/main/market/index.json
```

3. 搜索 `dsh-opendive`（或「OpenDive 桌面控制」）→ 安装。确认框里的来源应显示 Git 仓库、提交 `a8a4ab6…` 与根目录。

也可以直接命令行安装（不经索引）：

```bash
dsh plugin --profile web add 'git+https://github.com/lufei456/opendive.git#a8a4ab618cdf64db617a13023f7cd32395836a13'
```

## 3. 收录到开放插件市场 dshopen.org（可选，让更多人搜到）

开一个插件收录 issue：https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml

- **插件地址 / Plugin link**：`https://github.com/lufei456/opendive`（根目录即包，版本 `0.1.0`，固定提交 `a8a4ab618cdf64db617a13023f7cd32395836a13`）
- **简短说明 / Summary**：让 DeepSeek Harness 操控 Linux 桌面：截图、点击、输入、拖拽、滚轮、启动应用与 AT-SPI 控件查找。基于 OpenDive 的 DSH bundle，支持 X11 与 GNOME Wayland portal。
- **插件实际效果**：1–6 张真实使用截图（可选，遮盖敏感信息）
- **补充信息**：Logo 见仓库 `icon.png`；已测试 DSH 0.2.1-rc.2 / Node 24.22 / Ubuntu X11；`engines.dsh: >=0.2.0-rc.1 <0.3.0-0`；工具 `status/screenshot/act/find/apps/open`；许可证 MIT。

其贡献指南要求：公开 npm 版本**或**固定 GitHub 提交（完整 40 位 SHA，目录可直接安装，含 package.json/补丁/构建产物）、`dsh.bundle.patch`、公开源码仓库、明确许可证——本仓库均满足（`engines.dsh` 见 package.json；安装 spec 见上）。后续升级：改 package.json 版本号 → commit → 更新 `market/index.json` 的 `version`、`publishTimestamp` 与 `source.commit` → push。

## 4. 可选：同时发 npm

包名 `dsh-opendive` 目前未被占用（2026-12-27 查询为 404）。

```bash
cd dsh-opendive
npm login
npm pack --dry-run
npm publish --access public
```

发 npm 后可以把 `market/index.json` 的 `source` 从 git 改成 `{ "type": "npm" }`（`publishTimestamp` 用 npm 发布时间，`engines.dsh` 保持一致）。用 Git 源已经可以不经过这一步。

## 5. 注意

- 本机现有 profile 里那条手工 `mcp-opendive` 配置与 bundle 的 row 同 id、同 `serverName: opendive`；在本机同时启用会出现重复。安装 bundle 前请删掉 `~/.dsh/profiles/web/cordis.patch.yml` 里 `# OpenDive 桌面控制（MCP）` 那段手工 insert。
- pnpm 安装时会提示 `Ignored build scripts: usocket@0.3.0`（dbus-next 的传递依赖）。已实测忽略它不影响启动与 portal 能力探测。
- 仓库 description 目前是「skydive控制电脑的平替插件，用来搞笑控制电脑完成任务」，可考虑改成正式一点的描述（插件市场展示用）。

## 6. 已验证

- `npm pack` → 56 文件 / 195.2 kB 压缩 / 687.9 kB 解包
- 干净 `npm install --omit=dev` → MCP 服务器启动，`listTools` 返回 6 个工具，`status` 返回 `opendive-mcp` + portal 能力（screenCastVersion 5）
- 临时 `DSH_HOME` 下 `dsh plugin --profile test add dsh-opendive-0.1.0.tgz` 成功；`dsh --profile test --dump-config` 合成树包含 `id: mcp-opendive / name: '@deepseek-ai/dsh-mcp-client'`
- 用 DSH 的 `js-yaml` + `cordis-plugin-loader.interpolate` 对补丁求值后，按 `command/args/cwd` 连上 MCP 服务器
- 市场索引通过 DSH `parseMarketIndex` 校验；`marketInstallTarget` 得到 `git+https://github.com/lufei456/opendive.git#a8a4ab6…`
- 单元测试 3/3
