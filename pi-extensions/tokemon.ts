import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { createTokemonCollector, formatCost, formatTokensShort } from "../lib/tokemon-data.mjs";

export default function (pi: ExtensionAPI) {
	const collector = createTokemonCollector();

	pi.registerTool({
		name: "tokemon_summary",
		label: "Token usage summary",
		description:
			"Read live multi-provider token usage, USD cost, cache hit rate, cache savings, burn rate, cache warmth, budgets, and top clients/models across all tracked coding agents.",
		parameters: Type.Object({
			scope: Type.Optional(
				Type.Union([Type.Literal("today"), Type.Literal("week"), Type.Literal("month"), Type.Literal("all")], {
					description: "Time window to summarize (default: today).",
				}),
			),
			providers: Type.Optional(
				Type.Array(Type.String(), {
					description: "Optional provider allow-list (e.g. ['codex', 'antigravity', 'claude-code']).",
				}),
			),
		}),
		async execute(_id, params) {
			const snap = await collector.snapshot({
				scope: params.scope ?? "today",
				providers: params.providers ?? [],
				force: false,
			});
			if (!snap.ok) {
				return {
					content: [{ type: "text", text: `Token usage unavailable (${snap.code}): ${snap.message}` }],
					details: snap,
				};
			}
			const a = snap.activeScope;
			const lines = [
				`Token usage (${a.label}${snap.version ? `, tokemon v${snap.version}` : ""})`,
				`Total: ${formatCost(a.totalCost)} · ${formatTokensShort(a.totalTokens)} tokens · ${a.totalRequests} requests`,
				`Cache hit: ${snap.tokenMix.cacheHitPct.toFixed(1)}%${snap.tokenMix.cacheSavingsUsd ? ` (saved ~${formatCost(snap.tokenMix.cacheSavingsUsd)})` : ""}`,
				`Insight: ${snap.insightHint}`,
			];
			if (!params.providers?.length && snap.burnRate) lines.push(`Burn (60m): ${snap.burnRate.formatted}`);
			if (!params.providers?.length && snap.cacheWarmth) {
				lines.push(`Cache warm: ${formatTokensShort(snap.cacheWarmth.warm_tokens)} tok · ${Math.round(snap.cacheWarmth.remaining_secs)}s left (${snap.cacheWarmth.provider} ${snap.cacheWarmth.model})`);
			}
			if (snap.projectedScopeCost != null) lines.push(`Projected ${a.label}: ${formatCost(snap.projectedScopeCost)}`);
			if (snap.clients.length) {
				lines.push("Clients: " + snap.clients.slice(0, 6).map((c: any) => `${c.label} ${formatCost(c.cost)} (${c.sharePct.toFixed(0)}%)`).join(", "));
			}
			if (snap.modelRows.length) {
				lines.push("Top models: " + snap.modelRows.slice(0, 5).map((m: any) => `${m.model} ${formatCost(m.cost)}`).join(", "));
			}
			if (snap.budgets.length) {
				lines.push("Budgets: " + snap.budgets.map((b: any) => `${b.label} ${formatCost(b.spent)}/${formatCost(b.limit)} (${b.pctUsed.toFixed(0)}%)`).join(", "));
			}
			return {
				content: [{ type: "text", text: lines.join("\n") }],
				details: {
					scope: snap.scope,
					activeScope: snap.activeScope,
					tokenMix: snap.tokenMix,
					clients: snap.clients,
					apiProviders: snap.apiProviders,
					burnRate: snap.burnRate,
					cacheWarmth: snap.cacheWarmth,
					budgets: snap.budgets,
					coverage: snap.coverage,
					streak: snap.streak,
					rhythm: snap.rhythm,
					velocity: snap.velocity,
					models: snap.modelRows,
					summaries: snap.cards,
					heatmap: snap.heatmap,
					warnings: snap.warnings,
					sessionShape: snap.sessionShape,
					insightHint: snap.insightHint,
				},
			};
		},
	});

	pi.registerTool({
		name: "tokemon_sessions",
		label: "Token usage sessions",
		description:
			"List top coding-agent sessions by cost/tokens for the selected scope, including model, client, request count, and cache hit rate.",
		parameters: Type.Object({
			scope: Type.Optional(
				Type.Union([Type.Literal("today"), Type.Literal("week"), Type.Literal("month"), Type.Literal("all")], {
					description: "Time window (default: today).",
				}),
			),
			limit: Type.Optional(Type.Number({ minimum: 1, maximum: 50, description: "Max sessions to return (default: 10)." })),
			providers: Type.Optional(Type.Array(Type.String(), { description: "Optional provider allow-list." })),
		}),
		async execute(_id, params) {
			const snap = await collector.snapshot({
				scope: params.scope ?? "today",
				providers: params.providers ?? [],
				force: false,
			});
			if (!snap.ok) {
				return {
					content: [{ type: "text", text: `Token usage unavailable (${snap.code}): ${snap.message}` }],
					details: snap,
				};
			}
			const limit = Math.max(1, Math.min(50, Math.round(params.limit ?? 10)));
			const rows = (snap.sessionRows || []).slice(0, limit);
			if (!rows.length) {
				return { content: [{ type: "text", text: "No sessions recorded in tokemon for this scope." }], details: { sessions: [] } };
			}
			const header = `Top ${rows.length} sessions (${snap.activeScope.label})`;
			const lines = [
				header,
				...rows.map(
					(s: any, i: number) =>
						`${i + 1}. ${s.model} · ${s.clientLabel} · ${formatCost(s.cost)} · ${formatTokensShort(s.totalTokens)} tok · ${s.requests} req · ${s.cacheHitPct.toFixed(0)}% hit (${s.date})`,
				),
			];
			return {
				content: [{ type: "text", text: lines.join("\n") }],
				details: { scope: snap.scope, sessions: rows },
			};
		},
	});
}
