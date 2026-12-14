# 更新记录（Changelog）

用户指南见 [README](README.md)；实现细节见 [docs/REFERENCE.md](docs/REFERENCE.md)。

## 0.4.5 (2026-12-14)

- 支持 DSH 0.2.x 与 0.3.0-alpha.1 起的预发布版本：`dsh-home-paths` peer 范围覆盖两个版本分支。
- 管理员可在 **设置 → 登录与账号 → 受信任主机** 输入域名（可选端口），保存后 DSH 运行时立即放行该域名，无需重启；删除后立即撤销。仅接受规范的主机名，拒绝 URL、路径、通配符；启动参数或 profile 中已有的受信任主机不会被覆盖。
- 设置持久化在该 profile 目录的 `.dsh-remote/trusted-hosts.json`（同机不同 profile 互不影响），重启仍然生效；服务端拒绝移除当前访问所用主机，避免远程管理员自我锁死；成功变更记录操作管理员与来源。首次设置需通过本机回环地址登录。
- 当前版本 DSH 未公开动态信任主机接口，运行时适配对 Connection 内部数组做结构检查；未来核心改变结构时，设置页会明确显示不可即时更新并拒绝保存。
- 增加受信任主机的持久化、角色权限、CSRF 校验与运行时更新单元/回归测试；并在隔离 profile 中对 DSH 0.3.0-rc.1 与 0.3.0-alpha.1 做了手工端到端验证（设置页保存/移除即时生效、重启保留）。

## 0.4.4 (2026-11-29)

- **修复新设备登录循环（issue #43）**：登录页 `go()` 的反斜杠判断生成了语法错误，导致内联脚本未执行、表单默认 GET 将字段放进 URL 并重载登录页。移除冗余的客户端路径判断（服务端已规范化 `next`），表单显式指定同源 POST，新增渲染脚本语法与不泄露 GET 凭据回归测试。

## 0.4.3 (2026-11-28)

- **恢复首次管理员引导的原有交互（0.4.2 回归修复）**：引导页重新只要求用户名 + 密码，不再要求输入引导令牌。服务端改为只接受真实本机请求——TCP 对端为回环地址、Host 为严格回环 authority、且不存在任何反向代理转发头（`X-Forwarded-*`、`Forwarded`、`CF-Connecting-IP` 等）；伪造 `Host: 127.0.0.1` 或经代理转发的远程请求仍然无法抢先创建管理员。
- 经反向代理/隧道对外的全新部署可选用 `bootstrapToken` / `DSH_REMOTE_BOOTSTRAP_TOKEN`（至少 16 位）随引导请求提交；不再自动生成、打印或落盘任何引导令牌。无浏览器服务器仍可用 `bootstrap` 配置预置首个管理员。
- 同步更新回归测试与文档（README / REFERENCE）。

## 0.4.2 (2026-11-28)

- **安全加固（agy 安全审查，出口网关严格要求）**：本版本包含首次管理员引导的行为变更——升级后首次创建管理员需从启动日志取得 `bootstrapToken`（或配置固定值），详见下方条目。
  - 首次管理员引导改为**引导令牌**（`bootstrapToken` / 启动日志自动生成），不再把可伪造的 `Host` 头当作 loopback 判据；失败按来源限速。
  - `/auth/file` 增加敏感路径黑名单：`$DSH_HOME/auth`、`profiles`、`storages`、`.credentials.yaml`、`settings.yaml*` 与插件自身账号库永不可读；`$DSH_HOME` 下仅开放 `sessions`/`attachments`；`allowedRoots` 详情仅管理员可见。
  - `/auth/file` 对 HTML/SVG/JS 等活动内容改以 `text/plain` 输出并加 `Content-Security-Policy: sandbox`，消除同源存储型 XSS；目录列表与文件响应补 `nosniff`。
  - 路径包含校验改为“词法先行 + realpath 复核”，拒绝 UNC/设备路径，避免主机文件系统存在性预言机与 Windows SMB/NTLM 外连。
  - 所有 `/auth/*` 写操作增加 `Sec-Fetch-Site`/`Origin`（支持可信代理 `X-Forwarded-Host`）与 `application/json` 校验，缓解 CSRF。
  - 登出与重置密码递增账号 `sessionEpoch`，旧会话令牌立即失效；HTTPS 请求自动为会话 Cookie 加 `Secure`。
  - MFA 绑定/验证/关闭及管理员禁用 MFA 增加限速；绑定 MFA 必须重新校验当前密码，且不会覆盖已启用的第二因素。
  - 限速来源在 `trustProxy` 下改用右侧（可信代理追加）的 `X-Forwarded-For` 跳，避免左值伪造绕过；限速表定期清理过期项。
  - 缓存策略收紧：`/api`、`/auth` 与含 `Set-Cookie` 的响应不再获得静态长缓存；`.docx` 解压限制输出上限、XML 去标签改为线性扫描，修复解压炸弹与 ReDoS。
  - 登录页增加 CSP nonce、同源 `next` 白名单、`X-Frame-Options`/`Referrer-Policy`/`nosniff` 响应头。
  - 新增 `test/security-regressions.test.js` 覆盖引导令牌、敏感文件拒绝、活动内容降级、会话吊销与登录跳转净化。

## 0.4.1 (2026-11-28)

- **多语言适配：跟随 DSH 客户端的语言切换（issue #39）**：客户端设置页与重登浮层的文案字典扩展到 DSH 内置的全部 8 种语言（en、zh、ja、es、fr、de、ru、pt），通过 `ctx.locale.register` 注册并随语言设置实时切换；此前仅中英文，其余语言回退英文。登录页（服务端渲染）也按同一组语言输出，按 `locale.preference` → `Accept-Language`（q 值、整标签后主子标签匹配）→ 英文 的顺序选择，并同步 `<html lang>`。新增语言协商、登录页渲染与字典一致性的回归测试。

## 0.4.0 (2026-11-26)

- **修复 dsh 0.2.3-alpha 的远程认证路由冲突（issue #34）**：为 dsh-remote 自己的登录平面与 SPA fallback 设置 Core anonymous 策略，让插件密码登录门禁先处理浏览器请求；`auth: "anonymous"` 路由仍经过 dsh-remote 会话门禁，不会让官方 Remote cookie 单独放行应用。登录后补发 Core Cookie，并让 Node handler、upgrade 与 fallback 透传 Peer，避免 Connection RPC 丢失身份。匿名路径前缀也同步映射到新 Core 的路由策略；旧版 dsh 继续执行原有门禁行为。
- 新增 dsh 0.2.3 兼容性回归测试，覆盖匿名路由、旧版门禁、Peer 透传和 fallback 登录页。
- 通过 GitHub Actions Trusted Publishing OIDC 发布，并将此稳定版本同时设为 npm `latest` 和 `next`。

## 0.3.9-oidc.1 (2026-11-23)

> 用于验证 npm Trusted Publishing 的预发布版本，沿用 0.3.8 功能。

- **迁移 npm 发布工作流至 OIDC Trusted Publishing**：GitHub Actions 使用 `id-token: write`，从固定发布工作流直接向 npm 发布，移除长期有效的 `NPM_TOKEN` 发布 Secret。

## 0.3.8 (2026-11-23)

- **新增管理员可配置的匿名访问路径**（设置 → 登录与账号）：为自带 API key/令牌认证的插件路由配置路径前缀，使其跳过 dsh-remote 的会话 Cookie 检查；路径立即生效并持久化。按原始 URL 路径与段边界匹配，禁止根路径、编码路径及 `/api`、`/auth` 前缀；提示管理员只放行由目标插件自行认证的接口。覆盖 node handler、Fetch resource、upgrade 与 fallback。
- 新增匿名路径校验、持久化、管理接口和路由放行测试。

## 0.3.7-next.2 (2026-11-05)

> 预发布：在 0.3.7-next.1（dsh 0.2.2-alpha 的 resource 门禁）之上，补齐 dsh **0.2.2-rc.1** 的两处新增表面；发布在 npm `latest` 与 `next` 两个标签下。

- **修复（issue #19）：把共享宿主包 `@deepseek-ai/cordis`、`@deepseek-ai/dsh-home-paths`、`@deepseek-ai/schemastery` 从 `dependencies` 挪到 `peerDependencies`**。运行时直接复用宿主实例，消除 pnpm 在 profile 根 hoist 出的第二份物理拷贝，以及 DSH 插件管理页「插件在 dependencies 中声明了已知的 DSH 共享宿主包」的诊断警告；`qrcode` 仍保留在 `dependencies`。
- **适配 dsh 0.2.2（rc.1）的两处新增表面**（在 0.3.7-next.1 的 resource 门禁之上）：
  - **进程内已准入读取不再被二次认证。** 0.2.2 新增 `webServer.readResource(request, peer)`：它在**没有 HTTP 交换**的情况下按同一 URL 求出响应，并把它算给**调用方已准入**的那个 Peer；宿主契约明确写出这种读取**不检查 cookie / Host / Origin**（"its caller admits the reader first"），`frontend-static` 也据此跳过自己的 `authorizeIndex`。此前的 resource 包装无视 `peer` 参数、照旧按 cookie 会话判定，于是进程内读取 `/` 会拿到登录页 HTML（200）、读取 `/assets/*`、`/plugins/*` 会拿到 403。现在只在请求**不带 Peer**（即真实 HTTP 请求）时认证；带 Peer 的读取原样转发，也不为没有 Cookie 罐的读取方铸造 `dsh-auth` cookie。
  - **PWA 安装图标在根级。** dsh 0.2.2 把安装图标从（从未存在的）`/icons/*` 搬到 web 根目录：`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`，`manifest.webmanifest` 以相对路径引用它们。浏览器在**安装时、任何会话存在之前**抓取这些图标，而放行名单只覆盖 `/manifest.webmanifest`、`/sw.js` 与 `/icons/*`，于是未登录访客拿到的是登录页 HTML，装出来的窗口没有图标。现在 `isPwaAssetPath` 一并放行根级单个路径段的 PNG（`icon*.png`、`apple-touch-icon*.png`，仍不含子目录与编码变体），沿用同一套 `no-store` 与 MIME 修正。

## 0.3.7-next.1 (2026-11-02)

> 预发布：针对尚未发布 RC 的 dsh **0.2.2-alpha** 的兼容修复，发布在 npm `next` 标签下（`latest` 仍为 0.3.6）。

- **修复（issue #27）：在 dsh 0.2.2-alpha 上首次访问仍要终端打印的 secret（`dsh web: …?token=`）。** 0.2.2-alpha 把 web 服务器的 fallback 座位与路由从 node:http handler 改成了 Fetch「resource」（`(request, peer?) => Promise<Response>`）：frontend-static 用 resource 占 fallback，`/plugins/*` 也变成 resource 前缀路由。登录门禁的 node 包装只认函数，遇到 resource 时 `typeof !== "function"` 直接原样返回，于是**整条门禁被静默跳过**——未登录访客一路落到核心的 `authorizeIndex`，只能靠终端 token 换 cookie；换浏览器 / 清 cookie 就又要一次 token。
  - 新增 resource 形态的门禁：fallback resource 与 resource 路由都按同一策略包装（未登录文档返回登录页、PWA 三件套放行且 `no-store`、非页面请求 403、已登录文档补发/注入 `dsh-auth` cookie）。
  - 路由包装与拆除同时兼容 `.handler`（node）与 `.resource`（Fetch）两种形态；`register` / `registerFallback` 的拦截也按形态分派。
  - 新增 `test/resource-fallback.test.js`（6 项）并纳入 `npm test`。

## 0.3.6 (2026-10-20)

- **支持 PWA 安装（桌面与移动端）**：未登录访客也能拿到 `/manifest.webmanifest`、`/sw.js` 与 `/icons/*`，并带正确 MIME、worker 的 `Service-Worker-Allowed: /` 与 `no-store`。
- `makeGzipRes` 不再覆盖调用方已给出的 `cache-control`，压缩路径上的 `no-store` 不再被冲掉。
- **首次导航不再 401**：补发 `dsh-auth` Cookie 时同步注入本次请求的 Cookie 头（同名旧值整段替换、其余原样保留），首屏即通过核心 `browserAuth` 校验。
- 补发仍只发生在**已认证**的页面响应上，未认证访客不会被签发 Cookie，故从应用图标冷启动也不停在登录页。
- 新增 `test/pwa.test.js`（32 项）并纳入 `npm test`。

## 0.3.5 (2026-09-29)

- **修复远程模型设置页加载提供商目录失败**：显式等待 DSH `configForms` 服务就绪后再注入远程设置 describe mirror，避免 DSH 0.2 的客户端服务访问 guard 让 mirror 保持 unavailable 状态。

## 0.3.4 (2026-09-29)

- **适配 dsh 0.2.0-rc.1**：升级 Cordis、`dsh-home-paths` 和 Schemastery 到新版 DSH 使用的 npm 依赖版本，避免插件运行时继续解析旧版核心包。

## 0.3.3 (2026-09-03)

- **修复（issue #16）：经反向代理以非回环地址打开时，界面语言不再恢复记录，设置中「模型」「插件」等页面显示异常或为空**。0.3.2 为让 dsh ≥ 0.1.2-alpha 渲染产物文件「打开」入口（issue #11），在远程页面把 connection 事实源的 `isLoopback` 翻转为 `true`；但翻转发生在随后读取同一事实源、用于判定「远程浏览器修正块」的判断之前，导致该判断在一切非回环页面上恒为假——语言偏好的持久化与启动回读、远程设置作用域解锁 + `/auth/settings-refresh` 重播、欢迎声明已读回填、模型页 describe 镜像注水等整块修正从未运行。现改为在翻转前先快照连接事实的真实拓扑，修正块按快照判定；issue #11 的翻转行为保持不变。

## 0.3.2 (2026-09-02)

- **适配 dsh ≥ 0.1.2-alpha（issue #11）：远程文件侧栏在新版 dsh 上完全失效**。两层原因，均已修复：
  1. 新版把原生打开 RPC 从 `host.openPath`（点号端点，`payload.path`）整个换成了
     `session.openWorkspacePath`（斜杠端点 `/api/session/openWorkspacePath`，参数包在
     `payload.args.request.path`），客户端 fetch 拦截只匹配旧形状，永远拦不到。拦截器现在
     同时匹配两代端点形状（`args` 按方法参数名泛化查找 `path`），同一份 bundle 继续同时
     服务 rc 与 alpha。
  2. 新版 UI 新增客户端门闩：产物文件「打开」入口只在 `ctx.remote.$host.isLoopback` 为真时
     渲染（`canOpenPath = isLoopback && hostCanOpenPath`），远程浏览器根本不渲染按钮，拦截
     无从谈起。插件在远程页面把 connection 事实源翻转为可达（客户端半区的 `trustProxy`：
     门禁层已放行认证请求，服务端角色门禁仍是执行点），入口恢复渲染、点击进侧栏。
- 随附：设置平面在远程浏览器改走与 loopback 相同的 host 持久化路径（受服务端角色门禁约束，
  非 admin 的 settings 写入依旧拒绝）；角色门禁拒绝表补齐 alpha 新名（`session.openWorkspacePath`、
  `settings.openSettingsDocument`、`settings.openAgentPresetDirectory`），非 admin 依旧无法
  触发宿主机桌面打开。
- **文件面板按类型渲染**：不再一视同仁地按纯文本/Markdown 展示，改为按扩展名选择策略——
  - 代码 / 配置（ts/js/py/go/rs/java/c/cpp/c#/swift/sh/yaml/toml/html/css 等）：改用 shell 自带的
    `CodeBlock`——shiki 语法高亮、复制按钮、懒加载语法、跟随明暗主题，语言提示与 DSH read 卡片
    同一映射，未知语言回落纯等宽（缺 primitives 包时同样回落）；
  - Markdown（.md/.markdown/.mdx）：保持现有渲染样式不变；
  - JSON：格式化后按 json 语法高亮（非法 JSON 原样展示）；
  - 纯文本（txt/log/csv/tsv/ini/env/gitignore 等）：保持等宽换行阅读；
  - 图片 / PDF / 视频：保持内联；新增音频内联播放；
  - **Word（.docx）**：新增服务端纯文本提取——`.docx` 按 ZIP 解析中央目录、zlib 解压
    `word/document.xml`、剥离 XML 得到正文（段落转换行，解码实体），零新依赖；源文件 ≤64MB、
    提取文本 ≤2MB，结构异常返回 415 让面板回落下载卡片。旧 `.doc`（OLE 二进制）不支持，仍走
    下载；`.xlsx` / `.pptx` 暂不支持内联预览。
  - **不可预览类型点击直接下载**：压缩包、旧版 Office、未知二进制等点击后不再打开「仅下载」
    面板卡片，而是立即触发浏览器下载（同源 `/auth/file`，沿用服务端 Content-Disposition 文件名）。
  - **修复：含代码围栏的 Markdown 打开即崩溃**——`MarkdownText` 的 `labels` 是必填项（fence
    复制按钮读 `labels.code.copyLabel`），此前未传导致渲染到代码围栏时抛
    `Cannot read properties of undefined (reading 'code')`、整个面板树被卸载（侧栏闪现即消失）。
    现已传入本地化 labels，并为面板体加错误边界：单个面板渲染异常只在该面板内提示，不再拖垮
    整个侧栏与登录浮层。
  - 超长文本 / 代码在 40 万字符处截断并提示；
  - 服务端 `/auth/file` 的 MIME 表补齐文本 / 代码类型（text/plain），修复这些文件「在新标签页
    打开」变成下载的问题。
- **升级插件并重启 `dsh web` 后，远程浏览器无需重新登录。**

## 0.3.1 (2026-09-02)

- **适配 dsh ≥ 0.1.2-alpha（issue #10）**：新版 dsh 的 `client-connection` 额外要求绑定请求 Host 的 `dsh-auth-*` 持久化签名 Cookie，远程浏览器拿不到，导致登录成功后所有 `/api` 返回 401（index.html 也可能 401）。插件现在在登录 / MFA / 引导成功时用核心同款算法铸造并下发两枚 Cookie（分别绑定归一化 loopback 与原始公网 Host），并在门禁层自愈补发。**升级插件后重新登录一次即可**；升级前创建的旧会话在下一次请求时自动修复，无需重新登录。
- 浏览器半区 RPC 自适应 alpha 的 `namespace/method` 斜杠端点（404 时回落旧点号形状并按页面缓存），同一份 bundle 同时服务 rc 与 alpha；服务端角色门禁把斜杠方法名归一化后再匹配拒绝表，非管理员限制在两代 dsh 上同样生效。

## 0.3.0 (2026-08-31)

- **允许的目录可在设置页管理**：管理员在 Settings → 登录与账号 → 允许的目录 添加 / 删除，即时生效、无需重启、持久化到 `$DSH_HOME/dsh-remote-files.json`；配置文件提供的根目录转为只读展示，旧配置项 `files.roots` 兼容保留。
- 修复 `host.openPath` 拦截响应缺少 `type: "server-response"` 导致的客户端解析错误。

## 0.2.8 (2026-08-24)

- 界面跟随 DSH 浅色 / 深色主题：全部界面改用官方设计令牌（`--dsw-alias-*`）取色，自动跟随 DSH 外观设置，无需插件自身主题配置（PR #7）。

## 0.2.7 (2026-08-22)

- 角色门禁只对 `client-request` 封包按方法判定，其余 wire 协议消息（`/api/respond` 的 server-request 应答等）一律放行；被拒的 client-request 返回符合 RPC 契约的错误封包（回显 rpcId）。修复非 admin 角色下宿主挂起的流式请求失败、WebSocket 反复重连、工作区 / 会话基线被重置。

## 0.2.6 (2026-08-22)

- 为远程浏览器播种 settings describe mirror：新版 DSH 把所有设置读取改经共享的 `SettingsDescribeMirror`（远程构造为 memory 模式，`view` 恒为 undefined），远程打开「设置 → 模型」报 "加载提供方目录失败"。插件用官方 `settings.describe` RPC 读取设置文档并经官方 `store.set` 注入 view，Models 目录远程正常加载。

## 0.2.5 (2026-08-20)

- 测试：目录大小写不敏感用例适配大小写敏感的 CI 主机。

## 0.2.4 (2026-08-20)

- Windows 下路径 / 根目录比较做大小写折叠（`E:\code` 与 `E:\CODE` 等价）。

## 0.2.3 (2026-08-20)

- 文件面板被拒（`outside-roots`）时，提示中直接列出当前允许的目录（`allowedRoots`）。

## 0.2.2 (2026-08-20)

- 文件面板拦截判定改由 `location.hostname` 决定，修复本机经非 loopback 主机名访问时被误拦截。

## 0.2.1 (2026-08-20)

- 修复浏览器半区 `connection` 依赖的 inject 声明顺序。

## 0.2.0 (2026-08-20)

- **远程文件面板**：DSH 点击文件路径原本在宿主机桌面打开（远程用户不可见），现在远程浏览器改为在右侧边栏面板中显示——Markdown 按界面排版渲染、图片 / PDF / 视频内联、文本等宽预览、目录逐级浏览；支持多面板上下等分分割、面板最大化、侧栏拖拽调宽、Esc 关闭（PR #3）。

## 0.1.9 (2026-08-20)

- 响应 gzip 压缩：认证后的 HTML / CSS / JS / JSON / SVG 等自动压缩（默认仅远程），带 rev 的静态资源加 `Cache-Control: immutable`（PR #1）。
- 移动端输入框 Enter 换行而非发送（PR #2）。

## 0.1.8 (2026-08-18)

- 修复欢迎声明补丁的 inject 读取路径（顶层 `entry.inject`）；移除诊断日志。

## 0.1.7 (2026-08-18)

- 内部诊断版本（定位 0.1.6 修复的失效原因），无用户可见变化。

## 0.1.6 (2026-08-18)

- 远程浏览器不再反复弹出「内测声明」：对已持久化确认的用户，经官方 `settings.describe` / `store.update` 回放确认态。纯远程首次用户维持原行为。
- README 增加登录页 / 设置页截图。

## 0.1.5 (2026-08-17)

- 修复远程浏览器「设置 → 插件」配置卡片空白：DSH 对远程把所有 settings scope 切成 memory 模式（读写在客户端被丢弃），插件启动时解除该限制并触发全量刷新；原始 settings.yaml 文档编辑器仍保持仅限本机。
- 修复 DSH rc.7 启动崩溃（移除 schemastery `.optional()`）。

## 0.1.4 (2026-08-17)

- 无浏览器服务器（headless）：支持用 `bootstrap` 配置节在启动时预置首个管理员（幂等，账号库非空即忽略）。

## 0.1.3 (2026-08-17)

- npm 检索元数据：关键词、包描述补充 MFA 与本地化信息。

## 0.1.2 (2026-08-17)

- **中英双语**：登录页与全部应用内界面提供 zh / en，跟随 DSH 应用语言（Settings → General → Language）实时切换；新增英文 README。
- 远程浏览器语言偏好持久化：语言切换经官方 `settings.mutate` RPC 落盘 `settings.yaml`，修复 DSH 原生机制下远程刷新即丢的问题。

## 0.1.1 (2026-08-17)

首个公开发布：

- 登录门禁（未登录任何路径 → 登录页；`/api` 与 WebSocket 要求会话 Cookie）；
- 账号体系：scrypt 哈希、HMAC-SHA256 签名会话、登录限速、首个管理员 loopback 引导且受保护、adminOnly 默认开启（可选 admin/user/guest 三角色）；
- MFA（TOTP，RFC 6238）：扫码绑定、手动密钥、10 个一次性备用码（仅存哈希）、管理员恢复；
- 工作区目录选择器替换为浏览器内对话框（不弹宿主机原生窗口）；
- trustProxy：认证后归一化 Host/Origin，放行 DSH 钉死在 loopback 的特权方法；
- 反向代理部署指引与 npm 发布流水线。
