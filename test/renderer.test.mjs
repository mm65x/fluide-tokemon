import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RENDERER_JS = fs.readFileSync(path.join(ROOT, "renderer/tokemon.js"), "utf8");

function makeSnap(overrides = {}) {
	return {
		ok: true,
		generatedAt: "2026-12-20T14:30:00Z",
		version: "0.11.0",
		timezone: "utc",
		scope: "today",
		stale: false,
		cards: [
			{ id: "today", label: "Today", cost: 15.0, tokens: 2_285_000, requests: 30, sparkline: [1, 3, 5], trend: 1, comparison: { prevCost: 5, prevTokens: 500_000, costDeltaUsd: 10, costDeltaPct: 200, tokensDeltaPct: 357 } },
			{ id: "week", label: "This Week", cost: 40.0, tokens: 6_000_000, requests: 90, sparkline: [2, 4, 6], trend: -1, comparison: { prevCost: 50, prevTokens: 7_000_000, costDeltaUsd: -10, costDeltaPct: -20, tokensDeltaPct: -14 } },
			{ id: "month", label: "This Month", cost: 120.0, tokens: 20_000_000, requests: 300, sparkline: [5, 7, 9], trend: 0, comparison: null },
			{ id: "all", label: "All Time", cost: 500.0, tokens: 90_000_000, requests: 1200, sparkline: [8, 9, 10], trend: 0, comparison: null },
		],
		activeScope: { id: "today", label: "Today", totalCost: 15.0, totalTokens: 2_285_000, totalRequests: 30 },
		tokenMix: {
			input: 250_000,
			cacheRead: 2_000_000,
			cacheWrite: 0,
			output: 25_000,
			thinking: 10_000,
			totalTokens: 2_285_000,
			totalCost: 15.0,
			totalRequests: 30,
			unpricedRequests: 0,
			cacheHitPct: 88.9,
			cacheSavingsUsd: 5.22,
			avgTokensPerReq: 76167,
			avgCostPerReq: 0.5,
		},
		clients: [
			{ id: "antigravity", label: "Antigravity", cost: 12.0, tokens: 2_030_000, requests: 25, sharePct: 80, cacheHitPct: 90 },
			{ id: "codex", label: "Codex CLI", cost: 3.0, tokens: 255_000, requests: 5, sharePct: 20, cacheHitPct: 80 },
		],
		apiProviders: [
			{ id: "google", label: "Google", cost: 12.0, tokens: 2_030_000, requests: 25, sharePct: 80, cacheHitPct: 90 },
			{ id: "openai", label: "OpenAI", cost: 3.0, tokens: 255_000, requests: 5, sharePct: 20, cacheHitPct: 80 },
		],
		discoveredProviders: [
			{ name: "codex", displayName: "Codex CLI", available: true, fileCount: 5, dataDir: "/tmp/codex" },
			{ name: "claude-code", displayName: "Claude Code", available: false, fileCount: 0, dataDir: "/tmp/claude" },
		],
		burnRate: { active: true, windowMinutes: 60, windowCost: 5, windowTokens: 1_000_000, formatted: "$10.00/hr · 33K/m", todayActivePace: { formatted: "$8.00/hr · 25K/m" } },
		cacheWarmth: { provider: "antigravity", model: "gemini-2.5-pro-high", ttl_tier: "5m", remaining_secs: 180, warm_tokens: 120_000, rebuild_cost_usd: 0.42, warm_session_count: 2 },
		coverage: { pricedCoveragePct: 100, unpricedRequests: 0, totalRequests: 30, unpricedModels: [] },
		budgets: [{ period: "daily", label: "Daily", limit: 20, spent: 15, remaining: 5, pctUsed: 75, elapsedPct: 60, status: "ok", source: "settings" }],
		velocity: {
			hourlyAvailable: true,
			todayHourly: Array.from({ length: 24 }, (_, hour) => ({ hour, tokens: hour === 9 ? 1_000_000 : 0, cost: hour === 9 ? 8 : 0, requests: hour === 9 ? 12 : 0, dominantProvider: hour === 9 ? "antigravity" : null })),
			daily14d: Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 7).padStart(2, "0")}`, cost: i + 1, tokens: (i + 1) * 100_000, requests: i + 1, dominantProvider: "codex" })),
		},
		topSessions: [
			{ sessionId: "sess-1", date: "2026-12-20", client: "antigravity", clientLabel: "Antigravity", model: "gemini-2.5-pro-high", apiProvider: "Google", input: 200_000, output: 20_000, cacheRead: 1_800_000, cacheWrite: 0, thinking: 10_000, totalTokens: 2_030_000, cost: 12.0, requests: 25, cacheHitPct: 90 },
		],
		heatmap: Array.from({ length: 112 }, (_, i) => ({ date: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, weekday: i % 7, cost: i % 5, tokens: (i % 5) * 100_000, requests: i % 5, dominantProvider: "codex" })),
		rhythm: { available: true, matrix: Array.from({ length: 7 }, () => Array(24).fill(100)), peakHour: 9, weekdaySharePct: 72, weekendSharePct: 28, topHours: [{ hour: 9, tokens: 500_000 }] },
		sessionShape: { available: true, sessionCount: 12, medianCost: 2.5, p90Cost: 11.2, medianRequests: 14, p90Requests: 48, avgTokens: 450_000, top3SharePct: 62.5 },
		streak: { activeDays: 7, bestDayDate: "2026-12-18", bestDayCost: 42, bestDayTokens: 5_000_000 },
		dailyRows: [
			{ date: "2026-12-20", cost: 15, tokens: 2_285_000, requests: 30, cacheHitPct: 88.9, dominantProvider: "antigravity", input: 250_000, cacheRead: 2_000_000, cacheWrite: 0, output: 25_000, thinking: 10_000 },
		],
		modelRows: [
			{ key: "antigravity::gemini-2.5-pro-high", model: "gemini-2.5-pro-high", client: "antigravity", clientLabel: "Antigravity", apiProvider: "Google", input: 200_000, output: 20_000, cacheRead: 1_800_000, cacheWrite: 0, thinking: 10_000, totalTokens: 2_030_000, cost: 12.0, requests: 25, cacheHitPct: 90 },
			{ key: "codex::gpt-5", model: "gpt-5", client: "codex", clientLabel: "Codex CLI", apiProvider: "OpenAI", input: 50_000, output: 5_000, cacheRead: 200_000, cacheWrite: 0, thinking: 0, totalTokens: 255_000, cost: 3.0, requests: 5, cacheHitPct: 80 },
		],
		sessionRows: [
			{ sessionId: "sess-1", date: "2026-12-20", client: "antigravity", clientLabel: "Antigravity", model: "gemini-2.5-pro-high", apiProvider: "Google", input: 200_000, output: 20_000, cacheRead: 1_800_000, cacheWrite: 0, thinking: 10_000, totalTokens: 2_030_000, cost: 12.0, requests: 25, cacheHitPct: 90 },
		],
		insightHint: "Cache saved ~$5.22 (89% hit)",
		projectedScopeCost: 24.8,
		warnings: [],
		...overrides,
	};
}

function makeStoredBag(backing = new Map()) {
	const listeners = new Map();
	const stored = (key) => ({
		get: () => backing.get(key),
		update: (fn) => {
			const next = fn(backing.get(key));
			if (next === undefined) backing.delete(key);
			else backing.set(key, next);
			for (const cb of listeners.get(key) || []) cb(next);
			return next;
		},
		on: (cb) => {
			const set = listeners.get(key) || new Set();
			set.add(cb);
			listeners.set(key, set);
			return () => set.delete(cb);
		},
	});
	return { backing, stored };
}

/** Mimics fluide's real arrange plugin (including 6px drag threshold where stop() skips end() when !on). */
function makeArrangeMock(win) {
	const stats = { blocksCreated: 0, blocksRemoved: 0, liveBlocks: 0, dragsStarted: 0, dividersStarted: 0 };
	const arrange = {
		nearest(r, x, y, within = 0.26, edges = ["left", "right", "top", "bottom"]) {
			const w = r.right - r.left;
			const h = r.bottom - r.top;
			if (!(w > 0) || !(h > 0) || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
			const d = { left: (x - r.left) / w, right: (r.right - x) / w, top: (y - r.top) / h, bottom: (r.bottom - y) / h };
			const e = edges.reduce((a, b) => (a == null || d[b] < d[a] ? b : a), null);
			return e != null && d[e] <= within ? e : null;
		},
		block() {
			stats.blocksCreated++;
			stats.liveBlocks++;
			let removed = false;
			return {
				el: { hidden: true },
				show() { this.el.hidden = false; },
				hide() { this.el.hidden = true; },
				remove() {
					if (!removed) {
						removed = true;
						stats.blocksRemoved++;
						stats.liveBlocks--;
					}
				},
			};
		},
		drag(e, { begin, move, end }) {
			if (e.button !== 0) return;
			const x0 = e.clientX;
			const y0 = e.clientY;
			let on = false;
			const step = (ev) => {
				if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
				if (!on) {
					on = true;
					stats.dragsStarted++;
					begin?.();
				}
				move?.(ev);
			};
			const stop = (ev) => {
				win.removeEventListener("pointermove", step);
				win.removeEventListener("pointerup", stop);
				win.removeEventListener("pointercancel", stop);
				if (!on) return; // exact arrange.js behavior
				end(ev, ev?.type === "pointercancel");
			};
			win.addEventListener("pointermove", step);
			win.addEventListener("pointerup", stop);
			win.addEventListener("pointercancel", stop);
		},
		divider(e, { move, end }) {
			if (e.button !== 0) return false;
			e.preventDefault();
			stats.dividersStarted++;
			let last = null;
			const step = (ev) => {
				last = ev;
				move(last);
			};
			const stop = () => {
				win.removeEventListener("pointermove", step);
				win.removeEventListener("pointerup", stop);
				win.removeEventListener("pointercancel", stop);
				if (last) move(last);
				end?.();
			};
			win.addEventListener("pointermove", step);
			win.addEventListener("pointerup", stop);
			win.addEventListener("pointercancel", stop);
			return true;
		},
	};
	return { arrange, stats };
}

function mount(invokeImpl, { panelEnabled = true, storeBag = makeStoredBag(), usageLeft = null, sessions = [], withArrange = false } = {}) {
	const dom = new JSDOM("<!doctype html><html><body></body></html>", { runScripts: "outside-only", url: "https://fluide.local/" });
	const { window } = dom;
	const registered = { tab: null, page: null, key: null, cleanups: [], invokes: [], toasts: [], openedSessions: [], usageRefreshes: 0 };
	const ulSubs = new Set();
	const arrangeMock = withArrange ? makeArrangeMock(window) : null;
	window.fluide = {
		version: "0.6.0",
		arrange: arrangeMock?.arrange,
		lib: {
			escapeHTML: (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
			stored: storeBag.stored,
		},
		ui: {
			icon: (name) => `<svg class="lu" data-icon="${name}"></svg>`,
			toast: (o) => registered.toasts.push(o),
		},
		session: {
			list: () => sessions,
			open: (id) => registered.openedSessions.push(id),
		},
		usageLeft: usageLeft
			? {
					reading: {
						get: () => JSON.stringify(usageLeft),
						subscribe: (fn) => (ulSubs.add(fn), () => ulSubs.delete(fn)),
						refresh: () => registered.usageRefreshes++,
					},
				}
			: undefined,
		keys: {
			define: (def) => {
				registered.key = def;
				return () => { registered.key = null; };
			},
		},
		window: {
			pages: { toggle: () => registered.page.open() },
			panel: {
				tab: (def) => {
					registered.tab = def;
					if (def.el && !def.el.isConnected) window.document.body.appendChild(def.el);
					return { registered: panelEnabled, show: () => def.onShow?.(), hide: () => def.onHide?.(), toggle: () => def.onShow?.() };
				},
			},
		},
		plugin: (id) => {
			assert.equal(id, "tokemon");
			return {
				settings: { get: () => undefined },
				bridge: {
					snapshot: async (args) => {
						const method = "snapshot";
						registered.invokes.push({ method, args });
						return invokeImpl(method, args);
					},
				},
				slot: (name) => ({
					add: (entry) => {
						if (name === "pages") {
							registered.page = entry;
							if (entry.view && !entry.view.isConnected) window.document.body.appendChild(entry.view);
						}
						if (name === "side-panel.tabs") registered.tab = entry;
						return entry;
					},
				}),
				keep: (fn) => registered.cleanups.push(fn),
			};
		},
	};
	window.eval(RENDERER_JS);
	return { dom, window, registered, storeBag, arrangeStats: arrangeMock?.stats };
}

const flush = () => new Promise((r) => setTimeout(r, 15));
const leavesOf = (n) => (n && typeof n === "object" && Array.isArray(n.k) ? n.k.flatMap(leavesOf) : [n]);
const findBandIdx = (layout, id) => layout.bands.findIndex((b) => leavesOf(b.node).includes(id));

function findNodeFor(node, pred) {
	if (pred(node)) return node;
	if (node && typeof node === "object" && Array.isArray(node.k)) {
		for (const c of node.k) {
			const hit = findNodeFor(c, pred);
			if (hit) return hit;
		}
	}
	return null;
}

test("uses generic Token usage name, unified pane headers, and renders all tiles", async () => {
	const { window, registered } = mount(async () => makeSnap());
	assert.equal(registered.tab.label, "Token usage");
	assert.equal(registered.page.label, "Token usage");
	assert.equal(registered.key.id, "tokemon.open");
	assert.equal(registered.key.title, "Token usage (side panel)");
	assert.equal(registered.page.view.hidden, true);

	registered.tab.onShow();
	await flush();
	const el = registered.tab.el;
	assert.equal(el.hidden, false);
	assert.equal(el.querySelector(".tk-title").textContent, "Token usage");
	assert.equal(el.querySelectorAll(".tk-tile-head").length, 0, "no duplicate inner tile headers");
	assert.equal(el.querySelectorAll("[data-pane-menu]").length, 9, "every pane has arrange/resize menu button");
	assert.match(el.textContent, /\$15\.00/);
	assert.match(el.textContent, /88\.9% hit/);
	assert.match(el.textContent, /\$10\.00\/hr/);
	assert.match(el.textContent, /24×7 activity/);

	// Toggle to tokens mode
	el.querySelector('[data-metric="tokens"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.match(el.querySelector(".tk-card.active .tk-card-val").textContent, /2\.3M/);

	// Switch breakdown to Sources
	el.querySelector('[data-btab="sources"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.match(el.textContent, /Claude Code/);
	assert.match(el.textContent, /not found/);

	// Switch explorer to Shape and verify concentration %
	el.querySelector('[data-etab="shape"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.match(el.textContent, /62\.5%/);

	for (const fn of registered.cleanups) fn();
	assert.equal(registered.key, null);
});

test("table selection stays attached to the same model after re-sorting", async () => {
	const { window, registered } = mount(async () => makeSnap());
	registered.page.open();
	await flush();
	const el = registered.page.view;

	el.querySelector('[data-inspect-row="models:antigravity::gemini-2.5-pro-high"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.match(el.textContent, /Inspect · Model/);
	assert.equal(el.querySelector(".tk-table tbody tr.active strong").textContent, "gemini-2.5-pro-high");

	// Reverse sort order on cost (asc puts gpt-5 first)
	el.querySelector('[data-sort="cost"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	const rows = [...el.querySelectorAll(".tk-table tbody tr")];
	assert.equal(rows[0].querySelector("strong").textContent, "gpt-5");
	assert.equal(rows[0].classList.contains("active"), false);
	assert.equal(rows[1].querySelector("strong").textContent, "gemini-2.5-pro-high");
	assert.equal(rows[1].classList.contains("active"), true);

	for (const fn of registered.cleanups) fn();
});

test("migrates v1 row layouts to v2 split-tree bands without losing hidden cards or tiles", async () => {
	const storeBag = makeStoredBag();
	storeBag.backing.set("tokemon.layout.v1.page", {
		v: 1,
		cards: { today: true, week: false, month: true, all: true },
		rows: [
			{ tiles: [{ id: "ribbon", grow: 1, widthPct: 80, height: 140 }] },
			{ tiles: [{ id: "table", grow: 2, height: 380 }, { id: "mix", grow: 1, height: 240 }] },
		],
		hidden: ["rhythm"],
	});

	const { registered } = mount(async () => makeSnap(), { storeBag });
	registered.page.open();
	await flush();
	const el = registered.page.view;

	assert.equal(el.querySelector('[data-scope="week"]'), null, "hidden card kept hidden");
	assert.equal(el.querySelector('[data-tile="rhythm"]'), null, "hidden tile kept hidden");
	assert.ok(el.querySelector('[data-tile="table"]'));
	assert.ok(el.querySelector('[data-tile="mix"]'));
	assert.ok(el.querySelector('[data-tile="quotas"]'), "missing tiles appended safely");

	// Trigger a save so migrated v2 schema is written back
	el.querySelector('[data-hide-card="month"]').click();
	const saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.v, 2);
	assert.equal(saved.bands[0].node, "ribbon");
	assert.equal(saved.bands[0].widthPct, 80);
	assert.equal(saved.bands[0].height, 140);
	assert.equal(saved.bands[1].node.d, "row");
	assert.deepEqual([...saved.bands[1].node.k], ["table", "mix"]);
	assert.equal(saved.bands[1].height, 380);
	assert.ok(Math.abs(saved.bands[1].node.s[0] - 2 / 3) < 0.01);
	for (const fn of registered.cleanups) fn();
});

test("hides/restores tiles and pinned summary cards and persists separately per surface", async () => {
	const storeBag = makeStoredBag();
	const first = mount(async () => makeSnap(), { storeBag });
	first.registered.page.open();
	first.registered.tab.onShow();
	await flush();

	const pageEl = first.registered.page.view;
	const panelEl = first.registered.tab.el;

	// Summary cards sit strictly above .tk-grid
	assert.ok(pageEl.querySelector(".tk-cards").compareDocumentPosition(pageEl.querySelector(".tk-grid")) & first.window.Node.DOCUMENT_POSITION_FOLLOWING);

	// Remove 24x7 activity on full page and hide This Week card
	pageEl.querySelector('[data-hide-tile="rhythm"]').dispatchEvent(new first.window.MouseEvent("click", { bubbles: true }));
	pageEl.querySelector('[data-hide-card="week"]').dispatchEvent(new first.window.MouseEvent("click", { bubbles: true }));
	assert.equal(pageEl.querySelector('[data-tile="rhythm"]'), null);
	assert.equal(pageEl.querySelector('[data-scope="week"]'), null);
	assert.ok(first.registered.toasts.length >= 2);
	// Side panel layout stays independent!
	assert.ok(panelEl.querySelector('[data-tile="rhythm"]'));
	assert.ok(panelEl.querySelector('[data-scope="week"]'));

	for (const fn of first.registered.cleanups) fn();

	// Re-mount with same storeBag (simulating quitting and reopening fluide)
	const second = mount(async () => makeSnap(), { storeBag });
	second.registered.page.open();
	await flush();
	const pageEl2 = second.registered.page.view;
	assert.equal(pageEl2.querySelector('[data-tile="rhythm"]'), null);
	assert.equal(pageEl2.querySelector('[data-scope="week"]'), null);

	// Restore via Tiles popover
	pageEl2.querySelector('[data-toggle-pop="1"]').dispatchEvent(new second.window.MouseEvent("click", { bubbles: true }));
	const tileBox = pageEl2.querySelector('[data-toggle-tile="rhythm"]');
	tileBox.checked = true;
	tileBox.dispatchEvent(new second.window.Event("change", { bubbles: true }));
	assert.ok(pageEl2.querySelector('[data-tile="rhythm"]'));

	// Reset restores cards too and keeps default nested split (table beside stacked mix+pace)
	pageEl2.querySelector('[data-reset-layout="1"]').dispatchEvent(new second.window.MouseEvent("click", { bubbles: true }));
	assert.ok(pageEl2.querySelector('[data-scope="week"]'));
	const resetSaved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(resetSaved.bands[1].node.d, "row");
	assert.equal(resetSaved.bands[1].node.k[0], "table");
	assert.equal(resetSaved.bands[1].node.k[1].d, "col");
	assert.deepEqual([...resetSaved.bands[1].node.k[1].k], ["mix", "pace"]);
	for (const fn of second.registered.cleanups) fn();
});

test("reuses fluide.usageLeft quotas and fluide.session open link", async () => {
	const usageLeft = {
		logins: [
			{
				id: "claude-code",
				name: "Claude Code",
				readAt: Date.now() - 30_000,
				windows: [{ id: "5h", label: "5-hour", percentUsed: 38, percentLeft: 62, resets: "18:40", state: "live" }],
			},
		],
	};
	const { window, registered } = mount(async () => makeSnap(), {
		usageLeft,
		sessions: [{ id: "sess-1", name: "Demo session" }],
	});
	registered.page.open();
	await flush();
	const el = registered.page.view;
	assert.match(el.textContent, /Claude Code/);
	assert.match(el.textContent, /62% left/);
	assert.ok(registered.usageRefreshes >= 1);

	// Breakdown -> Quotas also renders the same shared readings
	el.querySelector('[data-btab="quotas"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.match(el.querySelector('[data-tile="breakdown"]').textContent, /62% left/);

	// Matching session offers Open conversation calling fluide.session.open
	assert.match(el.textContent, /in fluide/);
	el.querySelector('[data-inspect-session="sess-1"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	const openBtn = el.querySelector('[data-open-session="sess-1"]');
	assert.ok(openBtn, "Open conversation button shown for matching fluide session");
	openBtn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.deepEqual(registered.openedSessions, ["sess-1"]);
	for (const fn of registered.cleanups) fn();
});

test("preserves last good snapshot when a later refresh fails", async () => {
	let fail = false;
	const { registered } = mount(async () => {
		if (fail) return { ok: false, code: "exec_failed", message: "disk busy" };
		return makeSnap();
	});
	registered.page.open();
	await flush();
	const el = registered.page.view;
	assert.match(el.textContent, /\$15\.00/);

	fail = true;
	el.querySelector('[data-refresh="1"]').click();
	await flush();
	assert.match(el.textContent, /\$15\.00/, "kept previous data");
	assert.match(el.textContent, /Showing last good read/);
	assert.match(el.textContent, /disk busy/);
	for (const fn of registered.cleanups) fn();
});

test("renders missing-backend error state clearly", async () => {
	const { registered } = mount(async () => ({
		ok: false,
		code: "not_installed",
		message: "tokemon is not installed or was not found on PATH.",
		hint: "Install tokemon with `cargo install tokemon`.",
	}));
	registered.page.open();
	await flush();
	assert.equal(registered.page.view.hidden, false);
	assert.match(registered.page.view.textContent, /Token usage backend is not installed/);
	assert.ok(registered.page.view.querySelector('a[href="fluide://settings/tokemon/tokemonPath"]'));
	for (const fn of registered.cleanups) fn();
});

test("latest scope wins if dashboard requests finish out of order", async () => {
	const pending = [];
	const { registered } = mount((_method, args) => new Promise((resolve) => pending.push({ args, resolve })));
	try {
		registered.key.run();
		pending.shift().resolve(makeSnap());
		await flush();
		const el = registered.tab.el;
		el.querySelector('[data-scope="week"]').click();
		el.querySelector('[data-scope="month"]').click();
		assert.deepEqual(pending.map((p) => p.args.scope), ["week", "month"]);
		pending[1].resolve(makeSnap({ version: "month" }));
		await flush();
		pending[0].resolve(makeSnap({ version: "week" }));
		await flush();
		assert.equal(el.querySelector(".tk-card.active").dataset.scope, "month");
		assert.equal(registered.page.keys, undefined);
	} finally {
		for (const fn of registered.cleanups) fn();
	}
});

test("empty data offers refresh, and disabling the plugin releases the shortcut", async () => {
	const { registered } = mount(async () => makeSnap({ cards: [] }));
	registered.page.open();
	await flush();
	for (const fn of registered.cleanups) fn();
	assert.match(registered.page.view.textContent, /No token logs/);
	assert.equal(registered.key, null);
});

test("keyboard opens the full page if Side panel is off", async () => {
	const { registered } = mount(async () => makeSnap(), { panelEnabled: false });
	try {
		registered.key.run();
		await flush();
		assert.equal(registered.page.view.hidden, false);
		assert.equal(registered.tab.el.hidden, true);
		assert.equal(registered.page.view.querySelectorAll(".tk-card").length, 4);
		assert.equal(registered.invokes[0].method, "snapshot");
	} finally {
		for (const fn of registered.cleanups) fn();
	}
});

test("arrange overlay does NOT leak on click-without-drag, real drag, or unload mid-drag", async () => {
	const storeBag = makeStoredBag();
	const { window, registered, arrangeStats } = mount(async () => makeSnap(), { storeBag, withArrange: true });
	registered.page.open();
	await flush();
	const el = registered.page.view;

	// Click drag handle without crossing 6px threshold
	const handle = el.querySelector('[data-drag-tile="rhythm"]');
	handle.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 20 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 22, clientY: 21 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 22, clientY: 21 }));
	assert.equal(arrangeStats.blocksCreated, 0, "no landBlock allocated before 6px drag threshold");
	assert.equal(arrangeStats.liveBlocks, 0);

	// Real drag beyond 6px cleans up landBlock on drop
	const velPane = el.querySelector('[data-tile="velocity"]');
	velPane.getBoundingClientRect = () => ({ left: 0, top: 200, right: 400, bottom: 400, width: 400, height: 200 });
	handle.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 450 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 380, clientY: 300 }));
	assert.equal(arrangeStats.blocksCreated, 1, "landBlock created once drag begins");
	assert.equal(arrangeStats.liveBlocks, 1);
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 380, clientY: 300 }));
	assert.equal(arrangeStats.liveBlocks, 0, "landBlock removed on drop");

	// Start another drag and unload mid-drag -> plugin cleanup cancels and removes overlay
	const handle2 = el.querySelector('[data-drag-tile="quotas"]');
	handle2.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 100 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 120, clientY: 220 }));
	assert.equal(arrangeStats.liveBlocks, 1);
	for (const fn of registered.cleanups) fn();
	assert.equal(arrangeStats.liveBlocks, 0, "landBlock removed cleanly when unloaded mid-drag");
});

test("drag supports side-by-side split, nested column stack, center swap, and band extraction", async () => {
	const storeBag = makeStoredBag();
	const { window, registered } = mount(async () => makeSnap(), { storeBag, withArrange: true });
	registered.page.open();
	await flush();
	const el = registered.page.view;

	// 1. Dock rhythm onto right edge of velocity -> row split
	el.querySelector('[data-tile="velocity"]').getBoundingClientRect = () => ({ left: 0, top: 200, right: 400, bottom: 400, width: 400, height: 200 });
	el.querySelector('[data-drag-tile="rhythm"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 500 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 385, clientY: 300 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 385, clientY: 300 }));
	let saved = storeBag.backing.get("tokemon.layout.v1.page");
	let velBandIdx = findBandIdx(saved, "velocity");
	assert.deepEqual([...leavesOf(saved.bands[velBandIdx].node)].sort(), ["explorer", "rhythm", "velocity"]);
	assert.equal(saved.bands[velBandIdx].node.d, "row");

	// 2. Stack quotas on top edge of explorer inside that multi-tile band -> nested col split
	el.querySelector('[data-tile="explorer"]').getBoundingClientRect = () => ({ left: 410, top: 200, right: 800, bottom: 400, width: 390, height: 200 });
	el.querySelector('[data-drag-tile="quotas"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 120 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 605, clientY: 220 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 605, clientY: 220 }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	velBandIdx = findBandIdx(saved, "velocity");
	const nestedCol = findNodeFor(saved.bands[velBandIdx].node, (n) => n && typeof n === "object" && n.d === "col" && n.k.includes("quotas") && n.k.includes("explorer"));
	assert.ok(nestedCol, "quotas stacked above explorer in nested column split");
	assert.deepEqual([...nestedCol.k], ["quotas", "explorer"]);

	// 3. Swap table and breakdown by dropping on center 44%
	el.querySelector('[data-tile="breakdown"]').getBoundingClientRect = () => ({ left: 0, top: 450, right: 400, bottom: 650, width: 400, height: 200 });
	el.querySelector('[data-drag-tile="table"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 20, clientY: 100 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 200, clientY: 550 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 550 }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[1].node.k[0], "breakdown", "table swapped into breakdown's spot");
	assert.equal(saved.bands[2].node, "table", "breakdown swapped into table's spot");

	// 4. Drag rhythm out onto band separator 0 -> becomes its own solo band at top
	el.querySelector('[data-sep-idx="0"]').getBoundingClientRect = () => ({ left: 0, top: 10, right: 800, bottom: 18, width: 800, height: 8 });
	el.querySelector('[data-drag-tile="rhythm"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 300, clientY: 300 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 200, clientY: 14 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 14 }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[0].node, "rhythm", "rhythm extracted to solo band at top");

	for (const fn of registered.cleanups) fn();
});

test("split gutters, band height, and corner XY resize work by pointer, dblclick, and keyboard", async () => {
	const storeBag = makeStoredBag();
	const { window, registered } = mount(async () => makeSnap(), { storeBag, withArrange: true });
	registered.page.open();
	await flush();
	const el = registered.page.view;

	// Horizontal split gutter drag on band 1 (table | col(mix, pace))
	const band1Split = el.querySelector('.tk-split[data-band="1"][data-path=""]');
	const tablePane = el.querySelector('[data-tile="table"]');
	const colSplit = el.querySelector('.tk-split[data-band="1"][data-path="1"]');
	tablePane.getBoundingClientRect = () => ({ left: 0, top: 0, right: 580, bottom: 400, width: 580, height: 400 });
	colSplit.getBoundingClientRect = () => ({ left: 590, top: 0, right: 1010, bottom: 400, width: 420, height: 400 });
	const gutX = band1Split.querySelector(':scope > [data-split-gut="1::0"]');
	gutX.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 585, clientY: 200 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 685, clientY: 200 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 685, clientY: 200 }));
	let saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.ok(saved.bands[1].node.s[0] > 0.65, `expected table share > 0.65, got ${saved.bands[1].node.s[0]}`);

	// Double-click equalizes shares back to 0.5 / 0.5
	el.querySelector('[data-split-gut="1::0"]').dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[1].node.s[0], 0.5);

	// Keyboard ArrowRight shifts horizontal gutter +0.05
	el.querySelector('[data-split-gut="1::0"]').dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[1].node.s[0], 0.55);

	// Vertical split gutter keyboard ArrowDown on nested col(mix, pace)
	el.querySelector('[data-split-gut="1:1:0"]').dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[1].node.k[1].s[0], 0.51);

	// Band bottom height drag + dblclick reset + keyboard ArrowDown
	el.querySelector('.tk-band[data-band-idx="1"]').getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 320, width: 1000, height: 320 });
	el.querySelector('[data-band-resize-y="1"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 200, clientY: 320 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 200, clientY: 440 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 440 }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[1].height, 440);

	el.querySelector('[data-band-resize-y="1"]').dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" }));
	assert.equal(storeBag.backing.get("tokemon.layout.v1.page").bands[1].height, 472);

	el.querySelector('[data-band-resize-y="1"]').dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true }));
	assert.equal(storeBag.backing.get("tokemon.layout.v1.page").bands[1].height, undefined);

	// Corner XY drag on solo rhythm band adjusts both widthPct and height, dblclick resets
	const rhyPane = el.querySelector('[data-tile="rhythm"]');
	const rhyBand = el.querySelector('.tk-band[data-band-idx="4"]');
	rhyPane.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 260, width: 1000, height: 260 });
	rhyBand.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 260, width: 1000, height: 260 });
	rhyBand.parentElement.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 1000, width: 1000, height: 1000 });
	el.querySelector('[data-resize-xy="rhythm"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 1000, clientY: 260 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 700, clientY: 360 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 700, clientY: 360 }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[4].widthPct, 70);
	assert.equal(saved.bands[4].height, 360);

	el.querySelector('[data-resize-xy="rhythm"]').dispatchEvent(new window.MouseEvent("dblclick", { bubbles: true }));
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[4].widthPct, undefined);
	assert.equal(saved.bands[4].height, undefined);

	for (const fn of registered.cleanups) fn();
});

test("pane menu supports keyboard nav, Escape focus restore, arrange/resize, and remove with Undo", async () => {
	const storeBag = makeStoredBag();
	const { window, registered } = mount(async () => makeSnap(), { storeBag });
	registered.page.open();
	await flush();
	const el = registered.page.view;

	// Open menu on mix (inside nested col split)
	const menuBtn = el.querySelector('[data-pane-menu="mix"]');
	menuBtn.click();
	const menu = el.querySelector(".tk-pane-menu");
	assert.equal(menu.hidden, false);
	assert.equal(window.document.activeElement.dataset.pmAct, "up");

	// Escape closes and returns focus to menu button
	window.document.activeElement.dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
	assert.equal(menu.hidden, true);
	assert.equal(window.document.activeElement.dataset.paneMenu, "mix");

	// Move to own row via menu
	el.querySelector('[data-pane-menu="mix"]').click();
	menu.querySelector('[data-pm-act="own-row"]').click();
	let saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[findBandIdx(saved, "mix")].node, "mix");

	// Taller & narrower on solo mix band
	el.querySelector('[data-pane-menu="mix"]').click();
	menu.querySelector('[data-pm-act="taller"]').click();
	el.querySelector('[data-pane-menu="mix"]').click();
	menu.querySelector('[data-pm-act="narrower"]').click();
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	const mixBand = saved.bands[findBandIdx(saved, "mix")];
	assert.equal(mixBand.height, 324);
	assert.equal(mixBand.widthPct, 88);

	// Reset size clears height & widthPct
	el.querySelector('[data-pane-menu="mix"]').click();
	menu.querySelector('[data-pm-act="reset-size"]').click();
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.equal(saved.bands[findBandIdx(saved, "mix")].height, undefined);
	assert.equal(saved.bands[findBandIdx(saved, "mix")].widthPct, undefined);

	// Remove via menu emits Undo toast and Undo restores it
	el.querySelector('[data-pane-menu="mix"]').click();
	menu.querySelector('[data-pm-act="remove"]').click();
	assert.equal(el.querySelector('[data-tile="mix"]'), null);
	const undoToast = registered.toasts[registered.toasts.length - 1];
	assert.equal(undoToast.action.label, "Undo");
	undoToast.action.run();
	assert.ok(el.querySelector('[data-tile="mix"]'));

	// Hide all summary cards -> Show cards button restores them
	for (const id of ["today", "week", "month", "all"]) {
		el.querySelector(`[data-hide-card="${id}"]`).click();
	}
	assert.match(el.textContent, /Summary cards are hidden/);
	el.querySelector('[data-show-all-cards="1"]').click();
	assert.equal(el.querySelectorAll(".tk-card").length, 4);

	for (const fn of registered.cleanups) fn();
});

test("shows Usage left link when usage-left plugin is unavailable", async () => {
	const { registered } = mount(async () => makeSnap(), { usageLeft: null });
	registered.page.open();
	await flush();
	const qTile = registered.page.view.querySelector('[data-tile="quotas"]');
	assert.ok(qTile.querySelector('a[href="fluide://plugins/usage-left"]'));
	for (const fn of registered.cleanups) fn();
});

test("drag commits when arrange fires re-entrant cancel before pointerup, ignores standalone cancel", async () => {
	const storeBag = makeStoredBag();
	const { window, registered } = mount(async () => makeSnap(), { storeBag, withArrange: true });
	// Patch arrange.drag to mimic installed fluide-plugins unkeep() calling end(cancel, true) before end(up, false)
	const origDrag = window.fluide.arrange.drag;
	let emitCancelOnly = false;
	window.fluide.arrange.drag = (e, opts) =>
		origDrag(e, {
			...opts,
			end: (ev, cancelled) => {
				if (emitCancelOnly) return opts.end(ev, true);
				opts.end({ type: "pointercancel" }, true);
				opts.end(ev, cancelled);
			},
		});

	registered.page.open();
	await flush();
	const el = registered.page.view;

	// Re-entrant cancel + real pointerup MUST commit swap
	el.querySelector('[data-tile="pace"]').getBoundingClientRect = () => ({ left: 500, top: 200, right: 900, bottom: 400, width: 400, height: 200 });
	el.querySelector('[data-drag-tile="mix"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 520, clientY: 120 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 700, clientY: 300 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 700, clientY: 300 }));
	let saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.deepEqual([...saved.bands[1].node.k[1].k], ["pace", "mix"]);

	// Standalone cancel MUST NOT commit swap back
	emitCancelOnly = true;
	el.querySelector('[data-tile="mix"]').getBoundingClientRect = () => ({ left: 500, top: 200, right: 900, bottom: 400, width: 400, height: 200 });
	el.querySelector('[data-drag-tile="pace"]').dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 520, clientY: 120 }));
	window.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: 700, clientY: 300 }));
	window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: 700, clientY: 300 }));
	await flush();
	saved = storeBag.backing.get("tokemon.layout.v1.page");
	assert.deepEqual([...saved.bands[1].node.k[1].k], ["pace", "mix"]);

	for (const fn of registered.cleanups) fn();
});

test("velocity auto-falls back to 14d Trend when hourly buckets are unavailable unless user selects Today 24h", async () => {
	const { window, registered } = mount(async () =>
		makeSnap({
			velocity: {
				hourlyAvailable: false,
				todayHourly: [],
				daily14d: Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 7).padStart(2, "0")}`, cost: i + 1, tokens: (i + 1) * 100_000, requests: i + 1, dominantProvider: "codex" })),
			},
		}),
	);
	registered.page.open();
	await flush();
	const el = registered.page.view;
	const vel = el.querySelector('[data-tile="velocity"]');
	assert.equal(vel.querySelector('[data-vtab="daily14d"]').getAttribute("aria-pressed"), "true");
	assert.ok(vel.querySelector(".tk-chart-svg"), "14d Trend chart rendered automatically");

	// Explicit user click switches to Today 24h and stays there on subsequent refresh
	vel.querySelector('[data-vtab="today"]').dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.equal(el.querySelector('[data-tile="velocity"] [data-vtab="today"]').getAttribute("aria-pressed"), "true");
	el.querySelector('[data-refresh="1"]').click();
	await flush();
	assert.equal(el.querySelector('[data-tile="velocity"] [data-vtab="today"]').getAttribute("aria-pressed"), "true");
	assert.match(el.querySelector('[data-tile="velocity"]').textContent, /Hourly buckets need the local cache database/);

	for (const fn of registered.cleanups) fn();
});
