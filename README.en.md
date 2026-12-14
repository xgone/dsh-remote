# dsh-remote

<p align="center">
  <a href="https://www.npmjs.com/package/@xgone/dsh-remote"><img src="https://img.shields.io/npm/v/%40xgone%2Fdsh-remote?logo=npm&label=npm" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/@xgone/dsh-remote"><img src="https://img.shields.io/npm/dm/%40xgone%2Fdsh-remote?logo=npm&label=downloads" alt="npm monthly downloads"></a>
  <a href="https://github.com/xgone/dsh-remote/actions/workflows/test.yml"><img src="https://github.com/xgone/dsh-remote/actions/workflows/test.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xgone/dsh-remote?label=license" alt="MIT license"></a>
</p>

<p align="center"><strong>English</strong> · <a href="README.md">中文</a></p>

**Securely expose the DeepSeek Harness Web UI to remote browsers** with a login gate, MFA/TOTP, role-based access, and an in-browser remote file panel. Users sign in from an external browser and get the full DSH experience without native dialogs on the host machine.

> Designed for environments where `dsh web` already works locally. The plugin keeps the service on loopback by default; public access still requires an HTTPS reverse proxy or a secure tunnel.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Remote access](#remote-access)
- [Trusted hosts](#trusted-hosts-dsh-03-remote-domains)
- [Install as an app](#install-as-an-app-pwa)
- [Configuration](#configuration)
- [Headless servers](#headless-servers-no-local-browser)
- [FAQ](#faq)
- [Documentation](#documentation)
- [Development and tests](#development-and-tests)
- [Uninstall](#uninstall)
- [Known limitations](#known-limitations)

## Features

- **Login gate**: unauthenticated requests to every path are sent to the login page; `/api` and WebSocket traffic require a valid session. Passwords are scrypt-hashed, failed logins are rate limited, and the first admin is loopback-only.
- **MFA / TOTP**: works with Google Authenticator, 1Password, Authy, and other standard authenticators; supports QR binding and 10 one-time backup codes. An admin can disable MFA for an account.
- **Sessions and roles**: signed session cookies; admin-only mode by default, with optional `admin` / `user` / `guest` roles.
- **Remote file panel**: preview code, Markdown, images, PDF, video, audio, text, directories, and extracted `.docx` text in a right-side panel. Unsupported files download directly. Only the DSH home and working directories are readable by default; admins can add allowed roots.
- **Remote access**: works behind nginx, SSH tunnels, Tailscale, Frp, Cloudflare Tunnel, and similar transports with end-to-end WebSocket events.
- **Installable as a desktop or phone app**: the manifest, Service Worker, and icons are served before sign-in, so DSH installs into its own window on desktop and mobile, with the cookie repaired on a cold launch. See [Install as an app](#install-as-an-app-pwa).
- **Browser-native workspace flow**: selecting or creating a workspace uses an in-browser directory dialog instead of opening a host OS file picker.
- **Localized and lightweight**: follows the DSH light / dark theme and language setting (English, Chinese, Japanese, Spanish, French, German, Russian, Portuguese); remote responses are gzipped by default and hashed assets work well with edge caches.

## Screenshots

| Login gate (unauthenticated access) | Settings → Auth & Accounts |
|:---:|:---:|
| ![Login page](docs/login-en.png) | ![Account management settings](docs/settings-en.png) |

## Getting started

### 1. Install

```sh
dsh plugin --profile web add @xgone/dsh-remote
```

### 2. Restart `dsh web`

Patches cannot hot-reload, so restart after installing or upgrading:

```sh
dsh web
```

### 3. Create the first admin

Open `http://127.0.0.1:3080` in a local browser. The first visit enters bootstrap mode: enter a username and password (at least 6 characters) to create the first admin, then you are signed in automatically — the same flow as before.

> The bootstrap endpoint only accepts **a genuinely local request** (loopback peer, loopback Host, and no reverse-proxy forwarding headers). For a fresh deployment exposed through a proxy/tunnel, set `bootstrapToken` (or `DSH_REMOTE_BOOTSTRAP_TOKEN`, at least 16 characters) and send it with the bootstrap request; alternatively provision the first admin with the `bootstrap` config below.

> Server without a local browser? See [headless servers](#headless-servers-no-local-browser).

### 4. Bind MFA (recommended)

Go to **Settings → Auth & Accounts → Two-factor authentication (MFA) → Enable**, scan the QR code with your authenticator, and enter the 6-digit code. Save the 10 backup codes first.

### 5. Enable remote access

Verify local login and MFA, then open **Settings → Auth & Accounts → Trusted hosts** and enter the domain the browser will use, such as `dsh.example.com`. Click **Save and enable**. DSH 0.3 updates its Host trust rule immediately, without a restart; without this step the remote request gets a 403 before the login page. Then configure a reverse proxy or tunnel as described in [Remote access](#remote-access). External access must forward WebSockets; HTTPS deployments must also set `session.secure: true`.

## Remote access

`dsh web` listens on the loopback address by default. Expose it through a reverse proxy or tunnel, and do not publish an unencrypted service port directly to the Internet. To set up the first domain, sign in as admin through `127.0.0.1` (use local SSH port forwarding if the server has no browser). In Settings, enter the **host from the browser address bar**, optionally with a port: `dsh.example.com` or `dsh.example.com:8443`. A host without a port matches any port. Omit `https://`, paths and wildcards such as `*.example.com`. Saving updates new requests immediately and survives restarts. Hosts from `--trusted-host` remain in effect and cannot be removed in Settings. Removing the current host immediately blocks new requests from that domain; local access remains available for recovery.

The following nginx example preserves the original browser Host (including non-default ports) and WebSocket upgrade headers:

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

SSH reverse tunnels, Tailscale, Frp, and Cloudflare Tunnel work the same way. For HTTPS deployments, set `session.secure` to `true` in the configuration.

## Trusted hosts (DSH 0.3 remote domains)

DSH 0.3 checks the request Host before it reaches any plugin. If the domain your browser uses is not trusted, **even the login page is unreachable over a remote domain — it returns `403 forbidden`**. After upgrading to 0.3, add that domain first.

### With a local browser (or `127.0.0.1` on the server)

1. Open `http://127.0.0.1:3080` in the host's browser and sign in as admin.
2. Go to **Settings → Auth & Accounts → Trusted hosts**.
3. Enter the **hostname** exactly as it appears in the browser address bar, with an optional port:
   - `dsh.example.com` — trust that domain on any port;
   - `dsh.example.com:8443` — trust only that port;
   - no `https://`, no path, no wildcards (`*.example.com` does not work);
   - use punycode (`xn--...`) for internationalized domains.
4. Click **Save and enable**; new requests are allowed immediately and the entry survives restarts.

### Headless / no local browser (server without a GUI)

Pick one; none needs a browser:

**A. SSH local port forwarding (recommended for the first setup)**

```sh
ssh -L 3080:127.0.0.1:3080 user@your-server
```

Then open `http://127.0.0.1:3080` in your own browser and follow the local-browser steps above.

**B. Launch flag (no file edit)**

```sh
dsh web --trusted-host dsh.example.com
# repeat the flag for more: --trusted-host a.example --trusted-host b.example
```

**C. Profile config (persistent; recommended for headless servers)**

Append to `~/.dsh/profiles/web/cordis.patch.yml`:

```yaml
- id: connection
  config:
    trustedHosts:
      - dsh.example.com
```

Restart `dsh web` to apply (use either this or `--trusted-host`, not both — a static list overrides the launch flag). Hosts from either source merge with the Settings list and are **read-only** in Settings.

> Hosts added in Settings are stored per profile at `<profile>/.dsh-remote/trusted-hosts.json`. Removing the host you are currently using blocks that domain immediately; `127.0.0.1` stays available for recovery. DSH 0.2.x does not need this step.

## Install as an app (PWA)

Since 0.3.6, DSH installs as an app in its own window — from the launcher, dock, or taskbar on desktop, from a home-screen icon on mobile — much like a native app.

**Prerequisite: serve it over HTTPS.** A Service Worker only registers in a secure context, so a plain `http://` LAN address (an unencrypted domain, a bare IP) will not install; `localhost` / `127.0.0.1` is the one exception. The same applies to desktop and mobile alike.

Steps: open the deployed HTTPS URL in a browser and sign in once, then pick the entry point for your environment.

| Environment | Where to install |
|---|---|
| Desktop Chromium (Chrome, Edge, Brave, …) | The install icon at the right end of the address bar; or menu → "Install…" / "Apps" → "Install this site". |
| Desktop Safari (macOS Sonoma / Safari 17 and later) | Menu bar **File → Add to Dock**. |
| Android (Chrome, Edge, …) | Menu → "Install app" or "Add to Home screen". |
| iOS Safari (iOS 16.4 and later) | Share → "Add to Home Screen". On iOS, Chrome, Edge, and other third-party browsers route through that same share sheet. |

Firefox does not support manifest-based PWA installation, on desktop or mobile; with Firefox, just use DSH in a regular tab.

> A separate route, unrelated to this section: Chrome / Edge on desktop and Safari on desktop can install **any site** as a standalone window without reading its manifest. That is not the same as the manifest-plus-Service-Worker PWA install above — don't conflate the two when troubleshooting.

Once installed, launching from the app icon runs it in its own window. The plugin already serves the manifest, Service Worker, and icons before sign-in, with the right MIME types, worker scope, and `no-store`; the `dsh-auth` cookie is re-minted only on **authenticated** page responses and injected into that same request, so a cold launch does not stop at the login page.

**No nginx snippet is needed.** All of the above is handled by the plugin itself, so keep the reverse-proxy config above as-is; just confirm the HTTPS certificate and `session.secure`.

## Configuration

Edit the `config` of the `remote` row in `~/.dsh/profiles/web/cordis.patch.yml`:

```yaml
- id: remote
  config:
    enabled: true          # false = disable the gate (escape hatch if locked out)
    session:
      secure: false        # set true for HTTPS deployments
    adminOnly: true        # false = enable admin/user/guest roles
    bootstrap:             # optional: only while the account store is empty
      username: admin
      password: 'replace-with-a-strong-password'
```

| Option | Default | Purpose |
|---|---:|---|
| `enabled` | `true` | Enable or disable the login gate; restart `dsh web` after changing it. |
| `session.secure` | `false` | Set `true` for HTTPS so session cookies are sent only over secure connections. |
| `adminOnly` | `true` | Keep the deployment admin-only; set `false` to enable multi-account roles. |
| `bootstrap` | unset | Provision the first admin on a headless server; remove the plaintext password after the first login. |
| `bootstrapToken` | empty | Optional. Token for a first-run bootstrap through a proxy/tunnel (>=16 chars); a local first run needs no token and stays username+password. |

### Allowing plugin endpoints without a browser session

Starting with 0.3.8, admins can add a plugin endpoint prefix under **Settings → Auth & Accounts → Anonymous paths**, for example `/dsh-oh-my-claude/mcp`. That path and its descendants skip dsh-remote's session-cookie check and take effect immediately; the plugin must still validate its own API key or token. Add only endpoints that provide their own authentication. `/api`, `/auth`, and the root path are reserved.

See [docs/REFERENCE.md](docs/REFERENCE.md#13-full-configuration-reference) for sessions, MFA, rate limiting, gzip, the file panel, allowed roots, and all other options.

### Headless servers (no local browser)

Add the `bootstrap` block above to `cordis.patch.yml` and restart. The first admin is provisioned at startup, equivalent to local bootstrap. Remove the plaintext password after the first login and bind MFA.

If the headless server is reached through a **domain**, you must also configure trusted hosts, or requests to that domain get a 403 before the login page. With no browser, use the "Headless / no local browser" part of [Trusted hosts](#trusted-hosts-dsh-03-remote-domains) — the `--trusted-host` flag or the profile `connection.trustedHosts` config. A pure `dsh headless` run (no Web UI) does not need trusted hosts.

## FAQ

| Symptom | Fix |
|---|---|
| No login page after install | Restart `dsh web`; confirm `@xgone/dsh-remote` is in the bundles list. |
| 403 when creating the admin | The first-admin bootstrap only accepts a genuinely local request (loopback peer + loopback Host + no proxy headers). Behind a proxy/tunnel configure `bootstrapToken`; headless servers can use the `bootstrap` config. |
| A remote domain returns `403 forbidden` and no login page appears | DSH 0.3's Host trust check rejected the domain. Add it under [Trusted hosts](#trusted-hosts-dsh-03-remote-domains) — in Settings, or via `--trusted-host` / the profile config. |
| Locked out | Set `enabled: false` in `cordis.patch.yml` and restart; or delete `$DSH_HOME/auth/store.json` to re-enter bootstrap mode. |
| Lost MFA / phone | As admin, go to **Settings → Auth & Accounts → that account** and disable MFA. |
| File panel reports `outside-roots` | Go to **Settings → Auth & Accounts → Allowed directories** and add the directory. The change applies immediately. |
| A plugin endpoint with its own API key returns dsh-remote `unauthorized` | Upgrade dsh-remote to **0.3.8 or newer**, then as admin go to **Settings → Auth & Accounts → Anonymous paths** and add the endpoint prefix (for example `/dsh-oh-my-claude/mcp`). Only add paths whose plugin validates its own credentials. |
| After a dsh upgrade every `/api` call returns 401 despite a successful login | Upgrade this plugin (≥ 0.3.1) and **sign in once more**; see [CHANGELOG](CHANGELOG.md). |
| After a dsh upgrade clicking a file path does nothing / never opens the sidebar | Upgrade this plugin (≥ 0.3.2) and restart `dsh web`; see [CHANGELOG](CHANGELOG.md). |
| Settings pages misbehave / popups return after a dsh upgrade | Upgrade this plugin first; compatibility fixes for new DSH versions ship built-in. See [CHANGELOG](CHANGELOG.md). |
| The browser offers no install entry / the installed app opens as a browser tab | Upgrade this plugin (≥ 0.3.6) and visit it **over HTTPS** (a Service Worker only registers in a secure context, so a bare `http://` IP will not install); Firefox does not support manifest-based installs. See [Install as an app](#install-as-an-app-pwa). |
| A cold launch from the app icon still stops at the login page | Plugin ≥ 0.3.6 re-mints the `dsh-auth` cookie automatically. If it still happens, check that the proxy is not rewriting `Host`. |

## Documentation

- **Changelog**: [CHANGELOG.md](CHANGELOG.md) — version changes and upgrade compatibility fixes.
- **Technical reference**: [docs/REFERENCE.md](docs/REFERENCE.md) — architecture, implementation details, full configuration, and endpoint reference.
- **Cloudflare Tunnel deployment**: [docs/CLOUDFLARE-TUNNEL.en.md](docs/CLOUDFLARE-TUNNEL.en.md) — tunnel access without a public IP or open inbound ports.
- **npm package**: [@xgone/dsh-remote](https://www.npmjs.com/package/@xgone/dsh-remote).

## Development and tests

```sh
pnpm install
pnpm check
pnpm test
```

`pnpm test` runs Node syntax checks and the complete test suite. GitHub Actions runs the same tests on Node.js 20, 22, and 24.

## Uninstall

```sh
dsh plugin --profile web remove @xgone/dsh-remote
```

Restart `dsh web` to remove the gate. Account data remains in `$DSH_HOME/auth/store.json`; delete that file separately for a complete reset.

## Known limitations

- Configuration changes require restarting `dsh web`; HMR is disabled on the web surface.
- All accounts share the same workspaces and session data. DSH core is single-tenant, so the plugin cannot isolate data; run one profile instance per person when isolation matters, for example `dsh --profile alice --port 3081`.

## License

[MIT](LICENSE)
