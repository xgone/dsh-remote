/**
 * Administrator-managed authorities added to DSH Connection's trustedHosts.
 * The persisted list supplements, rather than replaces, Connection's configured
 * hosts. Entries use the same canonical bare host[:port] syntax as DSH's
 * assertTrustedAuthority; an entry without a port trusts that host on any port.
 */
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";

export const MAX_TRUSTED_HOSTS = 32;
const MAX_AUTHORITY_LENGTH = 512;

/**
 * Store location: scoped to the running profile when DSH provides its profile
 * directory, so two profiles sharing one DSH_HOME never share host trust.
 * Falls back to $DSH_HOME/auth for runtimes without a profile context.
 */
export function trustedHostsPath(profileDir) {
	return typeof profileDir === "string" && profileDir !== ""
		? join(profileDir, ".dsh-remote", "trusted-hosts.json")
		: join(dshHomePath(), "auth", "trusted-hosts.json");
}

/**
 * Mirror DSH Connection's assertTrustedAuthority: compare the unmodified input
 * with WHATWG's canonical hostname and explicit port. Parsing under the other
 * scheme recovers :80 and :443 when the first parse strips a default port.
 * Lowercase is the only permitted normalization; whitespace, paths, userinfo,
 * encoded hosts, dangling colons and padded ports must be rejected.
 */
export function normalizeTrustedHost(value) {
	if (typeof value !== "string" || value.length === 0) {
		return { ok: false, error: "host is required" };
	}
	if (value.length > MAX_AUTHORITY_LENGTH) {
		return { ok: false, error: `host must be ${MAX_AUTHORITY_LENGTH} characters or fewer` };
	}
	// A wildcard-looking hostname is not a wildcard in Connection; rejecting it
	// prevents the UI from implying that *.example.com would trust subdomains.
	if (value.includes("*")) return { ok: false, error: "wildcard hosts are not supported" };
	try {
		const url = new URL(`http://${value}`);
		const port = url.port !== "" ? url.port : new URL(`https://${value}`).port;
		const authority = port === "" ? url.hostname : `${url.hostname}:${port}`;
		if (port === "0") return { ok: false, error: "host port must be between 1 and 65535" };
		if (authority === value.toLowerCase()) return { ok: true, host: authority };
	} catch {
		// Invalid authority: fail closed below.
	}
	return { ok: false, error: "host must be a canonical bare host[:port] authority" };
}

/** A small, synchronous, atomically persisted list; invalid files load empty. */
export class TrustedHostsStore {
	constructor(path = trustedHostsPath()) {
		this.path = path;
		this.hosts = [];
	}

	load() {
		this.hosts = [];
		let raw;
		try {
			raw = readFileSync(this.path, "utf8");
		} catch {
			return;
		}
		try {
			const data = JSON.parse(raw);
			if (data?.version !== 1 || !Array.isArray(data.hosts) || data.hosts.length > MAX_TRUSTED_HOSTS) return;
			const hosts = [];
			for (const value of data.hosts) {
				const normalized = normalizeTrustedHost(value);
				if (!normalized.ok) return;
				if (!hosts.includes(normalized.host)) hosts.push(normalized.host);
			}
			this.hosts = hosts;
		} catch {
			// Truncated or otherwise invalid JSON grants no hosts.
		}
	}

	save() {
		mkdirSync(dirname(this.path), { recursive: true });
		const tmp = `${this.path}.${process.pid}.tmp`;
		writeFileSync(tmp, `${JSON.stringify({ version: 1, hosts: this.hosts }, null, 2)}\n`, { mode: 0o600 });
		renameSync(tmp, this.path);
		chmodSync(this.path, 0o600);
	}

	list() {
		return [...this.hosts];
	}

	add(value) {
		const normalized = normalizeTrustedHost(value);
		if (!normalized.ok) return normalized;
		if (this.hosts.includes(normalized.host)) return { ok: true, changed: false, host: normalized.host };
		if (this.hosts.length >= MAX_TRUSTED_HOSTS) {
			return { ok: false, error: `at most ${MAX_TRUSTED_HOSTS} hosts can be trusted` };
		}
		this.hosts.push(normalized.host);
		return { ok: true, changed: true, host: normalized.host };
	}

	remove(value) {
		const normalized = normalizeTrustedHost(value);
		if (!normalized.ok) return false;
		const index = this.hosts.indexOf(normalized.host);
		if (index === -1) return false;
		this.hosts.splice(index, 1);
		return true;
	}

	/** Replace the in-memory list; malformed entries are never admitted. */
	set(hosts) {
		const result = [];
		if (Array.isArray(hosts)) {
			for (const value of hosts) {
				const normalized = normalizeTrustedHost(value);
				if (!normalized.ok || result.includes(normalized.host)) continue;
				result.push(normalized.host);
				if (result.length >= MAX_TRUSTED_HOSTS) break;
			}
		}
		this.hosts = result;
	}
}
