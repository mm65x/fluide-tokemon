import { test } from "node:test";
import assert from "node:assert/strict";
import {
	aggregateCacheRows,
	apiProviderOf,
	createTokemonCollector,
	elapsedFraction,
	estimateCacheSavings,
	normalizeSnapshot,
} from "../lib/tokemon-data.mjs";

const FIXTURE_NOW = new Date("2026-12-20T14:30:00Z");

const SAMPLE_REPORT = {
	period: "daily",
	providers_found: ["codex", "antigravity"],
	summaries: [
		{
			date: "2026-12-19",
			label: "2026-12-19",
			models: [
				{
					model: "gpt-5",
					raw_model: "openai/gpt-5",
					provider: "codex",
					input_tokens: 100_000,
					output_tokens: 10_000,
					cache_read_tokens: 400_000,
					cache_creation_tokens: 0,
					thinking_tokens: 0,
					cost_usd: 5.0,
					request_count: 10,
				},
			],
		},
		{
			date: "2026-12-20",
			label: "2026-12-20",
			models: [
				{
					model: "gemini-2.5-pro-high",
					raw_model: "gemini-2.5-pro-high",
					provider: "antigravity",
					input_tokens: 200_000,
					output_tokens: 20_000,
					cache_read_tokens: 1_800_000,
					cache_creation_tokens: 0,
					thinking_tokens: 10_000,
					cost_usd: 12.0,
					request_count: 25,
				},
				{
					model: "gpt-5",
					raw_model: "openai/gpt-5",
					provider: "codex",
					input_tokens: 50_000,
					output_tokens: 5_000,
					cache_read_tokens: 200_000,
					cache_creation_tokens: 0,
					thinking_tokens: 0,
					cost_usd: 3.0,
					request_count: 5,
				},
			],
		},
	],
};

const SAMPLE_STATUS = {
	schema_version: 1,
	version: "0.11.0",
	state: "populated",
	total_requests: 40,
	unpriced_requests: 0,
	priced_coverage_pct: 100,
	cache_warmth: {
		session_id: "sess-1",
		provider: "antigravity",
		model: "gemini-2.5-pro-high",
		ttl_tier: "5m",
		ttl_secs: 300,
		remaining_secs: 180,
		warm_tokens: 120_000,
		rebuild_cost_usd: 0.42,
		warm_session_count: 2,
	},
};

const SAMPLE_DISCOVER = {
	providers: [
		{ name: "codex", display_name: "Codex CLI", available: true, data_dir: "/tmp/codex", file_count: 5 },
		{ name: "claude-code", display_name: "Claude Code", available: false, data_dir: "/tmp/claude", file_count: 0 },
	],
};

const SAMPLE_PRICING = {
	byLower: new Map([
		["openai/gpt-5", { input_cost_per_token: 0.000002, cache_read_cost: 0.0000002, output_cost_per_token: 0.00001 }],
		["gemini-2.5-pro", { input_cost_per_token: 0.000003, cache_read_cost: 0.0000003, output_cost_per_token: 0.000015 }],
	]),
	raw: {},
};

test("apiProviderOf maps raw model names cleanly", () => {
	assert.equal(apiProviderOf("openai/gpt-5", "codex"), "OpenAI");
	assert.equal(apiProviderOf("claude-sonnet-4-5", "claude-code"), "Anthropic");
	assert.equal(apiProviderOf("gemini-2.5-pro-high", "antigravity"), "Google");
	assert.equal(apiProviderOf("deepseek-r1", "opencode"), "DeepSeek");
	assert.equal(apiProviderOf("mystery-model", "codex"), "Codex CLI");
});

test("estimateCacheSavings strips thinking-tier suffixes and sums saved USD", () => {
	const savings = estimateCacheSavings(SAMPLE_REPORT.summaries[1].models, SAMPLE_PRICING);
	assert.ok(savings != null);
	// gemini: 1.8M * (3e-6 - 0.3e-6) = 4.86; gpt: 200k * (2e-6 - 0.2e-6) = 0.36 => 5.22
	assert.ok(Math.abs(savings - 5.22) < 0.01, `expected ~5.22, got ${savings}`);
});

test("aggregateCacheRows builds 24h velocity, 24x7 matrix, per-scope sessions, and session shape", () => {
	const rows = [
		{ timestamp: "2026-12-20T09:15:00Z", provider: "codex", model: "openai/gpt-5", input_tokens: 1000, output_tokens: 200, cache_read_tokens: 3000, cache_creation_tokens: 0, thinking_tokens: 0, cost_usd: 1.0, session_id: "s1" },
		{ timestamp: "2026-12-20T09:30:00Z", provider: "antigravity", model: "gemini-2.5-pro-high", input_tokens: 2000, output_tokens: 500, cache_read_tokens: 8000, cache_creation_tokens: 0, thinking_tokens: 0, cost_usd: 4.0, session_id: "s2" },
		{ timestamp: "2026-12-19T14:00:00Z", provider: "codex", model: "openai/gpt-5", input_tokens: 500, output_tokens: 100, cache_read_tokens: 1000, cache_creation_tokens: 0, thinking_tokens: 0, cost_usd: null, session_id: "s3" },
	];
	const agg = aggregateCacheRows(rows, { todayYmd: "2026-12-20", tz: "utc", pricing: SAMPLE_PRICING });
	assert.equal(agg.available, true);
	assert.equal(agg.todayHourly[9].requests, 2);
	assert.equal(agg.todayHourly[9].dominantProvider, "antigravity");
	assert.equal(agg.rhythm.peakHour, 9);
	assert.equal(agg.rhythm.weekdaySharePct, 0);
	assert.equal(agg.rhythm.weekendSharePct, 100);
	assert.equal(agg.sessionShape.sessionCount, 3);
	assert.ok(agg.sessionShape.top3SharePct > 99.9);
	// Unpriced row s3 should be priced via pricing lookup fallback
	const s3 = agg.recentSessions.find((s) => s.sessionId === "s3");
	assert.ok(s3.cost > 0);
	assert.equal(s3.unpricedRequests, 0);
});

test("normalizeSnapshot computes cards, compare deltas, budgets fallback, and projections", () => {
	const snap = normalizeSnapshot({
		statusData: SAMPLE_STATUS,
		reportData: SAMPLE_REPORT,
		sessionsData: { sessions: [] },
		discoverData: SAMPLE_DISCOVER,
		budgetText: "No budgets configured.",
		burnRate: { active: true, active_secs: 1800, cost_per_hour: 10, tokens_per_min: 50000, window_cost: 5, window_tokens: 1500000, window_minutes: 60, formatted: "$10.00/hr · 50K/m" },
		cacheTelemetry: { available: false },
		pricing: SAMPLE_PRICING,
		settings: { timezone: "utc", dailyBudgetUsd: 20, weeklyBudgetUsd: 100 },
		scope: "today",
		now: FIXTURE_NOW,
		binaryPath: "/usr/local/bin/tokemon",
	});
	assert.equal(snap.ok, true);
	const today = snap.cards.find((c) => c.id === "today");
	assert.equal(today.cost, 15.0);
	assert.equal(today.comparison.prevCost, 5.0);
	assert.equal(Math.round(today.comparison.costDeltaPct), 200);
	assert.equal(snap.trend, undefined);
	assert.equal(snap.budgets.length, 2);
	assert.equal(snap.budgets[0].source, "settings");
	assert.equal(snap.budgets[0].pctUsed, 75);
	assert.equal(snap.budgets[0].status, "ok");
	assert.ok(snap.projectedScopeCost > 15);
	assert.equal(snap.clients[0].id, "antigravity");
	assert.equal(snap.apiProviders[0].label, "Google");
	assert.match(snap.insightHint, /Cache saved/i);
});

test("normalizeSnapshot suppresses noisy projection before 8% elapsed", () => {
	const early = new Date("2026-12-20T00:30:00Z");
	assert.ok(elapsedFraction("today", early, "utc") < 0.08);
	const snap = normalizeSnapshot({
		statusData: SAMPLE_STATUS,
		reportData: SAMPLE_REPORT,
		sessionsData: { sessions: [] },
		discoverData: SAMPLE_DISCOVER,
		budgetText: "",
		burnRate: null,
		cacheTelemetry: { available: false },
		pricing: null,
		settings: { timezone: "utc" },
		scope: "today",
		now: early,
	});
	assert.equal(snap.projectedScopeCost, null);
});

test("createTokemonCollector handles missing binary and preserves stale snapshot on error", async () => {
	const missing = createTokemonCollector({ exists: () => false, env: {}, home: "/nonexistent" });
	const r1 = await missing.snapshot();
	assert.equal(r1.ok, false);
	assert.equal(r1.code, "not_installed");

	let failNext = false;
	const flaky = createTokemonCollector({
		exists: (p) => p === "/fake/tokemon",
		env: { PATH: "/fake" },
		home: "/nonexistent",
		ttlMs: 0,
		now: () => FIXTURE_NOW,
		execJson: async (_bin, args) => {
			if (failNext) throw new Error("boom");
			if (args[0] === "status") return JSON.stringify(SAMPLE_STATUS);
			if (args[0] === "report") return JSON.stringify(SAMPLE_REPORT);
			if (args[0] === "sessions") return JSON.stringify({ sessions: [] });
			if (args[0] === "discover") return JSON.stringify(SAMPLE_DISCOVER);
			if (args[0] === "budget") return "No budgets configured.";
			return "{}";
		},
		fetchBurnRate: async () => null,
		readCacheTelemetry: async () => ({ available: false }),
	});
	const good = await flaky.snapshot({ scope: "today", settings: { timezone: "utc", tokemonPath: "/fake/tokemon" } });
	assert.equal(good.ok, true);
	assert.equal(good.stale, false);
	failNext = true;
	const stale = await flaky.snapshot({ scope: "today", force: true, settings: { timezone: "utc", tokemonPath: "/fake/tokemon" } });
	assert.equal(stale.ok, true);
	assert.equal(stale.stale, true);
	assert.match(stale.staleReason, /boom/);
});

test("a session crossing midnight counts only in-scope requests, separately for each client", () => {
	const rows = ["2026-12-19", "2026-12-20", "2026-12-20"].map((date, i) => ({
		timestamp: date + "T10:00:00Z", provider: i === 2 ? "pi-agent" : "codex",
		model: "example", session_id: "same", cost_usd: i + 1, output_tokens: 500,
	}));
	const cacheTelemetry = aggregateCacheRows(rows, { todayYmd: "2026-12-20", tz: "utc" });
	const read = (scope) => normalizeSnapshot({ scope, cacheTelemetry, now: FIXTURE_NOW, settings: { timezone: "utc" } });
	assert.deepEqual(read("today").sessionRows.map(s => s.cost), [3, 2]);
	assert.deepEqual(read("week").sessionRows.map(s => s.cost), [3, 3]);
	assert.equal(cacheTelemetry.sessionShape.sessionCount, 2);
});

test("coverage follows the selected client and time window", () => {
	const reportData = structuredClone(SAMPLE_REPORT);
	reportData.summaries[1].models[1].unpriced_requests = 5;
	const snap = normalizeSnapshot({ reportData, statusData: SAMPLE_STATUS, providers: ["codex"], now: FIXTURE_NOW, settings: { timezone: "utc" } });
	assert.equal(snap.coverage.totalRequests, 5);
	assert.equal(snap.coverage.pricedCoveragePct, 0);
	assert.equal(snap.coverage.unpricedRequests, 5);
	assert.equal(snap.coverage.unpricedModels.length, 1);
});

test("never treats absent cache pricing as free", () => {
	assert.equal(estimateCacheSavings([{model:"x", cache_read_tokens:2000}], {x:{input_cost_per_token:1}}), null);
});

test("offline status and the SQLite worker agree on today's requests without a second report", async (t) => {
	const { DatabaseSync } = await import("node:sqlite");
	const { mkdtempSync, mkdirSync, rmSync } = await import("node:fs");
	const { tmpdir } = await import("node:os");
	const { join } = await import("node:path");
	const cache = mkdtempSync(join(tmpdir(), "tokemon-test-"));
	t.after(() => rmSync(cache, { recursive: true, force: true }));
	mkdirSync(join(cache, "tokemon"));
	const file = join(cache, "tokemon", "usage.db");
	const db = new DatabaseSync(file);
	try {
		db.exec(`CREATE TABLE usage_entries(timestamp TEXT, provider TEXT, model TEXT,
			input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER,
			cache_creation_tokens INTEGER, thinking_tokens INTEGER, cost_usd REAL, session_id TEXT)`);
		const add = db.prepare("INSERT INTO usage_entries VALUES(?, ?, 'test', 10000, 1000, 40000, 0, 0, 0.6, 'a')");
		for (let i = 0; i < 5; i++) add.run("2026-12-20T12:30:00Z", "codex");
		add.run("2026-12-19T12:30:00Z", "codex");
		add.run("2026-12-20T12:30:00Z", "other");
	} finally { db.close(); }
	const calls = [];
	const collector = createTokemonCollector({
		now: () => FIXTURE_NOW, home: cache, env: { XDG_CACHE_HOME: cache },
		exists: p => p === "/example/tokemon" || p === file,
		execJson: async (_, args) => {
			calls.push(args[0]);
			if (args[0] === "status") return JSON.stringify({ ...SAMPLE_STATUS, summaries: SAMPLE_REPORT.summaries });
			return "{}";
		},
		fetchBurnRate: async () => null,
	});
	const snap = await collector.snapshot({ providers: ["Codex"], settings: { tokemonPath: "/example/tokemon", timezone: "utc" } });
	assert.deepEqual(snap.warnings, []);
	assert.equal(calls.includes("report"), false);
	assert.equal(snap.activeScope.totalRequests, 5);
	assert.equal(snap.velocity.todayHourly[12].requests, 5);
	assert.equal(snap.sessionRows.length, 1);
	assert.equal(snap.sessionRows[0].totalTokens, snap.activeScope.totalTokens);
	assert.equal(snap.sessionRows[0].cost, snap.activeScope.totalCost);
});
