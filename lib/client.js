/**
 * dsh-remote — browser half.
 *
 * Loaded by the shell's client module loader (`window.__ModuleLoader__.load`),
 * exactly like the shipped `dsh.client` bundles: one self-contained factory,
 * no imports, dependencies pulled through the provided `require`.
 *
 * Responsibilities:
 *   1. An in-app login overlay when /auth/me reports unauthenticated while
 *      the SPA is up (session expiry mid-use); supports the MFA second step.
 *   2. A Settings > 登录与账号 page: auth status, the current user's
 *      two-factor (TOTP) self-service, and — for admins — account management
 *      (add / remove / reset password / role / MFA recovery).
 *
 * NOTE on rendering: React's automatic runtime signature is
 * `jsx(type, props, key)` — children MUST live inside `props.children`. The
 * `h()` helper below folds variadic children into props for that reason.
 */
window.__ModuleLoader__.load({
	id: "@xgone/dsh-remote",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		let react = require("react");
		let jsxRuntime = require("react/jsx-runtime");
		let reactDOMClient = require("react-dom/client");
		const { jsx } = jsxRuntime;

		/** Client-bundle version marker — keep in sync with package.json on
		 *  release; surfaced in the boot console line for remote debugging. */
		const PLUGIN_VERSION = "0.4.4";

		/** User icon + markdown renderer + code renderer from the shell's
		 *  primitives set (cosmetic / preview; optional). CodeBlock is the
		 *  shell's own shiki-powered, theme-following code view with a copy
		 *  button and lazily-loaded grammars — the same one chat fences use. */
		let IconUserOutline16 = null;
		let MarkdownText = null;
		let CodeBlock = null;
		try {
			const primitives = require("@deepseek-ai/dsh-client-ui-primitives");
			IconUserOutline16 = primitives.IconUserOutline16 ?? null;
			MarkdownText = primitives.MarkdownText ?? null;
			CodeBlock = primitives.CodeBlock ?? null;
		} catch (error) {
			// icons/markdown/code are enhancements — fall back to text-only rendering
		}

		/** jsx(type, props, ...children) — folds children into props.children. */
		function h(type, props, ...children) {
			if (children.length === 0) return jsx(type, props || {});
			if (children.length === 1) return jsx(type, { ...(props || {}), children: children[0] });
			return jsx(type, { ...(props || {}), children });
		}

		// ── tiny i18n (the 8 locales DSH ships) ──────────────────────────────────
		const copy = {
			zh: {
				"settings.title": "登录与账号",
				"status.enabled": "认证已启用",
				"status.disabled": "认证未启用",
				"status.current": "当前登录",
				"status.bootstrap": "尚未创建账号：登录页处于首个管理员引导模式（仅本机可创建）。",
				"status.expired": "登录已过期，请重新登录。",
				"accounts.title": "账号管理（仅管理员）",
				"accounts.add": "添加账号",
				"accounts.username": "用户名",
				"accounts.password": "密码",
				"accounts.role": "角色",
				"accounts.roleAdmin": "admin（全部权限）",
				"accounts.roleUser": "user（禁止配置/凭据类操作）",
				"accounts.roleGuest": "guest（只读）",
				"accounts.addBtn": "添加",
				"accounts.reset": "重置密码",
				"accounts.remove": "删除",
				"accounts.newPassword": "新密码",
				"accounts.save": "保存",
				"accounts.none": "暂无账号",
				"accounts.lastLogin": "最近登录",
				"accounts.message": "已保存",
				"accounts.first": "首个账号",
				"accounts.protectedHint": "首个账号不可删除，仅可重置密码",
				"accounts.adminOnly": "仅允许管理员账号存在（添加账号已禁用）",
				"mfa.title": "双重验证 (MFA)",
				"mfa.enabled": "已启用",
				"mfa.disabled": "未启用",
				"mfa.unavailable": "插件配置已禁用 MFA",
				"mfa.enable": "启用双重验证",
				"mfa.disable": "禁用双重验证",
				"mfa.status": "当前账号的双重验证",
				"mfa.setup.intro": "用认证器 App（如 Google Authenticator、1Password、Authy）添加账号：",
				"mfa.setup.secret": "手动录入密钥",
				"mfa.setup.otpauth": "otpauth 链接",
				"mfa.setup.copy": "复制",
				"mfa.setup.copied": "已复制",
				"mfa.setup.backup": "一次性备用码（每个仅可使用一次，请妥善保存）",
				"mfa.setup.verify": "在认证器中输入当前 6 位验证码以启用：",
				"mfa.setup.verifyBtn": "验证并启用",
				"mfa.code": "验证码（或备用码）",
				"mfa.disable.hint": "禁用需要当前密码和一个有效验证码（或备用码）。",
				"mfa.adminDisable": "禁用 MFA",
				"mfa.adminDisable.confirm": "输入你的管理员密码以移除该账号的双重验证：",
				"mfa.on": "MFA 已开",
				"mfa.off": "MFA 未开",
				"mfa.pending": "设置中",
				"mfa.badCode": "验证码无效",
				"mfa.failed": "操作失败",
				"mfa.ttl": "有效剩余 {n} 秒",
				"login.title": "登录已过期",
				"login.subtitle": "会话已失效，请重新登录以继续。",
				"login.username": "用户名",
				"login.password": "密码",
				"login.button": "登录",
				"login.error": "用户名或密码错误",
				"login.busy": "正在登录…",
				"login.codeTitle": "两步验证",
				"login.codeSubtitle": "请输入认证器中的动态验证码（或一次性备用码）。",
				"login.codePlaceholder": "6 位验证码或备用码",
				"login.codeButton": "验证",
				"logout.label": "退出登录",
				"logout.title": "退出登录",
				"bootstrap.title": "创建首个管理员账号",
				"bootstrap.subtitle": "尚未配置账号。出于安全考虑，首个管理员账号只能在本机（loopback）创建。",
				"bootstrap.button": "创建",
				"bootstrap.short": "密码至少 6 位",
				"unknown": "未知",
				"viewer.openTab": "在新标签页打开",
				"viewer.empty": "空目录",
				"viewer.binary": "该文件类型无法在面板中预览",
				"viewer.download": "下载文件",
				"viewer.copy": "复制",
				"viewer.copied": "已复制",
				"viewer.footnotes": "脚注",
				"viewer.renderError": "渲染失败：",
				"viewer.docxNote": "Word 文档（.docx）：已提取纯文本，排版格式会有损失。",
				"viewer.truncated": "内容较长，仅显示前一部分。",
				"viewer.maximize": "放大",
				"viewer.restore": "还原",
				"viewer.close": "关闭",
				"viewer.resize": "拖拽调整宽度",
				"viewer.allowedRoots": "允许的根目录",
				"files.title": "允许的目录",
				"files.intro": "远程文件查看器只能读取这些目录内的文件。把工作区所在的目录加进来即可在右侧面板查看其他位置的路径。",
				"files.configRoots": "配置文件提供的根目录",
				"files.userRoots": "已允许的目录（此页面添加）",
				"files.effectiveRoots": "当前生效的根目录",
				"files.pick": "选择目录",
				"files.add": "添加",
				"files.remove": "移除",
				"files.inputPlaceholder": "/绝对/路径，如 /home/you/projects 或 E:\\CODE",
				"files.added": "已添加",
				"files.removed": "已移除",
				"files.empty": "暂无额外目录，添加后即时生效",
				"files.pickFailed": "选择器不可用，请手动输入路径",
				"files.invalidPath": "请输入绝对路径",
				"files.disabled": "远程文件显示已关闭（files.enabled: false）",
				"trustedHosts.title": "受信任主机（仅管理员）",
				"trustedHosts.intro": "通过域名访问 DSH 0.3 时，在这里填写浏览器地址栏中的主机名，可选端口。示例：dsh.example.com 或 dsh.example.com:8443。不要填写 https://、路径或通配符。保存后立即生效；首次设置请从本机地址登录。",
				"trustedHosts.label": "主机名（可选端口）",
				"trustedHosts.placeholder": "例如 dsh.example.com 或 dsh.example.com:8443",
				"trustedHosts.add": "保存并启用",
				"trustedHosts.remove": "移除",
				"trustedHosts.saved": "已保存，立即生效",
				"trustedHosts.removed": "已移除，立即生效",
				"trustedHosts.empty": "暂无此页面添加的主机；本机地址始终可用",
				"trustedHosts.configHosts": "启动参数或配置文件中的主机（此处不可移除）",
				"trustedHosts.unavailable": "当前 DSH 版本未提供可即时更新的主机信任规则，请使用 --trusted-host 或修改 profile 配置。",
				"trustedHosts.invalid": "请输入主机名，可选端口",
				"trustedHosts.currentWarning": "移除当前访问的主机后，页面可能立刻无法访问。可以从本机地址重新登录恢复。确定移除吗？",
				"anonymous.title": "匿名访问路径（仅管理员）",
				"anonymous.intro": "这些路径及其子路径会跳过 dsh-remote 的登录 Cookie 检查。仅添加由插件自行验证 API key 或令牌的接口；访客可直接访问这些路径。/api 与 /auth 路径不能添加。示例：/dsh-oh-my-claude/mcp",
				"anonymous.pathLabel": "路径前缀",
				"anonymous.placeholder": "如 /dsh-oh-my-claude/mcp",
				"anonymous.add": "允许路径",
				"anonymous.remove": "移除",
				"anonymous.empty": "暂无匿名访问路径",
				"anonymous.added": "已添加，立即生效",
				"anonymous.removed": "已移除",
				"anonymous.invalid": "请输入插件接口的路径前缀",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			en: {
				"settings.title": "Auth & Accounts",
				"status.enabled": "Authentication enabled",
				"status.disabled": "Authentication disabled",
				"status.current": "Signed in as",
				"status.bootstrap": "No accounts yet: the login page is in first-admin bootstrap mode (loopback only).",
				"status.expired": "Session expired — please sign in again.",
				"accounts.title": "Account management (admin only)",
				"accounts.add": "Add account",
				"accounts.username": "Username",
				"accounts.password": "Password",
				"accounts.role": "Role",
				"accounts.roleAdmin": "admin (full access)",
				"accounts.roleUser": "user (no settings/credentials plane)",
				"accounts.roleGuest": "guest (read-only)",
				"accounts.addBtn": "Add",
				"accounts.reset": "Reset password",
				"accounts.remove": "Remove",
				"accounts.newPassword": "New password",
				"accounts.save": "Save",
				"accounts.none": "No accounts",
				"accounts.lastLogin": "Last login",
				"accounts.message": "Saved",
				"accounts.first": "First account",
				"accounts.protectedHint": "The first account cannot be removed — only its password can be reset.",
				"accounts.adminOnly": "Admin-only mode: account creation is disabled",
				"mfa.title": "Two-factor authentication (MFA)",
				"mfa.enabled": "Enabled",
				"mfa.disabled": "Not enabled",
				"mfa.unavailable": "MFA is disabled in the plugin configuration",
				"mfa.enable": "Enable two-factor",
				"mfa.disable": "Disable two-factor",
				"mfa.status": "Two-factor status for your account",
				"mfa.setup.intro": "Add the account in an authenticator app (Google Authenticator, 1Password, Authy, …):",
				"mfa.setup.secret": "Enter the key manually",
				"mfa.setup.otpauth": "otpauth link",
				"mfa.setup.copy": "Copy",
				"mfa.setup.copied": "Copied",
				"mfa.setup.backup": "One-time backup codes (each usable once — save them somewhere safe)",
				"mfa.setup.verify": "Enter the current 6-digit code from the authenticator to enable:",
				"mfa.setup.verifyBtn": "Verify & enable",
				"mfa.code": "Code (or backup code)",
				"mfa.disable.hint": "Disabling requires your password plus a valid code (or backup code).",
				"mfa.adminDisable": "Disable MFA",
				"mfa.adminDisable.confirm": "Enter your admin password to remove this account's two-factor:",
				"mfa.on": "MFA on",
				"mfa.off": "MFA off",
				"mfa.pending": "pending",
				"mfa.badCode": "Invalid code",
				"mfa.failed": "Operation failed",
				"mfa.ttl": "Valid for {n}s",
				"login.title": "Session expired",
				"login.subtitle": "Your session has expired — please sign in again.",
				"login.username": "Username",
				"login.password": "Password",
				"login.button": "Sign in",
				"login.error": "Invalid username or password",
				"login.busy": "Signing in…",
				"login.codeTitle": "Two-factor",
				"login.codeSubtitle": "Enter the code from your authenticator (or a one-time backup code).",
				"login.codePlaceholder": "6-digit code or backup code",
				"login.codeButton": "Verify",
				"logout.label": "Log out",
				"logout.title": "Log out",
				"bootstrap.title": "Create the first admin account",
				"bootstrap.subtitle": "No account is configured. For safety, the first admin can only be created locally (loopback).",
				"bootstrap.button": "Create",
				"bootstrap.short": "Password must be at least 6 characters",
				"unknown": "unknown",
				"viewer.openTab": "Open in new tab",
				"viewer.empty": "Empty directory",
				"viewer.binary": "This file type cannot be previewed in the panel",
				"viewer.download": "Download file",
				"viewer.copy": "Copy",
				"viewer.copied": "Copied",
				"viewer.footnotes": "Footnotes",
				"viewer.renderError": "Render failed:",
				"viewer.docxNote": "Word document (.docx): plain text extracted — layout formatting is lost.",
				"viewer.truncated": "Content is long — showing only the first part.",
				"viewer.maximize": "Maximize",
				"viewer.restore": "Restore",
				"viewer.close": "Close",
				"viewer.resize": "Drag to resize",
				"viewer.allowedRoots": "Allowed roots",
				"files.title": "Allowed directories",
				"files.intro": "The remote file viewer reads only inside these directories. Add the directory that holds a path you want to preview in the right-hand panel.",
				"files.configRoots": "Roots provided by config",
				"files.userRoots": "Allowed directories (added here)",
				"files.effectiveRoots": "Currently effective roots",
				"files.pick": "Choose directory",
				"files.add": "Add",
				"files.remove": "Remove",
				"files.inputPlaceholder": "/absolute/path, e.g. /home/you/projects or E:\\CODE",
				"files.added": "Added",
				"files.removed": "Removed",
				"files.empty": "No extra directories yet — additions apply immediately",
				"files.pickFailed": "Directory picker unavailable — enter the path manually",
				"files.invalidPath": "Enter an absolute path",
				"files.disabled": "Remote file display is disabled (files.enabled: false)",
				"trustedHosts.title": "Trusted hosts (admin only)",
				"trustedHosts.intro": "To reach DSH 0.3 through a domain, enter the host from your browser address bar, with an optional port. Example: dsh.example.com or dsh.example.com:8443. Omit https://, paths and wildcards. Changes take effect immediately. Configure the first host from a local address.",
				"trustedHosts.label": "Hostname (optional port)",
				"trustedHosts.placeholder": "e.g. dsh.example.com or dsh.example.com:8443",
				"trustedHosts.add": "Save and enable",
				"trustedHosts.remove": "Remove",
				"trustedHosts.saved": "Saved; effective immediately",
				"trustedHosts.removed": "Removed; effective immediately",
				"trustedHosts.empty": "No hosts added here; local addresses remain available",
				"trustedHosts.configHosts": "Hosts from startup options or configuration (read only)",
				"trustedHosts.unavailable": "This DSH version cannot update trusted hosts live. Use --trusted-host or the profile configuration.",
				"trustedHosts.invalid": "Enter a hostname and optional port",
				"trustedHosts.currentWarning": "Removing the host you are using may immediately disconnect this page. You can sign in again from a local address. Continue?",
				"anonymous.title": "Anonymous paths (admin only)",
				"anonymous.pathLabel": "Path prefix",
				"anonymous.intro": "dsh-remote skips its session-cookie check for these paths and their descendants. Add only endpoints whose plugin validates its own API key or token; these paths can be reached without signing in. The /api and /auth paths are reserved. Example: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "e.g. /dsh-oh-my-claude/mcp",
				"anonymous.add": "Allow path",
				"anonymous.remove": "Remove",
				"anonymous.empty": "No anonymous paths configured",
				"anonymous.added": "Added and active immediately",
				"anonymous.removed": "Removed",
				"anonymous.invalid": "Enter a plugin endpoint path prefix",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			ja: {
				"settings.title": "認証とアカウント",
				"status.enabled": "認証は有効です",
				"status.disabled": "認証は無効です",
				"status.current": "ログイン中：",
				"status.bootstrap": "アカウントがまだありません。ログインページは最初の管理者の初期設定モードです（ループバックのみ）",
				"status.expired": "セッションの有効期限が切れました。もう一度ログインしてください",
				"accounts.title": "アカウント管理（管理者のみ）",
				"accounts.add": "アカウントを追加",
				"accounts.username": "ユーザー名",
				"accounts.password": "パスワード",
				"accounts.role": "ロール",
				"accounts.roleAdmin": "admin（すべての権限）",
				"accounts.roleUser": "user（設定・認証情報の操作は不可）",
				"accounts.roleGuest": "guest（読み取りのみ）",
				"accounts.addBtn": "追加",
				"accounts.reset": "パスワードを再設定",
				"accounts.remove": "削除",
				"accounts.newPassword": "新しいパスワード",
				"accounts.save": "保存",
				"accounts.none": "アカウントなし",
				"accounts.lastLogin": "最終ログイン",
				"accounts.message": "保存しました",
				"accounts.first": "最初のアカウント",
				"accounts.protectedHint": "最初のアカウントは削除できません。パスワードの再設定のみ可能です",
				"accounts.adminOnly": "管理者専用モード：アカウントの追加は無効です",
				"mfa.title": "二要素認証（MFA）",
				"mfa.enabled": "有効",
				"mfa.disabled": "未設定",
				"mfa.unavailable": "プラグインの設定で MFA は無効になっています",
				"mfa.enable": "二要素認証を有効にする",
				"mfa.disable": "二要素認証を無効にする",
				"mfa.status": "このアカウントの二要素認証の状態",
				"mfa.setup.intro": "認証アプリ（Google Authenticator、1Password、Authy など）にアカウントを追加してください：",
				"mfa.setup.secret": "キーを手動で入力",
				"mfa.setup.otpauth": "otpauth リンク",
				"mfa.setup.copy": "コピー",
				"mfa.setup.copied": "コピーしました",
				"mfa.setup.backup": "ワンタイムバックアップコード（各 1 回のみ使用可。安全な場所に保存してください）",
				"mfa.setup.verify": "有効にするには、認証アプリに表示されている現在の 6 桁のコードを入力してください：",
				"mfa.setup.verifyBtn": "確認して有効化",
				"mfa.code": "コード（またはバックアップコード）",
				"mfa.disable.hint": "無効化には現在のパスワードと有効なコード（またはバックアップコード）が必要です",
				"mfa.adminDisable": "MFA を無効にする",
				"mfa.adminDisable.confirm": "このアカウントの二要素認証を解除するには、管理者のパスワードを入力してください：",
				"mfa.on": "MFA オン",
				"mfa.off": "MFA オフ",
				"mfa.pending": "設定中",
				"mfa.badCode": "コードが正しくありません",
				"mfa.failed": "操作に失敗しました",
				"mfa.ttl": "残り {n} 秒有効",
				"login.title": "セッションの有効期限切れ",
				"login.subtitle": "セッションの有効期限が切れました。もう一度ログインしてください",
				"login.username": "ユーザー名",
				"login.password": "パスワード",
				"login.button": "ログイン",
				"login.error": "ユーザー名またはパスワードが正しくありません",
				"login.busy": "ログイン中…",
				"login.codeTitle": "二要素認証",
				"login.codeSubtitle": "認証アプリのコード（またはワンタイムバックアップコード）を入力してください",
				"login.codePlaceholder": "6 桁のコードまたはバックアップコード",
				"login.codeButton": "確認",
				"logout.label": "ログアウト",
				"logout.title": "ログアウト",
				"bootstrap.title": "最初の管理者アカウントを作成",
				"bootstrap.subtitle": "アカウントがまだ設定されていません。安全のため、最初の管理者アカウントはローカル（ループバック）でのみ作成できます",
				"bootstrap.button": "作成",
				"bootstrap.short": "パスワードは 6 文字以上にしてください",
				"unknown": "不明",
				"viewer.openTab": "新しいタブで開く",
				"viewer.empty": "空のディレクトリ",
				"viewer.binary": "この種類のファイルはパネルでプレビューできません",
				"viewer.download": "ファイルをダウンロード",
				"viewer.copy": "コピー",
				"viewer.copied": "コピーしました",
				"viewer.footnotes": "脚注",
				"viewer.renderError": "レンダリングに失敗しました：",
				"viewer.docxNote": "Word 文書（.docx）：テキストのみを抽出したため、レイアウトは反映されません",
				"viewer.truncated": "内容が長いため、先頭部分のみ表示しています",
				"viewer.maximize": "最大化",
				"viewer.restore": "元に戻す",
				"viewer.close": "閉じる",
				"viewer.resize": "ドラッグしてサイズ変更",
				"viewer.allowedRoots": "許可されたルート",
				"files.title": "許可されたディレクトリ",
				"files.intro": "リモートファイルビューアは、これらのディレクトリ内のみを読み取ります。右側のパネルでプレビューしたいパスを含むディレクトリを追加してください",
				"files.configRoots": "設定ファイルで指定されたルート",
				"files.userRoots": "許可されたディレクトリ（このページで追加）",
				"files.effectiveRoots": "現在有効なルート",
				"files.pick": "ディレクトリを選択",
				"files.add": "追加",
				"files.remove": "削除",
				"files.inputPlaceholder": "/絶対/パス（例: /home/you/projects または E:\\\\CODE）",
				"files.added": "追加しました",
				"files.removed": "削除しました",
				"files.empty": "追加のディレクトリはまだありません。追加するとすぐに反映されます",
				"files.pickFailed": "ディレクトリ選択を利用できません。パスを手動で入力してください",
				"files.invalidPath": "絶対パスを入力してください",
				"files.disabled": "リモートファイルの表示は無効です（files.enabled: false）",
				"trustedHosts.title": "信頼するホスト（管理者のみ）",
				"trustedHosts.intro": "ドメインで DSH 0.3 にアクセスする場合、ブラウザーのアドレス欄にあるホスト名を入力します。ポートは任意です。例: dsh.example.com または dsh.example.com:8443。https://、パス、ワイルドカードは不要です。保存後すぐに有効になります。最初の設定はローカルアドレスから行ってください。",
				"trustedHosts.label": "ホスト名（ポートは任意）",
				"trustedHosts.placeholder": "例: dsh.example.com または dsh.example.com:8443",
				"trustedHosts.add": "保存して有効化",
				"trustedHosts.remove": "削除",
				"trustedHosts.saved": "保存しました。すぐに有効です",
				"trustedHosts.removed": "削除しました。すぐに反映されます",
				"trustedHosts.empty": "追加されたホストはありません。ローカルアドレスは引き続き使用できます",
				"trustedHosts.configHosts": "起動オプションまたは設定ファイルのホスト（読み取り専用）",
				"trustedHosts.unavailable": "この DSH バージョンではホストの信頼設定を即時更新できません。--trusted-host またはプロファイル設定を使用してください。",
				"trustedHosts.invalid": "ホスト名と任意のポートを入力してください",
				"trustedHosts.currentWarning": "現在のホストを削除すると、このページにすぐアクセスできなくなる場合があります。ローカルアドレスから再ログインできます。続行しますか？",
				"anonymous.title": "匿名パス（管理者のみ）",
				"anonymous.pathLabel": "パスのプレフィックス",
				"anonymous.intro": "これらのパスとその配下では、dsh-remote のセッション Cookie チェックをスキップします。プラグイン自身が API キーやトークンを検証するエンドポイントのみを追加してください。ログインせずにアクセスできます。/api と /auth のパスは予約済みです。例: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "例: /dsh-oh-my-claude/mcp",
				"anonymous.add": "パスを許可",
				"anonymous.remove": "削除",
				"anonymous.empty": "匿名パスは設定されていません",
				"anonymous.added": "追加しました（すぐに有効になります）",
				"anonymous.removed": "削除しました",
				"anonymous.invalid": "プラグインのエンドポイントのパスプレフィックスを入力してください",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			es: {
				"settings.title": "Autenticación y cuentas",
				"status.enabled": "Autenticación activada",
				"status.disabled": "Autenticación desactivada",
				"status.current": "Sesión iniciada como",
				"status.bootstrap": "Aún no hay cuentas: la página de acceso está en modo de creación del primer administrador (solo equipo local).",
				"status.expired": "La sesión ha caducado; vuelve a iniciar sesión.",
				"accounts.title": "Gestión de cuentas (solo administradores)",
				"accounts.add": "Añadir cuenta",
				"accounts.username": "Usuario",
				"accounts.password": "Contraseña",
				"accounts.role": "Rol",
				"accounts.roleAdmin": "admin (acceso total)",
				"accounts.roleUser": "user (sin acceso a ajustes ni credenciales)",
				"accounts.roleGuest": "guest (solo lectura)",
				"accounts.addBtn": "Añadir",
				"accounts.reset": "Restablecer contraseña",
				"accounts.remove": "Eliminar",
				"accounts.newPassword": "Nueva contraseña",
				"accounts.save": "Guardar",
				"accounts.none": "Sin cuentas",
				"accounts.lastLogin": "Último acceso",
				"accounts.message": "Guardado",
				"accounts.first": "Primera cuenta",
				"accounts.protectedHint": "La primera cuenta no se puede eliminar; solo se puede restablecer su contraseña.",
				"accounts.adminOnly": "Modo solo administradores: la creación de cuentas está desactivada",
				"mfa.title": "Autenticación en dos pasos (MFA)",
				"mfa.enabled": "Activada",
				"mfa.disabled": "No activada",
				"mfa.unavailable": "MFA está desactivado en la configuración del complemento",
				"mfa.enable": "Activar doble factor",
				"mfa.disable": "Desactivar doble factor",
				"mfa.status": "Estado del doble factor de tu cuenta",
				"mfa.setup.intro": "Añade la cuenta en una app de autenticación (Google Authenticator, 1Password, Authy, …):",
				"mfa.setup.secret": "Introducir la clave manualmente",
				"mfa.setup.otpauth": "enlace otpauth",
				"mfa.setup.copy": "Copiar",
				"mfa.setup.copied": "Copiado",
				"mfa.setup.backup": "Códigos de respaldo de un solo uso (cada uno sirve una vez; guárdalos en un lugar seguro)",
				"mfa.setup.verify": "Introduce el código de 6 dígitos actual del autenticador para activarlo:",
				"mfa.setup.verifyBtn": "Verificar y activar",
				"mfa.code": "Código (o código de respaldo)",
				"mfa.disable.hint": "Para desactivarlo necesitas tu contraseña y un código válido (o un código de respaldo).",
				"mfa.adminDisable": "Desactivar MFA",
				"mfa.adminDisable.confirm": "Introduce tu contraseña de administrador para quitar el doble factor de esta cuenta:",
				"mfa.on": "MFA activado",
				"mfa.off": "MFA desactivado",
				"mfa.pending": "pendiente",
				"mfa.badCode": "Código no válido",
				"mfa.failed": "La operación ha fallado",
				"mfa.ttl": "Válido durante {n} s",
				"login.title": "Sesión caducada",
				"login.subtitle": "Tu sesión ha caducado; vuelve a iniciar sesión.",
				"login.username": "Usuario",
				"login.password": "Contraseña",
				"login.button": "Iniciar sesión",
				"login.error": "Usuario o contraseña incorrectos",
				"login.busy": "Iniciando sesión…",
				"login.codeTitle": "Doble factor",
				"login.codeSubtitle": "Introduce el código de tu autenticador (o un código de respaldo de un solo uso).",
				"login.codePlaceholder": "Código de 6 dígitos o código de respaldo",
				"login.codeButton": "Verificar",
				"logout.label": "Cerrar sesión",
				"logout.title": "Cerrar sesión",
				"bootstrap.title": "Crear la primera cuenta de administrador",
				"bootstrap.subtitle": "No hay ninguna cuenta configurada. Por seguridad, el primer administrador solo se puede crear en local (loopback).",
				"bootstrap.button": "Crear",
				"bootstrap.short": "La contraseña debe tener al menos 6 caracteres",
				"unknown": "desconocido",
				"viewer.openTab": "Abrir en una pestaña nueva",
				"viewer.empty": "Directorio vacío",
				"viewer.binary": "Este tipo de archivo no se puede previsualizar en el panel",
				"viewer.download": "Descargar archivo",
				"viewer.copy": "Copiar",
				"viewer.copied": "Copiado",
				"viewer.footnotes": "Notas al pie",
				"viewer.renderError": "No se pudo representar:",
				"viewer.docxNote": "Documento de Word (.docx): se ha extraído el texto sin formato, por lo que se pierden los estilos.",
				"viewer.truncated": "El contenido es largo; solo se muestra la primera parte.",
				"viewer.maximize": "Maximizar",
				"viewer.restore": "Restaurar",
				"viewer.close": "Cerrar",
				"viewer.resize": "Arrastra para cambiar el tamaño",
				"viewer.allowedRoots": "Directorios raíz permitidos",
				"files.title": "Directorios permitidos",
				"files.intro": "El visor de archivos remoto solo lee dentro de estos directorios. Añade el directorio que contiene la ruta que quieres previsualizar en el panel derecho.",
				"files.configRoots": "Directorios raíz definidos en la configuración",
				"files.userRoots": "Directorios permitidos (añadidos aquí)",
				"files.effectiveRoots": "Directorios raíz en vigor",
				"files.pick": "Elegir directorio",
				"files.add": "Añadir",
				"files.remove": "Quitar",
				"files.inputPlaceholder": "/ruta/absoluta, p. ej. /home/you/projects o E:\\\\CODE",
				"files.added": "Añadido",
				"files.removed": "Quitado",
				"files.empty": "Aún no hay directorios adicionales; las adiciones se aplican al instante",
				"files.pickFailed": "El selector de directorios no está disponible; introduce la ruta manualmente",
				"files.invalidPath": "Introduce una ruta absoluta",
				"files.disabled": "La visualización remota de archivos está desactivada (files.enabled: false)",
				"trustedHosts.title": "Hosts de confianza (solo administradores)",
				"trustedHosts.intro": "Para abrir DSH 0.3 desde un dominio, introduce el host de la barra de direcciones, con puerto opcional. Ejemplo: dsh.example.com o dsh.example.com:8443. Sin https://, rutas ni comodines. Los cambios se aplican de inmediato. Configura el primer host desde una dirección local.",
				"trustedHosts.label": "Nombre de host (puerto opcional)",
				"trustedHosts.placeholder": "p. ej. dsh.example.com o dsh.example.com:8443",
				"trustedHosts.add": "Guardar y activar",
				"trustedHosts.remove": "Quitar",
				"trustedHosts.saved": "Guardado; aplicado de inmediato",
				"trustedHosts.removed": "Quitado; aplicado de inmediato",
				"trustedHosts.empty": "No hay hosts añadidos aquí; las direcciones locales siguen disponibles",
				"trustedHosts.configHosts": "Hosts de inicio o configuración (solo lectura)",
				"trustedHosts.unavailable": "Esta versión de DSH no permite actualizar hosts en vivo. Usa --trusted-host o la configuración del perfil.",
				"trustedHosts.invalid": "Introduce un host y un puerto opcional",
				"trustedHosts.currentWarning": "Quitar el host actual puede desconectar esta página. Puedes volver a entrar desde una dirección local. ¿Continuar?",
				"anonymous.title": "Rutas anónimas (solo administradores)",
				"anonymous.pathLabel": "Prefijo de ruta",
				"anonymous.intro": "dsh-remote omite la comprobación de la cookie de sesión en estas rutas y sus subrutas. Añade solo endpoints cuyo complemento valide su propia clave de API o token; se puede acceder a estas rutas sin iniciar sesión. Las rutas /api y /auth están reservadas. Ejemplo: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "p. ej. /dsh-oh-my-claude/mcp",
				"anonymous.add": "Permitir ruta",
				"anonymous.remove": "Quitar",
				"anonymous.empty": "No hay rutas anónimas configuradas",
				"anonymous.added": "Añadida y activa al instante",
				"anonymous.removed": "Quitada",
				"anonymous.invalid": "Introduce un prefijo de ruta de endpoint del complemento",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			fr: {
				"settings.title": "Authentification et comptes",
				"status.enabled": "Authentification activée",
				"status.disabled": "Authentification désactivée",
				"status.current": "Connecté en tant que",
				"status.bootstrap": "Aucun compte pour l'instant : la page de connexion est en mode initialisation du premier administrateur (boucle locale uniquement).",
				"status.expired": "Session expirée — veuillez vous reconnecter.",
				"accounts.title": "Gestion des comptes (administrateurs uniquement)",
				"accounts.add": "Ajouter un compte",
				"accounts.username": "Nom d'utilisateur",
				"accounts.password": "Mot de passe",
				"accounts.role": "Rôle",
				"accounts.roleAdmin": "admin (accès complet)",
				"accounts.roleUser": "user (sans accès aux réglages ni aux identifiants)",
				"accounts.roleGuest": "guest (lecture seule)",
				"accounts.addBtn": "Ajouter",
				"accounts.reset": "Réinitialiser le mot de passe",
				"accounts.remove": "Supprimer",
				"accounts.newPassword": "Nouveau mot de passe",
				"accounts.save": "Enregistrer",
				"accounts.none": "Aucun compte",
				"accounts.lastLogin": "Dernière connexion",
				"accounts.message": "Enregistré",
				"accounts.first": "Premier compte",
				"accounts.protectedHint": "Le premier compte ne peut pas être supprimé — seul son mot de passe peut être réinitialisé.",
				"accounts.adminOnly": "Mode administrateurs uniquement : la création de comptes est désactivée",
				"mfa.title": "Authentification à deux facteurs (MFA)",
				"mfa.enabled": "Activée",
				"mfa.disabled": "Non activée",
				"mfa.unavailable": "La MFA est désactivée dans la configuration du plugin",
				"mfa.enable": "Activer l'authentification à deux facteurs",
				"mfa.disable": "Désactiver l'authentification à deux facteurs",
				"mfa.status": "État de l'authentification à deux facteurs de votre compte",
				"mfa.setup.intro": "Ajoutez ce compte dans une application d'authentification (Google Authenticator, 1Password, Authy, …) :",
				"mfa.setup.secret": "Saisir la clé manuellement",
				"mfa.setup.otpauth": "lien otpauth",
				"mfa.setup.copy": "Copier",
				"mfa.setup.copied": "Copié",
				"mfa.setup.backup": "Codes de secours à usage unique (chacun utilisable une seule fois — conservez-les en lieu sûr)",
				"mfa.setup.verify": "Saisissez le code à 6 chiffres affiché actuellement dans l'application d'authentification pour activer :",
				"mfa.setup.verifyBtn": "Vérifier et activer",
				"mfa.code": "Code (ou code de secours)",
				"mfa.disable.hint": "La désactivation nécessite votre mot de passe et un code valide (ou un code de secours).",
				"mfa.adminDisable": "Désactiver la MFA",
				"mfa.adminDisable.confirm": "Saisissez votre mot de passe administrateur pour retirer l'authentification à deux facteurs de ce compte :",
				"mfa.on": "MFA activée",
				"mfa.off": "MFA désactivée",
				"mfa.pending": "en attente",
				"mfa.badCode": "Code invalide",
				"mfa.failed": "Échec de l'opération",
				"mfa.ttl": "Valide {n} s",
				"login.title": "Session expirée",
				"login.subtitle": "Votre session a expiré — veuillez vous reconnecter.",
				"login.username": "Nom d'utilisateur",
				"login.password": "Mot de passe",
				"login.button": "Se connecter",
				"login.error": "Nom d'utilisateur ou mot de passe incorrect",
				"login.busy": "Connexion…",
				"login.codeTitle": "Double authentification",
				"login.codeSubtitle": "Saisissez le code de votre application d'authentification (ou un code de secours à usage unique).",
				"login.codePlaceholder": "Code à 6 chiffres ou code de secours",
				"login.codeButton": "Vérifier",
				"logout.label": "Se déconnecter",
				"logout.title": "Se déconnecter",
				"bootstrap.title": "Créer le premier compte administrateur",
				"bootstrap.subtitle": "Aucun compte n'est configuré. Pour des raisons de sécurité, le premier administrateur ne peut être créé que localement (boucle locale).",
				"bootstrap.button": "Créer",
				"bootstrap.short": "Le mot de passe doit comporter au moins 6 caractères",
				"unknown": "inconnu",
				"viewer.openTab": "Ouvrir dans un nouvel onglet",
				"viewer.empty": "Dossier vide",
				"viewer.binary": "Ce type de fichier ne peut pas être prévisualisé dans le panneau",
				"viewer.download": "Télécharger le fichier",
				"viewer.copy": "Copier",
				"viewer.copied": "Copié",
				"viewer.footnotes": "Notes de bas de page",
				"viewer.renderError": "Échec du rendu :",
				"viewer.docxNote": "Document Word (.docx) : texte brut extrait — la mise en forme est perdue.",
				"viewer.truncated": "Contenu long — seule la première partie est affichée.",
				"viewer.maximize": "Agrandir",
				"viewer.restore": "Restaurer",
				"viewer.close": "Fermer",
				"viewer.resize": "Faire glisser pour redimensionner",
				"viewer.allowedRoots": "Répertoires autorisés",
				"files.title": "Répertoires autorisés",
				"files.intro": "La visionneuse de fichiers distante ne lit que ces répertoires. Ajoutez le répertoire qui contient le chemin à prévisualiser dans le panneau de droite.",
				"files.configRoots": "Répertoires fournis par la configuration",
				"files.userRoots": "Répertoires autorisés (ajoutés ici)",
				"files.effectiveRoots": "Répertoires effectifs",
				"files.pick": "Choisir un répertoire",
				"files.add": "Ajouter",
				"files.remove": "Retirer",
				"files.inputPlaceholder": "/chemin/absolu, ex. /home/you/projects ou E:\\\\CODE",
				"files.added": "Ajouté",
				"files.removed": "Retiré",
				"files.empty": "Aucun répertoire supplémentaire — les ajouts s'appliquent immédiatement",
				"files.pickFailed": "Sélecteur de répertoire indisponible — saisissez le chemin manuellement",
				"files.invalidPath": "Saisissez un chemin absolu",
				"files.disabled": "L'affichage des fichiers distants est désactivé (files.enabled: false)",
				"trustedHosts.title": "Hôtes approuvés (administrateur uniquement)",
				"trustedHosts.intro": "Pour accéder à DSH 0.3 via un domaine, saisissez l'hôte de la barre d'adresse, avec un port facultatif. Exemple : dsh.example.com ou dsh.example.com:8443. Sans https://, chemin ni caractère générique. Les changements prennent effet immédiatement. Configurez le premier hôte depuis une adresse locale.",
				"trustedHosts.label": "Nom d'hôte (port facultatif)",
				"trustedHosts.placeholder": "ex. dsh.example.com ou dsh.example.com:8443",
				"trustedHosts.add": "Enregistrer et activer",
				"trustedHosts.remove": "Retirer",
				"trustedHosts.saved": "Enregistré ; effet immédiat",
				"trustedHosts.removed": "Retiré ; effet immédiat",
				"trustedHosts.empty": "Aucun hôte ajouté ici ; les adresses locales restent accessibles",
				"trustedHosts.configHosts": "Hôtes des options de démarrage ou du profil (lecture seule)",
				"trustedHosts.unavailable": "Cette version de DSH ne permet pas la mise à jour immédiate. Utilisez --trusted-host ou le profil.",
				"trustedHosts.invalid": "Saisissez un hôte et, si besoin, un port",
				"trustedHosts.currentWarning": "Retirer l'hôte actuel peut déconnecter cette page immédiatement. Vous pourrez revenir depuis une adresse locale. Continuer ?",
				"anonymous.title": "Chemins anonymes (administrateurs uniquement)",
				"anonymous.pathLabel": "Préfixe de chemin",
				"anonymous.intro": "dsh-remote ignore la vérification du cookie de session pour ces chemins et leurs sous-chemins. N'ajoutez que des points de terminaison dont le plugin vérifie lui-même sa clé d'API ou son jeton ; ces chemins sont accessibles sans connexion. Les chemins /api et /auth sont réservés. Exemple : /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "ex. /dsh-oh-my-claude/mcp",
				"anonymous.add": "Autoriser le chemin",
				"anonymous.remove": "Retirer",
				"anonymous.empty": "Aucun chemin anonyme configuré",
				"anonymous.added": "Ajouté et actif immédiatement",
				"anonymous.removed": "Retiré",
				"anonymous.invalid": "Saisissez un préfixe de chemin d'API de plugin",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			de: {
				"settings.title": "Anmeldung & Konten",
				"status.enabled": "Authentifizierung aktiviert",
				"status.disabled": "Authentifizierung deaktiviert",
				"status.current": "Angemeldet als",
				"status.bootstrap": "Noch keine Konten: Die Anmeldeseite befindet sich im Einrichtungsmodus für den ersten Administrator (nur lokal).",
				"status.expired": "Sitzung abgelaufen – bitte erneut anmelden.",
				"accounts.title": "Kontoverwaltung (nur Administratoren)",
				"accounts.add": "Konto hinzufügen",
				"accounts.username": "Benutzername",
				"accounts.password": "Passwort",
				"accounts.role": "Rolle",
				"accounts.roleAdmin": "admin (Vollzugriff)",
				"accounts.roleUser": "user (ohne Einstellungs- und Zugangsdatenbereich)",
				"accounts.roleGuest": "guest (nur Lesen)",
				"accounts.addBtn": "Hinzufügen",
				"accounts.reset": "Passwort zurücksetzen",
				"accounts.remove": "Entfernen",
				"accounts.newPassword": "Neues Passwort",
				"accounts.save": "Speichern",
				"accounts.none": "Keine Konten",
				"accounts.lastLogin": "Letzte Anmeldung",
				"accounts.message": "Gespeichert",
				"accounts.first": "Erstes Konto",
				"accounts.protectedHint": "Das erste Konto kann nicht entfernt werden – nur sein Passwort lässt sich zurücksetzen.",
				"accounts.adminOnly": "Nur-Administrator-Modus: Das Anlegen von Konten ist deaktiviert",
				"mfa.title": "Zwei-Faktor-Authentifizierung (MFA)",
				"mfa.enabled": "Aktiviert",
				"mfa.disabled": "Nicht aktiviert",
				"mfa.unavailable": "MFA ist in der Plugin-Konfiguration deaktiviert",
				"mfa.enable": "Zwei-Faktor aktivieren",
				"mfa.disable": "Zwei-Faktor deaktivieren",
				"mfa.status": "Zwei-Faktor-Status für Ihr Konto",
				"mfa.setup.intro": "Fügen Sie das Konto in einer Authenticator-App hinzu (Google Authenticator, 1Password, Authy, …):",
				"mfa.setup.secret": "Schlüssel manuell eingeben",
				"mfa.setup.otpauth": "otpauth-Link",
				"mfa.setup.copy": "Kopieren",
				"mfa.setup.copied": "Kopiert",
				"mfa.setup.backup": "Einmalige Backup-Codes (jeder nur einmal gültig – sicher aufbewahren)",
				"mfa.setup.verify": "Geben Sie den aktuellen 6-stelligen Code aus der Authenticator-App ein, um zu aktivieren:",
				"mfa.setup.verifyBtn": "Bestätigen & aktivieren",
				"mfa.code": "Code (oder Backup-Code)",
				"mfa.disable.hint": "Zum Deaktivieren werden Ihr Passwort und ein gültiger Code (oder Backup-Code) benötigt.",
				"mfa.adminDisable": "MFA deaktivieren",
				"mfa.adminDisable.confirm": "Geben Sie Ihr Administrator-Passwort ein, um den Zwei-Faktor-Schutz dieses Kontos zu entfernen:",
				"mfa.on": "MFA an",
				"mfa.off": "MFA aus",
				"mfa.pending": "ausstehend",
				"mfa.badCode": "Ungültiger Code",
				"mfa.failed": "Vorgang fehlgeschlagen",
				"mfa.ttl": "Noch {n} s gültig",
				"login.title": "Sitzung abgelaufen",
				"login.subtitle": "Ihre Sitzung ist abgelaufen – bitte erneut anmelden.",
				"login.username": "Benutzername",
				"login.password": "Passwort",
				"login.button": "Anmelden",
				"login.error": "Benutzername oder Passwort ungültig",
				"login.busy": "Anmeldung läuft…",
				"login.codeTitle": "Zwei-Faktor",
				"login.codeSubtitle": "Geben Sie den Code aus Ihrer Authenticator-App ein (oder einen einmaligen Backup-Code).",
				"login.codePlaceholder": "6-stelliger Code oder Backup-Code",
				"login.codeButton": "Bestätigen",
				"logout.label": "Abmelden",
				"logout.title": "Abmelden",
				"bootstrap.title": "Erstes Administratorkonto erstellen",
				"bootstrap.subtitle": "Es ist kein Konto eingerichtet. Aus Sicherheitsgründen kann der erste Administrator nur lokal (loopback) erstellt werden.",
				"bootstrap.button": "Erstellen",
				"bootstrap.short": "Das Passwort muss mindestens 6 Zeichen lang sein",
				"unknown": "unbekannt",
				"viewer.openTab": "In neuem Tab öffnen",
				"viewer.empty": "Leeres Verzeichnis",
				"viewer.binary": "Dieser Dateityp kann im Panel nicht angezeigt werden",
				"viewer.download": "Datei herunterladen",
				"viewer.copy": "Kopieren",
				"viewer.copied": "Kopiert",
				"viewer.footnotes": "Fußnoten",
				"viewer.renderError": "Darstellung fehlgeschlagen:",
				"viewer.docxNote": "Word-Dokument (.docx): Nur der Text wurde übernommen – die Formatierung geht verloren.",
				"viewer.truncated": "Der Inhalt ist lang – es wird nur der erste Teil angezeigt.",
				"viewer.maximize": "Maximieren",
				"viewer.restore": "Wiederherstellen",
				"viewer.close": "Schließen",
				"viewer.resize": "Zum Ändern der Breite ziehen",
				"viewer.allowedRoots": "Zulässige Stammverzeichnisse",
				"files.title": "Zulässige Verzeichnisse",
				"files.intro": "Der Remote-Dateibetrachter liest nur innerhalb dieser Verzeichnisse. Fügen Sie das Verzeichnis hinzu, das einen Pfad enthält, den Sie im rechten Panel anzeigen möchten.",
				"files.configRoots": "Stammverzeichnisse aus der Konfiguration",
				"files.userRoots": "Zulässige Verzeichnisse (hier hinzugefügt)",
				"files.effectiveRoots": "Derzeit wirksame Stammverzeichnisse",
				"files.pick": "Verzeichnis wählen",
				"files.add": "Hinzufügen",
				"files.remove": "Entfernen",
				"files.inputPlaceholder": "/absoluter/Pfad, z. B. /home/you/projects oder \\\\CODE",
				"files.added": "Hinzugefügt",
				"files.removed": "Entfernt",
				"files.empty": "Noch keine zusätzlichen Verzeichnisse – Änderungen gelten sofort",
				"files.pickFailed": "Verzeichnisauswahl nicht verfügbar – Pfad manuell eingeben",
				"files.invalidPath": "Bitte einen absoluten Pfad eingeben",
				"files.disabled": "Remote-Dateianzeige ist deaktiviert (files.enabled: false)",
				"trustedHosts.title": "Vertrauenswürdige Hosts (nur Administratoren)",
				"trustedHosts.intro": "Für DSH 0.3 über eine Domain den Host aus der Browseradresszeile eingeben, optional mit Port. Beispiel: dsh.example.com oder dsh.example.com:8443. Ohne https://, Pfad oder Platzhalter. Änderungen gelten sofort. Den ersten Host über eine lokale Adresse einrichten.",
				"trustedHosts.label": "Hostname (Port optional)",
				"trustedHosts.placeholder": "z. B. dsh.example.com oder dsh.example.com:8443",
				"trustedHosts.add": "Speichern und aktivieren",
				"trustedHosts.remove": "Entfernen",
				"trustedHosts.saved": "Gespeichert; sofort aktiv",
				"trustedHosts.removed": "Entfernt; sofort wirksam",
				"trustedHosts.empty": "Hier keine Hosts hinzugefügt; lokale Adressen bleiben erreichbar",
				"trustedHosts.configHosts": "Hosts aus Startoptionen oder Profil (schreibgeschützt)",
				"trustedHosts.unavailable": "Diese DSH-Version kann Hosts nicht sofort ändern. --trusted-host oder die Profilkonfiguration verwenden.",
				"trustedHosts.invalid": "Hostname und optionalen Port eingeben",
				"trustedHosts.currentWarning": "Durch Entfernen des aktuellen Hosts kann diese Seite sofort unerreichbar werden. Eine Anmeldung über eine lokale Adresse ist weiterhin möglich. Fortfahren?",
				"anonymous.title": "Anonyme Pfade (nur Administratoren)",
				"anonymous.pathLabel": "Pfadpräfix",
				"anonymous.intro": "Für diese Pfade und ihre Unterpfade überspringt dsh-remote die Prüfung des Sitzungs-Cookies. Fügen Sie nur Endpunkte hinzu, deren Plugin einen eigenen API-Schlüssel oder ein eigenes Token prüft; diese Pfade sind ohne Anmeldung erreichbar. Die Pfade /api und /auth sind reserviert. Beispiel: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "z. B. /dsh-oh-my-claude/mcp",
				"anonymous.add": "Pfad erlauben",
				"anonymous.remove": "Entfernen",
				"anonymous.empty": "Keine anonymen Pfade konfiguriert",
				"anonymous.added": "Hinzugefügt und sofort aktiv",
				"anonymous.removed": "Entfernt",
				"anonymous.invalid": "Bitte ein Pfadpräfix eines Plugin-Endpunkts eingeben",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			ru: {
				"settings.title": "Вход и аккаунты",
				"status.enabled": "Аутентификация включена",
				"status.disabled": "Аутентификация отключена",
				"status.current": "Вы вошли как",
				"status.bootstrap": "Аккаунтов пока нет: страница входа работает в режиме создания первого администратора (только с локального хоста).",
				"status.expired": "Сеанс истёк — войдите снова.",
				"accounts.title": "Управление аккаунтами (только для администратора)",
				"accounts.add": "Добавить аккаунт",
				"accounts.username": "Имя пользователя",
				"accounts.password": "Пароль",
				"accounts.role": "Роль",
				"accounts.roleAdmin": "admin (полный доступ)",
				"accounts.roleUser": "user (без доступа к настройкам и учётным данным)",
				"accounts.roleGuest": "guest (только чтение)",
				"accounts.addBtn": "Добавить",
				"accounts.reset": "Сбросить пароль",
				"accounts.remove": "Удалить",
				"accounts.newPassword": "Новый пароль",
				"accounts.save": "Сохранить",
				"accounts.none": "Нет аккаунтов",
				"accounts.lastLogin": "Последний вход",
				"accounts.message": "Сохранено",
				"accounts.first": "Первый аккаунт",
				"accounts.protectedHint": "Первый аккаунт нельзя удалить — можно только сбросить его пароль.",
				"accounts.adminOnly": "Режим только для администратора: создание аккаунтов отключено",
				"mfa.title": "Двухфакторная аутентификация (MFA)",
				"mfa.enabled": "Включена",
				"mfa.disabled": "Не включена",
				"mfa.unavailable": "MFA отключена в конфигурации плагина",
				"mfa.enable": "Включить двухфакторную аутентификацию",
				"mfa.disable": "Отключить двухфакторную аутентификацию",
				"mfa.status": "Статус двухфакторной аутентификации вашего аккаунта",
				"mfa.setup.intro": "Добавьте аккаунт в приложении-аутентификаторе (Google Authenticator, 1Password, Authy, …):",
				"mfa.setup.secret": "Ввести ключ вручную",
				"mfa.setup.otpauth": "Ссылка otpauth",
				"mfa.setup.copy": "Копировать",
				"mfa.setup.copied": "Скопировано",
				"mfa.setup.backup": "Одноразовые резервные коды (каждый можно использовать один раз — сохраните их в надёжном месте)",
				"mfa.setup.verify": "Введите текущий 6-значный код из аутентификатора, чтобы включить:",
				"mfa.setup.verifyBtn": "Проверить и включить",
				"mfa.code": "Код (или резервный код)",
				"mfa.disable.hint": "Для отключения нужны ваш пароль и действительный код (или резервный код).",
				"mfa.adminDisable": "Отключить MFA",
				"mfa.adminDisable.confirm": "Введите пароль администратора, чтобы снять двухфакторную аутентификацию этого аккаунта:",
				"mfa.on": "MFA включена",
				"mfa.off": "MFA отключена",
				"mfa.pending": "настройка",
				"mfa.badCode": "Неверный код",
				"mfa.failed": "Не удалось выполнить операцию",
				"mfa.ttl": "Действителен {n} с",
				"login.title": "Сеанс истёк",
				"login.subtitle": "Срок действия сеанса истёк — войдите снова.",
				"login.username": "Имя пользователя",
				"login.password": "Пароль",
				"login.button": "Войти",
				"login.error": "Неверное имя пользователя или пароль",
				"login.busy": "Вход…",
				"login.codeTitle": "Двухфакторная аутентификация",
				"login.codeSubtitle": "Введите код из аутентификатора (или одноразовый резервный код).",
				"login.codePlaceholder": "6-значный код или резервный код",
				"login.codeButton": "Проверить",
				"logout.label": "Выйти",
				"logout.title": "Выход",
				"bootstrap.title": "Создание первого аккаунта администратора",
				"bootstrap.subtitle": "Аккаунты не настроены. В целях безопасности первый администратор может быть создан только локально (loopback).",
				"bootstrap.button": "Создать",
				"bootstrap.short": "Пароль должен содержать не менее 6 символов",
				"unknown": "неизвестно",
				"viewer.openTab": "Открыть в новой вкладке",
				"viewer.empty": "Каталог пуст",
				"viewer.binary": "Этот тип файлов нельзя просмотреть в панели",
				"viewer.download": "Скачать файл",
				"viewer.copy": "Копировать",
				"viewer.copied": "Скопировано",
				"viewer.footnotes": "Сноски",
				"viewer.renderError": "Ошибка отрисовки:",
				"viewer.docxNote": "Документ Word (.docx): извлечён обычный текст — оформление и вёрстка теряются.",
				"viewer.truncated": "Содержимое длинное — показана только первая часть.",
				"viewer.maximize": "Развернуть",
				"viewer.restore": "Восстановить",
				"viewer.close": "Закрыть",
				"viewer.resize": "Перетащите, чтобы изменить ширину",
				"viewer.allowedRoots": "Разрешённые корневые каталоги",
				"files.title": "Разрешённые каталоги",
				"files.intro": "Удалённый просмотрщик файлов читает только внутри этих каталогов. Добавьте каталог, в котором находится нужный путь, чтобы открыть его в панели справа.",
				"files.configRoots": "Корневые каталоги из конфигурации",
				"files.userRoots": "Разрешённые каталоги (добавленные здесь)",
				"files.effectiveRoots": "Действующие корневые каталоги",
				"files.pick": "Выбрать каталог",
				"files.add": "Добавить",
				"files.remove": "Удалить",
				"files.inputPlaceholder": "/абсолютный/путь, например /home/you/projects или E:\\\\CODE",
				"files.added": "Добавлено",
				"files.removed": "Удалено",
				"files.empty": "Дополнительных каталогов пока нет — изменения вступают в силу сразу",
				"files.pickFailed": "Выбор каталога недоступен — введите путь вручную",
				"files.invalidPath": "Введите абсолютный путь",
				"files.disabled": "Показ удалённых файлов отключён (files.enabled: false)",
				"trustedHosts.title": "Доверенные хосты (только для администратора)",
				"trustedHosts.intro": "Для доступа к DSH 0.3 через домен укажите хост из адресной строки браузера; порт необязателен. Пример: dsh.example.com или dsh.example.com:8443. Без https://, пути и шаблонов. Изменения действуют сразу. Первый хост настройте с локального адреса.",
				"trustedHosts.label": "Имя хоста (порт необязателен)",
				"trustedHosts.placeholder": "например, dsh.example.com или dsh.example.com:8443",
				"trustedHosts.add": "Сохранить и включить",
				"trustedHosts.remove": "Удалить",
				"trustedHosts.saved": "Сохранено; действует сразу",
				"trustedHosts.removed": "Удалено; действует сразу",
				"trustedHosts.empty": "Добавленных хостов нет; локальные адреса остаются доступны",
				"trustedHosts.configHosts": "Хосты из параметров запуска или профиля (только чтение)",
				"trustedHosts.unavailable": "Эта версия DSH не поддерживает мгновенное обновление хостов. Используйте --trusted-host или профиль.",
				"trustedHosts.invalid": "Введите имя хоста и при необходимости порт",
				"trustedHosts.currentWarning": "Удаление текущего хоста может сразу отключить эту страницу. Повторно войти можно с локального адреса. Продолжить?",
				"anonymous.title": "Пути анонимного доступа (только для администратора)",
				"anonymous.pathLabel": "Префикс пути",
				"anonymous.intro": "Для этих путей и их подпутей dsh-remote не проверяет сеансовую cookie. Добавляйте только эндпоинты, чей плагин сам проверяет API-ключ или токен: эти пути доступны без входа. Пути /api и /auth зарезервированы. Пример: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "например /dsh-oh-my-claude/mcp",
				"anonymous.add": "Разрешить путь",
				"anonymous.remove": "Удалить",
				"anonymous.empty": "Анонимные пути не настроены",
				"anonymous.added": "Добавлено и действует сразу",
				"anonymous.removed": "Удалено",
				"anonymous.invalid": "Введите префикс пути эндпоинта плагина",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			},
			pt: {
				"settings.title": "Autenticação e contas",
				"status.enabled": "Autenticação ativada",
				"status.disabled": "Autenticação desativada",
				"status.current": "Conectado como",
				"status.bootstrap": "Nenhuma conta ainda: a página de login está no modo de criação do primeiro administrador (somente local).",
				"status.expired": "Sessão expirada — entre novamente.",
				"accounts.title": "Gerenciamento de contas (somente administrador)",
				"accounts.add": "Adicionar conta",
				"accounts.username": "Nome de usuário",
				"accounts.password": "Senha",
				"accounts.role": "Função",
				"accounts.roleAdmin": "admin (acesso total)",
				"accounts.roleUser": "user (sem acesso a configurações/credenciais)",
				"accounts.roleGuest": "guest (somente leitura)",
				"accounts.addBtn": "Adicionar",
				"accounts.reset": "Redefinir senha",
				"accounts.remove": "Remover",
				"accounts.newPassword": "Nova senha",
				"accounts.save": "Salvar",
				"accounts.none": "Nenhuma conta",
				"accounts.lastLogin": "Último acesso",
				"accounts.message": "Salvo",
				"accounts.first": "Primeira conta",
				"accounts.protectedHint": "A primeira conta não pode ser removida — só é possível redefinir a senha.",
				"accounts.adminOnly": "Modo somente administrador: a criação de contas está desativada",
				"mfa.title": "Autenticação em dois fatores (MFA)",
				"mfa.enabled": "Ativada",
				"mfa.disabled": "Não ativada",
				"mfa.unavailable": "O MFA está desativado na configuração do plugin",
				"mfa.enable": "Ativar dois fatores",
				"mfa.disable": "Desativar dois fatores",
				"mfa.status": "Status de dois fatores da sua conta",
				"mfa.setup.intro": "Adicione a conta em um app autenticador (Google Authenticator, 1Password, Authy, …):",
				"mfa.setup.secret": "Inserir a chave manualmente",
				"mfa.setup.otpauth": "link otpauth",
				"mfa.setup.copy": "Copiar",
				"mfa.setup.copied": "Copiado",
				"mfa.setup.backup": "Códigos de backup de uso único (cada um vale uma vez — guarde-os em local seguro)",
				"mfa.setup.verify": "Digite o código de 6 dígitos atual do autenticador para ativar:",
				"mfa.setup.verifyBtn": "Verificar e ativar",
				"mfa.code": "Código (ou código de backup)",
				"mfa.disable.hint": "Para desativar, são necessários sua senha e um código válido (ou código de backup).",
				"mfa.adminDisable": "Desativar MFA",
				"mfa.adminDisable.confirm": "Digite sua senha de administrador para remover os dois fatores desta conta:",
				"mfa.on": "MFA ativado",
				"mfa.off": "MFA desativado",
				"mfa.pending": "pendente",
				"mfa.badCode": "Código inválido",
				"mfa.failed": "Falha na operação",
				"mfa.ttl": "Válido por {n}s",
				"login.title": "Sessão expirada",
				"login.subtitle": "Sua sessão expirou — entre novamente para continuar.",
				"login.username": "Nome de usuário",
				"login.password": "Senha",
				"login.button": "Entrar",
				"login.error": "Nome de usuário ou senha inválidos",
				"login.busy": "Entrando…",
				"login.codeTitle": "Dois fatores",
				"login.codeSubtitle": "Digite o código do seu autenticador (ou um código de backup de uso único).",
				"login.codePlaceholder": "Código de 6 dígitos ou código de backup",
				"login.codeButton": "Verificar",
				"logout.label": "Sair",
				"logout.title": "Sair",
				"bootstrap.title": "Criar a primeira conta de administrador",
				"bootstrap.subtitle": "Nenhuma conta está configurada. Por segurança, o primeiro administrador só pode ser criado localmente (loopback).",
				"bootstrap.button": "Criar",
				"bootstrap.short": "A senha deve ter pelo menos 6 caracteres",
				"unknown": "desconhecido",
				"viewer.openTab": "Abrir em nova aba",
				"viewer.empty": "Diretório vazio",
				"viewer.binary": "Não é possível pré-visualizar este tipo de arquivo no painel",
				"viewer.download": "Baixar arquivo",
				"viewer.copy": "Copiar",
				"viewer.copied": "Copiado",
				"viewer.footnotes": "Notas de rodapé",
				"viewer.renderError": "Falha na renderização:",
				"viewer.docxNote": "Documento do Word (.docx): apenas o texto foi extraído — a formatação do layout é perdida.",
				"viewer.truncated": "O conteúdo é longo — exibindo apenas a primeira parte.",
				"viewer.maximize": "Maximizar",
				"viewer.restore": "Restaurar",
				"viewer.close": "Fechar",
				"viewer.resize": "Arraste para redimensionar",
				"viewer.allowedRoots": "Raízes permitidas",
				"files.title": "Diretórios permitidos",
				"files.intro": "O visualizador de arquivos remotos só lê dentro destes diretórios. Adicione o diretório que contém o caminho que você quer ver no painel à direita.",
				"files.configRoots": "Raízes fornecidas pela configuração",
				"files.userRoots": "Diretórios permitidos (adicionados aqui)",
				"files.effectiveRoots": "Raízes em vigor no momento",
				"files.pick": "Escolher diretório",
				"files.add": "Adicionar",
				"files.remove": "Remover",
				"files.inputPlaceholder": "/caminho/absoluto, ex.: /home/you/projects or E:\\\\CODE",
				"files.added": "Adicionado",
				"files.removed": "Removido",
				"files.empty": "Ainda não há diretórios extras — as adições entram em vigor imediatamente",
				"files.pickFailed": "Seletor de diretórios indisponível — digite o caminho manualmente",
				"files.invalidPath": "Digite um caminho absoluto",
				"files.disabled": "A exibição de arquivos remotos está desativada (files.enabled: false)",
				"trustedHosts.title": "Hosts confiáveis (somente administrador)",
				"trustedHosts.intro": "Para acessar o DSH 0.3 por um domínio, informe o host da barra de endereços, com porta opcional. Exemplo: dsh.example.com ou dsh.example.com:8443. Sem https://, caminhos ou curingas. As mudanças entram em vigor imediatamente. Configure o primeiro host usando um endereço local.",
				"trustedHosts.label": "Nome do host (porta opcional)",
				"trustedHosts.placeholder": "ex.: dsh.example.com ou dsh.example.com:8443",
				"trustedHosts.add": "Salvar e ativar",
				"trustedHosts.remove": "Remover",
				"trustedHosts.saved": "Salvo; em vigor imediatamente",
				"trustedHosts.removed": "Removido; em vigor imediatamente",
				"trustedHosts.empty": "Nenhum host adicionado aqui; os endereços locais continuam disponíveis",
				"trustedHosts.configHosts": "Hosts de inicialização ou do perfil (somente leitura)",
				"trustedHosts.unavailable": "Esta versão do DSH não atualiza hosts imediatamente. Use --trusted-host ou a configuração do perfil.",
				"trustedHosts.invalid": "Informe um host e, opcionalmente, uma porta",
				"trustedHosts.currentWarning": "Remover o host atual pode desconectar esta página imediatamente. Você pode entrar novamente por um endereço local. Continuar?",
				"anonymous.title": "Caminhos anônimos (somente administrador)",
				"anonymous.pathLabel": "Prefixo do caminho",
				"anonymous.intro": "O dsh-remote ignora a verificação de cookie de sessão para estes caminhos e seus subcaminhos. Adicione apenas endpoints cujo plugin valide sua própria API key ou token; esses caminhos podem ser acessados sem login. Os caminhos /api e /auth são reservados. Exemplo: /dsh-oh-my-claude/mcp",
				"anonymous.placeholder": "ex.: /dsh-oh-my-claude/mcp",
				"anonymous.add": "Permitir caminho",
				"anonymous.remove": "Remover",
				"anonymous.empty": "Nenhum caminho anônimo configurado",
				"anonymous.added": "Adicionado e ativo imediatamente",
				"anonymous.removed": "Removido",
				"anonymous.invalid": "Digite um prefixo de caminho de endpoint do plugin",
				"role.admin": "admin",
				"role.user": "user",
				"role.guest": "guest"
			}
		};

		// Two layers: when the framework locale service is available (web
		// profile), the dictionaries below are registered with it via
		// ctx.locale.register and t() resolves through ctx.locale.bind — so the
		// UI follows the app-level language preference (settings.yaml
		// locale.preference) and live switches. Standalone compositions fall
		// back to browser-derived detection.
		const NS = "dsh-remote";
		/** Locale ids the shell ships and this plugin translates. */
		const SUPPORTED_LOCALES = ["en", "zh", "ja", "es", "fr", "de", "ru", "pt"];
		let localeT = null;
		let localeRuntime = null;

		function t(key, params) {
			if (localeT !== null) return localeT(key, params);
			const lang = String(
				(typeof document !== "undefined" && (document.documentElement?.lang || navigator.language)) || "en"
			).toLowerCase();
			const primary = lang.replace(/_/g, "-").split("-")[0];
			const table = copy[primary] ?? copy.en;
			const template = table[key] ?? copy.en[key] ?? key;
			if (!params) return template;
			return template.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
		}

		/**
		 * Re-render on locale switches. t() resolves live against the framework
		 * snapshot, but a component only picks a new language up when it
		 * re-renders — uSES over the locale snapshot guarantees that the boot
		 * adoption (host preference replacing the provisional browser locale a
		 * few hundred ms after load) and any later manual switch both land.
		 */
		function useLocale() {
			const subscribe = react.useCallback(
				(onChange) => (localeRuntime ? localeRuntime.subscribe(onChange) : () => {}),
				[]
			);
			react.useSyncExternalStore(subscribe, () => (localeRuntime ? localeRuntime.getSnapshot() : null));
		}

		// ── remote settings scope unpin ─────────────────────────────────────────
		// DSH runs every settings scope in "memory" mode for non-loopback
		// browsers, and the memory-mode enqueue() drops reads AND writes, which
		// blanks every settings-backed row remotely — Settings → Plugins config
		// cards render nothing, and the language preference never persists
		// natively. This plugin IS the authentication layer those deployments
		// use (its gate already passes the settings RPCs through the loopback
		// fence), so unpin the scope queue: memory-mode scopes now perform their
		// describe/mutate calls exactly like host-backed ones. Loopback browsers
		// are untouched — the patch only removes the memory-mode early return.
		// The class is reached through the bundle loader's require (exported by
		// the ui-settings module); a future DSH that renames or removes the
		// class simply leaves the pin in place (status quo ante, still blank).
		let remoteSettingsUnpinned = false;
		function unpinRemoteSettingsScopes() {
			if (remoteSettingsUnpinned) return;
			try {
				const uiSettings = require("@deepseek-ai/dsh-client-ui-settings");
				const Controller = uiSettings && uiSettings.SettingsScopeController;
				if (typeof Controller?.prototype?.enqueue === "function") {
					Controller.prototype.enqueue = function (operation) {
						if (this.disposed) return Promise.resolve();
						const task = this.tail.then(async () => {
							if (this.disposed) return;
							await operation();
						});
						this.tail = task.catch(() => {});
						return task;
					};
					remoteSettingsUnpinned = true;
				}
			} catch (error) {
				// class unreachable (version drift / load order) — leave the pin
			}
		}

		// ── mobile Enter → newline (not send) ─────────────────────────────────────
		// On phones/tablets the on-screen keyboard's return key maps to Enter,
		// so tapping it in the chat composer sends the draft instantly instead
		// of inserting a newline — easy to fire accidentally and hard to undo.
		// On a coarse-pointer (touch) device, turn plain Enter in the composer
		// into a newline: the composer still sends via its send button (and via
		// any modifier+Enter, which a hardware keyboard attached to the same
		// coarse-pointer device can still use). Detected once and cached.
		let mobileEnterInstalled = false;
		function installMobileEnterNewline() {
			if (mobileEnterInstalled) return;
			mobileEnterInstalled = true;
			try {
				const media = window.matchMedia;
				if (typeof media !== "function") return;
				// Coarse pointer = the primary input is touch (phones/tablets).
				// Desktop touchscreens are hybrids (a keyboard is present) where
				// Enter-send stays ergonomic, so additionally require a
				// phone/tablet-sized viewport to keep those on Enter-send.
				const isCoarse = media("(pointer: coarse)").matches;
				const isPhoneOrTablet = media("(max-width: 1024px)").matches;
				if (!isCoarse || !isPhoneOrTablet) return;
				document.addEventListener("keydown", (event) => {
					// Only plain Enter in the chat composer — modifiers (Shift /
					// Ctrl / Meta / Alt) keep their existing meanings, and the
					// composer's own Enter (send / menu-pick) is what we replace.
					if (event.key !== "Enter") return;
					if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
					const target = event.target;
					if (!(target instanceof HTMLTextAreaElement)) return;
					// The chat composer's textarea lives inside [data-composer-card];
					// other textareas (login, settings, user-questions) keep Enter-send.
					if (target.closest("[data-composer-card]") === null) return;
					// Stop the event before it reaches React's delegated listener
					// (which would run onKeyDown → send), but do NOT preventDefault:
					// the textarea's own default action inserts the newline.
					event.stopImmediatePropagation();
				}, true);
			} catch (error) {
				// MatchMedia / listener failure — leave DSH's native behavior.
			}
		}

		// ── remote file display: intercept native-open RPCs ───────────────────────
		// DSH's UI opens agent-produced files through a native-open RPC, which
		// hands the path to the HOST desktop's default application — the
		// remote user never sees it. The wire shape differs by generation:
		//   rc    — POST /api/host.openPath,            payload { path }
		//   alpha — POST /api/session/openWorkspacePath, payload { args: { request: { path } } }
		// For non-loopback browsers, intercept the /api fetch carrying either
		// and instead open the in-app file viewer (SidePanelHost below) backed
		// by /auth/file on the host half: the file displays INSIDE this browser
		// — markdown rendered, images / PDF / video inline, directories as a
		// clickable listing. The RPC itself is answered locally with the same
		// ok envelope the host would have returned, so callers' `.catch(() => {})`
		// paths stay quiet. Loopback browsers keep DSH's native behavior.
		// Patched at the fetch layer (not the runtime client) so every consumer
		// (composer, artifacts, workspace tree) is covered without reaching
		// into module internals.

		/** Match one /api fetch against the native-open RPCs of both supported
		 *  dsh wire generations. Returns `{ path, rpcId }` to display and echo,
		 *  or null when this is not a native-open call (or the body is
		 *  unreadable) and must pass through untouched. The alpha envelope
		 *  names `args` entries after the authored method parameters, so the
		 *  path is located generically instead of under a fixed key. Exported
		 *  for unit tests. */
		function extractNativeOpenPath(url, body) {
			if (typeof url !== "string" || typeof body !== "string") return null;
			if (url.indexOf("/api/host.openPath") === -1
				&& url.indexOf("/api/session/openWorkspacePath") === -1) return null;
			let envelope;
			try {
				envelope = JSON.parse(body);
			} catch (error) {
				return null;
			}
			const payload = envelope && typeof envelope === "object" ? envelope.payload : null;
			if (payload === null || typeof payload !== "object") return null;
			let path = null;
			if (typeof payload.path === "string") path = payload.path;
			else {
				const args = payload.args;
				if (args !== null && typeof args === "object") {
					for (const key of Object.keys(args)) {
						const value = args[key];
						if (value !== null && typeof value === "object" && typeof value.path === "string") {
							path = value.path;
							break;
						}
					}
				}
			}
			if (path === null) return null;
			return { path, rpcId: typeof envelope.rpcId === "string" ? envelope.rpcId : null };
		}

		/** Trigger a browser download for one path without leaving the page.
		 *  Same-origin, so the server's Content-Disposition filename applies. */
		function downloadFile(path) {
			const anchor = document.createElement("a");
			anchor.href = "/auth/file?path=" + encodeURIComponent(path);
			anchor.download = "";
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
		}

		let remoteFileOpenInstalled = false;
		function installRemoteFileOpen() {
			if (remoteFileOpenInstalled) return;
			remoteFileOpenInstalled = true;
			const originalFetch = window.fetch;
			if (typeof originalFetch !== "function") return;
			window.fetch = function (input, init) {
				try {
					const url = typeof input === "string" ? input : String(input && input.url !== undefined ? input.url : input);
					const body = init && init.body;
					const matched = extractNativeOpenPath(url, typeof body === "string" ? body : null);
					if (matched === null) return originalFetch.apply(this, arguments);
					// Un-previewable kinds (archives, legacy office, unknown
					// binaries) skip the panel entirely: the click downloads the
					// file directly instead of showing a download-only card.
					if (kindOf(matched.path).kind === "binary") {
						downloadFile(matched.path);
					} else {
						fileViewerStore.open(matched.path);
					}
					// The DSH client validates every /api body against
					// serverResponseSchema, which DISCRIMINATES on
					// type: "server-response". Omitting it made a correctly-opened
					// file throw "Invalid input" (zod literal rejection on `type`)
					// in remote browsers, so the pane opened but the UI still
					// signalled "无法打开文件" (issue #9). Mirror the host's own
					// envelope — the HTTP layer returns
					// { rpcId, result: { ok: true, value } } tagged
					// type: "server-response".
					return Promise.resolve(new Response(
						JSON.stringify({ type: "server-response", rpcId: matched.rpcId, result: { ok: true, value: { opened: true } } }),
						{ status: 200, headers: { "Content-Type": "application/json" } }
					));
				} catch (error) {
					return originalFetch.apply(this, arguments);
				}
			};
		}

		/** Same loopback classification DSH's connection plugin uses — computed
		 *  from THIS page's location so the decision never depends on the
		 *  connection service being registered (or on plugin load order). */
		function isLoopbackPage() {
			try {
				const hostname = location.hostname;
				if (hostname === "localhost" || hostname === "[::1]" || hostname === "::1") return true;
				const parts = hostname.split(".");
				return parts.length === 4 && parts[0] === "127" && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
			} catch (error) {
				return false;
			}
		}

		/** Tiny pub/sub the fetch patch uses to open panes without React. */
		let viewerSeq = 0;
		const fileViewerStore = {
			state: { panels: [], maximizedId: null },
			listeners: new Set(),
			publish() {
				for (const listener of fileViewerStore.listeners) listener();
			},
			/** Open a path as a pane; an already-shown path keeps its pane. */
			open(path) {
				if (fileViewerStore.state.panels.some((pane) => pane.path === path)) return;
				viewerSeq += 1;
				const pane = { id: viewerSeq, path };
				fileViewerStore.state = {
					panels: [...fileViewerStore.state.panels, pane],
					maximizedId: fileViewerStore.state.maximizedId
				};
				fileViewerStore.publish();
			},
			/** Close one pane; closing the maximized pane also clears maximize. */
			close(id) {
				const { panels, maximizedId } = fileViewerStore.state;
				if (!panels.some((pane) => pane.id === id)) return;
				fileViewerStore.state = {
					panels: panels.filter((pane) => pane.id !== id),
					maximizedId: maximizedId === id ? null : maximizedId
				};
				fileViewerStore.publish();
			},
			/** Toggle one pane between filling the host and the equal split. */
			toggleMaximize(id) {
				fileViewerStore.state = {
					panels: fileViewerStore.state.panels,
					maximizedId: fileViewerStore.state.maximizedId === id ? null : id
				};
				fileViewerStore.publish();
			},
			subscribe(listener) {
				fileViewerStore.listeners.add(listener);
				return () => fileViewerStore.listeners.delete(listener);
			},
			getSnapshot() {
				return fileViewerStore.state;
			}
		};

		// ── right side panel host (Claude Desktop style) ─────────────────────────
		// DSH's native layout has a "details" right column, but it is a single
		// session-scoped slot owned by the conversation plugin — no multi-pane
		// splitting. This overlay host (fixed to the viewport's right edge,
		// beside/above the native details column) shows clicked files in one or
		// MORE panes: panes stack vertically (equal split), each with its own
		// maximize / open-in-tab / close controls and its file path on display;
		// the left edge of the host is draggable to resize, and maximizing a
		// pane expands it over its siblings (restore toggles back).

		// ── kind classification: how a file is presented in the panel ─────────────
		// One extension table drives the renderer choice. `lang` mirrors the
		// shell read card's shiki grammar hints (tool-fs LANG_BY_EXTENSION), so
		// CodeBlock highlights exactly the languages DSH itself ships grammars
		// for — anything else degrades to plain monospace, never an error.
		// Exported (via kindOf) for unit tests.
		const FILE_KINDS = {
			// rendered markdown (official MarkdownText)
			md: { kind: "markdown" }, markdown: { kind: "markdown" }, mdx: { kind: "markdown" },
			// code (official CodeBlock; lang = shiki grammar hint)
			ts: { kind: "code", lang: "ts" }, tsx: { kind: "code", lang: "tsx" }, mts: { kind: "code", lang: "ts" }, cts: { kind: "code", lang: "ts" },
			js: { kind: "code", lang: "js" }, jsx: { kind: "code", lang: "jsx" }, mjs: { kind: "code", lang: "js" }, cjs: { kind: "code", lang: "js" },
			json: { kind: "json" }, jsonc: { kind: "json", lang: "json" }, json5: { kind: "json", lang: "json" },
			py: { kind: "code", lang: "py" }, rb: { kind: "code", lang: "rb" }, go: { kind: "code", lang: "go" },
			rs: { kind: "code", lang: "rs" }, java: { kind: "code", lang: "java" }, kt: { kind: "code", lang: "kotlin" },
			kts: { kind: "code", lang: "kotlin" }, swift: { kind: "code", lang: "swift" }, dart: { kind: "code", lang: "dart" },
			c: { kind: "code", lang: "c" }, h: { kind: "code", lang: "c" }, cc: { kind: "code", lang: "cpp" },
			cpp: { kind: "code", lang: "cpp" }, hpp: { kind: "code", lang: "cpp" }, cxx: { kind: "code", lang: "cpp" },
			cs: { kind: "code", lang: "cs" }, php: { kind: "code", lang: "php" }, lua: { kind: "code", lang: "lua" },
			pl: { kind: "code", lang: "perl" }, r: { kind: "code", lang: "r" }, sql: { kind: "code", lang: "sql" },
			sh: { kind: "code", lang: "sh" }, bash: { kind: "code", lang: "sh" }, zsh: { kind: "code", lang: "sh" },
			ps1: { kind: "code" }, bat: { kind: "code" }, cmd: { kind: "code" },
			yaml: { kind: "code", lang: "yaml" }, yml: { kind: "code", lang: "yaml" }, toml: { kind: "code", lang: "toml" }, ini: { kind: "code", lang: "ini" },
			html: { kind: "code", lang: "html" }, htm: { kind: "code", lang: "html" }, xml: { kind: "code", lang: "xml" },
			css: { kind: "code", lang: "css" }, scss: { kind: "code", lang: "scss" }, less: { kind: "code", lang: "less" },
			vue: { kind: "code", lang: "html" }, svelte: { kind: "code", lang: "html" },
			// plain readable text (wrapping)
			txt: { kind: "text" }, log: { kind: "text" }, csv: { kind: "text" }, tsv: { kind: "text" },
			cfg: { kind: "text" }, conf: { kind: "text" }, env: { kind: "text" }, properties: { kind: "text" },
			gitignore: { kind: "text" }, gitattributes: { kind: "text" }, dockerignore: { kind: "text" },
			editorconfig: { kind: "text" }, npmrc: { kind: "text" }, lock: { kind: "text" },
			diff: { kind: "text" }, patch: { kind: "text" },
			// media (inline)
			png: { kind: "image" }, jpg: { kind: "image" }, jpeg: { kind: "image" }, gif: { kind: "image" },
			webp: { kind: "image" }, avif: { kind: "image" }, ico: { kind: "image" }, bmp: { kind: "image" }, svg: { kind: "image" },
			pdf: { kind: "pdf" },
			mp4: { kind: "video" }, webm: { kind: "video" }, mov: { kind: "video" }, m4v: { kind: "video" },
			mp3: { kind: "audio" }, wav: { kind: "audio" }, ogg: { kind: "audio" }, m4a: { kind: "audio" }, flac: { kind: "audio" },
			// Word: text extracted server-side via &format=text (see /auth/file)
			docx: { kind: "docx" }
		};

		/** Well-known extensionless build files render as code. */
		const CODE_BASENAMES = /^(makefile|dockerfile|cmakelists\.txt|rakefile|gemfile|procfile|justfile)$/;

		/** Presentation kind + language hint for one file name. Pure; exported
		 *  for unit tests. Unknown extensions fall back to the served
		 *  content-type and finally to the download-only card. */
		function kindOf(fileName, contentType) {
			const base = String(fileName || "").replace(/^.*[\\/]/, "").toLowerCase();
			const ext = (base.match(/\.([a-z0-9]+)$/) || [])[1] ?? "";
			if (Object.hasOwn(FILE_KINDS, ext)) {
				const entry = FILE_KINDS[ext];
				return { kind: entry.kind, lang: entry.lang ?? null };
			}
			if (CODE_BASENAMES.test(base)) {
				return { kind: "code", lang: base === "dockerfile" ? "dockerfile" : base === "makefile" ? "makefile" : null };
			}
			if (base.startsWith(".env")) return { kind: "text", lang: null };
			// Unknown extension — trust the served content-type when it is
			// specific, otherwise assume binary (a download card is the safe
			// default for anything we cannot identify).
			const ct = String(contentType || "").split(";")[0].trim().toLowerCase();
			if (ct.startsWith("image/")) return { kind: "image", lang: null };
			if (ct.startsWith("video/")) return { kind: "video", lang: null };
			if (ct.startsWith("audio/")) return { kind: "audio", lang: null };
			if (ct === "application/pdf") return { kind: "pdf", lang: null };
			if (ct.startsWith("text/")) return { kind: "text", lang: null };
			return { kind: "binary", lang: null };
		}

		/** Characters of text/code rendered before truncation (highlighting and
		 *  DOM size stay bounded for huge logs / bundles). */
		const MAX_PREVIEW_CHARS = 400_000;

		/** Load + classify one path through /auth/file (see FileBody below). */
		function useFileContent(path) {
			const [view, setView] = react.useState(null);
			react.useEffect(() => {
				let cancelled = false;
				let objectUrl = null;
				setView({ status: "loading" });
				(async () => {
					try {
						// .docx asks the server for extracted plain text; everything
						// else uses format=json so directory paths still list.
						const isDocx = /\.docx$/i.test(path.replace(/^.*[\\/]/, ""));
						const response = await fetch("/auth/file?path=" + encodeURIComponent(path) + (isDocx ? "&format=text" : "&format=json"), { credentials: "same-origin" });
						const type = String(response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
						if (!response.ok) {
							const message = await response.json().catch(() => null);
							if (!cancelled) setView({
								status: "error",
								error: (message && message.error) || `HTTP ${response.status}`,
								allowedRoots: message && message.allowedRoots,
								hint: message && message.hint
							});
							return;
						}
						// Any path may be a directory: listings come back as JSON
						// envelopes regardless of the requested representation.
						if (type === "application/json") {
							const raw = await response.text();
							let data;
							try {
								data = JSON.parse(raw);
							} catch (error) {
								data = undefined;
							}
							if (data !== null && typeof data === "object" && data.ok === true && Array.isArray(data.entries)) {
								if (!cancelled) setView({ status: "directory", data });
								return;
							}
							let pretty = raw;
							if (data !== undefined) {
								try {
									pretty = JSON.stringify(data, null, 2);
								} catch (error) {
									pretty = raw;
								}
							}
							if (!cancelled) setView({ status: "code", text: pretty, lang: "json" });
							return;
						}
						const info = kindOf(path, type);
						if (info.kind === "image" || info.kind === "video" || info.kind === "audio" || info.kind === "pdf") {
							objectUrl = URL.createObjectURL(await response.blob());
							if (!cancelled) setView({ status: info.kind, url: objectUrl });
							return;
						}
						if (info.kind === "docx") {
							// Older plugin server builds (no format=text) answer with
							// raw bytes — fall back to the download card on that.
							if (!type.startsWith("text/")) {
								if (!cancelled) setView({ status: "binary" });
								return;
							}
							const text = await response.text();
							if (!cancelled) setView({ status: "docx", text });
							return;
						}
						if (info.kind === "markdown" || info.kind === "code" || info.kind === "text") {
							let text = await response.text();
							let truncated = false;
							if (text.length > MAX_PREVIEW_CHARS) {
								text = text.slice(0, MAX_PREVIEW_CHARS);
								truncated = true;
							}
							if (!cancelled) {
								setView(info.kind === "code"
									? { status: "code", text, lang: info.lang, truncated }
									: { status: "text", text, markdown: info.kind === "markdown", truncated });
							}
							return;
						}
						if (!cancelled) setView({ status: "binary" });
					} catch (error) {
						if (!cancelled) setView({ status: "error", error: String(error) });
					}
				})();
				return () => {
					cancelled = true;
					if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
				};
			}, [path]);
			return view;
		}

		/** Body renderer shared by every pane. */
		function FileBody({ path, view }) {
			const rawUrl = "/auth/file?path=" + encodeURIComponent(path);
			const fileName = path.replace(/^.*[\\/]/, "");
			if (view === null || view.status === "loading") return h("div", { style: mutedStyle }, "…");
			if (view.status === "error") {
				return h("div", null, [
					h("div", { style: { color: "var(--dsw-alias-state-error-primary, #f85149)" } }, view.error),
					view.hint ? h("div", { style: { ...mutedStyle, marginTop: "8px" } }, view.hint) : null,
					view.allowedRoots && view.allowedRoots.length
						? h("div", { style: { ...mutedStyle, marginTop: "6px" } }, t("viewer.allowedRoots") + ": " + view.allowedRoots.join(" · "))
						: null
				]);
			}
			if (view.status === "image") {
				return h("img", { src: view.url, alt: fileName, style: { maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block", margin: "0 auto", borderRadius: "8px" } });
			}
			if (view.status === "video") {
				return h("video", { src: view.url, controls: true, style: { width: "100%", maxHeight: "100%", display: "block", margin: "0 auto" } });
			}
			if (view.status === "audio") {
				return h("div", { style: { display: "flex", justifyContent: "center", padding: "24px 0" } },
					h("audio", { src: view.url, controls: true, style: { width: "100%" } }));
			}
			if (view.status === "pdf") {
				return h("iframe", { src: view.url, title: fileName, style: { width: "100%", height: "100%", border: "0", borderRadius: "8px", background: "#fff" } });
			}
			if (view.status === "code") {
				// The shell's own shiki-powered code view (copy button, theme-
				// following, lazy grammars; unknown languages render plain).
				if (CodeBlock) {
					return jsx(CodeBlock, {
						code: view.text,
						lang: view.lang ?? undefined,
						copyLabel: t("viewer.copy"),
						copiedLabel: t("viewer.copied")
					});
				}
				return h("pre", {
					style: {
						margin: "0", whiteSpace: "pre", overflowX: "auto", tabSize: "4",
						fontFamily: "var(--dsw-font-mono, monospace)", fontSize: "12.5px", lineHeight: "1.6",
						color: "var(--dsw-alias-label-primary, #e6edf3)"
					}
				}, view.text);
			}
			if (view.status === "docx") {
				return h("div", null, [
					h("div", { style: { ...mutedStyle, marginBottom: "10px" } }, t("viewer.docxNote")),
					h("div", {
						style: {
							whiteSpace: "pre-wrap", wordBreak: "break-word",
							fontSize: "13px", lineHeight: "1.7",
							color: "var(--dsw-alias-label-primary, #e6edf3)"
						}
					}, view.text)
				]);
			}
			if (view.status === "directory") {
				return h("div", { style: { display: "flex", flexDirection: "column", gap: "2px" } }, [
					view.data.parent !== null
						? h("button", { style: { ...ghostButtonStyle, textAlign: "left", alignSelf: "flex-start" }, onClick: () => fileViewerStore.open(view.data.parent) }, "⬆ ..")
						: null,
					view.data.entries.length === 0
						? h("div", { style: mutedStyle }, t("viewer.empty"))
						: view.data.entries.map((entry) =>
							h("button", {
								key: entry.path, style: {
									textAlign: "left", cursor: "pointer", background: "transparent",
									border: "0", color: "var(--dsw-alias-state-business-primary, #4c8bf5)",
									font: "inherit", padding: "4px 6px", borderRadius: "6px"
								},
								onClick: () => fileViewerStore.open(entry.path),
								onMouseEnter: (event) => { event.currentTarget.style.background = "var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.06))"; },
								onMouseLeave: (event) => { event.currentTarget.style.background = "transparent"; }
							}, (entry.isDirectory ? "📁 " : "📄 ") + entry.name + (entry.isDirectory ? "/" : "")))
				]);
			}
			if (view.status === "text" && view.markdown && MarkdownText) {
				return h("div", null, [
					view.truncated ? h("div", { style: { ...mutedStyle, marginBottom: "8px" } }, t("viewer.truncated")) : null,
					// `labels` is REQUIRED by MarkdownText: the fence renderer
					// reads `labels.code.copyLabel` (footnotes read
					// `labels.footnotes`). Omitting it made every markdown file
					// containing a code fence throw mid-render and unmount the
					// whole overlay root — the panel "flashed and vanished".
					jsx(MarkdownText, { text: view.text, labels: markdownLabels() })
				]);
			}
			if (view.status === "text") {
				return h("div", null, [
					view.truncated ? h("div", { style: { ...mutedStyle, marginBottom: "8px" } }, t("viewer.truncated")) : null,
					h("pre", { style: { margin: "0", whiteSpace: "pre-wrap", wordBreak: "break-word", fontFamily: "var(--dsw-font-mono, monospace)", fontSize: "12.5px", lineHeight: "1.7" } }, view.text)
				]);
			}
			return h("div", { style: { textAlign: "center", padding: "32px 0" } }, [
				h("div", { style: mutedStyle }, t("viewer.binary")),
				h("a", { href: rawUrl, style: { ...ghostButtonStyle, display: "inline-block", marginTop: "10px", textDecoration: "none" } }, t("viewer.download"))
			]);
		}

		/** Localized chrome MarkdownText requires for fence copy buttons and
		 *  the footnotes section. Exported for unit tests. */
		function markdownLabels() {
			return {
				code: { copyLabel: t("viewer.copy"), copiedLabel: t("viewer.copied") },
				footnotes: t("viewer.footnotes")
			};
		}

		/** Keeps one pane's renderer crash from unmounting the WHOLE overlay
		 *  root (which also takes the auth gate down with it). */
		class PaneErrorBoundary extends react.Component {
			constructor(props) {
				super(props);
				this.state = { error: null };
			}
			static getDerivedStateFromError(error) {
				return { error };
			}
			render() {
				if (this.state.error !== null) {
					const detail = this.state.error && this.state.error.message ? this.state.error.message : String(this.state.error);
					return h("div", { style: mutedStyle }, t("viewer.renderError") + " " + detail);
				}
				return this.props.children;
			}
		}

		/** One file pane: header (name + path + maximize/tab/close) + body.
		 *  `collapsed` — another pane is maximized: keep mounted (content stays
		 *  loaded) but take no space. */
		function FilePane({ pane, maximized, collapsed, onMaximize, onClose }) {
			useLocale();
			const view = useFileContent(pane.path);
			const fileName = pane.path.replace(/^.*[\\/]/, "");
			return h("div", {
				style: {
					flex: collapsed ? "0 0 0" : "1 1 0", minHeight: "0",
					display: "flex", flexDirection: "column",
					borderBottom: collapsed ? "0" : "1px solid var(--dsw-alias-border-l2, #30363d)",
					overflow: "hidden", background: "var(--dsw-alias-bg-base, #0d1117)"
				}
			}, collapsed ? null : [
				h("div", {
					style: {
						display: "flex", alignItems: "center", gap: "6px",
						padding: "8px 10px", flex: "none",
						background: "var(--dsw-alias-bg-layer-3, #161b22)",
						borderBottom: "1px solid var(--dsw-alias-border-l2, #30363d)"
					}
				}, [
					h("div", { style: { flex: 1, minWidth: 0 } }, [
						h("div", {
							style: { fontSize: "13px", fontWeight: 600, color: "var(--dsw-alias-label-primary, #e6edf3)",
								overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
							title: pane.path
						}, fileName),
						h("div", {
							style: { fontSize: "11px", color: "var(--dsw-alias-label-tertiary, #8b949e)",
								overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", direction: "rtl", textAlign: "left" },
							title: pane.path
						}, pane.path)
					]),
					h("button", {
						style: ghostButtonStyle, title: t("viewer.openTab"),
						onClick: () => window.open("/auth/file?path=" + encodeURIComponent(pane.path), "_blank", "noopener")
					}, "↗"),
					h("button", {
						style: { ...ghostButtonStyle, color: maximized ? "var(--dsw-alias-state-business-primary, #4c8bf5)" : "var(--dsw-alias-label-secondary, #8b949e)" },
						title: maximized ? t("viewer.restore") : t("viewer.maximize"),
						onClick: onMaximize
					}, maximized ? "⤡" : "⤢"),
					h("button", {
						style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)" },
						title: t("viewer.close"), onClick: onClose
					}, "✕")
				]),
				h("div", {
					style: { flex: 1, minHeight: 0, overflow: "auto", padding: "14px",
						color: "var(--dsw-alias-label-primary, #e6edf3)", fontSize: "13px", lineHeight: "1.7" }
				}, h(PaneErrorBoundary, null, h(FileBody, { path: pane.path, view })))
			]);
		}

		/** The host: fixed right column, drag-resizable, vertical pane stack. */
		function SidePanelHost() {
			useLocale();
			const state = react.useSyncExternalStore(
				react.useCallback((onChange) => fileViewerStore.subscribe(onChange), []),
				() => fileViewerStore.getSnapshot()
			);
			const [width, setWidth] = react.useState(460);
			const startResize = react.useCallback((event) => {
				event.preventDefault();
				const startX = event.clientX;
				const startWidth = width;
				const onMove = (e) => {
					const next = Math.min(720, Math.max(300, startWidth + (startX - e.clientX)));
					setWidth(next);
				};
				const onUp = () => {
					window.removeEventListener("pointermove", onMove);
					window.removeEventListener("pointerup", onUp);
				};
				window.addEventListener("pointermove", onMove);
				window.addEventListener("pointerup", onUp);
			}, [width]);
			react.useEffect(() => {
				if (state.panels.length === 0) return undefined;
				const onKey = (event) => {
					if (event.key !== "Escape") return;
					if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
					// Esc closes the maximized pane, else the most recent one.
					const target = state.maximizedId !== null
						? state.maximizedId
						: state.panels[state.panels.length - 1]?.id;
					if (target !== undefined) fileViewerStore.close(target);
				};
				window.addEventListener("keydown", onKey);
				return () => window.removeEventListener("keydown", onKey);
			}, [state]);
			if (state.panels.length === 0) return null;
			return h("div", {
				style: {
					position: "fixed", top: "0", right: "0", bottom: "0",
					width: width + "px", zIndex: "2147482990", pointerEvents: "auto",
					display: "flex", flexDirection: "column",
					background: "var(--dsw-alias-bg-base, #0d1117)",
					borderLeft: "1px solid var(--dsw-alias-border-l2, #30363d)",
					boxShadow: "-8px 0 24px rgba(0,0,0,.25)"
				}
			}, [
				h("div", {
					style: {
						position: "absolute", left: "0", top: "0", bottom: "0", width: "5px",
						cursor: "ew-resize", zIndex: "1",
						background: "transparent", transition: "background .12s"
					},
					onPointerDown: startResize,
					onMouseEnter: (event) => { event.currentTarget.style.background = "var(--dsw-alias-state-business-primary, #4c8bf5)"; },
					onMouseLeave: (event) => { event.currentTarget.style.background = "transparent"; },
					title: t("viewer.resize")
				}),
				...state.panels.map((pane) =>
					h(FilePane, {
						key: pane.id, pane,
						maximized: state.maximizedId === pane.id,
						collapsed: state.maximizedId !== null && state.maximizedId !== pane.id,
						onMaximize: () => fileViewerStore.toggleMaximize(pane.id),
						onClose: () => fileViewerStore.close(pane.id)
					}))
			]);
		}

		// ── transport ─────────────────────────────────────────────────────────────
		async function fetchJson(path, body) {
			let res;
			try {
				res = await fetch(path, {
					method: body === undefined ? "GET" : "POST",
					credentials: "same-origin",
					headers: body === undefined ? undefined : { "Content-Type": "application/json" },
					body: body === undefined ? undefined : JSON.stringify(body)
				});
			} catch (error) {
				return null;
			}
			try {
				return await res.json();
			} catch {
				return { ok: false, status: res.status, error: "bad response" };
			}
		}

		async function copyText(text) {
			try {
				await navigator.clipboard.writeText(text);
				return true;
			} catch (error) {
				return false;
			}
		}

		/**
		 * Call one settings-plane RPC through the standard /api client-request
		 * envelope. dsh ≥ 0.1.2-alpha renamed the RPC endpoints to
		 * `namespace/method` (slash) with a single plain-object `args` payload
		 * field, while rc builds keep dotted names with free-form payloads.
		 * The first successful call pins the wire shape for this page load; an
		 * unpinned 404 falls back to the other spelling once, so the same
		 * bundle serves both dsh generations. Returns the ok result object, or
		 * null on any failure — callers treat the settings plane as
		 * best-effort.
		 */
		const RPC_SHAPES = {
			slash: (method, payload) => {
				const name = method.replaceAll(".", "/");
				return { path: name, method: name, payload: { args: payload } };
			},
			dotted: (method, payload) => ({ path: method, method, payload })
		};
		let rpcShape = null;
		async function settingsRpc(method, payload) {
			const order = rpcShape === "slash" ? ["slash"]
				: rpcShape === "dotted" ? ["dotted"]
				: ["slash", "dotted"];
			for (let i = 0; i < order.length; i++) {
				const form = RPC_SHAPES[order[i]](method, payload);
				const envelope = await fetchJson(`/api/${form.path}`, {
					type: "client-request",
					rpcId: `dsh-remote-${Math.random().toString(36).slice(2)}`,
					method: form.method,
					payload: form.payload
				});
				const result = envelope?.result;
				if (result?.ok) {
					rpcShape = order[i];
					return result;
				}
				// A 404 means this dsh generation does not carry the endpoint
				// SPELLING — fall through to the other shape once. Business
				// errors (parsed ok:false envelopes) and network failures stop
				// the search: retrying cannot help them.
				if (i < order.length - 1 && envelope !== null && envelope.status === 404) continue;
				break;
			}
			return null;
		}

		// ── shared field styles ────────────────────────────────────────────────────
		/** Seconds left in the current 30s TOTP window, ticking once per second. */
		function useTotpCountdown() {
			const [remaining, setRemaining] = react.useState(() => 30 - (Math.floor(Date.now() / 1000) % 30));
			react.useEffect(() => {
				const timer = setInterval(() => {
					setRemaining(30 - (Math.floor(Date.now() / 1000) % 30));
				}, 1000);
				return () => clearInterval(timer);
			}, []);
			return remaining;
		}

		function TotpTtl({ remaining }) {
			if (remaining === null) return null;
			return h("div", {
				style: {
					marginTop: "6px",
					fontSize: "12px",
					color: remaining <= 5 ? "var(--dsw-alias-state-error-primary, #f85149)" : "var(--dsw-alias-label-tertiary, #8b949e)"
				}
			}, t("mfa.ttl", { n: remaining }));
		}

		const fieldStyle = {
			width: "100%",
			boxSizing: "border-box",
			padding: "8px 10px",
			borderRadius: "8px",
			border: "1px solid var(--dsw-alias-border-l2, #30363d)",
			background: "var(--dsw-alias-bg-layer-2, #0d1117)",
			color: "var(--dsw-alias-label-primary, #e6edf3)",
			fontSize: "13px",
			outline: "none"
		};
		const buttonStyle = {
			padding: "6px 12px",
			borderRadius: "8px",
			border: "0",
			background: "var(--dsw-alias-state-business-primary, #4c8bf5)",
			color: "#fff",
			fontSize: "13px",
			cursor: "pointer"
		};
		const ghostButtonStyle = {
			padding: "5px 10px",
			borderRadius: "8px",
			border: "1px solid var(--dsw-alias-border-l2, #30363d)",
			background: "transparent",
			color: "var(--dsw-alias-label-secondary, #8b949e)",
			fontSize: "12px",
			cursor: "pointer"
		};
		const chipStyle = {
			padding: "1px 7px",
			borderRadius: "5px",
			fontSize: "11px",
			background: "var(--dsw-alias-bg-layer-3, #21262d)",
			color: "var(--dsw-alias-label-secondary, #8b949e)"
		};
		const labelStyle = {
			display: "block",
			fontSize: "12px",
			color: "var(--dsw-alias-label-tertiary, #8b949e)",
			margin: "12px 0 4px"
		};
		const mutedStyle = {
			fontSize: "12px",
			color: "var(--dsw-alias-label-tertiary, #8b949e)"
		};

		// ── in-app login overlay (password + optional MFA step) ───────────────────
		function AuthGate() {
			const [me, setMe] = react.useState(null);
			const check = react.useCallback(() => {
				fetchJson("/auth/me").then((result) => {
					if (result === null) return;
					if (result.authEnabled === false) {
						setMe({ authenticated: true, authEnabled: false });
						return;
					}
					setMe(result);
				});
			}, []);
			react.useEffect(() => {
				check();
				const timer = setInterval(check, 15000);
				const onFocus = () => check();
				window.addEventListener("focus", onFocus);
				return () => {
					clearInterval(timer);
					window.removeEventListener("focus", onFocus);
				};
			}, [check]);
			if (me === null || me.authenticated || me.authEnabled === false) return null;
			return h(LoginOverlay, { me: me, onDone: check });
		}

		function LoginOverlay({ me, onDone }) {
			const bootstrap = me.bootstrap === true;
			const [step, setStep] = react.useState(bootstrap ? "bootstrap" : "password");
			const [username, setUsername] = react.useState("");
			const [password, setPassword] = react.useState("");
			const [code, setCode] = react.useState("");
			const [mfaToken, setMfaToken] = react.useState("");
			const [error, setError] = react.useState("");
			const [busy, setBusy] = react.useState(false);
			const remaining = useTotpCountdown();
			const submit = async (event, codeOverride) => {
				event?.preventDefault();
				setBusy(true);
				setError("");
				let result;
				if (step === "password" || step === "bootstrap") {
					result = await fetchJson(bootstrap ? "/auth/bootstrap" : "/auth/login", {
						username: username.trim(),
						password: password
					});
					if (result && result.ok) {
						location.reload();
						return;
					}
					if (result && result.mfaRequired && result.mfaToken) {
						setMfaToken(result.mfaToken);
						setStep("code");
						setBusy(false);
						return;
					}
				} else {
					const codeValue = codeOverride !== undefined ? codeOverride : code;
					result = await fetchJson("/auth/mfa/login", { mfaToken: mfaToken, code: codeValue.trim() });
					if (result && result.ok) {
						location.reload();
						return;
					}
				}
				setBusy(false);
				setError((result && (result.error || result.message)) ||
					(step === "bootstrap" ? t("bootstrap.short") : (step === "code" ? t("mfa.badCode") : t("login.error"))));
			};
			const onCodeInput = (event) => {
				const value = event.target.value;
				setCode(value);
				// Real-time verification: a complete 6-digit TOTP code submits
				// immediately (backup codes contain letters, so they still use
				// the button).
				if (/^\d{6}$/.test(value.trim())) submit(null, value);
			};
			const overlayStyle = {
				position: "fixed",
				inset: "0",
				zIndex: "2147483000",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				background: "var(--dsw-alias-bg-mask-3, rgba(8,10,14,.82))",
				backdropFilter: "blur(6px)",
				pointerEvents: "auto",
				padding: "24px"
			};
			const cardStyle = {
				width: "100%",
				maxWidth: "360px",
				boxSizing: "border-box",
				background: "var(--dsw-specific-menu, #161b22)",
				border: "1px solid var(--dsw-alias-border-l2, #30363d)",
				borderRadius: "12px",
				boxShadow: "var(--dsw-shadow-lv3, 0 12px 32px rgba(0,0,0,.35))",
				padding: "26px 24px"
			};
			const title = step === "bootstrap" ? t("bootstrap.title") : (step === "code" ? t("login.codeTitle") : t("login.title"));
			const subtitle = step === "bootstrap"
				? t("bootstrap.subtitle")
				: (step === "code" ? t("login.codeSubtitle") : t("login.subtitle"));
			return h("div", { style: overlayStyle },
				h("form", { onSubmit: submit, style: cardStyle },
					h("h2", { style: { margin: "0 0 6px", fontSize: "17px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, title),
					h("p", { style: { margin: "0 0 16px", fontSize: "13px", lineHeight: "1.6", color: "var(--dsw-alias-label-tertiary, #8b949e)" } }, subtitle),
					step === "code"
						? h("div", null, [
							h("label", { style: labelStyle }, t("mfa.code")),
							h("input", {
								style: fieldStyle,
								value: code,
								onChange: onCodeInput,
								inputMode: "numeric",
								autoComplete: "one-time-code",
								autoFocus: true
							}),
							h(TotpTtl, { remaining: remaining })
						])
						: h("div", null, [
							h("label", { style: labelStyle }, t("login.username")),
							h("input", {
								style: fieldStyle,
								value: username,
								onChange: (event) => setUsername(event.target.value),
								autoComplete: "username",
								autoFocus: true
							}),
							h("label", { style: labelStyle }, t("login.password")),
							h("input", {
								style: fieldStyle,
								type: "password",
								value: password,
								onChange: (event) => setPassword(event.target.value),
								autoComplete: "current-password"
							})
						]),
					error
						? h("div", { style: { marginTop: "12px", padding: "8px 10px", borderRadius: "8px", fontSize: "13px", color: "var(--dsw-alias-state-error-primary, #f85149)", background: "rgba(248,81,73,.12)", border: "1px solid rgba(248,81,73,.35)" } }, error)
						: null,
					h("button", {
						type: "submit",
						disabled: busy || (step === "code" ? !code.trim() : (!username.trim() || !password)),
						style: { ...buttonStyle, width: "100%", marginTop: "18px", padding: "9px 12px", opacity: busy || (step === "code" ? !code.trim() : (!username.trim() || !password)) ? 0.6 : 1 }
					}, busy
						? t("login.busy")
						: (step === "bootstrap" ? t("bootstrap.button") : (step === "code" ? t("login.codeButton") : t("login.button"))))
				)
			);
		}

		// ── MFA self-service block ────────────────────────────────────────────────
		function MfaSelfService({ me, onChanged }) {
			const [view, setView] = react.useState({ phase: "idle", setup: null, code: "", password: "", message: "" });
			const remaining = useTotpCountdown();
			const startSetup = async () => {
				// Starting a binding re-auths with the current password: a session
				// cookie alone must not begin (or restart) the second factor.
				if (!view.password) {
					setView((v) => ({ ...v, message: t("accounts.password") }));
					return;
				}
				const result = await fetchJson("/auth/mfa/setup", { password: view.password });
				if (result && result.ok) {
					setView({ phase: "setup", setup: result, code: "", password: "", message: "" });
				} else {
					setView((v) => ({ ...v, message: (result && result.error) || t("mfa.failed") }));
				}
			};
			const confirmSetup = async (event, codeOverride) => {
				event?.preventDefault();
				const codeValue = codeOverride !== undefined ? codeOverride : view.code;
				const result = await fetchJson("/auth/mfa/verify", { code: codeValue.trim() });
				if (result && result.ok) {
					setView({ phase: "idle", setup: null, code: "", password: "", message: t("accounts.message") });
					onChanged();
				} else {
					setView((v) => ({ ...v, message: (result && result.error) || t("mfa.badCode") }));
				}
			};
			const onSetupCodeInput = (event) => {
				const value = event.target.value;
				setView((v) => ({ ...v, code: value }));
				// Real-time verification once a complete 6-digit code is entered.
				if (/^\d{6}$/.test(value.trim())) confirmSetup(null, value);
			};
			const disable = async (event) => {
				event.preventDefault();
				const result = await fetchJson("/auth/mfa/disable", { password: view.password, code: view.code.trim() });
				if (result && result.ok) {
					setView({ phase: "idle", setup: null, code: "", password: "", message: t("accounts.message") });
					onChanged();
				} else {
					setView((v) => ({ ...v, message: (result && result.error) || t("mfa.failed") }));
				}
			};
			const copied = (event, text) => {
				event.preventDefault();
				copyText(text);
				const button = event.currentTarget;
				const original = button.textContent;
				button.textContent = t("mfa.setup.copied");
				setTimeout(() => { button.textContent = original; }, 1200);
			};

			if (me.mfaAvailable === false) {
				return h("div", null, [
					h("h3", { style: { margin: "0 0 6px", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("mfa.title")),
					h("div", { style: mutedStyle }, t("mfa.unavailable"))
				]);
			}
			if (view.phase === "setup" && view.setup) {
				const setup = view.setup;
				return h("div", null, [
					h("h3", { style: { margin: "0 0 6px", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("mfa.title")),
					h("div", { style: { fontSize: "13px", lineHeight: "1.7", color: "var(--dsw-alias-label-secondary, #c9d1d9)", marginBottom: "4px" } }, t("mfa.setup.intro")),
					setup.qr
						? h("div", { style: { display: "flex", justifyContent: "center", margin: "10px 0 4px" } },
							h("img", { src: setup.qr, alt: "QR", style: { width: "180px", height: "180px", imageRendering: "pixelated", borderRadius: "8px" } }))
						: null,
					h("label", { style: labelStyle }, t("mfa.setup.secret")),
					h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } }, [
						h("code", { style: { flex: 1, padding: "8px 10px", borderRadius: "8px", background: "var(--dsw-alias-bg-layer-2, #0d1117)", border: "1px solid var(--dsw-alias-border-l2, #30363d)", fontFamily: "var(--dsw-font-mono, monospace)", fontSize: "12px", userSelect: "all" } }, setup.secret),
						h("button", { style: ghostButtonStyle, onClick: (e) => copied(e, setup.secret) }, t("mfa.setup.copy"))
					]),
					h("label", { style: labelStyle }, t("mfa.setup.otpauth")),
					h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } }, [
						h("code", { style: { flex: 1, padding: "8px 10px", borderRadius: "8px", background: "var(--dsw-alias-bg-layer-2, #0d1117)", border: "1px solid var(--dsw-alias-border-l2, #30363d)", fontFamily: "var(--dsw-font-mono, monospace)", fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, setup.otpauth),
						h("button", { style: ghostButtonStyle, onClick: (e) => copied(e, setup.otpauth) }, t("mfa.setup.copy"))
					]),
					h("div", { style: { ...mutedStyle, marginTop: "12px" } }, t("mfa.setup.backup")),
					h("div", { style: { display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "6px" } },
						(setup.backupCodes || []).map((code) =>
							h("code", { key: code, style: { padding: "3px 8px", borderRadius: "6px", background: "var(--dsw-alias-bg-layer-3, #21262d)", fontFamily: "var(--dsw-font-mono, monospace)", fontSize: "12px" } }, code)
						)),
					h("form", { onSubmit: confirmSetup, style: { marginTop: "14px" } }, [
						h("label", { style: labelStyle }, t("mfa.setup.verify")),
						h("div", { style: { display: "flex", gap: "6px", alignItems: "center" } }, [
							h("input", { style: { ...fieldStyle, flex: 1 }, value: view.code, onChange: onSetupCodeInput, inputMode: "numeric", autoComplete: "one-time-code", autoFocus: true }),
							h("button", { type: "submit", disabled: view.code.trim().length < 6, style: buttonStyle }, t("mfa.setup.verifyBtn"))
						]),
						h(TotpTtl, { remaining: remaining }),
						view.message ? h("div", { style: { ...mutedStyle, marginTop: "8px" } }, view.message) : null
					])
				]);
			}
			return h("div", null, [
				h("h3", { style: { margin: "0 0 6px", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("mfa.title")),
				h("div", { style: { display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", color: "var(--dsw-alias-label-secondary, #c9d1d9)" } }, [
					t("mfa.status"),
					h("span", { style: { ...chipStyle, background: me.mfa ? "rgba(63,185,80,.15)" : "var(--dsw-alias-bg-layer-3, #21262d)", color: me.mfa ? "#3fb950" : "var(--dsw-alias-label-secondary, #8b949e)" } },
						me.mfa ? t("mfa.enabled") : t("mfa.disabled"))
				]),
				me.mfa
					? h("form", { onSubmit: disable, style: { marginTop: "10px" } }, [
						h("div", { style: mutedStyle }, t("mfa.disable.hint")),
						h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "8px" } }, [
							h("input", { style: { ...fieldStyle, width: "160px" }, type: "password", placeholder: t("accounts.password"), value: view.password, onChange: (e) => setView((v) => ({ ...v, password: e.target.value })), autoComplete: "current-password" }),
							h("input", { style: { ...fieldStyle, width: "140px" }, placeholder: t("mfa.code"), value: view.code, onChange: (e) => setView((v) => ({ ...v, code: e.target.value })), inputMode: "numeric" }),
							h("button", { type: "submit", disabled: !view.password || view.code.trim().length < 6, style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)" } }, t("mfa.disable"))
						]),
						view.message ? h("div", { style: { ...mutedStyle, marginTop: "8px" } }, view.message) : null
					])
					: h("div", { style: { marginTop: "10px" } }, [
						h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" } }, [
							h("input", { style: { ...fieldStyle, width: "180px" }, type: "password", placeholder: t("accounts.password"), value: view.password, onChange: (e) => setView((v) => ({ ...v, password: e.target.value })), autoComplete: "current-password" }),
							h("button", { style: buttonStyle, onClick: startSetup, disabled: !view.password }, t("mfa.enable"))
						]),
						view.message ? h("div", { style: { ...mutedStyle, marginTop: "8px" } }, view.message) : null
					])
			]);
		}

		// ── Settings > 登录与账号 ─────────────────────────────────────────────────
		function AuthSection() {
			useLocale();
			const [view, setView] = react.useState({ status: "loading", me: null, accounts: [], message: "" });
			const [newUser, setNewUser] = react.useState("");
			const [newPassword, setNewPassword] = react.useState("");
			const [newRole, setNewRole] = react.useState("user");
			const [resetFor, setResetFor] = react.useState(null);
			const [resetPassword, setResetPassword] = react.useState("");
			const [mfaResetFor, setMfaResetFor] = react.useState(null);
			const [mfaResetPassword, setMfaResetPassword] = react.useState("");
			// Allowed-file-roots block (admin only): current state fetched from
			// /auth/files, the in-progress add input, and a transient message.
			const [files, setFiles] = react.useState(null);
			const [newRoot, setNewRoot] = react.useState("");
			const [filesMessage, setFilesMessage] = react.useState("");
			const [anonymousPaths, setAnonymousPaths] = react.useState(null);
			const [newAnonymousPath, setNewAnonymousPath] = react.useState("");
			const [anonymousMessage, setAnonymousMessage] = react.useState("");
			const [trustedHosts, setTrustedHosts] = react.useState(null);
			const [newTrustedHost, setNewTrustedHost] = react.useState("");
			const [trustedHostsMessage, setTrustedHostsMessage] = react.useState("");

			const load = react.useCallback(async () => {
				const me = await fetchJson("/auth/me");
				let accounts = [];
				if (me && me.authenticated && me.role === "admin") {
					const result = await fetchJson("/auth/accounts", { action: "list" });
					if (result && result.ok) accounts = result.accounts;
				}
				setView({ status: "ready", me, accounts, message: "" });
				if (me && me.authenticated && me.role === "admin") {
					const f = await fetchJson("/auth/files");
					if (f && f.ok) setFiles(f);
					const a = await fetchJson("/auth/anonymous-paths");
					if (a && a.ok) setAnonymousPaths(a);
					const hosts = await fetchJson("/auth/trusted-hosts");
					setTrustedHosts(hosts && hosts.ok ? hosts : null);
				} else {
					setFiles(null);
					setAnonymousPaths(null);
					setTrustedHosts(null);
				}
			}, []);

			react.useEffect(() => {
				load();
			}, [load]);

			const doAction = async (payload) => {
				const result = await fetchJson("/auth/accounts", payload);
				if (result && result.ok) {
					load();
					setView((v) => ({ ...v, message: t("accounts.message") }));
				} else {
					setView((v) => ({ ...v, message: (result && result.error) || "failed" }));
				}
			};

			const addAccount = (event) => {
				event.preventDefault();
				if (!newUser.trim() || !newPassword) return;
				doAction({ action: "upsert", username: newUser.trim(), password: newPassword, role: newRole });
				setNewUser("");
				setNewPassword("");
				setNewRole("user");
			};

			const resetSubmit = (event, username) => {
				event.preventDefault();
				if (!resetPassword) return;
				doAction({ action: "upsert", username, password: resetPassword });
				setResetFor(null);
				setResetPassword("");
			};

			const mfaResetSubmit = async (event, username) => {
				event.preventDefault();
				if (!mfaResetPassword) return;
				const result = await fetchJson("/auth/accounts", { action: "disable-mfa", username, password: mfaResetPassword });
				setMfaResetFor(null);
				setMfaResetPassword("");
				if (result && result.ok) {
					load();
					setView((v) => ({ ...v, message: t("accounts.message") }));
				} else {
					setView((v) => ({ ...v, message: (result && result.error) || "failed" }));
				}
			};

			// ── allowed-file-roots ────────────────────────────────────────────────
			const refreshFiles = async (message = "") => {
				const f = await fetchJson("/auth/files");
				if (f && f.ok) setFiles(f);
				setFilesMessage(message);
			};
			const addRoot = (event) => {
				event.preventDefault();
				const path = newRoot.trim();
				if (!path) { setFilesMessage(t("files.invalidPath")); return; }
				fetchJson("/auth/files", { action: "add", path }).then((result) => {
					if (result && result.ok) {
						setNewRoot("");
						setFiles(result);
						setFilesMessage(t("files.added"));
					} else {
						setFilesMessage((result && result.error) || "failed");
					}
				});
			};
			const removeRoot = (path) => {
				fetchJson("/auth/files", { action: "remove", path }).then((result) => {
					setFilesMessage(result && result.ok ? t("files.removed") : ((result && result.error) || "failed"));
					if (result && result.ok) setFiles(result);
				});
			};
			const addAnonymousPath = (event) => {
				event.preventDefault();
				const path = newAnonymousPath.trim();
				if (!path) { setAnonymousMessage(t("anonymous.invalid")); return; }
				fetchJson("/auth/anonymous-paths", { action: "add", path }).then((result) => {
					if (result && result.ok) {
						setNewAnonymousPath("");
						setAnonymousPaths(result);
						setAnonymousMessage(t("anonymous.added"));
					} else {
						setAnonymousMessage((result && result.error) || "failed");
					}
				});
			};
			const removeAnonymousPath = (path) => {
				fetchJson("/auth/anonymous-paths", { action: "remove", path }).then((result) => {
					setAnonymousMessage(result && result.ok ? t("anonymous.removed") : ((result && result.error) || "failed"));
					if (result && result.ok) setAnonymousPaths(result);
				});
			};
			const addTrustedHost = (event) => {
				event.preventDefault();
				const host = newTrustedHost.trim();
				if (!host) { setTrustedHostsMessage(t("trustedHosts.invalid")); return; }
				fetchJson("/auth/trusted-hosts", { action: "add", host }).then((result) => {
					if (result && result.ok) {
						setNewTrustedHost("");
						setTrustedHosts(result);
						setTrustedHostsMessage(t("trustedHosts.saved"));
					} else {
						setTrustedHostsMessage((result && result.error) || "failed");
					}
				});
			};
			const removeTrustedHost = (host) => {
				if (location.host.toLowerCase() === host.toLowerCase()
					|| location.hostname.toLowerCase() === host.toLowerCase()) {
					if (!window.confirm(t("trustedHosts.currentWarning"))) return;
				}
				fetchJson("/auth/trusted-hosts", { action: "remove", host }).then((result) => {
					setTrustedHostsMessage(result && result.ok ? t("trustedHosts.removed") : ((result && result.error) || "failed"));
					if (result && result.ok) setTrustedHosts(result);
				});
			};
			// Best-effort native directory picker; degrades to manual input.
			const pickRoot = async () => {
				try {
					const result = await settingsRpc("host.pickDirectory", {});
					if (result && result.value && typeof result.value.path === "string" && result.value.path !== "") {
						setNewRoot(result.value.path);
						setFilesMessage("");
					} else {
						setFilesMessage(t("files.pickFailed"));
					}
				} catch {
					setFilesMessage(t("files.pickFailed"));
				}
			};

			if (view.status === "loading") {
				return h("div", { style: { color: "var(--dsw-alias-label-tertiary, #8b949e)", fontSize: "13px", padding: "12px 0" } }, "…");
			}
			const me = view.me || {};
			return h("div", { style: { display: "flex", flexDirection: "column", gap: "18px", maxWidth: "600px" } }, [
				h("div", null, [
					h("div", { style: { display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" } }, [
						IconUserOutline16 ? jsx(IconUserOutline16, { size: 16 }) : null,
						h("h3", { style: { margin: "0", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("settings.title"))
					]),
					h("div", { style: { fontSize: "13px", lineHeight: "1.8", color: "var(--dsw-alias-label-secondary, #c9d1d9)" } }, [
						me.authEnabled === false ? t("status.disabled") : t("status.enabled"),
						me.authenticated
							? h("span", null, " · " + t("status.current") + " " + (me.username || "") + " (" + (me.role || t("unknown")) + ")")
							: null,
						me.bootstrap === true ? h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)", marginTop: "4px" } }, t("status.bootstrap")) : null
					])
				]),
				me.authenticated ? h(MfaSelfService, { me: me, onChanged: load }) : null,
				me.authenticated && me.role === "admin"
					? h("div", null, [
						h("h3", { style: { margin: "0 0 4px", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("accounts.title")),
						me.adminOnly
							? h("div", { style: { ...mutedStyle, marginBottom: "6px" } }, t("accounts.adminOnly"))
							: null,
						!me.adminOnly
							? h("form", { onSubmit: addAccount, style: { display: "flex", gap: "8px", alignItems: "flex-end", flexWrap: "wrap", padding: "10px 0" } }, [
								h("div", { style: { flex: "1 1 140px" } }, [
									h("label", { style: labelStyle }, t("accounts.username")),
									h("input", { style: fieldStyle, value: newUser, onChange: (e) => setNewUser(e.target.value), autoComplete: "off" })
								]),
								h("div", { style: { flex: "1 1 140px" } }, [
									h("label", { style: labelStyle }, t("accounts.password")),
									h("input", { style: fieldStyle, type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), autoComplete: "new-password" })
								]),
								h("div", { style: { flex: "1 1 120px" } }, [
									h("label", { style: labelStyle }, t("accounts.role")),
									h("select", { style: fieldStyle, value: newRole, onChange: (e) => setNewRole(e.target.value) }, [
										h("option", { value: "admin" }, t("accounts.roleAdmin")),
										h("option", { value: "user" }, t("accounts.roleUser")),
										h("option", { value: "guest" }, t("accounts.roleGuest"))
									])
								]),
								h("button", { type: "submit", disabled: !newUser.trim() || !newPassword, style: buttonStyle }, t("accounts.addBtn"))
							])
							: null,
						view.accounts.length === 0
							? h("div", { style: { fontSize: "13px", color: "var(--dsw-alias-label-tertiary, #8b949e)", padding: "8px 0" } }, t("accounts.none"))
							: h("div", { style: { display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" } },
								view.accounts.map((account) =>
									h("div", { key: account.username, style: {
										background: "var(--dsw-alias-bg-layer-3, #161b22)",
										border: "1px solid var(--dsw-alias-border-l2, #30363d)",
										borderRadius: "12px",
										padding: "14px 16px",
										display: "flex",
										flexDirection: "column",
										gap: "10px"
									} }, [
										h("div", { style: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" } }, [
											h("span", { style: {
												width: "30px",
												height: "30px",
												borderRadius: "50%",
												flex: "none",
												background: "rgba(76,139,245,.16)",
												color: "var(--dsw-alias-state-business-primary, #4c8bf5)",
												display: "inline-flex",
												alignItems: "center",
												justifyContent: "center",
												fontSize: "13px",
												fontWeight: 600,
												userSelect: "none"
											} }, (account.username[0] || "?").toUpperCase()),
											h("span", { style: { fontWeight: 600, fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, account.username),
											h("span", { style: { ...chipStyle, background: "rgba(76,139,245,.14)", color: "var(--dsw-alias-state-business-primary, #4c8bf5)" } },
												t("role." + account.role) || account.role),
											account.protected
												? h("span", { style: { ...chipStyle, background: "rgba(207,152,47,.14)", color: "#cf9832" } }, t("accounts.first"))
												: null,
											h("span", { style: { flex: 1 } }),
											h("span", {
												style: { ...chipStyle, background: account.mfa ? "rgba(63,185,80,.14)" : "transparent", color: account.mfa ? "#3fb950" : "var(--dsw-alias-label-tertiary, #8b949e)" }
											}, account.mfa ? t("mfa.on") : (account.mfaPending ? t("mfa.pending") : t("mfa.off")))
										]),
										h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } },
											t("accounts.lastLogin") + ": " + (account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString() : "—")),
										h("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
											account.mfa && mfaResetFor === account.username
												? h("form", { key: "mfa-reset", onSubmit: (e) => mfaResetSubmit(e, account.username), style: { display: "flex", gap: "6px", alignItems: "center" } }, [
													h("input", { style: { ...fieldStyle, width: "190px", padding: "5px 8px" }, type: "password", placeholder: t("mfa.adminDisable.confirm"), value: mfaResetPassword, onChange: (e) => setMfaResetPassword(e.target.value), autoComplete: "current-password" }),
													h("button", { type: "submit", style: buttonStyle }, t("accounts.save"))
												])
												: (account.mfa
													? h("button", { style: ghostButtonStyle, onClick: () => setMfaResetFor(account.username) }, t("mfa.adminDisable"))
													: null),
											resetFor === account.username
												? h("form", { key: "reset", onSubmit: (e) => resetSubmit(e, account.username), style: { display: "flex", gap: "6px", alignItems: "center" } }, [
													h("input", { style: { ...fieldStyle, width: "150px", padding: "5px 8px" }, type: "password", placeholder: t("accounts.newPassword"), value: resetPassword, onChange: (e) => setResetPassword(e.target.value), autoComplete: "new-password" }),
													h("button", { type: "submit", style: buttonStyle }, t("accounts.save"))
												])
												: h("button", { style: ghostButtonStyle, onClick: () => setResetFor(account.username) }, t("accounts.reset")),
											h("span", { style: { flex: 1 } }),
											account.protected
												? h("span", { style: { fontSize: "11px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } }, t("accounts.protectedHint"))
												: h("button", {
													style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)" },
													onClick: () => doAction({ action: "remove", username: account.username })
												}, t("accounts.remove"))
										])
									])
								)),
						view.message
							? h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } }, view.message)
							: null
					])
					: null,
				me.authenticated && me.role === "admin" && trustedHosts !== null
					? h("div", { style: { borderTop: "1px solid var(--dsw-alias-border-l2, #30363d)", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "10px" } }, [
						h("h3", { style: { margin: "0", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("trustedHosts.title")),
						h("div", { style: { fontSize: "13px", lineHeight: "1.7", color: "var(--dsw-alias-label-secondary, #c9d1d9)" } }, t("trustedHosts.intro")),
						trustedHosts.supported === false
							? h("div", { style: { ...mutedStyle, color: "var(--dsw-alias-state-warn-label, #cf9832)" } }, t("trustedHosts.unavailable"))
							: h("form", { onSubmit: addTrustedHost, style: { display: "flex", gap: "8px", alignItems: "flex-end", flexWrap: "wrap" } }, [
								h("div", { style: { flex: "1 1 260px", minWidth: "180px" } }, [
									h("label", { style: labelStyle }, t("trustedHosts.label")),
									h("input", { style: fieldStyle, value: newTrustedHost, onChange: (e) => setNewTrustedHost(e.target.value), placeholder: t("trustedHosts.placeholder"), autoComplete: "off", spellCheck: false })
								]),
								h("button", { type: "submit", disabled: !newTrustedHost.trim(), style: buttonStyle }, t("trustedHosts.add"))
							]),
						trustedHostsMessage ? h("div", { style: { ...mutedStyle, color: "var(--dsw-alias-state-business-primary, #4c8bf5)" } }, trustedHostsMessage) : null,
						(trustedHosts.managedHosts || []).length === 0
							? h("div", { style: mutedStyle }, t("trustedHosts.empty"))
							: h("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
								(trustedHosts.managedHosts || []).map((host) =>
									h("div", { key: host, style: { display: "flex", alignItems: "center", gap: "8px", background: "var(--dsw-alias-bg-layer-3, #161b22)", border: "1px solid var(--dsw-alias-border-l2, #30363d)", borderRadius: "8px", padding: "6px 10px" } }, [
										h("code", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", fontSize: "12px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, host),
										h("button", { type: "button", onClick: () => removeTrustedHost(host), style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)", flex: "none" } }, t("trustedHosts.remove"))
								]))),
						(trustedHosts.configHosts || []).length
							? h("div", { style: { ...mutedStyle, overflowWrap: "anywhere" } }, t("trustedHosts.configHosts") + ": " + trustedHosts.configHosts.join(" · "))
							: null
					])
					: null,
				me.authenticated && me.role === "admin" && anonymousPaths !== null
					? h("div", { style: { borderTop: "1px solid var(--dsw-alias-border-l2, #30363d)", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "10px" } }, [
						h("h3", { style: { margin: "0", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("anonymous.title")),
						h("div", { style: { fontSize: "13px", lineHeight: "1.7", color: "var(--dsw-alias-label-secondary, #c9d1d9)" } }, t("anonymous.intro")),
						h("form", { onSubmit: addAnonymousPath, style: { display: "flex", gap: "8px", alignItems: "flex-end", flexWrap: "wrap" } }, [
							h("div", { style: { flex: "1 1 260px", minWidth: "180px" } }, [
								h("label", { style: labelStyle }, t("anonymous.pathLabel")),
								h("input", { style: fieldStyle, value: newAnonymousPath, onChange: (e) => setNewAnonymousPath(e.target.value), placeholder: t("anonymous.placeholder"), autoComplete: "off" })
							]),
							h("button", { type: "submit", disabled: !newAnonymousPath.trim(), style: buttonStyle }, t("anonymous.add"))
						]),
						anonymousMessage
							? h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } }, anonymousMessage)
							: null,
						(anonymousPaths.paths || []).length === 0
							? h("div", { style: mutedStyle }, t("anonymous.empty"))
							: h("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
							(anonymousPaths.paths || []).map((path) =>
								h("div", { key: path, style: {
									display: "flex", alignItems: "center", gap: "8px",
									background: "var(--dsw-alias-bg-layer-3, #161b22)",
									border: "1px solid var(--dsw-alias-border-l2, #30363d)",
									borderRadius: "8px", padding: "6px 10px"
								} }, [
									h("code", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "12px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, path),
									h("button", { type: "button", onClick: () => removeAnonymousPath(path), style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)", flex: "none" } }, t("anonymous.remove"))
								])))
					])
					: null,
				me.authenticated && me.role === "admin" && files !== null
					? h("div", { style: { borderTop: "1px solid var(--dsw-alias-border-l2, #30363d)", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "10px" } }, [
						h("h3", { style: { margin: "0", fontSize: "14px", color: "var(--dsw-alias-label-primary, #e6edf3)" } }, t("files.title")),
						h("div", { style: { fontSize: "13px", lineHeight: "1.7", color: "var(--dsw-alias-label-secondary, #c9d1d9)" } }, t("files.intro")),
						files.enabled === false
							? h("div", { style: { fontSize: "13px", color: "var(--dsw-alias-state-warn-label, #cf9832)" } }, t("files.disabled"))
							: null,
						h("form", { onSubmit: addRoot, style: { display: "flex", gap: "8px", alignItems: "flex-end", flexWrap: "wrap" } }, [
							h("div", { style: { flex: "1 1 220px", minWidth: "160px" } }, [
								h("label", { style: labelStyle }, t("files.userRoots")),
								h("input", { style: fieldStyle, value: newRoot, onChange: (e) => setNewRoot(e.target.value), placeholder: t("files.inputPlaceholder"), autoComplete: "off" })
							]),
							h("button", { type: "button", onClick: pickRoot, style: { ...ghostButtonStyle, flex: "none", height: "32px" } }, t("files.pick")),
							h("button", { type: "submit", disabled: !newRoot.trim(), style: buttonStyle }, t("files.add"))
						]),
						filesMessage
							? h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } }, filesMessage)
							: null,
						h("div", null, [
							(files.userRoots || []).length === 0
								? h("div", { style: mutedStyle }, t("files.empty"))
								: h("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
									(files.userRoots || []).map((root) =>
										h("div", { key: root, style: {
											display: "flex", alignItems: "center", gap: "8px",
											background: "var(--dsw-alias-bg-layer-3, #161b22)",
											border: "1px solid var(--dsw-alias-border-l2, #30363d)",
											borderRadius: "8px", padding: "6px 10px"
										} }, [
											h("code", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "12px", color: "var(--dsw-alias-label-primary, #e6edf3)", direction: "rtl", textAlign: "left" } }, root),
											h("button", { type: "button", onClick: () => removeRoot(root), style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)", flex: "none" } }, t("files.remove"))
										])))
						]),
						(files.configRoots || []).length
							? h("div", null, [
								h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)", marginBottom: "6px" } }, t("files.configRoots")),
								h("div", { style: { display: "flex", flexDirection: "column", gap: "4px" } },
									(files.configRoots || []).map((root) =>
										h("code", { key: root, style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", direction: "rtl", textAlign: "left", display: "block" } }, root)))
							])
							: null,
						h("div", { style: { fontSize: "12px", color: "var(--dsw-alias-label-tertiary, #8b949e)" } },
							t("files.effectiveRoots") + ": " + ((files.effectiveRoots || []).join(" · ") || "—"))
					])
					: null,
				me.authenticated
					? h("div", { style: { borderTop: "1px solid var(--dsw-alias-border-l2, #30363d)", paddingTop: "16px" } },
						h("button", {
							type: "button",
							onClick: async () => {
								await fetchJson("/auth/logout", {});
								location.reload();
							},
							style: { ...ghostButtonStyle, color: "var(--dsw-alias-state-error-primary, #f85149)", padding: "7px 14px", display: "inline-flex", alignItems: "center", gap: "6px" },
							title: t("logout.title")
						}, [
							h(LogoutIcon, { size: 16 }),
							t("logout.label")
						]))
					: null
			]);
		}

		// ── logout (rendered inside the Settings > 登录与账号 section) ────────────
		function LogoutIcon({ size = 16 }) {
			return h("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "1.5",
				strokeLinecap: "round",
				strokeLinejoin: "round"
			}, [
				h("path", { d: "M6.5 3.5H3.75a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2.75" }),
				h("path", { d: "M9.5 5.5L12 8l-2.5 2.5" }),
				h("path", { d: "M11.5 8H6" })
			]);
		}

		// ── plugin entry ──────────────────────────────────────────────────────────
		const name = "remote";
		// "connection" must be declared so the framework orders this plugin's
		// apply AFTER the connection service exists — ctx.get("connection") in
		// apply() is read once with no retry, and the remote-only file-open
		// interception installs inside that branch.
		// dsh 0.1.7's settings migration removed the old "settingsScope" service
		// and replaced it with "settingsSchema" + "configForms" in
		// @deepseek-ai/dsh-client-ui-settings. configForms is declared here so this
		// entry starts only after the shared SettingsDescribeMirror exists; without
		// that hard dependency, dsh 0.2's client guard rejects the direct service
		// access and the Models page keeps the remote mirror in its unavailable state.
		const inject = ["slots", "locale", "connection", "configForms"];

		function apply(ctx) {
			// On coarse-pointer (touch) devices, make plain Enter in the chat
			// composer insert a newline instead of sending — see
			// installMobileEnterNewline. Independent of remote/loopback and of
			// auth state, so it runs for every mobile client.
			installMobileEnterNewline();

			// Register one dictionary per DSH locale with the framework locale service
			// and bind a live translator — the app-level language preference
			// (including switches made at runtime) drives every t() call.
			ctx.effect(() => {
				localeRuntime = ctx.locale;
				localeT = ctx.locale.bind(NS);
				const dispose = ctx.locale.register(NS, {
					en: copy.en,
					zh: copy.zh,
					ja: copy.ja,
					es: copy.es,
					fr: copy.fr,
					de: copy.de,
					ru: copy.ru,
					pt: copy.pt
				});
				return () => {
					dispose();
					localeT = null;
					localeRuntime = null;
				};
			}, "dsh-remote: locale dictionaries");

			// DSH pins the whole settings plane to loopback: non-loopback
			// (remote) browsers run their settings scopes in memory mode, so
			// the language preference neither persists across reloads nor is
			// re-adopted at boot — the UI boots on the browser-derived
			// provisional locale every time. This plugin is the authentication
			// layer for exactly those deployments, and its gate lets
			// authenticated requests through the loopback fence, so take over
			// both directions for remote browsers only (loopback keeps DSH's
			// native host-backed path untouched):
			//   read  — re-apply the persisted preference once at boot
			//   write — mirror every locale switch into settings.yaml
			// File-view interception is decided by THIS page's hostname (not the
			// connection service), so a remote browser always gets the side
			// panel regardless of plugin load order. The boot log makes the
			// loaded plugin version verifiable from the DevTools console.
			// Snapshot the deployment's real topology BEFORE the alpha flip below
			// mutates the shared connection facts: the remote-browser corrections
			// further down must key off the un-flipped value. Reading it back
			// after the flip made this gate see `isLoopback === true` on every
			// non-loopback page, silently skipping locale persistence and
			// re-adoption, the settings-scope unpin + refresh, the welcome-notice
			// ack backfill and the models describe mirror (issue #16).
			let connection = void 0;
			try {
				connection = ctx.get("connection");
			} catch (error) {
				// connection service unavailable — corrections keyed off it are
				// skipped and the page stays on DSH's native remote behavior
			}
			const remoteConnection = connection !== void 0 && connection.isLoopback === false;
			if (!isLoopbackPage()) {
				// dsh ≥ 0.1.2-alpha additionally gates its native-open affordances
				// on the CLIENT-side loopback fact: the produced-files chips only
				// render when `ctx.remote.$host.isLoopback` is true
				// (ui-deliverables ProducedFiles: canOpenPath = isLoopback &&
				// hostCanOpenPath), and ui-settings derives its persistence mode
				// and document surfaces from the same fact. On rc generations the
				// buttons always rendered and this plugin intercepted the click;
				// on alpha they never render, so the panel could never open.
				// This plugin IS the authentication layer for this page — its
				// gate already passes authenticated requests through the loopback
				// fence — so report the privileged surface as reachable, the
				// client-side mirror of `trustProxy` on the host half. The
				// server-side role gate remains the enforcement point. Applied
				// during bundle load (the connection loop starts only after
				// `loader.await()`), so `$host` re-mints its cached facts with
				// the flipped value at the first ready frame.
				if (remoteConnection) connection.isLoopback = true;
				installRemoteFileOpen();
				console.info("[dsh-remote] " + PLUGIN_VERSION + ": remote browser detected — file panel active");
			}
			if (remoteConnection) {
				let lastPersisted = ctx.locale.getSnapshot().active;
				ctx.effect(() => ctx.locale.subscribe(() => {
					const active = ctx.locale.getSnapshot().active;
					if (active === lastPersisted) return;
					lastPersisted = active;
					settingsRpc("settings.mutate", {
						ns: "locale",
						ops: [{ op: "set", path: ["preference"], value: active }]
					});
				}), "dsh-remote: remote locale persistence");
				// Boot re-adoption: the memory-mode scope never loads the host
				// value, so fetch it ourselves and apply it. Harmless no-op when
				// the active locale already matches.
				settingsRpc("settings.describe", {}).then((result) => {
					const preference = result?.value?.namespaces
						?.find((entry) => entry.ns === "locale")?.value?.preference;
					if (SUPPORTED_LOCALES.includes(preference) && preference !== ctx.locale.getSnapshot().active) {
						ctx.locale.setLocale(preference);
					}
				});

				// Unpin the settings scope queue (see unpinRemoteSettingsScopes)
				// and then ask the host to re-broadcast settings/document-updated
				// with no namespace: the scopes bound at boot already swallowed
				// their initial load, and that broadcast is the invalidation path
				// every scope subscribes to, so it reloads them all through the
				// now-working queue — making Settings → Plugins (and every other
				// settings-backed page) render live values for remote browsers.
				unpinRemoteSettingsScopes();
				fetchJson("/auth/settings-refresh", {});

				// Welcome notice (内测声明): WelcomeNoticeStore runs in memory mode
				// for remote browsers, so load() never reads the persisted ack and the
				// notice re-pops on every refresh even for users who already
				// acknowledged it. Read the persisted ack through the official
				// settings RPC (which our gate passes) and, when one exists, set the
				// live store's `acknowledged` flag through its official update API
				// (the store is reached via the settings.onboarding slot's inject,
				// returning { hooks: { welcome: store } }). WelcomeNotice then
				// auto-finishes on its own (ui-settings-models:2264) and the
				// coordinator skips the step — no popup, no DSH internals rewritten,
				// no persistence flipped. Left as-is for first-time remote users
				// (no ack yet) per scope decision.
				settingsRpc("settings.describe", {}).then((result) => {
					const ack = result?.value?.namespaces
						?.find((entry) => entry.ns === "ui-onboarding")?.value?.welcomeNoticeVersion;
					if (typeof ack !== "string" || ack.length === 0) return;
					try {
						const onboardingEntry = ctx.slots.entries("settings.onboarding")
							.find((entry) => entry.options?.id === "welcome-notice");
						// ui-slots stores inject as a top-level entry property
						// (SlotCore.register, ui-slots/lib/index.js:115), not under .options.
						const injected = onboardingEntry?.inject?.() ?? onboardingEntry?.options?.inject?.();
						const store = injected?.hooks?.welcome;
						if (store && typeof store.update === "function"
							&& typeof store.getSnapshot === "function"
							&& !store.getSnapshot().acknowledged) {
							store.update((snapshot) => { snapshot.acknowledged = true; });
						}
					} catch (error) {
						// slot/store shape drifted — leave the notice as DSH ships it
					}
				});
				// Settings → Models (provider catalog): the new DSH reads the settings
				// document through one shared "describe mirror" (SettingsDescribeMirror),
				// constructed in memory mode for remote browsers (status "unavailable",
				// view undefined, ensure()/load() short-circuited), so the Models page
				// throws "settings are unavailable in this browser". The wire read is
				// available through our gate, so mirror the locale/welcome pattern:
				// fetch the document through the official settings RPC and fold it into
				// the mirror through the snapshot store's official set API (the mirror
				// is reached through the official describe() face: ctx.configForms on
				// dsh >= 0.1.7 (ctx.settingsScope before the settings migration)).
				// No DSH methods rewritten, no persistence flipped; a drifted mirror
				// shape (version drift) degrades to the status quo ante.
				settingsRpc("settings.describe", {}).then((result) => {
					const view = result?.value;
					if (!view?.namespaces) return;
					try {
						const mirror = ctx.configForms?.describe?.();
						if (mirror && typeof mirror.store?.set === "function"
							&& typeof mirror.getSnapshot === "function"
							&& mirror.getSnapshot().view === undefined) {
							mirror.store.set({ status: "ready", view, error: null });
						}
					} catch (error) {
						// mirror shape drifted — leave the models page as DSH ships it
					}
				});
			}

			// The settings shell hardcodes a gear icon (navIcon fallback) for any
			// section id it does not special-case; third-party plugins cannot
			// change that mapping. Hide the shell's default icon for THIS nav row
			// so the section shows exactly the user icon from the label below.
			// Selector is structural (first child of the row button carrying our
			// marker span — the shell's icons render as <svg>, not <div>), so it
			// survives the shell's hashed class names.
			const navIconFix = document.createElement("style");
			navIconFix.dataset.plugin = "dsh-remote";
			navIconFix.textContent = "button:has(.dsh-auth-nav) > :first-child { display: none !important; }";
			document.head.appendChild(navIconFix);

			const mount = document.createElement("div");
			mount.id = "dsh-remote-gate";
			Object.assign(mount.style, {
				position: "fixed",
				inset: "0",
				zIndex: "2147483000",
				pointerEvents: "none"
			});
			document.body.appendChild(mount);
			const root = reactDOMClient.createRoot(mount);
			const renderGate = () => root.render(h("div", null, [h(AuthGate, { key: "gate" }), h(SidePanelHost, { key: "viewer" })]));
			renderGate();
			// The gate overlay renders once per mount; re-render it when the
			// active locale changes (boot adoption or a manual switch) so its
			// copy follows the app language like the rest of the UI.
			const unsubscribeLocale = typeof localeRuntime?.subscribe === "function"
				? localeRuntime.subscribe(renderGate)
				: null;
			ctx.effect(() => () => {
				if (typeof unsubscribeLocale === "function") unsubscribeLocale();
				try {
					root.unmount();
				} catch (error) {
					// already unmounted
				}
				if (mount.parentNode) mount.parentNode.removeChild(mount);
				if (navIconFix.parentNode) navIconFix.parentNode.removeChild(navIconFix);
			}, "dsh-remote: gate overlay");

			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "auth",
				order: 990,
				label: () => IconUserOutline16
					? h("span", { className: "dsh-auth-nav", style: { display: "inline-flex", alignItems: "center", gap: "6px" } }, [
						jsx(IconUserOutline16, { size: 16 }),
						t("settings.title")
					])
					: t("settings.title"),
				inject: () => ({})
			}, AuthSection));
		}

		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		/** Test-only surfaces: the wire-shape matcher, the fetch patch, the
		 *  file-kind classifier and the MarkdownText labels builder. */
		exports.extractNativeOpenPath = extractNativeOpenPath;
		exports.installRemoteFileOpen = installRemoteFileOpen;
		exports.kindOf = kindOf;
		exports.markdownLabels = markdownLabels;
		return module.exports;
	}
});
