import test from "node:test";
import assert from "node:assert/strict";
import { TrustedHostsRuntime } from "../lib/trusted-hosts-runtime.js";

const connection = (hosts = []) => ({
	trustedHosts: hosts,
	allowsRemoteAuthorities: hosts.some((host) => !host.startsWith("127.")),
	admit(request) {
		const host = request.headers.host;
		const allowed = this.trustedHosts.some((entry) => entry === host || entry === host.split(":")[0]);
		return allowed ? { peer: {} } : { rejection: 403 };
	}
});

test("trusted hosts take effect on the next admission; baseline survives removal and unload", () => {
	const base = connection(["already.example", "127.0.0.1:3080"]);
	const array = base.trustedHosts;
	const bridge = new TrustedHostsRuntime();
	assert.equal(bridge.attach(base, []), true);
	assert.equal(base.admit({ headers: { host: "new.example" } }).rejection, 403);
	assert.equal(bridge.set(["new.example"]), true);
	assert.strictEqual(base.trustedHosts, array, "Connection retains the same array reference");
	assert.deepEqual(bridge.listEffective(), ["already.example", "127.0.0.1:3080", "new.example"]);
	assert.ok(base.admit({ headers: { host: "new.example" } }).peer);
	assert.equal(bridge.attach(base, ["new.example"]), true, "repeat injection does not make managed hosts baseline");
	assert.equal(bridge.set([]), true);
	assert.equal(base.admit({ headers: { host: "new.example" } }).rejection, 403);
	assert.ok(base.admit({ headers: { host: "already.example" } }).peer);
	bridge.detach();
	assert.deepEqual(array, ["already.example", "127.0.0.1:3080"]);
});

test("reattach after a reload excludes leftovers from the config baseline", () => {
	// Simulates dsh-remote reloading while Connection keeps its live array, which
	// still carries the previously managed host.
	const base = connection(["cli.example", "managed.example"]);
	const bridge = new TrustedHostsRuntime();
	assert.equal(bridge.attach(base, ["managed.example"]), true);
	assert.deepEqual(bridge.listConfig(), ["cli.example"], "managed host is not mistaken for config");
	bridge.set([]);
	assert.deepEqual(base.trustedHosts, ["cli.example"]);
});

test("a remote host updates Connection's cached remote-authority flag", () => {
	const local = connection(["127.0.0.1:3080"]);
	const bridge = new TrustedHostsRuntime();
	assert.equal(bridge.attach(local, ["remote.example"]), true);
	assert.equal(local.allowsRemoteAuthorities, true);
	bridge.set([]);
	assert.equal(local.allowsRemoteAuthorities, false);
});

test("unknown or immutable Connection layouts refuse host updates", () => {
	const bridge = new TrustedHostsRuntime();
	for (const candidate of [null, {}, { trustedHosts: [], allowsRemoteAuthorities: false }]) {
		assert.equal(bridge.attach(candidate, ["new.example"]), false);
	}
	const hosts = Object.freeze([]);
	assert.equal(bridge.attach(connection(hosts), ["new.example"]), false);
	assert.equal(bridge.supported, false);
});
