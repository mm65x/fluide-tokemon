import { createTokemonCollector } from "../../lib/tokemon-data.mjs";

export default function (host) {
	const collector = createTokemonCollector();

	host.bridge.handle("snapshot", async (_event, args) => {
		const req = args && typeof args === "object" ? args : {};
		const settings = host.settings?.() ?? {};
		return collector.snapshot({
			scope: req.scope,
			providers: Array.isArray(req.providers) ? req.providers : [],
			force: Boolean(req.force),
			settings,
		});
	});

	host.bridge.handle("health", async () => {
		const settings = host.settings?.() ?? {};
		return collector.health(settings);
	});
}

export function disabled() {}
