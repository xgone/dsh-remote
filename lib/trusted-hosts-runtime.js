/*
 * DSH 0.2.2 / 0.3.0-alpha.1 / 0.3.0-rc.1 Connection keeps its validated
 * trustedHosts array on the live service and checks it for every HTTP and
 * upgrade admission. There is no public runtime setter in these versions.
 * Restrict access to that internal field to this guarded bridge, and fail
 * closed if the service changes shape. The static/CLI hosts stay untouched.
 */

function isRemoteAuthority(host) {
	const hostname = new URL(`http://${host}`).hostname;
	if (hostname === "localhost" || hostname === "[::1]") return false;
	const parts = hostname.split(".");
	return !(parts.length === 4 && parts[0] === "127" && parts.every(
		(part) => /^\d{1,3}$/.test(part) && Number(part) <= 255
	));
}

export class TrustedHostsRuntime {
	constructor() {
		this.connection = null;
		this.liveHosts = null;
		this.configHosts = [];
	}

	get supported() {
		return this.connection !== null && this.connection.trustedHosts === this.liveHosts
			&& Object.isExtensible(this.liveHosts);
	}

	/** Attach only the known Connection implementation with a mutable host list. */
	attach(connection, managedHosts) {
		const hosts = connection?.trustedHosts;
		const flag = connection && Object.getOwnPropertyDescriptor(connection, "allowsRemoteAuthorities");
		if (!Array.isArray(hosts) || !Object.isExtensible(hosts)
			|| !flag?.writable || typeof connection.admit !== "function"
			|| typeof connection.allowsRemoteAuthorities !== "boolean") {
			this.detach();
			return false;
		}
		if (this.connection === connection) return this.set(managedHosts);
		if (this.connection) this.detach();
		this.connection = connection;
		this.liveHosts = hosts;
		// Exclude any previously managed host that a reload left in the live
		// array, so the reattached instance keeps a clean CLI/config baseline.
		const managed = new Set(managedHosts);
		this.configHosts = hosts.filter((host) => !managed.has(host));
		return this.set(managedHosts);
	}

	/** Replace only the hosts owned by this plugin, retaining the launch config. */
	set(managedHosts) {
		if (!this.supported || this.connection.trustedHosts !== this.liveHosts || Object.isFrozen(this.liveHosts)) {
			return false;
		}
		const all = [...new Set([...this.configHosts, ...managedHosts])];
		const remote = all.some(isRemoteAuthority);
		this.liveHosts.splice(0, this.liveHosts.length, ...all);
		this.connection.allowsRemoteAuthorities = remote;
		return true;
	}

	listConfig() {
		return [...this.configHosts];
	}

	listEffective() {
		return this.supported ? [...this.liveHosts] : [];
	}

	/** A reload may dispose Connection before dsh-remote; restore its own state. */
	detach() {
		if (this.supported && this.connection.trustedHosts === this.liveHosts && !Object.isFrozen(this.liveHosts)) {
			this.liveHosts.splice(0, this.liveHosts.length, ...this.configHosts);
			this.connection.allowsRemoteAuthorities = this.configHosts.some(isRemoteAuthority);
		}
		this.connection = null;
		this.liveHosts = null;
		this.configHosts = [];
	}
}
