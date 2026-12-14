# dsh-remote

<p align="center">
  <a href="https://www.npmjs.com/package/@xgone/dsh-remote"><img src="https://img.shields.io/npm/v/%40xgone%2Fdsh-remote?logo=npm&label=npm" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@xgone/dsh-remote"><img src="https://img.shields.io/npm/dm/%40xgone%2Fdsh-remote?logo=npm&label=downloads" alt="npm monthly downloads"></a>
  <a href="https://github.com/xgone/dsh-remote/actions/workflows/test.yml"><img src="https://github.com/xgone/dsh-remote/actions/workflows/test.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xgone/dsh-remote?label=license" alt="MIT license"></a>
</p>

<p align="center"><strong>中文</strong> · <a href="README.en.md">English</a></p>

**让 DeepSeek Harness Web UI 可以被安全地远程访问**：在 `dsh web` 前增加登录门禁、MFA/TOTP、角色权限和远程文件预览。外部浏览器登录后即可使用完整功能，同时不在宿主机上弹出原生窗口。

> 适用于已经能在本机运行 `dsh web` 的环境。插件默认只监听本机回环地址；公网访问仍需 HTTPS 反向代理或安全隧道。

## 目录

- [功能概览](#功能概览)
- [界面预览](#界面预览)
- [快速开始](#快速开始)
- [远程访问](#远程访问)
- [受信任主机](#受信任主机dsh-03-远程域名)
- [安装为应用](#安装为应用pwa)
- [配置](#配置)
- [无浏览器服务器](#无浏览器服务器headless)
- [常见问题](#常见问题)
- [文档](#文档)
- [开发与测试](#开发与测试)
- [卸载](#卸载)
- [已知限制](#已知限制)

## 功能概览

- **登录门禁**：未登录访问任何路径都会进入登录页；`/api` 和 WebSocket 全部要求有效会话。密码使用 scrypt 加密存储，登录失败限速，首个管理员仅限本机创建。
- **MFA 两步验证**：兼容 Google Authenticator、1Password、Authy 等标准 TOTP 认证器；支持扫码绑定和 10 个一次性备用码，管理员可以为账号关闭 MFA。
- **会话与权限**：签名会话 Cookie；默认管理员专用，可选启用 `admin` / `user` / `guest` 三级角色。
- **远程文件面板**：在右侧边栏预览代码、Markdown、图片、PDF、视频、音频、文本、目录和 `.docx` 提取文本；不支持预览的文件直接下载。默认只允许 DSH 主目录与工作目录，可在设置中添加目录。
- **远程访问**：适配 nginx、SSH 隧道、Tailscale、Frp、Cloudflare Tunnel 等方式，并完整转发 WebSocket 事件流。
- **可安装为桌面 / 手机应用**：清单、Service Worker 与图标未登录也可获取，桌面与手机浏览器都能装成独立窗口，冷启动自动修复 Cookie，见[安装为应用](#安装为应用pwa)。
- **浏览器内工作区**：选择或新建工作区使用浏览器内目录对话框，不调用宿主机原生文件窗口。
- **界面与性能**：跟随 DSH 的浅色 / 深色主题与语言设置（简体中文、English、日本語、Español、Français、Deutsch、Русский、Português）；远程响应默认自动 gzip 压缩，静态资源可配合边缘缓存。

## 界面预览

| 登录门禁（未登录访问任何路径） | 设置 → 登录与账号 |
|:---:|:---:|
| ![登录页](docs/login-zh.png) | ![账号管理设置页](docs/settings-zh.png) |

## 快速开始

### 1. 安装

```sh
dsh plugin --profile web add @xgone/dsh-remote
```

### 2. 重启 `dsh web`

补丁不支持热重载，安装或升级后必须重启：

```sh
dsh web
```

### 3. 创建首个管理员

在本机浏览器打开 `http://127.0.0.1:3080`。首次访问会进入引导模式：输入用户名和密码（至少 6 位）创建首个管理员，创建成功后自动登录——与旧版本的习惯完全一致。

> 引导接口只接受**真实本机请求**（本机回环连接、Host 为本机地址、且没有反向代理转发头）。如果全新部署直接经反向代理/隧道对外，可设置 `bootstrapToken`（或环境变量 `DSH_REMOTE_BOOTSTRAP_TOKEN`，至少 16 位），在引导请求中带上该令牌；也可用下面的 `bootstrap` 配置在启动时预置。

> 服务器没有本地浏览器？见[无浏览器服务器](#无浏览器服务器headless)。

### 4. 绑定 MFA（推荐）

进入 **设置 → 登录与账号 → 双重验证（MFA）→ 启用**，用认证器扫码并输入 6 位动态码。请先保存页面上的 10 个备用码。

### 5. 开放远程访问

确认本机登录和 MFA 工作正常后，先在 **设置 → 登录与账号 → 受信任主机** 填写浏览器将使用的域名，例如 `dsh.example.com`，点击 **保存并启用**。DSH 0.3 的 Host 信任规则会立即更新，无需重启；不加域名时远程请求会在登录页之前返回 403。随后按下方[远程访问](#远程访问)配置反向代理或隧道。外部访问必须转发 WebSocket；HTTPS 部署还要设置 `session.secure: true`。

## 远程访问

`dsh web` 默认只监听本机回环地址，请通过反向代理或隧道暴露，不要直接把未加密的服务端口暴露到公网。域名首次启用时从 `127.0.0.1`（远程主机可用 SSH 本地端口转发）登录管理员，在设置页输入**浏览器地址栏中的主机名**，可选端口，例如 `dsh.example.com` 或 `dsh.example.com:8443`。不带端口的条目接受该域名的所有端口；不要输入 `https://`、路径或 `*.example.com`。点击保存后新请求立即生效，重启也会保留；启动参数 `--trusted-host` 中的域名独立保留且不可在设置页删除。移除当前访问的域名会立刻阻止该域名的新请求，本机地址仍可用于恢复。

下面是 nginx 示例，重点是保留浏览器的原始 Host（包括非默认端口）和 WebSocket 升级头：

```nginx
server {
  listen 8443 ssl;
  server_name dsh.example.com;
  ssl_certificate     /etc/letsencrypt/live/dsh.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/dsh.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $http_host;
    proxy_set_header Origin $http_origin;
  }
}
```

`ssh -R` 隧道、Tailscale、Frp 和 Cloudflare Tunnel 同样适用。HTTPS 部署请在配置中把 `session.secure` 设为 `true`。

## 受信任主机（DSH 0.3 远程域名）

DSH 0.3 会在请求进入插件之前先做一次 Host 信任校验。如果浏览器用的域名没有加入受信任列表，**远程域名连登录页都打不开，直接返回 `403 forbidden`**。所以升级到 0.3 后，要先把这个域名加进去。

### 有本地浏览器（或能在服务器上用 `127.0.0.1` 打开）

1. 在宿主机浏览器打开 `http://127.0.0.1:3080`，用管理员账号登录；
2. 进入 **设置 → 登录与账号 → 受信任主机**；
3. 填写浏览器地址栏里实际使用的**主机名**，端口可选：
   - `dsh.example.com` —— 该域名任意端口都信任；
   - `dsh.example.com:8443` —— 只信任这个端口；
   - 不要写 `https://`、不要带路径，不支持通配符（`*.example.com` 无效）；
   - 中文域名用 punycode（`xn--...`）。
4. 点 **保存并启用**，新请求立即生效，重启后仍然保留。

### 无头 / 无本地浏览器（服务器上没有图形界面）

任选一种，都不需要浏览器：

**A. SSH 本地端口转发（推荐先做这一步完成首次配置）**

```sh
ssh -L 3080:127.0.0.1:3080 user@your-server
```

然后在自己电脑浏览器打开 `http://127.0.0.1:3080`，按上面「有本地浏览器」的步骤添加域名。

**B. 启动参数（不改文件）**

```sh
dsh web --trusted-host dsh.example.com
# 多个域名重复传：--trusted-host a.example --trusted-host b.example
```

**C. 写进 profile（持久，无头服务器推荐）**

在 `~/.dsh/profiles/web/cordis.patch.yml` 追加：

```yaml
- id: connection
  config:
    trustedHosts:
      - dsh.example.com
```

重启 `dsh web` 生效（与 `--trusted-host` 二选一即可，不要同时用一个静态列表覆盖掉启动参数）。这样加入的域名与设置页清单合并生效，且在设置页**只读、不可移除**。

> 设置页添加的域名按 profile 隔离保存在 `<profile>/.dsh-remote/trusted-hosts.json`。移除「当前正在访问的域名」会立刻阻断该域名的新请求，本机 `127.0.0.1` 仍可用于恢复。DSH 0.2.x 不需要这一步。

## 安装为应用（PWA）

自 0.3.6 起，DSH 可以安装成一个独立窗口的应用：桌面上从启动器、程序坞或任务栏打开，手机上从主屏幕图标打开，效果接近原生应用。

**用前须知：用 HTTPS 访问。** Service Worker 只在安全上下文里注册，`http://` 的局域网地址（`https://` 之外的自签名域名、裸 IP）装不上；本机 `localhost` / `127.0.0.1` 是唯一例外。桌面端与移动端是同一个前提。

安装步骤：先用浏览器打开部署好的 HTTPS 地址并登录一次，再按自己的环境选入口。

| 环境 | 入口 |
|---|---|
| 桌面 Chromium 系（Chrome、Edge、Brave 等） | 地址栏右侧的「安装」图标；或菜单 →「安装…」/「应用」→「安装此站点」。 |
| 桌面 Safari（macOS Sonoma / Safari 17 及以上） | 菜单栏 **文件 → 添加到程序坞**。 |
| Android（Chrome、Edge 等） | 菜单 →「安装应用」或「添加到主屏幕」。 |
| iOS Safari（iOS 16.4 及以上） | 分享 →「添加到主屏幕」。iOS 上 Chrome、Edge 等第三方浏览器也走同一个分享入口。 |

Firefox 不支持按清单安装 PWA（桌面与移动端都不支持），用 Firefox 时直接以浏览器标签页访问即可。

> 另有一条与本节无关的路子：Chrome / Edge 桌面版与 Safari 桌面版可以把**任意站点**安装成独立窗口（这类安装不读站点清单）。它跟上面基于清单和 Service Worker 的 PWA 安装不是一回事，别混着排查。

装好后从应用图标启动，即在独立窗口运行。插件侧已让清单、Service Worker 与图标在未登录时照常可获取，并补齐 MIME、worker 作用域与 `no-store`；`dsh-auth` Cookie 只在**已登录**的页面响应上补发、并同步注入本次请求，所以冷启动不会停在登录页。

**不需要 nginx 片段。** 上述放行全部由插件自身完成，反向代理沿用上面的配置即可；只需确认 HTTPS 证书与 `session.secure`。

## 配置

编辑 `~/.dsh/profiles/web/cordis.patch.yml` 中 `remote` 行的 `config`。常用配置如下：

```yaml
- id: remote
  config:
    enabled: true          # false = 关闭门禁（被锁在门外时的逃生通道）
    session:
      secure: false        # HTTPS 部署改为 true
    adminOnly: true        # false = 启用 admin/user/guest 多角色
    bootstrap:             # 可选：仅在账号库为空时预置首个管理员
      username: admin
      password: '换成一个强密码'
    bootstrapToken: ''     # 可选：经代理/隧道首次引导时用的令牌（至少 16 位）；本机引导无需填写
```

| 配置项 | 默认值 | 作用 |
|---|---:|---|
| `enabled` | `true` | 启用或关闭登录门禁；修改后需重启 `dsh web`。 |
| `session.secure` | `false` | HTTPS 部署时设为 `true`，让会话 Cookie 只通过安全连接发送。 |
| `adminOnly` | `true` | 保持管理员专用；设为 `false` 后启用多账号和角色权限。 |
| `bootstrap` | 未设置 | 无浏览器服务器预置首个管理员；首次登录后应移除明文密码。 |
| `bootstrapToken` | 空 | 可选。经反向代理/隧道做首次引导时使用的令牌（至少 16 位）；本机引导不需要，保持用户名+密码即可。 |

### 允许插件接口匿名访问

从 0.3.8 起，管理员可在 **设置 → 登录与账号 → 匿名访问路径** 中添加插件接口前缀，例如 `/dsh-oh-my-claude/mcp`。该路径和它的子路径会跳过 dsh-remote 的登录 Cookie 检查，配置立即生效；插件仍须验证自己的 API key 或令牌。只添加确实自带认证的接口。`/api`、`/auth` 和根路径不可添加。

完整配置项（会话、MFA、限速、gzip、文件面板和允许目录）见 [docs/REFERENCE.md](docs/REFERENCE.md#13-完整配置参考cordispatchyml)。

### 无浏览器服务器（headless）

在 `cordis.patch.yml` 中加入上面的 `bootstrap` 配置节，重启后即可预置首个管理员，效果等同于本机引导。首次登录后请移除明文密码并绑定 MFA。

无头服务器如果是通过**域名**远程访问，还必须配置受信任主机，否则该域名请求会在登录页之前被 403。没有浏览器就按 [受信任主机](#受信任主机dsh-03-远程域名) 的「无头 / 无本地浏览器」一节，用 `--trusted-host` 启动参数或 profile 里的 `connection.trustedHosts` 配置。若用的是纯 `dsh headless`（没有 Web UI），则不需要受信任主机。

## 常见问题

| 现象 | 处理 |
|---|---|
| 安装后没有登录页 | 重启 `dsh web`；确认 bundles 列表里有 `@xgone/dsh-remote`。 |
| 创建管理员时报 403 | 首次引导只接受真实本机请求（回环连接 + 本机 Host + 无代理转发头）；经代理/隧道部署时请配置 `bootstrapToken`，无浏览器服务器可用 `bootstrap` 预置。 |
| 远程域名打开是 `403 forbidden`，连登录页都没有 | DSH 0.3 的 Host 信任校验拦下了该域名。按[受信任主机](#受信任主机dsh-03-远程域名)把域名加入受信任列表（设置页，或 `--trusted-host` / profile 配置）。 |
| 被锁在门外 | 将 `cordis.patch.yml` 的 `enabled` 设为 `false` 后重启；或删除 `$DSH_HOME/auth/store.json` 重新引导。 |
| 忘记 MFA / 丢手机 | 管理员进入 **设置 → 登录与账号 → 该账号**，禁用 MFA。 |
| 文件面板提示 `outside-roots` | 进入 **设置 → 登录与账号 → 允许的目录** 添加该目录，立即生效，无需重启。 |
| 自带 API key 的插件接口返回 dsh-remote `unauthorized` | 将 dsh-remote 升级到 **0.3.8 或更新版本**，管理员进入 **设置 → 登录与账号 → 匿名访问路径**，添加接口路径前缀（例如 `/dsh-oh-my-claude/mcp`）。仅添加由插件自行验证凭据的路径。 |
| 升级 dsh 后登录成功但 `/api` 全部 401 | 升级本插件（≥ 0.3.1）并**重新登录一次**，见 [CHANGELOG](CHANGELOG.md)。 |
| 升级 dsh 后点文件路径没反应 / 不再进侧边栏 | 升级本插件（≥ 0.3.2）并重启 `dsh web`，见 [CHANGELOG](CHANGELOG.md)。 |
| 升级 dsh 后远程设置页异常 / 反复弹窗 | 先升级本插件；新版 DSH 的远程兼容修复随版本内置，见 [CHANGELOG](CHANGELOG.md)。 |
| 浏览器没有安装入口 / 装完打开是浏览器标签页 | 升级本插件（≥ 0.3.6）；确认**用 HTTPS 访问**（Service Worker 只在安全上下文注册，`http://` 的裸 IP 装不上）；Firefox 不支持按清单安装。见[安装为应用](#安装为应用pwa)。 |
| 从应用图标冷启动仍停在登录页 | 本插件 ≥ 0.3.6 会自动补发 `dsh-auth` Cookie；若仍出现，确认代理没有改写 `Host`。 |

## 文档

- **更新记录**：[CHANGELOG.md](CHANGELOG.md) —— 每个版本的变更与升级兼容修复。
- **技术参考**：[docs/REFERENCE.md](docs/REFERENCE.md) —— 架构、实现机制、完整配置和端点参考。
- **Cloudflare Tunnel 部署**：[docs/CLOUDFLARE-TUNNEL.md](docs/CLOUDFLARE-TUNNEL.md) —— 免公网 IP、免开端口的隧道部署指南。
- **npm 包**：[@xgone/dsh-remote](https://www.npmjs.com/package/@xgone/dsh-remote)。

## 开发与测试

```sh
pnpm install
pnpm check
pnpm test
```

`pnpm test` 会执行 Node 语法检查和完整测试集。GitHub Actions 会在 Node.js 20、22、24 上运行同一套测试。

## 卸载

```sh
dsh plugin --profile web remove @xgone/dsh-remote
```

重启 `dsh web` 后门禁消失；账号数据默认保留在 `$DSH_HOME/auth/store.json`，彻底清除时再手动删除该文件。

## 已知限制

- 修改配置后必须重启 `dsh web`，Web 表面禁用 HMR。
- 多账号共享同一份工作区与会话数据。DSH 核心是单租户，插件层无法隔离；需要隔离时请为每人运行一个 profile 实例，例如 `dsh --profile alice --port 3081`。

## License

[MIT](LICENSE)
