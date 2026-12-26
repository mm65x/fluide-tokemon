import { execFile as execFileCb, spawn } from "node:child_process";
import { Worker } from "node:worker_threads";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFileCb);

const CLIENT_LABELS = {
	"claude-code": "Claude Code",
	codex: "Codex CLI",
	gemini: "Gemini CLI",
	antigravity: "Antigravity",
	amp: "Amp",
	opencode: "OpenCode",
	cline: "Cline",
	"roo-code": "Roo Code",
	"kilo-code": "Kilo Code",
	copilot: "GitHub Copilot",
	continue: "Continue",
	cursor: "Cursor",
	qwen: "Qwen Code",
	"pi-agent": "Pi Agent",
	kimi: "Kimi",
	droid: "Droid",
	openclaw: "OpenClaw",
	hermes: "Hermes Agent",
	"muse-code": "Muse Code",
	piebald: "Piebald",
};

export function displayClient(id) {
	if (!id) return "Unknown";
	const k = String(id).trim().toLowerCase();
	return CLIENT_LABELS[k] || id;
}

/** Infer API vendor from raw model id, matching tokemon's display/api_provider_label conventions. */
export function apiProviderOf(rawModel, fallbackClient = "") {
	const m = String(rawModel || "").trim().toLowerCase();
	if (m.includes("/")) {
		const prefix = m.split("/")[0];
		if (prefix.includes("anthropic")) return "Anthropic";
		if (prefix.includes("openai")) return "OpenAI";
		if (prefix.includes("google") || prefix.includes("gemini")) return "Google";
		if (prefix.includes("xai") || prefix.includes("grok")) return "xAI";
		if (prefix.includes("deepseek")) return "DeepSeek";
		if (prefix.includes("mistral")) return "Mistral";
		if (prefix.includes("qwen")) return "Qwen";
		if (prefix.includes("meta")) return "Meta";
		if (prefix.includes("minimax")) return "MiniMax";
		if (prefix.includes("zhipu") || prefix.includes("glm")) return "Zhipu";
		if (prefix.includes("moonshot") || prefix.includes("kimi")) return "Moonshot";
	}
	if (/claude|sonnet|opus|haiku/.test(m)) return "Anthropic";
	if (/^(gpt|o1|o3|o4|codex)|gpt-/.test(m)) return "OpenAI";
	if (/gemini|gemma|imagen|veo/.test(m)) return "Google";
	if (/grok/.test(m)) return "xAI";
	if (/deepseek/.test(m)) return "DeepSeek";
	if (/mistral|codestral|mixtral|pixtral/.test(m)) return "Mistral";
	if (/qwen|qwq/.test(m)) return "Qwen";
	if (/llama/.test(m)) return "Meta";
	if (/minimax/.test(m)) return "MiniMax";
	if (/glm/.test(m)) return "Zhipu";
	if (/kimi|moonshot/.test(m)) return "Moonshot";
	if (/nemotron/.test(m)) return "NVIDIA";
	if (m.includes("free") || m === "big-pickle") return "Free / Other";
	return fallbackClient ? displayClient(fallbackClient) : "Other";
}

export function formatCost(usd) {
	const v = Number(usd) || 0;
	if (v >= 1000) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
	if (v >= 1) return `$${v.toFixed(2)}`;
	if (v >= 0.01) return `$${v.toFixed(3)}`;
	if (v > 0) return `$${v.toFixed(4)}`;
	return "$0.00";
}

export function formatTokensShort(n) {
	const v = Number(n) || 0;
	if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
	if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
	if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
	return String(Math.round(v));
}

export function cacheHitPct(input, cacheRead, cacheWrite) {
	const denom = (Number(input) || 0) + (Number(cacheRead) || 0) + (Number(cacheWrite) || 0);
	if (denom <= 0) return 0;
	return ((Number(cacheRead) || 0) / denom) * 100;
}

export function percentile(sorted, p) {
	if (!sorted.length || !Number.isFinite(p)) return 0;
	if (sorted.length === 1) return sorted[0];
	const clamped = Math.max(0, Math.min(100, p));
	const rank = (clamped / 100) * (sorted.length - 1);
	const lo = Math.min(sorted.length - 1, Math.floor(rank));
	const hi = Math.min(sorted.length - 1, Math.ceil(rank));
	const frac = rank - lo;
	return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

function pad2(n) {
	return String(n).padStart(2, "0");
}

/** Return YYYY-MM-DD in local or UTC timezone. */
export function dateKey(dateObj, tz = "local") {
	if (tz === "utc") {
		return `${dateObj.getUTCFullYear()}-${pad2(dateObj.getUTCMonth() + 1)}-${pad2(dateObj.getUTCDate())}`;
	}
	return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
}

export function parseDateKey(ymd) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
	if (!m) return null;
	return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function addDays(ymd, delta) {
	const d = parseDateKey(ymd);
	if (!d) return ymd;
	d.setUTCDate(d.getUTCDate() + delta);
	return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** 0 = Monday .. 6 = Sunday for a YYYY-MM-DD string. */
export function weekdayMon0(ymd) {
	const d = parseDateKey(ymd);
	if (!d) return 0;
	return (d.getUTCDay() + 6) % 7;
}

export function scopeBounds(scope, todayYmd) {
	if (scope === "today") return { since: todayYmd, until: todayYmd, label: "Today" };
	if (scope === "week") {
		const w = weekdayMon0(todayYmd);
		const since = addDays(todayYmd, -w);
		return { since, until: todayYmd, label: "This Week" };
	}
	if (scope === "month") {
		const since = `${todayYmd.slice(0, 7)}-01`;
		return { since, until: todayYmd, label: "This Month" };
	}
	return { since: null, until: null, label: "All Time" };
}

export function previousScopeBounds(scope, todayYmd) {
	if (scope === "today") {
		const y = addDays(todayYmd, -1);
		return { since: y, until: y };
	}
	if (scope === "week") {
		const w = weekdayMon0(todayYmd);
		const thisStart = addDays(todayYmd, -w);
		return { since: addDays(thisStart, -7), until: addDays(thisStart, -1) };
	}
	if (scope === "month") {
		const d = parseDateKey(`${todayYmd.slice(0, 7)}-01`);
		if (!d) return null;
		d.setUTCDate(d.getUTCDate() - 1);
		const end = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
		const start = `${end.slice(0, 7)}-01`;
		return { since: start, until: end };
	}
	return null;
}

export function elapsedFraction(scope, now, tz = "local", workdaysOnly = false) {
	const today = dateKey(now, tz);
	const hour = tz === "utc" ? now.getUTCHours() : now.getHours();
	const minute = tz === "utc" ? now.getUTCMinutes() : now.getMinutes();
	const dayFrac = Math.max(0, Math.min(1, (hour * 60 + minute) / 1440));
	if (scope === "today") return dayFrac;
	if (scope === "week") {
		const wd = weekdayMon0(today); // 0..6
		if (workdaysOnly) {
			if (wd >= 5) return 1;
			return (wd + dayFrac) / 5;
		}
		return (wd + dayFrac) / 7;
	}
	if (scope === "month") {
		const y = tz === "utc" ? now.getUTCFullYear() : now.getFullYear();
		const m = tz === "utc" ? now.getUTCMonth() : now.getMonth();
		const dom = tz === "utc" ? now.getUTCDate() : now.getDate();
		const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
		if (!workdaysOnly) return Math.max(0, Math.min(1, (dom - 1 + dayFrac) / daysInMonth));
		let totalWork = 0;
		let elapsedWork = 0;
		for (let d = 1; d <= daysInMonth; d++) {
			const dow = (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
			if (dow < 5) {
				totalWork++;
				if (d < dom) elapsedWork++;
				else if (d === dom) elapsedWork += dayFrac;
			}
		}
		return totalWork > 0 ? elapsedWork / totalWork : 0;
	}
	return 1;
}

export function candidateBinaryPaths(override = "", env = process.env, home = os.homedir()) {
	const list = [];
	const trimmed = String(override || "").trim();
	if (trimmed) list.push(trimmed);
	list.push("tokemon");
	if (home) list.push(path.join(home, ".cargo", "bin", "tokemon"));
	list.push("/opt/homebrew/bin/tokemon", "/usr/local/bin/tokemon");
	const envPath = env?.PATH || "";
	for (const dir of envPath.split(path.delimiter)) {
		if (!dir) continue;
		const p = path.join(dir, "tokemon");
		if (!list.includes(p)) list.push(p);
	}
	return list;
}

export function resolveBinary(override = "", { exists = fs.existsSync, env = process.env, home = os.homedir() } = {}) {
	const trimmed = String(override || "").trim();
	if (trimmed) {
		return exists(trimmed) ? trimmed : null;
	}
	for (const p of candidateBinaryPaths("", env, home)) {
		if (p === "tokemon") continue;
		if (exists(p)) return p;
	}
	return null;
}

export function candidateCacheDbPaths(env = process.env, home = os.homedir()) {
	const out = [];
	if (env?.XDG_CACHE_HOME) out.push(path.join(env.XDG_CACHE_HOME, "tokemon", "usage.db"));
	if (home) {
		out.push(path.join(home, "Library", "Caches", "tokemon", "usage.db"));
		out.push(path.join(home, ".cache", "tokemon", "usage.db"));
	}
	return [...new Set(out)];
}

export function resolveCacheDb({ exists = fs.existsSync, env = process.env, home = os.homedir() } = {}) {
	for (const p of candidateCacheDbPaths(env, home)) {
		if (exists(p)) return p;
	}
	return null;
}

export function candidatePricingPaths(env = process.env, home = os.homedir()) {
	const out = [];
	if (env?.XDG_CACHE_HOME) {
		out.push(path.join(env.XDG_CACHE_HOME, "tokemon", "pricing_compact.json"));
		out.push(path.join(env.XDG_CACHE_HOME, "tokemon", "pricing.json"));
	}
	if (home) {
		out.push(path.join(home, "Library", "Caches", "tokemon", "pricing_compact.json"));
		out.push(path.join(home, "Library", "Caches", "tokemon", "pricing.json"));
		out.push(path.join(home, ".cache", "tokemon", "pricing_compact.json"));
		out.push(path.join(home, ".cache", "tokemon", "pricing.json"));
	}
	return [...new Set(out)];
}

function defaultExecJson(binary, args, timeoutMs = 15_000) {
	return execFileAsync(binary, args, {
		timeout: timeoutMs,
		maxBuffer: 24 * 1024 * 1024,
		encoding: "utf8",
	}).then((r) => r.stdout);
}

/** Query tokemon's read-only MCP stdio tool `get_burn_rate` for live 60m velocity & today active pace. */
export function defaultFetchBurnRate(binary, timeoutMs = 10_000) {
	return new Promise((resolve) => {
		let done = false;
		let stdout = "";
		let child;
		const finish = (val) => {
			if (done) return;
			done = true;
			clearTimeout(timer);
			try {
				child?.kill("SIGTERM");
			} catch {}
			resolve(val);
		};
		const timer = setTimeout(() => finish(null), timeoutMs);
		try {
			child = spawn(binary, ["mcp", "--offline", "--no-watch"], { stdio: ["pipe", "pipe", "ignore"] });
		} catch {
			return finish(null);
		}
		child.on("error", () => finish(null));
		child.stdin.on("error", () => finish(null));
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
			const lines = stdout.split(/\r?\n/);
			stdout = lines.pop() || "";
			for (const line of lines) {
				if (!line.trim()) continue;
				try {
					const msg = JSON.parse(line);
					if (msg.id === 2) {
						const text = msg?.result?.content?.[0]?.text;
						if (text) return finish(JSON.parse(text));
						return finish(null);
					}
				} catch {}
			}
		});
		child.on("close", () => finish(null));
		try {
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fluide-tokemon", version: "0.1.0" } } })}\n`,
			);
			child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_burn_rate", arguments: { window_minutes: 60 } } })}\n`,
			);
			child.stdin.end();
		} catch {
			finish(null);
		}
	});
}

/** Read compact pricing lookup (cached across refreshes) to estimate cache savings. */
function loadPricingLookup({ exists = fs.existsSync, readFile = fs.readFileSync, env = process.env, home = os.homedir() } = {}) {
	for (const p of candidatePricingPaths(env, home)) {
		if (!exists(p)) continue;
		try {
			const data = JSON.parse(readFile(p, "utf8"));
			const models = data && typeof data.models === "object" ? data.models : data;
			if (models && typeof models === "object") {
				const byLower = new Map();
				for (const [k, v] of Object.entries(models)) {
					if (v && typeof v === "object") byLower.set(k.toLowerCase(), v);
				}
				return { raw: models, byLower };
			}
		} catch {}
	}
	return null;
}

function lookupPrice(pricing, rawModel) {
	if (!pricing || !rawModel) return null;
	const k = String(rawModel).trim();
	const raw = pricing.raw || pricing;
	const byLower = pricing.byLower;
	if (raw[k]) return raw[k];
	const lower = k.toLowerCase();
	if (byLower?.get(lower)) return byLower.get(lower);
	const candidates = [];
	if (lower.includes("/")) candidates.push(lower.split("/").pop());
	const stripped = lower.replace(/-(xhigh|high|medium|low|minimal)$/, "").replace(/-tiered$/, "");
	candidates.push(stripped);
	if (stripped.includes("/")) candidates.push(stripped.split("/").pop());
	for (const c of candidates) {
		if (byLower?.get(c)) return byLower.get(c);
		if (raw[c]) return raw[c];
	}
	if (byLower) {
		for (const c of [lower, stripped]) {
			for (const [key, val] of byLower.entries()) {
				if (key.endsWith(`/${c}`) || key.endsWith(`.${c}`)) return val;
			}
		}
	}
	return null;
}

export function estimateCacheSavings(models, pricing) {
	if (!pricing || !Array.isArray(models) || !models.length) return null;
	let total = 0;
	let matched = false;
	for (const m of models) {
		const cr = Number(m.cache_read_tokens) || 0;
		if (cr <= 0) continue;
		const p = lookupPrice(pricing, m.raw_model || m.model);
		if (!p) continue;
		const inCost = Number(p.input_cost_per_token ?? p.i) || 0;
		const crCost = Number(p.cache_read_input_token_cost ?? p.cache_read_cost ?? p.cr);
		if (!Number.isFinite(crCost)) continue;
		if (inCost > crCost && inCost > 0) {
			total += cr * (inCost - crCost);
			matched = true;
		}
	}
	return matched && total > 0.005 ? total : null;
}

function estimateRowCost(r, p) {
	if (!p) return 0;
	const inC = Number(p.input_cost_per_token ?? p.i) || 0;
	const outC = Number(p.output_cost_per_token ?? p.o) || 0;
	const crC = Number(p.cache_read_cost ?? p.cache_read_input_token_cost ?? p.cr) || 0;
	const cwC = Number(p.cache_creation_cost ?? p.cache_creation_input_token_cost ?? p.cw) || 0;
	return (
		(Number(r.input_tokens) || 0) * inC +
		((Number(r.output_tokens) || 0) + (Number(r.thinking_tokens) || 0)) * outC +
		(Number(r.cache_read_tokens) || 0) * crC +
		(Number(r.cache_creation_tokens) || 0) * cwC
	);
}

async function readCacheInWorker(dbPath, options) {
	if (!dbPath) return { available: false };
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL("./cache-worker.mjs", import.meta.url), {
			workerData: { dbPath, options },
			execArgv: [],
		});
		const timeout = setTimeout(() => {
			void worker.terminate();
			reject(new Error("Reading the Tokemon cache timed out"));
		}, 15_000);
		worker.once("message", resolve);
		worker.once("error", reject);
		worker.once("exit", () => {
			clearTimeout(timeout);
			reject(new Error("Cache reader stopped without a result"));
		});
	});
}

/** Read aggregate hourly/24x7/session-shape metrics from tokemon's SQLite cache in read-only mode. */
export async function defaultReadCacheTelemetry(dbPath, { sinceYmd, todayYmd, tz = "local", providerFilter = null, pricing = null }) {
	if (!dbPath) return { available: false };
	let DatabaseSync;
	try {
		({ DatabaseSync } = await import("node:sqlite"));
	} catch {
		return { available: false, reason: "node:sqlite unavailable" };
	}
	let db;
	try {
		db = new DatabaseSync(dbPath, { readOnly: true });
		// Fetch last 112 days (covers 16-week heatmap, 24x7 profile, 14d trend, and today hourly)
		const cutoff = new Date(`${sinceYmd}T00:00:00${tz === "utc" ? "Z" : ""}`).toISOString().slice(0, 19);
		const params = [cutoff];
		let where = "timestamp >= ?";
		if (Array.isArray(providerFilter) && providerFilter.length > 0) {
			where += ` AND provider IN (${providerFilter.map(() => "?").join(",")})`;
			params.push(...providerFilter);
		}
		const stmt = db.prepare(
			`SELECT timestamp, provider, model, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, thinking_tokens, cost_usd, session_id
       FROM usage_entries
       WHERE ${where}`,
		);
		const rows = stmt.iterate(...params);
		return aggregateCacheRows(rows, { todayYmd, tz, pricing });
	} catch (err) {
		return { available: false, reason: String(err?.message || err) };
	} finally {
		try {
			db?.close();
		} catch {}
	}
}

export function aggregateCacheRows(rows, { todayYmd, tz = "local", pricing = null }) {
	const todayHourly = Array.from({ length: 24 }, (_, hour) => ({
		hour,
		tokens: 0,
		cost: 0,
		requests: 0,
		providers: new Map(),
	}));
	const rhythmMatrix = Array.from({ length: 7 }, () => Array(24).fill(0));
	const hourTotals = Array(24).fill(0);
	const sessionMap = new Map();
	// Group requests before combining sessions. A chat can span several dates.
	const periods = ["today", "week", "month"].map((id) => ({
		id, since: scopeBounds(id, todayYmd).since, sessions: new Map(),
	}));
	const prices = new Map();
	let weekdayTokens = 0;
	let weekendTokens = 0;
	let matchedRows = 0;

	for (const r of rows || []) {
		const dt = new Date(r.timestamp);
		if (Number.isNaN(dt.getTime())) continue;
		matchedRows++;
		const dKey = dateKey(dt, tz);
		const hour = tz === "utc" ? dt.getUTCHours() : dt.getHours();
		const wd = tz === "utc" ? (dt.getUTCDay() + 6) % 7 : (dt.getDay() + 6) % 7;
		const inT = Number(r.input_tokens) || 0;
		const outT = Number(r.output_tokens) || 0;
		const crT = Number(r.cache_read_tokens) || 0;
		const cwT = Number(r.cache_creation_tokens) || 0;
		const thT = Number(r.thinking_tokens) || 0;
		const tok = inT + outT + crT + cwT + thT;
		if (r.cost_usd == null && !prices.has(r.model)) prices.set(r.model, lookupPrice(pricing, r.model));
		const price = prices.get(r.model);
		const cost = r.cost_usd != null ? Number(r.cost_usd) || 0 : estimateRowCost(r, price);
		const isPriced = r.cost_usd != null || !!price;
		const prov = String(r.provider || "other");
		const mod = typeof r.model === "string" && r.model.trim() ? r.model.trim() : "unknown";

		rhythmMatrix[wd][hour] += tok;
		hourTotals[hour] += tok;
		if (wd < 5) weekdayTokens += tok;
		else weekendTokens += tok;

		if (dKey === todayYmd) {
			const bucket = todayHourly[hour];
			bucket.tokens += tok;
			bucket.cost += cost;
			bucket.requests += 1;
			bucket.providers.set(prov, (bucket.providers.get(prov) || 0) + tok);
		}

		const sid = typeof r.session_id === "string" ? r.session_id.trim() : "";
		if (sid) {
			const key = prov + "\0" + sid;
			const add = (group) => {
				let s = group.get(key);
				if (!s) {
					s = {
						sessionId: sid,
						lastDate: dKey,
						client: prov,
						input: 0,
						output: 0,
						cacheRead: 0,
						cacheWrite: 0,
						thinking: 0,
						totalTokens: 0,
						cost: 0,
						requests: 0,
						unpricedRequests: 0,
						models: new Map(),
					};
					group.set(key, s);
				}
				if (dKey > s.lastDate) s.lastDate = dKey;
				s.input += inT;
				s.output += outT;
				s.cacheRead += crT;
				s.cacheWrite += cwT;
				s.thinking += thT;
				s.totalTokens += tok;
				s.cost += cost;
				s.requests += 1;
				if (!isPriced) s.unpricedRequests += 1;
				s.models.set(mod, (s.models.get(mod) || 0) + tok);
			};
			add(sessionMap);
			for (const period of periods) {
				if (dKey >= period.since && dKey <= todayYmd) add(period.sessions);
			}
		}
	}

	const hourly = todayHourly.map((b) => {
		let dominantProvider = null;
		let best = 0;
		for (const [p, t] of b.providers.entries()) {
			if (t > best) {
				best = t;
				dominantProvider = p;
			}
		}
		return {
			hour: b.hour,
			tokens: b.tokens,
			cost: b.cost,
			requests: b.requests,
			dominantProvider,
		};
	});

	let peakHour = null;
	let peakVal = 0;
	for (let h = 0; h < 24; h++) {
		if (hourTotals[h] > peakVal) {
			peakVal = hourTotals[h];
			peakHour = h;
		}
	}
	const totalRhythm = weekdayTokens + weekendTokens;
	const weekdaySharePct = totalRhythm > 0 ? (weekdayTokens / totalRhythm) * 100 : 0;
	const weekendSharePct = totalRhythm > 0 ? (weekendTokens / totalRhythm) * 100 : 0;
	const topHours = hourTotals
		.map((tokens, hour) => ({ hour, tokens }))
		.filter((x) => x.tokens > 0)
		.sort((a, b) => b.tokens - a.tokens)
		.slice(0, 3);

	const sessCosts = [];
	const sessReqs = [];
	let totalSessTokens = 0;
	let totalSessCost = 0;
	for (const s of sessionMap.values()) {
		sessCosts.push(s.cost);
		sessReqs.push(s.requests);
		totalSessTokens += s.totalTokens;
		totalSessCost += s.cost;
	}
	const sessions = (group) => Array.from(group.values(), (s) => {
		let domModel = "unknown";
		let bestMod = 0;
		for (const [mName, t] of s.models.entries()) {
			if (t > bestMod) {
				bestMod = t;
				domModel = mName;
			}
		}
		return {
			sessionId: s.sessionId,
			date: s.lastDate,
			client: s.client,
			clientLabel: displayClient(s.client),
			model: domModel,
			rawModel: domModel,
			apiProvider: apiProviderOf(domModel, s.client),
			input: s.input,
			output: s.output,
			cacheRead: s.cacheRead,
			cacheWrite: s.cacheWrite,
			thinking: s.thinking,
			totalTokens: s.totalTokens,
			cost: s.cost,
			requests: s.requests,
			unpricedRequests: s.unpricedRequests,
			cacheHitPct: cacheHitPct(s.input, s.cacheRead, s.cacheWrite),
		};
	});
	sessCosts.sort((a, b) => a - b);
	sessReqs.sort((a, b) => a - b);
	const top3Cost = sessCosts.slice(-3).reduce((a, b) => a + b, 0);

	return {
		available: matchedRows > 0,
		rowCount: matchedRows,
		todayHourly: hourly,
		recentSessions: sessions(sessionMap),
		byScope: Object.fromEntries(periods.map(({ id, sessions: group }) => [id, sessions(group)])),
		rhythm: {
			available: totalRhythm > 0,
			matrix: rhythmMatrix,
			peakHour,
			weekdaySharePct,
			weekendSharePct,
			topHours,
		},
		sessionShape: {
			available: sessionMap.size > 0,
			sessionCount: sessionMap.size,
			medianCost: percentile(sessCosts, 50),
			p90Cost: percentile(sessCosts, 90),
			medianRequests: percentile(sessReqs, 50),
			p90Requests: percentile(sessReqs, 90),
			avgTokens: sessionMap.size > 0 ? Math.round(totalSessTokens / sessionMap.size) : 0,
			top3SharePct: totalSessCost > 0 ? (top3Cost / totalSessCost) * 100 : 0,
		},
	};
}

function modelTotalTokens(m) {
	return (
		(Number(m.input_tokens) || 0) +
		(Number(m.output_tokens) || 0) +
		(Number(m.cache_read_tokens) || 0) +
		(Number(m.cache_creation_tokens) || 0) +
		(Number(m.thinking_tokens) || 0)
	);
}

function aggregateModels(summaries, since, until, providerFilterSet) {
	const totals = {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		thinking: 0,
		totalTokens: 0,
		totalCost: 0,
		totalRequests: 0,
		unpricedRequests: 0,
	};
	const models = [];
	for (const day of summaries || []) {
		const d = day.date;
		if (since && d < since) continue;
		if (until && d > until) continue;
		for (const m of day.models || []) {
			if (providerFilterSet && providerFilterSet.size > 0 && !providerFilterSet.has(String(m.provider || "").toLowerCase())) {
				continue;
			}
			const tok = modelTotalTokens(m);
			totals.input += Number(m.input_tokens) || 0;
			totals.output += Number(m.output_tokens) || 0;
			totals.cacheRead += Number(m.cache_read_tokens) || 0;
			totals.cacheWrite += Number(m.cache_creation_tokens) || 0;
			totals.thinking += Number(m.thinking_tokens) || 0;
			totals.totalTokens += tok;
			totals.totalCost += Number(m.cost_usd) || 0;
			totals.totalRequests += Number(m.request_count) || 0;
			totals.unpricedRequests += Number(m.unpriced_requests) || 0;
			models.push({ ...m, date: d, total_tokens: tok });
		}
	}
	return { totals, models };
}

function computeComparison(curr, prev) {
	if (!prev) return null;
	const costDeltaUsd = curr.totalCost - prev.totalCost;
	const tokensDelta = curr.totalTokens - prev.totalTokens;
	const costDeltaPct = prev.totalCost > 1e-9 ? (costDeltaUsd / prev.totalCost) * 100 : null;
	const tokensDeltaPct = prev.totalTokens > 0 ? (tokensDelta / prev.totalTokens) * 100 : null;
	return {
		prevCost: prev.totalCost,
		prevTokens: prev.totalTokens,
		costDeltaUsd,
		costDeltaPct,
		tokensDeltaPct,
		isNew: prev.totalCost <= 1e-9 && curr.totalCost > 1e-9,
	};
}

function buildBreakdown(models, byFn, totalCost, totalTokens) {
	const map = new Map();
	for (const m of models) {
		const { id, label } = byFn(m);
		let row = map.get(id);
		if (!row) {
			row = { id, label, cost: 0, tokens: 0, requests: 0, input: 0, cacheRead: 0, cacheWrite: 0 };
			map.set(id, row);
		}
		row.cost += Number(m.cost_usd) || 0;
		row.tokens += m.total_tokens || modelTotalTokens(m);
		row.requests += Number(m.request_count) || 0;
		row.input += Number(m.input_tokens) || 0;
		row.cacheRead += Number(m.cache_read_tokens) || 0;
		row.cacheWrite += Number(m.cache_creation_tokens) || 0;
	}
	const useTokens = totalCost <= 1e-9;
	const denom = useTokens ? totalTokens : totalCost;
	return [...map.values()]
		.map((r) => ({
			id: r.id,
			label: r.label,
			cost: r.cost,
			tokens: r.tokens,
			requests: r.requests,
			sharePct: denom > 0 ? ((useTokens ? r.tokens : r.cost) / denom) * 100 : 0,
			cacheHitPct: cacheHitPct(r.input, r.cacheRead, r.cacheWrite),
		}))
		.sort((a, b) => (useTokens ? b.tokens - a.tokens : b.cost - a.cost || b.tokens - a.tokens));
}

function buildModelRows(models, totalCost, totalTokens) {
	const map = new Map();
	for (const m of models) {
		const client = String(m.provider || "other");
		const rawModel = String(m.raw_model || m.model || "unknown");
		const key = `${client}::${rawModel}`;
		let row = map.get(key);
		if (!row) {
			row = {
				key,
				model: String(m.model || rawModel),
				rawModel,
				client,
				clientLabel: displayClient(client),
				apiProvider: apiProviderOf(rawModel, client),
				input: 0,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				thinking: 0,
				totalTokens: 0,
				cost: 0,
				requests: 0,
				unpricedRequests: 0,
			};
			map.set(key, row);
		}
		row.input += Number(m.input_tokens) || 0;
		row.output += Number(m.output_tokens) || 0;
		row.cacheRead += Number(m.cache_read_tokens) || 0;
		row.cacheWrite += Number(m.cache_creation_tokens) || 0;
		row.thinking += Number(m.thinking_tokens) || 0;
		row.totalTokens += m.total_tokens || modelTotalTokens(m);
		row.cost += Number(m.cost_usd) || 0;
		row.requests += Number(m.request_count) || 0;
		row.unpricedRequests += Number(m.unpriced_requests) || 0;
	}
	const useTokens = totalCost <= 1e-9;
	const denom = useTokens ? totalTokens : totalCost;
	return [...map.values()]
		.map((r) => ({
			...r,
			cacheHitPct: cacheHitPct(r.input, r.cacheRead, r.cacheWrite),
			sharePct: denom > 0 ? ((useTokens ? r.totalTokens : r.cost) / denom) * 100 : 0,
		}))
		.sort((a, b) => (useTokens ? b.totalTokens - a.totalTokens : b.cost - a.cost || b.totalTokens - a.totalTokens));
}

function buildDailyMap(summaries, providerFilterSet) {
	const map = new Map();
	for (const day of summaries || []) {
		const d = day.date;
		let cost = 0;
		let tokens = 0;
		let requests = 0;
		let input = 0;
		let output = 0;
		let cacheRead = 0;
		let cacheWrite = 0;
		let thinking = 0;
		let unpricedRequests = 0;
		const provTok = new Map();
		for (const m of day.models || []) {
			const prov = String(m.provider || "other").toLowerCase();
			if (providerFilterSet && providerFilterSet.size > 0 && !providerFilterSet.has(prov)) continue;
			const tok = modelTotalTokens(m);
			cost += Number(m.cost_usd) || 0;
			tokens += tok;
			requests += Number(m.request_count) || 0;
			input += Number(m.input_tokens) || 0;
			output += Number(m.output_tokens) || 0;
			cacheRead += Number(m.cache_read_tokens) || 0;
			cacheWrite += Number(m.cache_creation_tokens) || 0;
			thinking += Number(m.thinking_tokens) || 0;
			unpricedRequests += Number(m.unpriced_requests) || 0;
			provTok.set(prov, (provTok.get(prov) || 0) + tok);
		}
		if (tokens === 0 && requests === 0) continue;
		let dominantProvider = null;
		let best = 0;
		for (const [p, t] of provTok.entries()) {
			if (t > best) {
				best = t;
				dominantProvider = p;
			}
		}
		map.set(d, {
			date: d,
			cost,
			tokens,
			requests,
			input,
			output,
			cacheRead,
			cacheWrite,
			thinking,
			unpricedRequests,
			cacheHitPct: cacheHitPct(input, cacheRead, cacheWrite),
			dominantProvider,
		});
	}
	return map;
}

function computeStreak(dailyMap, todayYmd) {
	const has = (d) => (dailyMap.get(d)?.tokens || 0) > 0;
	let cursor = has(todayYmd) ? todayYmd : has(addDays(todayYmd, -1)) ? addDays(todayYmd, -1) : null;
	let activeDays = 0;
	while (cursor && activeDays < 366 && has(cursor)) {
		activeDays++;
		cursor = addDays(cursor, -1);
	}
	let bestDayDate = null;
	let bestDayCost = 0;
	let bestDayTokens = 0;
	for (const d of dailyMap.values()) {
		if (d.cost > bestDayCost || (d.cost === bestDayCost && d.tokens > bestDayTokens)) {
			bestDayCost = d.cost;
			bestDayTokens = d.tokens;
			bestDayDate = d.date;
		}
	}
	return { activeDays, bestDayDate, bestDayCost, bestDayTokens };
}

function computeInsightHint(tokenMix, clients) {
	if (!tokenMix || tokenMix.totalRequests === 0) return "No activity in selected scope";
	const hit = tokenMix.cacheHitPct;
	const cacheDenom = tokenMix.input + tokenMix.cacheRead + tokenMix.cacheWrite;
	const thinkDenom = tokenMix.output + tokenMix.thinking;
	const thinkPct = thinkDenom > 0 ? (tokenMix.thinking / thinkDenom) * 100 : 0;

	if (tokenMix.cacheSavingsUsd && tokenMix.cacheSavingsUsd >= 0.1 && hit >= 50) {
		return `Cache saved ~${formatCost(tokenMix.cacheSavingsUsd)} (${hit.toFixed(0)}% hit)`;
	}
	if (cacheDenom >= 50_000 && hit < 30) {
		return `Low cache hit (${hit.toFixed(0)}%) — check idle gaps between turns`;
	}
	if (thinkPct >= 35 && tokenMix.thinking >= 10_000) {
		return `Heavy reasoning: ${thinkPct.toFixed(0)}% of output tokens`;
	}
	if (clients[0] && clients[0].sharePct >= 60) {
		const metric = tokenMix.totalCost > 0 ? "spend" : "tokens";
		return `${clients[0].label} leads (${clients[0].sharePct.toFixed(0)}% of ${metric})`;
	}
	const avg = Math.round(tokenMix.totalTokens / Math.max(1, tokenMix.totalRequests));
	return `${tokenMix.totalRequests.toLocaleString("en-US")} reqs · ${formatTokensShort(avg)} avg/req`;
}

function parseBudgetOutput(rawText, cardMap, settings, now, tz) {
	const workdaysOnly = Boolean(settings?.workdaysOnly);
	const out = [];
	const pushBudget = (period, limit, source) => {
		const numLimit = Number(limit) || 0;
		if (numLimit <= 0) return;
		const cardKey = period === "daily" ? "today" : period === "weekly" ? "week" : "month";
		const spent = cardMap.get(cardKey)?.cost || 0;
		const remaining = numLimit - spent;
		const pctUsed = (spent / numLimit) * 100;
		const el = elapsedFraction(cardKey, now, tz, workdaysOnly);
		const paceDeltaPct = el > 0.02 ? pctUsed - el * 100 : 0;
		const status = pctUsed >= 100 ? "over" : pctUsed >= 80 ? "warn" : "ok";
		out.push({
			period,
			label: period === "daily" ? "Daily" : period === "weekly" ? "Weekly" : "Monthly",
			limit: numLimit,
			spent,
			remaining,
			pctUsed,
			elapsedPct: el * 100,
			paceDeltaPct,
			status,
			source,
		});
	};

	const text = String(rawText || "").trim();
	if (text.startsWith("{") || text.startsWith("[")) {
		try {
			const parsed = JSON.parse(text);
			const items = Array.isArray(parsed) ? parsed : parsed.budgets || parsed.periods || [];
			for (const b of items) {
				const p = String(b.period || b.name || "").toLowerCase();
				const lim = b.limit ?? b.limit_usd ?? b.budget_usd ?? 0;
				if (["daily", "weekly", "monthly"].includes(p) && Number(lim) > 0) {
					pushBudget(p, lim, "tokemon");
				}
			}
		} catch {}
	}
	for (const period of ["daily", "weekly", "monthly"]) {
		if (!out.some(b => b.period === period)) pushBudget(period, settings?.[period + "BudgetUsd"], "settings");
	}
	return out;
}

export function normalizeSnapshot({
	statusData,
	reportData,
	sessionsData,
	discoverData,
	budgetText,
	burnRate,
	cacheTelemetry,
	pricing,
	settings = {},
	scope = "today",
	providers = [],
	now = new Date(),
	binaryPath = "",
}) {
	const tz = settings?.timezone === "utc" ? "utc" : "local";
	const todayYmd = dateKey(now, tz);
	const validScope = ["today", "week", "month", "all"].includes(scope) ? scope : "today";
	const providerFilterSet = new Set(
		(Array.isArray(providers) ? providers : []).map((p) => String(p).trim().toLowerCase()).filter(Boolean),
	);
	const summaries = reportData?.summaries || statusData?.summaries || [];
	const dailyMap = buildDailyMap(summaries, providerFilterSet);

	// Scope cards: Today, This Week, This Month, All Time
	const cardDefs = [
		{ id: "today", label: "Today" },
		{ id: "week", label: "This Week" },
		{ id: "month", label: "This Month" },
		{ id: "all", label: "All Time" },
	];
	const cardMap = new Map();
	const cards = cardDefs.map(({ id, label }) => {
		const bounds = scopeBounds(id, todayYmd);
		const curr = aggregateModels(summaries, bounds.since, bounds.until, providerFilterSet).totals;
		const prevBounds = previousScopeBounds(id, todayYmd);
		const prev = prevBounds ? aggregateModels(summaries, prevBounds.since, prevBounds.until, providerFilterSet).totals : null;
		const comparison = computeComparison(curr, prev);
		const trend = !comparison
			? 0
			: comparison.costDeltaUsd > 1e-6 || (curr.totalCost <= 1e-9 && curr.totalTokens > (prev?.totalTokens || 0))
				? 1
				: comparison.costDeltaUsd < -1e-6 || (curr.totalCost <= 1e-9 && curr.totalTokens < (prev?.totalTokens || 0))
					? -1
					: 0;
		let sparkline = [];
		if (id === "today" && cacheTelemetry?.available && Array.isArray(cacheTelemetry.todayHourly)) {
			sparkline = cacheTelemetry.todayHourly.map((h) => h.tokens);
		} else {
			const span = id === "week" ? 7 : id === "month" ? 30 : id === "today" ? 7 : 30;
			for (let i = span - 1; i >= 0; i--) {
				sparkline.push(dailyMap.get(addDays(todayYmd, -i))?.tokens || 0);
			}
		}
		const card = {
			id,
			label,
			cost: curr.totalCost,
			tokens: curr.totalTokens,
			requests: curr.totalRequests,
			unpricedRequests: curr.unpricedRequests,
			sparkline,
			trend,
			comparison,
			since: bounds.since,
			until: bounds.until,
		};
		cardMap.set(id, card);
		return card;
	});

	const activeBounds = scopeBounds(validScope, todayYmd);
	const { totals, models } = aggregateModels(summaries, activeBounds.since, activeBounds.until, providerFilterSet);
	const cacheSavingsUsd = estimateCacheSavings(models, pricing);
	const hit = cacheHitPct(totals.input, totals.cacheRead, totals.cacheWrite);
	const tokenMix = {
		...totals,
		cacheHitPct: hit,
		cacheSavingsUsd,
		outputPerInput: totals.input > 0 ? totals.output / totals.input : 0,
		cachePerInput: totals.input > 0 ? totals.cacheRead / totals.input : 0,
		avgTokensPerReq: totals.totalRequests > 0 ? Math.round(totals.totalTokens / totals.totalRequests) : 0,
		avgCostPerReq: totals.totalRequests > 0 ? totals.totalCost / totals.totalRequests : 0,
	};

	const clients = buildBreakdown(
		models,
		(m) => {
			const id = String(m.provider || "other").toLowerCase();
			return { id, label: displayClient(id) };
		},
		totals.totalCost,
		totals.totalTokens,
	);
	const apiProviders = buildBreakdown(
		models,
		(m) => {
			const name = apiProviderOf(m.raw_model || m.model, m.provider);
			return { id: name.toLowerCase(), label: name };
		},
		totals.totalCost,
		totals.totalTokens,
	);

	// 14-day trend
	const daily14d = [];
	for (let i = 13; i >= 0; i--) {
		const d = addDays(todayYmd, -i);
		const row = dailyMap.get(d);
		daily14d.push({
			date: d,
			cost: row?.cost || 0,
			tokens: row?.tokens || 0,
			requests: row?.requests || 0,
			dominantProvider: row?.dominantProvider || null,
		});
	}

	// 16-week (112-day) mini heatmap
	const heatmap = [];
	for (let i = 111; i >= 0; i--) {
		const d = addDays(todayYmd, -i);
		const row = dailyMap.get(d);
		heatmap.push({
			...row,
			date: d,
			weekday: weekdayMon0(d),
			cost: row?.cost || 0,
			tokens: row?.tokens || 0,
			requests: row?.requests || 0,
			dominantProvider: row?.dominantProvider || null,
		});
	}

	const rawSessions = Array.isArray(sessionsData?.sessions) ? sessionsData.sessions : [];
	const mapCliSession = (s) => ({
		sessionId: String(s.session_id || ""),
		date: String(s.date || ""),
		client: String(s.raw_client || ""),
		clientLabel: s.client || displayClient(s.raw_client),
		model: String(s.dominant_model || s.raw_dominant_model || "unknown"),
		rawModel: String(s.raw_dominant_model || s.dominant_model || "unknown"),
		apiProvider: apiProviderOf(s.raw_dominant_model || s.dominant_model, s.raw_client),
		input: Number(s.input_tokens) || 0,
		output: Number(s.output_tokens) || 0,
		cacheRead: Number(s.cache_read_tokens) || 0,
		cacheWrite: Number(s.cache_creation_tokens) || 0,
		thinking: Number(s.thinking_tokens) || 0,
		totalTokens: Number(s.total_tokens) || 0,
		cost: Number(s.cost) || 0,
		requests: Number(s.request_count) || 0,
		unpricedRequests: Number(s.unpriced_requests) || 0,
		cacheHitPct: cacheHitPct(s.input_tokens, s.cache_read_tokens, s.cache_creation_tokens),
	});
	const sessionPool = cacheTelemetry?.byScope?.[validScope] ?? rawSessions.map(mapCliSession);
	const filteredSessions = sessionPool
		.filter((s) => {
			const prov = String(s.client || "").toLowerCase();
			if (providerFilterSet.size > 0 && !providerFilterSet.has(prov)) return false;
			if (activeBounds.since && s.date && s.date < activeBounds.since) return false;
			if (activeBounds.until && s.date && s.date > activeBounds.until) return false;
			return true;
		})
		.sort((a, b) => b.cost - a.cost || b.totalTokens - a.totalTokens);

	const budgets = parseBudgetOutput(budgetText, cardMap, settings, now, tz);
	const el = elapsedFraction(validScope, now, tz, Boolean(settings?.workdaysOnly));
	const projectedScopeCost =
		validScope === "all" || totals.totalCost <= 1e-9 || el < 0.08 ? null : totals.totalCost / el;

	const streak = computeStreak(dailyMap, todayYmd);
	const dailyRows = [...dailyMap.values()]
		.filter((d) => (!activeBounds.since || d.date >= activeBounds.since) && (!activeBounds.until || d.date <= activeBounds.until))
		.sort((a, b) => (a.date < b.date ? 1 : -1));
	const modelRows = buildModelRows(models, totals.totalCost, totals.totalTokens);

	// Price coverage must use the same dates and clients as the totals.
	const { totalRequests, unpricedRequests } = totals;
	const pricedCoveragePct = totalRequests > 0 ? 100 * (1 - unpricedRequests / totalRequests) : 0;

	const discoveredProviders = (discoverData?.providers || []).map((p) => ({
		name: p.name,
		displayName: p.display_name || displayClient(p.name),
		available: Boolean(p.available),
		fileCount: Number(p.file_count) || 0,
		dataDir: p.data_dir || "",
	}));

	return {
		ok: true,
		generatedAt: now.toISOString(),
		version: String(statusData?.version || ""),
		timezone: tz,
		scope: validScope,
		stale: false,
		source: {
			binaryPath,
			cacheDb: Boolean(cacheTelemetry?.available),
			burnRate: Boolean(burnRate),
			pricing: Boolean(pricing),
		},
		cards,
		activeScope: {
			id: validScope,
			label: activeBounds.label,
			since: activeBounds.since,
			until: activeBounds.until,
			...totals,
		},
		tokenMix,
		clients,
		apiProviders,
		discoveredProviders,
		burnRate: burnRate
			? {
					active: Boolean(burnRate.active),
					activeSecs: Number(burnRate.active_secs) || 0,
					costPerHour: Number(burnRate.cost_per_hour) || 0,
					tokensPerMin: Number(burnRate.tokens_per_min) || 0,
					windowCost: Number(burnRate.window_cost) || 0,
					windowTokens: Number(burnRate.window_tokens) || 0,
					windowMinutes: Number(burnRate.window_minutes) || 60,
					formatted: String(burnRate.formatted || ""),
					todayActivePace: burnRate.today_active_pace
						? {
								active: Boolean(burnRate.today_active_pace.active),
								costPerHour: Number(burnRate.today_active_pace.cost_per_hour) || 0,
								tokensPerMin: Number(burnRate.today_active_pace.tokens_per_min) || 0,
								formatted: String(burnRate.today_active_pace.formatted || ""),
							}
						: null,
				}
			: null,
		cacheWarmth: statusData?.cache_warmth || null,
		coverage: {
			pricedCoveragePct,
			unpricedRequests,
			totalRequests,
			unpricedModels: [...new Set(models.filter(m => m.unpriced_requests > 0).map(m => m.model))],
		},
		budgets,
		velocity: {
			hourlyAvailable: Boolean(cacheTelemetry?.available),
			todayHourly: cacheTelemetry?.todayHourly || Array.from({ length: 24 }, (_, hour) => ({ hour, tokens: 0, cost: 0, requests: 0, dominantProvider: null })),
			daily14d,
		},
		topSessions: filteredSessions.slice(0, 15),
		heatmap,
		rhythm: cacheTelemetry?.rhythm || {
			available: false,
			matrix: Array.from({ length: 7 }, () => Array(24).fill(0)),
			peakHour: null,
			weekdaySharePct: 0,
			weekendSharePct: 0,
			topHours: [],
		},
		sessionShape: cacheTelemetry?.sessionShape || {
			available: false,
			sessionCount: filteredSessions.length,
			medianCost: 0,
			p90Cost: 0,
			medianRequests: 0,
			p90Requests: 0,
			avgTokens: 0,
			top3SharePct: 0,
		},
		streak,
		dailyRows,
		modelRows,
		sessionRows: filteredSessions.slice(0, 60),
		insightHint: computeInsightHint(tokenMix, clients),
		projectedScopeCost,
		warnings: [],
	};
}

export function createTokemonCollector(deps = {}) {
	const execJson = deps.execJson || defaultExecJson;
	const fetchBurnRate = deps.fetchBurnRate || defaultFetchBurnRate;
	const readCacheTelemetry = deps.readCacheTelemetry || readCacheInWorker;
	const exists = deps.exists || fs.existsSync;
	const readFile = deps.readFile || fs.readFileSync;
	const nowFn = deps.now || (() => new Date());
	const env = deps.env || process.env;
	const home = deps.home || os.homedir();
	const ttlMs = typeof deps.ttlMs === "number" ? deps.ttlMs : 15_000;

	let cachedRaw = null;
	let cachedAt = 0;
	let cachedKey = "";
	let lastGood = null;
	let inflight = null;
	let pricingCache = undefined;

	function getPricing() {
		if (pricingCache === undefined) {
			pricingCache = loadPricingLookup({ exists, readFile, env, home });
		}
		return pricingCache;
	}

	async function health(settings = {}) {
		const binaryPath = resolveBinary(settings?.tokemonPath, { exists, env, home });
		const cacheDbPath = resolveCacheDb({ exists, env, home });
		if (!binaryPath) {
			return {
				ok: false,
				binaryFound: false,
				cacheDbFound: Boolean(cacheDbPath),
				cacheDbPath: cacheDbPath || "",
				error: "tokemon executable was not found on PATH or in ~/.cargo/bin.",
			};
		}
		try {
			const v = (await execJson(binaryPath, ["--version"], 5_000)).trim();
			return {
				ok: true,
				binaryFound: true,
				binaryPath,
				version: v.replace(/^tokemon\s+/i, ""),
				cacheDbFound: Boolean(cacheDbPath),
				cacheDbPath: cacheDbPath || "",
			};
		} catch (err) {
			return {
				ok: false,
				binaryFound: true,
				binaryPath,
				cacheDbFound: Boolean(cacheDbPath),
				cacheDbPath: cacheDbPath || "",
				error: String(err?.message || err),
			};
		}
	}

	async function fetchRaw(binaryPath, settings, providers) {
		const tz = settings?.timezone === "utc" ? "utc" : "local";
		const todayYmd = dateKey(nowFn(), tz);
		const since112 = addDays(todayYmd, -111);
		const cacheDbPath = resolveCacheDb({ exists, env, home });

		const [statusR, sessionsR, discoverR, budgetR, burnR, cacheR] = await Promise.allSettled([
			execJson(binaryPath, ["status", "--json", "--offline", "-f", "daily"]),
			execJson(binaryPath, ["sessions", "--json", "--offline", "--top", "40"]),
			execJson(binaryPath, ["discover", "--json", "--offline"]),
			execJson(binaryPath, ["budget", "--json", "--offline"]),
			fetchBurnRate(binaryPath),
			readCacheTelemetry(cacheDbPath, {
				sinceYmd: since112,
				todayYmd,
				tz,
				providerFilter: Array.isArray(providers) && providers.length ? providers : null,
				pricing: getPricing(),
			}),
		]);

		const warnings = [];
		const parseSafe = (res, label) => {
			if (res.status !== "fulfilled") {
				warnings.push(`${label} failed: ${String(res.reason?.message || res.reason)}`);
				return null;
			}
			try {
				return JSON.parse(res.value);
			} catch (err) {
				warnings.push(`${label} returned invalid JSON: ${String(err?.message || err)}`);
				return null;
			}
		};

		const statusData = parseSafe(statusR, "tokemon status");
		// Status already contains the daily model breakdown on Tokemon 0.11.
		let reportData = null;
		if (!Array.isArray(statusData?.summaries)) {
			const [report] = await Promise.allSettled([
				execJson(binaryPath, ["report", "--json", "--offline", "-f", "daily", "-d", "breakdown"]),
			]);
			reportData = parseSafe(report, "tokemon report");
		}
		if (!Array.isArray(statusData?.summaries) && !Array.isArray(reportData?.summaries)) {
			throw new Error(warnings[0] || "tokemon returned no usage data");
		}
		const sessionsData = parseSafe(sessionsR, "tokemon sessions");
		const discoverData = parseSafe(discoverR, "tokemon discover");
		const budgetText = budgetR.status === "fulfilled" ? budgetR.value : "";
		const burnRate = burnR.status === "fulfilled" ? burnR.value : null;
		const cacheTelemetry = cacheR.status === "fulfilled" ? cacheR.value : { available: false };
		if (cacheR.status === "rejected" || cacheTelemetry?.reason) warnings.push("Local hourly and session data unavailable.");
		if (budgetR.status === "rejected") warnings.push("Could not load Tokemon budgets.");

		return {
			statusData,
			reportData,
			sessionsData,
			discoverData,
			budgetText,
			burnRate,
			cacheTelemetry,
			warnings,
		};
	}

	async function snapshot({ scope, providers = [], force = false, settings = {} } = {}) {
		const binaryPath = resolveBinary(settings?.tokemonPath, { exists, env, home });
		const chosenScope = ["today", "week", "month", "all"].includes(scope)
			? scope
			: ["today", "week", "month", "all"].includes(settings?.defaultScope)
				? settings.defaultScope
				: "today";
		const provKey = [...new Set(providers.map(p => String(p).trim().toLowerCase()).filter(Boolean))].sort();
		const tz = settings?.timezone === "utc" ? "utc" : "local";
		const key = JSON.stringify([binaryPath, tz, dateKey(nowFn(), tz), provKey]);

		if (!binaryPath) {
			return {
				ok: false,
				code: "not_installed",
				message: "tokemon is not installed or was not found on PATH.",
				hint: "Install tokemon with `cargo install tokemon`, or set its path in Tokemon settings.",
			};
		}

		const nowMs = nowFn().getTime();
		let raw = cachedRaw;
		const staleCache = !raw || cachedKey !== key || nowMs - cachedAt > ttlMs || force;

		if (staleCache) {
			try {
				if (!inflight || inflight.key !== key) {
					const p = fetchRaw(binaryPath, settings, provKey).finally(() => {
						if (inflight?.promise === p) inflight = null;
					});
					inflight = { key, promise: p };
				}
				raw = await inflight.promise;
				cachedRaw = raw;
				cachedKey = key;
				cachedAt = nowFn().getTime();
			} catch (err) {
				const reason = String(err?.message || err);
				if (lastGood && cachedKey === key && lastGood.scope === chosenScope) {
					return {
						...lastGood,
						stale: true,
						staleReason: reason,
					};
				}
				return {
					ok: false,
					code: "exec_failed",
					binary: binaryPath,
					message: `Could not read usage from tokemon: ${reason}`,
					hint: "Run `tokemon doctor` in a terminal to check local logs and cache permissions.",
				};
			}
		}

		const snap = normalizeSnapshot({
			...raw,
			pricing: getPricing(),
			settings,
			scope: chosenScope,
			providers,
			now: nowFn(),
			binaryPath,
		});
		snap.warnings = raw.warnings || [];
		lastGood = snap;
		return snap;
	}

	return { snapshot, health };
}
