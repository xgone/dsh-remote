import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { MAX_TRUSTED_HOSTS, TrustedHostsStore, normalizeTrustedHost, trustedHostsPath } from "../lib/trusted-hosts-store.js";

const withStore = (run) => {
	const dir = mkdtempSync(join(tmpdir(), "dsh-remote-trusted-hosts-"));
	const path = join(dir, "trusted-hosts.json");
	try {
		return run(new TrustedHostsStore(path), path);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

test("canonical bare host[:port] syntax follows DSH's validator and rejects misleading hosts", () => {
	const accepted = new Map([
		["harness.internal", "harness.internal"],
		["harness.internal:3080", "harness.internal:3080"],
		["HARNESS.internal:80", "harness.internal:80"],
		["harness.internal:443", "harness.internal:443"],
		["10.0.0.9", "10.0.0.9"],
		["[::1]:3080", "[::1]:3080"],
		["xn--bcher-kva.example", "xn--bcher-kva.example"]
	]);
	for (const [input, host] of accepted) {
		assert.deepEqual(normalizeTrustedHost(input), { ok: true, host }, input);
	}
	const rejected = [
		"", null, 42, "harness.internal/path", "harness.internal/", "http://harness.internal",
		"user@harness.internal", "harness.internal?x", "harness.internal#f", "harness.internal\\path",
		"bad entry", "harness.internal:3080 ", " harness.internal", "harness.internal:30\t80",
		"harness.internal:", "[::1]:", "harness.internal:0080",
		"0x7f.0.0.1", "[0:0:0:0:0:0:0:1]", "::1", "bücher.example",
		"harness.internal:0", "*.example", "harness.internal:65536", "harness.internal\r\nX-Evil: x", "a".repeat(513)
	];
	for (const input of rejected) {
		assert.equal(normalizeTrustedHost(input).ok, false, JSON.stringify(input));
	}
});

test("the default store is scoped to the running profile directory", () => {
	const web = trustedHostsPath("/home/u/.dsh/profiles/web");
	assert.ok(web.includes(join("profiles", "web") + sep));
	assert.match(web, /trusted-hosts\.json$/);
	assert.notEqual(web, trustedHostsPath("/home/u/.dsh/profiles/desktop"));
});

test("store adds and removes canonical hosts, deduplicates case and preserves a snapshot", () => {
	withStore((store) => {
		assert.deepEqual(store.add("Example.COM:80"), { ok: true, changed: true, host: "example.com:80" });
		assert.deepEqual(store.add("example.com:80"), { ok: true, changed: false, host: "example.com:80" });
		assert.equal(store.add("example.com/path").ok, false);
		const snapshot = store.list();
		snapshot.push("injected.example");
		assert.deepEqual(store.list(), ["example.com:80"]);
		assert.equal(store.remove("EXAMPLE.com:80"), true);
		assert.equal(store.remove("example.com:80"), false);
		assert.deepEqual(store.list(), []);
	});
});

test("store enforces the 32-host limit while allowing idempotent adds", () => {
	withStore((store) => {
		for (let index = 0; index < MAX_TRUSTED_HOSTS; index++) {
			assert.equal(store.add(`host-${index}.example`).ok, true);
		}
		assert.deepEqual(store.add("HOST-0.EXAMPLE"), { ok: true, changed: false, host: "host-0.example" });
		assert.equal(store.add("overflow.example").ok, false);
		assert.equal(store.list().length, MAX_TRUSTED_HOSTS);
		store.set(["A.EXAMPLE", "a.example", "bad/path", "b.example"]);
		assert.deepEqual(store.list(), ["a.example", "b.example"]);
	});
});

test("store persists atomic JSON with owner-only permissions and reloads canonical entries", () => {
	withStore((store, path) => {
		store.load();
		assert.deepEqual(store.list(), []);
		store.add("EXAMPLE.com:443");
		store.save();
		assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { version: 1, hosts: ["example.com:443"] });
		if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o600);
		const reloaded = new TrustedHostsStore(path);
		reloaded.load();
		assert.deepEqual(reloaded.list(), ["example.com:443"]);
		assert.equal(reloaded.remove("example.com:443"), true);
		reloaded.save();
		const empty = new TrustedHostsStore(path);
		empty.load();
		assert.deepEqual(empty.list(), []);
	});
});

test("malformed, unknown-version, or over-limit persisted data fails closed", () => {
	withStore((store, path) => {
		for (const raw of [
			"{",
			JSON.stringify({ version: 2, hosts: ["valid.example"] }),
			JSON.stringify({ version: 1, hosts: "valid.example" }),
			JSON.stringify({ version: 1, hosts: ["valid.example", "invalid.example/path"] }),
			JSON.stringify({ version: 1, hosts: Array.from({ length: MAX_TRUSTED_HOSTS + 1 }, (_, i) => `host-${i}.example`) })
		]) {
			store.add("previous.example");
			writeFileSync(path, raw);
			store.load();
			assert.deepEqual(store.list(), [], raw.slice(0, 60));
		}
	});
});
