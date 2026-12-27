# dsh-opendive

让 DeepSeek Harness（DSH）直接操控你的 Linux 桌面：截图、点击、输入、拖拽、滚轮、启动应用，以及通过 AT-SPI 按名字查找控件。

OpenDive desktop control for DeepSeek Harness: screenshot, click, type, drag, scroll, launch apps and find controls via AT-SPI. Linux X11 and GNOME Wayland portals.

- DSH bundle：`dsh.bundle.patch` → `cordis.patch.yml`，经 DSH 内置的 `@deepseek-ai/dsh-mcp-client` 挂载一个 stdio MCP 服务器
- 工具命名空间：`mcp__opendive__*`（`status`、`screenshot`、`act`、`find`、`apps`、`open`）
- 桌面执行层来自 [OpenDive](https://github.com/BOT-HARI-01/opendive)（MIT）；MCP 适配层与 X11 后端为本包自带
- 坐标一律是**全屏 0..1000 的归一化坐标**

## 安装

```bash
# npm 发布后（或在「插件 → 发现」里点击安装）
dsh plugin --profile web add dsh-opendive

# 本地目录
dsh plugin --profile web add /绝对路径/dsh-opendive

# 本地 tarball（npm pack 产物）
dsh plugin --profile web add ./dsh-opendive-0.1.0.tgz
```

安装后 DSH 工具列表出现 `mcp__opendive__status` 等六个工具。profile 路径按你的实际 profile 名替换（默认常见的是 `web` / `desktop`）。

## 运行要求

- Node.js ≥ 20
- DSH 0.2.x（`engines.dsh: >=0.2.0-rc.1 <0.3.0-0`）
- Linux 图形会话：
  - X11 后端：`xdotool`、ImageMagick 的 `import`（截图）
  - AT-SPI `find` / `click @"控件名"`：`python3` + PyGObject（`gi`，AT-SPI 2.0 typelib）；`python-xlib` 可选
  - GNOME Wayland：XDG ScreenCast/RemoteDesktop portal + GStreamer PipeWire（`gst-launch-1.0`、`pipewiresrc`）；设 `OPENDIVE_MCP_BACKEND=portal`，首次会弹系统授权框
- 仅支持 Linux（X11 / GNOME Wayland）

## 工具

| 工具 | 作用 |
| --- | --- |
| `status` | 会话类型、显示器、Portal 能力、后端、屏幕尺寸；不弹窗不截图 |
| `screenshot` | 截全屏 JPEG，返回图片 + 尺寸/后端/缓存路径 |
| `act` | 按顺序执行动作行，默认在结束后返回新截图 |
| `find` | 通过 AT-SPI 搜索当前活动窗口的控件（不传 `query` 列出可点击控件） |
| `apps` | 搜索已安装桌面应用（含浏览器 Web App） |
| `open` | 启动应用或打开 http(s) 地址，默认附带启动后的截图 |

`act` 动作语法（坐标 0..1000）：

```text
click X Y [left|right|middle]
click box X1 Y1 X2 Y2
click @"Control name"
double X Y
rightclick X Y
move X Y
drag X1 Y1 X2 Y2
scroll X Y DX DY
scroll up|down [N]
type "text"
press ctrl+l
open "app name or https://url"
wait MS
```

推荐循环：`screenshot` → 决定动作 → `act`（带截图）→ 检查结果。

## 环境变量

| 变量 | 默认 | 含义 |
| --- | --- | --- |
| `OPENDIVE_MCP_BACKEND` | `auto` | `auto` / `portal` / `x11` |
| `OPENDIVE_MCP_CACHE_DIR` | `~/.cache/opendive-mcp` | 截图缓存目录（保留最近 30 张） |
| `OPENDIVE_MCP_PORTAL_MAX_DIM` | `1600` | Portal 抓帧最大边长 |
| `OPENDIVE_MCP_PYTHON` | `.venv/bin/python` 或 `python3` | 运行 AT-SPI 辅助脚本的 Python |
| `DISPLAY` / `WAYLAND_DISPLAY` | 自动探测 | 图形会话标识 |

图形会话变量（`DISPLAY`、`XDG_RUNTIME_DIR`、`DBUS_SESSION_BUS_ADDRESS`、`XDG_SESSION_TYPE`）缺失时，`opendive-mcp/lib/env.js` 会自动探测当前登录会话并补全。

## 配置

bundle 补丁里这一行的 id 是 `mcp-opendive`。如需改后端，在 profile 的 `cordis.patch.yml` 里按 id 覆盖（注意：覆盖会替换整份 `config`，未写的键用默认值）：

```yaml
- id: mcp-opendive
  config:
    serverName: opendive
    transport: stdio
    command: !!js process.execPath
    args:
      - !!js "ctx.get('profileContext').dir + '/node_modules/dsh-opendive/opendive-mcp/server.js'"
    cwd: !!js "ctx.get('profileContext').dir + '/node_modules/dsh-opendive/opendive-mcp'"
    env:
      OPENDIVE_MCP_BACKEND: x11
    toolCallTimeoutMs: 180000
```

也可以直接在启动 DSH 的进程环境里设 `OPENDIVE_MCP_BACKEND`。

## 架构

```
cordis.patch.yml  ──insert──▶  @deepseek-ai/dsh-mcp-client (stdio)
                                        │ spawns
                                        ▼
                        node opendive-mcp/server.js  (MCP: tools)
                                        │ imports
                                        ▼
                opendive/dist  (Portal / X11 executor, AT-SPI bridge)
```

- `opendive-mcp/`：MCP 服务器（stdio），工具注册与动作语法校验
- `opendive/`：OpenDive 编译产物 `dist/` 与 `native/linux/atspi_find.py`
- 运行依赖 `@modelcontextprotocol/sdk`、`zod`、`dbus-next` 由 npm/pnpm 按 `package.json` 安装

## 注意

模型会真实操作桌面（键鼠输入）。请在 DSH 的权限/审批设置下使用，并留意当前前台窗口。

## 许可与致谢

MIT。桌面执行层与图标来自 [OpenDive](https://github.com/BOT-HARI-01/opendive)（Copyright (c) 2026 BOT-HARI-01，MIT）；详见 `LICENSE` 与 `THIRD_PARTY_NOTICES.md`。
