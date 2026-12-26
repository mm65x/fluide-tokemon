// Token usage: customizable tiled dashboard for the side panel (⌘⌥T) and its own sidebar page.
// Reaches core only through window.fluide; unloads cleanly with no reload (P-111).
// Reuses fluide.arrange (drag/drop & dividers), fluide.usageLeft (subscription limits),
// fluide.lib.stored (persistent layouts per surface), and fluide.session (open matching conversations).
(() => {
	const ID = "tokemon";
	const APP_TITLE = "Token usage";
	const F = window.fluide;
	if (!F) return;
	const me = F.plugin?.(ID);
	const bridge = me?.bridge;
	const esc = (s) => (F.lib?.escapeHTML ? F.lib.escapeHTML(String(s ?? "")) : String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
	const icon = (name, cls = "li") => (F.ui?.icon ? F.ui.icon(name, cls) : "");
	const cssEscape = (s) => (typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(String(s)) : String(s).replace(/["\\]/g, "\\$&"));
	const timeAgo = (isoOrMs) => {
		if (isoOrMs == null || isoOrMs === "") return "";
		const ts = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
		if (!Number.isFinite(ts) || ts <= 0) return "";
		if (F.lib?.timeAgo) return F.lib.timeAgo(ts);
		const secs = Math.max(0, Math.round((Date.now() - ts) / 1000));
		if (secs < 60) return `${secs}s ago`;
		if (secs < 3600) return `${Math.round(secs / 60)}m ago`;
		return `${Math.round(secs / 3600)}h ago`;
	};
	const fmtCost = (usd) => {
		const v = Number(usd) || 0;
		if (v >= 1000) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
		if (v >= 1) return `$${v.toFixed(2)}`;
		if (v >= 0.01) return `$${v.toFixed(3)}`;
		if (v > 0) return `$${v.toFixed(4)}`;
		return "$0.00";
	};
	const fmtTok = (n) => {
		const v = Number(n) || 0;
		if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
		if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
		if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
		return String(Math.round(v));
	};
	const fmtPct = (n) => `${(Number(n) || 0).toFixed(1)}%`;
	const fmtDur = (secs) => {
		const s = Math.max(0, Math.round(Number(secs) || 0));
		if (s < 60) return `${s}s`;
		const m = Math.floor(s / 60);
		if (m < 60) return `${m}m`;
		return `${Math.floor(m / 60)}h ${m % 60}m`;
	};
	const provColorClass = (prov) => {
		const k = String(prov || "").toLowerCase();
		if (k.includes("antigravity") || k.includes("google")) return "var(--accent)";
		if (k.includes("claude") || k.includes("anthropic")) return "var(--warn)";
		if (k.includes("codex") || k.includes("openai")) return "var(--ok)";
		if (k.includes("pi-agent") || k.includes("pi agent")) return "var(--merged)";
		if (k.includes("opencode")) return "var(--green)";
		return "var(--muted)";
	};
	const barFillCls = (idx) => `p${idx % 5}`;
	const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
	const CARD_DEFS = [
		{ id: "today", label: "Today" },
		{ id: "week", label: "This Week" },
		{ id: "month", label: "This Month" },
		{ id: "all", label: "All Time" },
	];
	const TILE_DEFS = [
		{ id: "ribbon", label: "Burn & warmth" },
		{ id: "table", label: "Usage breakdown" },
		{ id: "mix", label: "Cache & token mix" },
		{ id: "breakdown", label: "Breakdown" },
		{ id: "pace", label: "Pace & forecast" },
		{ id: "velocity", label: "Velocity" },
		{ id: "explorer", label: "Explorer" },
		{ id: "rhythm", label: "24×7 activity" },
		{ id: "quotas", label: "Subscription limits" },
	];
	const TILE_LABEL = Object.fromEntries(TILE_DEFS.map((d) => [d.id, d.label]));
	const VALID_TILE_IDS = new Set(TILE_DEFS.map((d) => d.id));

	const MAX_BAND_DEPTH = 2;
	const MIN_BAND_HEIGHT = 120;
	const MAX_BAND_HEIGHT = 1200;
	const MIN_SHARE = 0.14;
	const MIN_WIDTH_PCT = 35;
	const MIN_PANE_W = 160;
	const MIN_PANE_H = 110;

	// ---------- Pure split-tree band helpers (modeled on side-panel's rpanel.js) ----------
	const cloneObj = (o) => JSON.parse(JSON.stringify(o));
	const isSplit = (n) => Boolean(n && typeof n === "object" && !Array.isArray(n) && (n.d === "row" || n.d === "col") && Array.isArray(n.k));
	const roundShare = (v) => +Number(v).toFixed(4);
	const leavesOf = (n) => (n == null ? [] : isSplit(n) ? n.k.flatMap(leavesOf) : [n]);

	function normNode(n, seen = new Set()) {
		if (typeof n === "string") {
			if (!VALID_TILE_IDS.has(n) || seen.has(n)) return null;
			seen.add(n);
			return n;
		}
		if (!isSplit(n)) return null;
		const k = [];
		const s = [];
		n.k.forEach((c, i) => {
			const x = normNode(c, seen);
			if (x == null) return;
			const rawShare = Number(n.s?.[i]);
			const share = Number.isFinite(rawShare) && rawShare > 0 ? rawShare : 1 / Math.max(1, n.k.length);
			if (isSplit(x) && x.d === n.d) {
				x.k.forEach((cc, j) => {
					k.push(cc);
					s.push(share * x.s[j]);
				});
			} else {
				k.push(x);
				s.push(share);
			}
		});
		if (!k.length) return null;
		if (k.length === 1) return k[0];
		const sum = s.reduce((a, b) => a + b, 0) || 1;
		return { d: n.d, k, s: s.map((v) => roundShare(v / sum)) };
	}

	const mapLeaves = (n, fn) => {
		if (n == null) return null;
		if (isSplit(n)) return { d: n.d, k: n.k.map((c) => mapLeaves(c, fn)), s: [...n.s] };
		return fn(n);
	};

	const depthOf = (n, id, d = 0) => (isSplit(n) ? Math.max(-1, ...n.k.map((c) => depthOf(c, id, d + 1))) : n === id ? d : -1);

	const parentDir = (n, id) => {
		if (!isSplit(n)) return null;
		if (n.k.includes(id)) return n.d;
		for (const c of n.k) {
			const hit = parentDir(c, id);
			if (hit) return hit;
		}
		return null;
	};

	const nodeAt = (root, path) => {
		let cur = root;
		for (const idx of path) {
			if (!isSplit(cur) || !cur.k[idx]) return null;
			cur = cur.k[idx];
		}
		return cur;
	};

	function findTilePath(node, id, path = []) {
		if (!isSplit(node)) return node === id ? path : null;
		for (let i = 0; i < node.k.length; i++) {
			const hit = findTilePath(node.k[i], id, [...path, i]);
			if (hit) return hit;
		}
		return null;
	}

	function findTileBand(bands, id) {
		for (let bandIdx = 0; bandIdx < bands.length; bandIdx++) {
			const path = findTilePath(bands[bandIdx].node, id, []);
			if (path) {
				const parentPath = path.slice(0, -1);
				const childIdx = path.length ? path[path.length - 1] : 0;
				return { bandIdx, path, parentPath, childIdx };
			}
		}
		return null;
	}

	/** Find nearest ancestor split of direction `dir` (and optionally one that has a next sibling below for Y corner resize). */
	function findAncestorSplit(bandNode, path, dir, { requireNextSibling = false } = {}) {
		for (let len = path.length - 1; len >= 0; len--) {
			const parentPath = path.slice(0, len);
			const childIdx = path[len];
			const split = nodeAt(bandNode, parentPath);
			if (isSplit(split) && split.d === dir) {
				if (!requireNextSibling || childIdx < split.k.length - 1) {
					return { parentPath, childIdx, split };
				}
			}
		}
		return null;
	}

	function removeTileFromBands(bands, id) {
		const out = [];
		for (const b of bands) {
			const pruned = normNode(mapLeaves(b.node, (leaf) => (leaf === id ? null : leaf)));
			if (!pruned) continue;
			const nextBand = { node: pruned };
			if (Number.isFinite(b.height) && b.height >= MIN_BAND_HEIGHT) nextBand.height = Math.min(MAX_BAND_HEIGHT, Math.round(b.height));
			if (!isSplit(pruned) && Number.isFinite(b.widthPct) && b.widthPct >= MIN_WIDTH_PCT && b.widthPct < 100) {
				nextBand.widthPct = Math.round(b.widthPct);
			}
			out.push(nextBand);
		}
		return out;
	}

	function splitTileInBand(bandNode, srcId, targetId, edge) {
		if (!bandNode || !srcId || !targetId || srcId === targetId) return null;
		const d = edge === "left" || edge === "right" ? "row" : "col";
		const before = edge === "left" || edge === "top";
		const loc = findTilePath(bandNode, targetId);
		if (!loc) return null;

		if (parentDir(bandNode, targetId) === d) {
			const cloned = cloneObj(bandNode);
			const parentPath = loc.slice(0, -1);
			const childIdx = loc[loc.length - 1];
			const parent = nodeAt(cloned, parentPath);
			if (!isSplit(parent)) return null;
			const targetShare = Number(parent.s[childIdx]) || 1 / parent.k.length;
			const half = targetShare / 2;
			const insertAt = before ? childIdx : childIdx + 1;
			parent.s[childIdx] = half;
			parent.k.splice(insertAt, 0, srcId);
			parent.s.splice(insertAt, 0, half);
			return normNode(cloned);
		}

		if (depthOf(bandNode, targetId) >= MAX_BAND_DEPTH) return null;
		const replacement = before ? { d, k: [srcId, targetId], s: [0.5, 0.5] } : { d, k: [targetId, srcId], s: [0.5, 0.5] };
		return normNode(mapLeaves(bandNode, (leaf) => (leaf === targetId ? replacement : leaf)));
	}

	function swapTilesInBands(bands, aId, bId) {
		if (!aId || !bId || aId === bId) return bands;
		return bands.map((b) => ({
			...b,
			node: mapLeaves(b.node, (leaf) => (leaf === aId ? bId : leaf === bId ? aId : leaf)),
		}));
	}

	function canSplitInBand(bandNode, targetId, edge) {
		if (!bandNode || !targetId) return false;
		const d = edge === "left" || edge === "right" ? "row" : "col";
		if (parentDir(bandNode, targetId) === d) return true;
		return depthOf(bandNode, targetId) < MAX_BAND_DEPTH;
	}

	function moveTile(layout, srcId, targetId, zone) {
		if (!srcId || !targetId || srcId === targetId) return layout;
		const next = cloneObj(layout);
		const origSrc = findTileBand(next.bands, srcId);
		const origTarget = findTileBand(next.bands, targetId);
		if (!origSrc || !origTarget) return layout;

		if (zone === "swap") {
			next.bands = swapTilesInBands(next.bands, srcId, targetId);
			return next;
		}

		const targetWasMulti = isSplit(next.bands[origTarget.bandIdx].node);
		const bands = removeTileFromBands(next.bands, srcId);
		const tgt = findTileBand(bands, targetId);
		if (!tgt) {
			bands.push({ node: srcId });
			next.bands = bands;
			return next;
		}

		if (zone === "band-above" || zone === "band-below") {
			const insertAt = zone === "band-above" ? tgt.bandIdx : tgt.bandIdx + 1;
			bands.splice(insertAt, 0, { node: srcId });
			next.bands = bands;
			return next;
		}

		if (zone === "left" || zone === "right") {
			const split = splitTileInBand(bands[tgt.bandIdx].node, srcId, targetId, zone);
			if (split) {
				bands[tgt.bandIdx].node = split;
				delete bands[tgt.bandIdx].widthPct;
			} else {
				const insertAt = zone === "left" ? tgt.bandIdx : tgt.bandIdx + 1;
				bands.splice(insertAt, 0, { node: srcId });
			}
			next.bands = bands;
			return next;
		}

		if (zone === "top" || zone === "bottom") {
			if (targetWasMulti) {
				const split = splitTileInBand(bands[tgt.bandIdx].node, srcId, targetId, zone);
				if (split) {
					bands[tgt.bandIdx].node = split;
					delete bands[tgt.bandIdx].widthPct;
					next.bands = bands;
					return next;
				}
			}
			const insertAt = zone === "top" ? tgt.bandIdx : tgt.bandIdx + 1;
			bands.splice(insertAt, 0, { node: srcId });
			next.bands = bands;
			return next;
		}

		return layout;
	}

	function moveTileToOwnBand(layout, tileId, { before = false } = {}) {
		const next = cloneObj(layout);
		const loc = findTileBand(next.bands, tileId);
		if (!loc || !isSplit(next.bands[loc.bandIdx].node)) return layout;
		const origIdx = loc.bandIdx;
		next.bands = removeTileFromBands(next.bands, tileId);
		const insertAt = before ? origIdx : Math.min(next.bands.length, origIdx + 1);
		next.bands.splice(insertAt, 0, { node: tileId });
		return next;
	}

	function insertTileAsBand(layout, tileId, insertIdx) {
		const next = cloneObj(layout);
		const orig = findTileBand(next.bands, tileId);
		if (!orig) return layout;
		let idx = Math.max(0, Math.min(next.bands.length, insertIdx));
		if (orig.bandIdx < idx && !isSplit(next.bands[orig.bandIdx].node)) idx -= 1;
		next.bands = removeTileFromBands(next.bands, tileId);
		idx = Math.max(0, Math.min(next.bands.length, idx));
		next.bands.splice(idx, 0, { node: tileId });
		return next;
	}

	function shiftSplitShare(split, childIdx, delta) {
		if (!isSplit(split) || !split.k[childIdx] || !split.k[childIdx + 1]) return false;
		const pair = split.s[childIdx] + split.s[childIdx + 1];
		const min = Math.min(MIN_SHARE, pair / 2);
		const nextA = Math.max(min, Math.min(pair - min, split.s[childIdx] + delta));
		const nextB = pair - nextA;
		if (Math.abs(nextA - split.s[childIdx]) < 0.0005) return false;
		split.s[childIdx] = roundShare(nextA);
		split.s[childIdx + 1] = roundShare(nextB);
		return true;
	}

	function equalizeSplitShares(split) {
		if (!isSplit(split) || !split.k.length) return false;
		const eq = roundShare(1 / split.k.length);
		split.s = split.k.map(() => eq);
		return true;
	}

	const defaultLayout = (inPanel) =>
		inPanel
			? {
					v: 2,
					cards: { today: true, week: true, month: true, all: true },
					bands: [
						{ node: "ribbon" },
						{ node: "quotas" },
						{ node: "table" },
						{ node: "mix" },
						{ node: "breakdown" },
						{ node: "pace" },
						{ node: "velocity" },
						{ node: "explorer" },
						{ node: "rhythm" },
					],
					hidden: [],
				}
			: {
					v: 2,
					cards: { today: true, week: true, month: true, all: true },
					bands: [
						{ node: "ribbon" },
						{
							node: {
								d: "row",
								k: ["table", { d: "col", k: ["mix", "pace"], s: [0.46, 0.54] }],
								s: [0.58, 0.42],
							},
						},
						{ node: { d: "row", k: ["breakdown", "quotas"], s: [0.52, 0.48] } },
						{ node: { d: "row", k: ["velocity", "explorer"], s: [0.48, 0.52] } },
						{ node: "rhythm" },
					],
					hidden: [],
				};

	function migrateV1Rows(rawRows) {
		const bands = [];
		for (const row of rawRows) {
			if (!row || !Array.isArray(row.tiles) || !row.tiles.length) continue;
			const tiles = row.tiles.filter((t) => t && VALID_TILE_IDS.has(t.id));
			if (!tiles.length) continue;
			if (tiles.length === 1) {
				const t = tiles[0];
				const b = { node: t.id };
				const h = Number(t.height);
				const wp = Number(t.widthPct);
				if (Number.isFinite(h) && h >= MIN_BAND_HEIGHT) b.height = Math.min(MAX_BAND_HEIGHT, Math.round(h));
				if (Number.isFinite(wp) && wp >= MIN_WIDTH_PCT && wp < 100) b.widthPct = Math.round(wp);
				bands.push(b);
			} else {
				const grows = tiles.map((t) => {
					const g = Number(t.grow);
					return Number.isFinite(g) && g > 0 ? g : 1;
				});
				const sum = grows.reduce((a, b) => a + b, 0) || 1;
				const b = {
					node: { d: "row", k: tiles.map((t) => t.id), s: grows.map((g) => roundShare(g / sum)) },
				};
				const heights = tiles.map((t) => Number(t.height)).filter((h) => Number.isFinite(h) && h >= MIN_BAND_HEIGHT);
				if (heights.length) b.height = Math.min(MAX_BAND_HEIGHT, Math.round(Math.max(...heights)));
				bands.push(b);
			}
		}
		return bands;
	}

	function sanitizeLayout(raw, inPanel) {
		const base = defaultLayout(inPanel);
		if (!raw || typeof raw !== "object") return base;
		const cards = { ...base.cards };
		if (raw.cards && typeof raw.cards === "object") {
			for (const def of CARD_DEFS) {
				if (typeof raw.cards[def.id] === "boolean") cards[def.id] = raw.cards[def.id];
			}
		}
		const hidden = new Set(Array.isArray(raw.hidden) ? raw.hidden.filter((id) => VALID_TILE_IDS.has(id)) : []);
		const seen = new Set(hidden);

		const sourceBands = Array.isArray(raw.bands)
			? raw.bands
			: Array.isArray(raw.rows)
				? migrateV1Rows(raw.rows)
				: base.bands;

		const bands = [];
		for (const rawBand of sourceBands) {
			if (!rawBand || typeof rawBand !== "object") continue;
			const node = normNode(rawBand.node, seen);
			if (!node) continue;
			const band = { node };
			const h = Number(rawBand.height);
			if (Number.isFinite(h) && h >= MIN_BAND_HEIGHT) band.height = Math.min(MAX_BAND_HEIGHT, Math.round(h));
			const wp = Number(rawBand.widthPct);
			if (!isSplit(node) && Number.isFinite(wp) && wp >= MIN_WIDTH_PCT && wp < 100) band.widthPct = Math.round(wp);
			bands.push(band);
		}
		// Any newly introduced tile not yet seen or hidden gets appended so upgrades never lose tiles
		for (const def of TILE_DEFS) {
			if (!seen.has(def.id)) {
				bands.push({ node: def.id });
				seen.add(def.id);
			}
		}
		return { v: 2, cards, bands, hidden: [...hidden] };
	}

	function createLayoutStore(key, inPanel) {
		const fallbackStore = () => ({
			get() {
				try {
					const s = localStorage.getItem(key);
					return s ? JSON.parse(s) : undefined;
				} catch {
					return undefined;
				}
			},
			update(fn) {
				const next = fn(this.get());
				try {
					if (next === undefined) localStorage.removeItem(key);
					else localStorage.setItem(key, JSON.stringify(next));
				} catch {}
				return next;
			},
			on() {
				return () => {};
			},
		});
		const store = F.lib?.stored ? F.lib.stored(key) : fallbackStore();
		return {
			get: () => sanitizeLayout(store.get(), inPanel),
			save: (next) => {
				const clean = sanitizeLayout(next, inPanel);
				store.update(() => clean);
				return clean;
			},
			update: (fn) => store.update((cur) => sanitizeLayout(fn(sanitizeLayout(cur, inPanel)), inPanel)),
			reset: () => {
				const clean = defaultLayout(inPanel);
				store.update(() => clean);
				return clean;
			},
			on: (fn) => store.on(() => fn(sanitizeLayout(store.get(), inPanel))),
		};
	}

	const setting = (k, fallback) => {
		try {
			const v = me?.settings?.get?.(k);
			return v === undefined ? fallback : v;
		} catch {
			return fallback;
		}
	};

	const state = {
		scope: ["today", "week", "month", "all"].includes(setting("defaultScope", "today")) ? setting("defaultScope", "today") : "today",
		metric: setting("metricMode", "cost") === "tokens" ? "tokens" : "cost",
		showCompare: setting("showCompare", true) !== false,
		showWarmth: setting("showCacheWarmth", true) !== false,
		breakdownTab: "clients",
		velocityTab: "today",
		velocityTabUserPicked: false,
		explorerTab: "sessions",
		tableTab: "models",
		sortCol: setting("metricMode", "cost") === "tokens" ? "tokens" : "cost",
		sortDir: "desc",
		search: "",
		providers: [],
		selectedDate: null,
		inspect: null,
		snap: null,
		loading: false,
		loadStartedAt: 0,
		error: null,
		usageLeft: null,
	};

	const instances = new Set();
	let refreshTimer = null;
	let disposed = false;
	let requestId = 0;
	let unsubUsageLeft = null;

	const parseUsageLeft = () => {
		const reader = F.usageLeft?.reading;
		if (!reader || typeof reader.get !== "function") return null;
		try {
			const raw = reader.get();
			const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
			return parsed && Array.isArray(parsed.logins) ? parsed : null;
		} catch {
			return null;
		}
	};

	const bindUsageLeft = () => {
		const reader = F.usageLeft?.reading;
		if (!reader || unsubUsageLeft) return;
		state.usageLeft = parseUsageLeft();
		if (typeof reader.subscribe === "function") {
			try {
				unsubUsageLeft = reader.subscribe(() => {
					state.usageLeft = parseUsageLeft();
					renderAll();
				});
			} catch {}
		}
	};

	const clearRefreshTimer = () => {
		if (refreshTimer) {
			clearInterval(refreshTimer);
			refreshTimer = null;
		}
	};

	const anyVisible = () => {
		for (const inst of instances) {
			if (inst.visible()) return true;
		}
		return false;
	};

	const scheduleRefresh = () => {
		clearRefreshTimer();
		const secs = Number(setting("refreshSeconds", 60));
		if (!Number.isFinite(secs) || secs <= 0) return;
		refreshTimer = setInterval(() => {
			if (!disposed && anyVisible()) void loadSnapshot({ force: false });
		}, Math.max(15, secs) * 1000);
	};

	const renderAll = () => {
		for (const inst of instances) inst.render();
	};

	const tableRows = (snap) => {
		if (!snap) return [];
		return state.tableTab === "daily" ? snap.dailyRows || [] : state.tableTab === "sessions" ? snap.sessionRows || [] : snap.modelRows || [];
	};

	const itemKey = (tab, r) => {
		if (!r) return "";
		if (tab === "daily") return String(r.date || "");
		if (tab === "sessions") return String(r.sessionId || `${r.client || ""}::${r.date || ""}::${r.model || ""}`);
		return String(r.key || `${r.client || ""}::${r.rawModel || r.model || ""}`);
	};

	const matchFluideSession = (sessionId) => {
		if (!sessionId || typeof F.session?.list !== "function") return null;
		try {
			const list = F.session.list() || [];
			return list.find((s) => s && (s.id === sessionId || sessionId.includes(s.id))) || null;
		} catch {
			return null;
		}
	};

	async function loadSnapshot({ force = false } = {}) {
		if (!bridge?.snapshot) {
			state.error = { code: "no_bridge", message: "The Token usage bridge is not available in this window." };
			renderAll();
			return;
		}
		const request = ++requestId;
		state.loading = true;
		state.loadStartedAt = Date.now();
		renderAll();
		try {
			const res = await bridge.snapshot({
				scope: state.scope,
				providers: state.providers,
				force,
			});
			if (disposed || request !== requestId) return;
			if (!res || res.ok === false) {
				state.error = res || { code: "unknown", message: "Could not read token usage data." };
			} else {
				state.snap = res;
				state.error = null;
				if (!state.velocityTabUserPicked && state.velocityTab === "today" && !res.velocity?.hourlyAvailable && (res.velocity?.daily14d || []).length > 0) {
					state.velocityTab = "daily14d";
				}
			}
		} catch (err) {
			if (disposed || request !== requestId) return;
			state.error = { code: "invoke_error", message: String(err?.message || err) };
		} finally {
			if (request === requestId) state.loading = false;
			if (!disposed) renderAll();
		}
	}

	const formatDelta = (card, useTokens) => {
		const cmp = card.comparison;
		if (!cmp) return { text: "—", cls: "" };
		if (cmp.isNew && !useTokens) return { text: `▲ new (+${fmtCost(card.cost)})`, cls: "new" };
		const pct = useTokens ? cmp.tokensDeltaPct : cmp.costDeltaPct;
		if (pct == null) return { text: "—", cls: "" };
		const rounded = Math.round(pct);
		if (Math.abs(rounded) < 1) return { text: "· 0%", cls: "" };
		const sign = rounded > 0 ? "+" : "";
		const arrow = rounded > 0 ? "▲" : "▼";
		const cls = rounded > 0 ? "up" : "down";
		return { text: `${arrow} ${sign}${rounded}%`, cls };
	};

	const buildSparklineSvg = (values, active) => {
		const arr = Array.isArray(values) && values.length ? values : [0];
		const max = Math.max(...arr, 1);
		const w = 120;
		const h = 20;
		const step = arr.length > 1 ? w / (arr.length - 1) : w;
		const pts = arr.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
		const stroke = active ? "var(--accent)" : "var(--muted)";
		return `<svg class="tk-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/></svg>`;
	};

	const buildVelocitySvg = (items, useTokens, labelFn) => {
		const max = Math.max(...items.map((x) => (useTokens ? x.tokens : x.cost)), 1e-9);
		const w = 420;
		const h = 132;
		const padL = 42;
		const padR = 8;
		const padT = 10;
		const padB = 22;
		const pw = w - padL - padR;
		const ph = h - padT - padB;
		const n = Math.max(1, items.length);
		const bw = pw / n;
		const gap = Math.max(1.5, Math.min(4, bw * 0.22));
		let out = `<svg class="tk-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Usage velocity bar chart">`;
		for (let i = 0; i <= 2; i++) {
			const y = padT + (ph * i) / 2;
			const val = max * (1 - i / 2);
			const lbl = i === 2 ? "0" : useTokens ? fmtTok(val) : fmtCost(val);
			out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-dasharray="${i === 2 ? "" : "2 3"}"/>`;
			out += `<text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="9.5" font-family="var(--mono)">${esc(lbl)}</text>`;
		}
		items.forEach((item, i) => {
			const val = useTokens ? item.tokens : item.cost;
			const bh = val > 0 ? Math.max(2, (val / max) * ph) : 0;
			const x = padL + i * bw + gap / 2;
			const y = padT + ph - bh;
			const fill = item.dominantProvider ? provColorClass(item.dominantProvider) : "var(--accent)";
			const tip = esc(labelFn(item));
			const dateAttr = item.date ? ` data-vdate="${esc(item.date)}" tabindex="0" role="button" aria-label="Filter ${esc(item.date)}"` : "";
			const selStroke = item.date && state.selectedDate === item.date ? ' stroke="var(--fg)" stroke-width="1.5"' : "";
			out += `<rect class="tk-bar-hit" x="${x.toFixed(1)}" y="${padT}" width="${Math.max(2, bw - gap).toFixed(1)}" height="${ph}" fill="transparent" data-tip="${tip}"${dateAttr}/>`;
			if (bh > 0) {
				out += `<rect class="tk-bar-hit" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, bw - gap).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${fill}" data-tip="${tip}"${dateAttr}${selStroke}/>`;
			}
		});
		const tickIdx = items.length >= 14 ? [0, Math.floor(items.length / 2), items.length - 1] : [0, items.length - 1];
		for (const idx of [...new Set(tickIdx)]) {
			const it = items[idx];
			if (!it) continue;
			const tx = padL + idx * bw + bw / 2;
			const tLabel = it.date ? it.date.slice(5) : `${String(it.hour).padStart(2, "0")}h`;
			out += `<text x="${tx.toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--muted)" font-size="9.5" font-family="var(--mono)">${esc(tLabel)}</text>`;
		}
		out += "</svg>";
		return out;
	};

	const buildHeatmapSvg = (days, useTokens) => {
		const max = Math.max(...days.map((d) => (useTokens ? d.tokens : d.cost)), 1e-9);
		const cols = 16;
		const cell = 13;
		const gap = 3;
		const w = 28 + cols * (cell + gap);
		const h = 7 * (cell + gap) + 18;
		let out = `<svg class="tk-heatmap-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="16-week usage heatmap">`;
		["M", "", "W", "", "F", "", "S"].forEach((lbl, r) => {
			if (lbl) out += `<text x="2" y="${r * (cell + gap) + 10}" fill="var(--muted)" font-size="9" font-family="var(--mono)">${lbl}</text>`;
		});
		days.forEach((d, idx) => {
			const col = Math.floor(idx / 7);
			const row = d.weekday ?? idx % 7;
			const val = useTokens ? d.tokens : d.cost;
			let fill = "var(--code)";
			if (val > 0) {
				const ratio = val / max;
				const pct = ratio > 0.72 ? 95 : ratio > 0.45 ? 68 : ratio > 0.2 ? 42 : 22;
				fill = `color-mix(in srgb, var(--accent) ${pct}%, var(--code))`;
			}
			const sel = state.selectedDate === d.date ? " sel" : "";
			const tip = esc(`${d.date}\n${fmtCost(d.cost)} · ${fmtTok(d.tokens)} tok · ${d.requests} reqs${d.dominantProvider ? `\nLead: ${d.dominantProvider}` : ""}\nClick to filter`);
			out += `<rect class="tk-hm-cell${sel}" tabindex="0" role="button" aria-label="Filter ${esc(d.date)}" x="${22 + col * (cell + gap)}" y="${row * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}" data-hmdate="${esc(d.date)}" data-tip="${tip}"/>`;
		});
		out += `<text x="22" y="${h - 4}" fill="var(--muted)" font-size="9" font-family="var(--mono)">${esc(days[0]?.date?.slice(5) || "")}</text>`;
		out += `<text x="${w - 4}" y="${h - 4}" text-anchor="end" fill="var(--muted)" font-size="9" font-family="var(--mono)">${esc(days[days.length - 1]?.date?.slice(5) || "")}</text>`;
		out += "</svg>";
		return out;
	};

	const activeMix = (snap) => {
		if (!state.inspect) return snap.tokenMix;
		const x = state.inspect.data;
		const total = Number(x.totalTokens) || (x.input || 0) + (x.output || 0) + (x.cacheRead || 0) + (x.cacheWrite || 0) + (x.thinking || 0);
		const hitDen = (x.input || 0) + (x.cacheRead || 0) + (x.cacheWrite || 0);
		return {
			input: x.input || 0,
			cacheRead: x.cacheRead || 0,
			cacheWrite: x.cacheWrite || 0,
			output: x.output || 0,
			thinking: x.thinking || 0,
			totalTokens: total,
			totalCost: x.cost || 0,
			totalRequests: x.requests || 0,
			unpricedRequests: x.unpricedRequests || 0,
			cacheHitPct: hitDen > 0 ? ((x.cacheRead || 0) / hitDen) * 100 : 0,
			cacheSavingsUsd: null,
			outputPerInput: x.input > 0 ? (x.output || 0) / x.input : 0,
			cachePerInput: x.input > 0 ? (x.cacheRead || 0) / x.input : 0,
			avgTokensPerReq: x.requests > 0 ? Math.round(total / x.requests) : 0,
			avgCostPerReq: x.requests > 0 ? (x.cost || 0) / x.requests : 0,
		};
	};

	const renderSummaryHtml = (snap, useTokens, layout) => {
		const visible = (snap.cards || []).filter((c) => layout.cards[c.id] !== false);
		if (!visible.length) {
			return `<div class="tk-cards-empty"><span>Summary cards are hidden.</span><button type="button" class="btn quiet tk-tool-btn" data-show-all-cards="1">Show cards</button></div>`;
		}
		const countCls = visible.length <= 3 ? ` tk-card-count-${visible.length}` : "";
		return `<section class="tk-cards${countCls}" aria-label="Usage summary scopes">${visible
			.map((c) => {
				const active = state.scope === c.id;
				const primary = useTokens ? fmtTok(c.tokens) : fmtCost(c.cost);
				const secondary = useTokens ? `${c.requests.toLocaleString("en-US")} req` : `${fmtTok(c.tokens)} tok`;
				const trendCls = c.trend > 0 ? "up" : c.trend < 0 ? "down" : "flat";
				const trendSym = c.trend > 0 ? "↑" : c.trend < 0 ? "↓" : "→";
				const delta = state.showCompare && c.comparison ? formatDelta(c, useTokens) : null;
				return `<div class="tk-card-wrap">
					<button type="button" class="tk-card${active ? " active" : ""}" data-scope="${esc(c.id)}" aria-pressed="${active}">
						<span class="tk-card-top">
							<span class="tk-card-top-left">
								<span class="tk-card-label">${esc(c.label)}</span>
								<span class="tk-trend ${trendCls}" aria-hidden="true">${trendSym}</span>
							</span>
						</span>
						<span class="tk-card-val">${esc(primary)}</span>
						<span class="tk-card-sub">
							<span>${esc(secondary)}</span>
							${delta ? `<span class="tk-delta ${delta.cls}">${esc(delta.text)}</span>` : ""}
						</span>
						${buildSparklineSvg(c.sparkline, active)}
					</button>
					<button type="button" class="tk-card-hide" data-hide-card="${esc(c.id)}" title="Hide ${esc(c.label)} card" aria-label="Hide ${esc(c.label)} card">${icon("x", "li")}</button>
				</div>`;
			})
			.join("")}</section>`;
	};

	const renderRibbonContent = (snap) => {
		if (!state.showWarmth) return `<div class="tk-quiet" style="padding:8px 10px">Burn rate &amp; cache warmth strip is turned off in settings.</div>`;
		const items = [];
		if (snap.burnRate) {
			const br = snap.burnRate;
			items.push(`<div class="tk-ribbon-item" data-tip="${esc(`Rolling ${br.windowMinutes}m burn rate\n${fmtCost(br.windowCost)} · ${fmtTok(br.windowTokens)} tok${br.todayActivePace ? `\nToday active pace: ${br.todayActivePace.formatted}` : ""}`)}">
				<span class="tk-ribbon-k">${icon("activity")}<span>Burn (60m)</span></span>
				<span class="tk-ribbon-v">${esc(br.formatted || "idle")}</span>
			</div>`);
		}
		if (snap.cacheWarmth) {
			const cw = snap.cacheWarmth;
			const cool = Number(cw.remaining_secs) < 90;
			items.push(`<div class="tk-ribbon-item" data-tip="${esc(`Warm cache: ${cw.provider} · ${cw.model}\nTTL tier: ${cw.ttl_tier} (${cw.warm_session_count || 1} warm session(s))\nRebuild cost if expired: ${fmtCost(cw.rebuild_cost_usd)}`)}">
				<span class="tk-ribbon-k"><span class="tk-warm-dot${cool ? " cool" : ""}" aria-hidden="true"></span><span>Cache warm</span></span>
				<span class="tk-ribbon-v">${esc(`${fmtTok(cw.warm_tokens)} · ${fmtDur(cw.remaining_secs)}`)}</span>
			</div>`);
		}
		if (snap.coverage) {
			const cov = snap.coverage;
			const unp = Number(cov.unpricedRequests) || 0;
			const tip = unp > 0 ? `${unp.toLocaleString("en-US")} unpriced requests (${(cov.unpricedModels || []).slice(0, 6).join(", ")})` : "Every request has pricing coverage.";
			items.push(`<div class="tk-ribbon-item" data-tip="${esc(tip)}">
				<span class="tk-ribbon-k">${icon("check")}<span>Priced</span></span>
				<span class="tk-ribbon-v">${esc(`${cov.pricedCoveragePct.toFixed(1)}%${unp > 0 ? ` · ${fmtTok(unp)} unp` : ""}`)}</span>
			</div>`);
		}
		if (!items.length) return `<div class="tk-quiet" style="padding:8px 10px">No live burn or warmth readings available right now.</div>`;
		return `<section class="tk-ribbon" aria-label="Live burn rate and cache warmth">${items.join("")}</section>`;
	};

	const renderQuotasBody = () => {
		const ul = state.usageLeft;
		if (!F.usageLeft?.reading) {
			return `<div class="tk-quiet">Subscription limits reuse fluide's <a class="tk-link" href="fluide://plugins/usage-left">Usage left</a> plugin. Enable it to see 5-hour and weekly quotas here.</div>`;
		}
		const logins = (ul?.logins || []).filter((l) => !/ on /.test(String(l.id || "")));
		if (!logins.length) {
			return `<div class="tk-quiet">No subscription readings yet. Send a message with Claude, Codex, or Antigravity to read its limit automatically.</div>`;
		}
		return `<div class="tk-quota-group">${logins
			.map((l) => {
				if (l.notRead) {
					return `<div class="tk-budget"><div class="tk-quota-head"><strong>${esc(l.name)}</strong><span class="tk-quiet">not read yet</span></div><div class="tk-quiet">${esc(l.why || "")}</div></div>`;
				}
				const wins = l.windows || [];
				const readAge = l.readAt ? `read ${timeAgo(l.readAt)}` : l.read || "";
				return `<div class="tk-budget">
					<div class="tk-quota-head"><strong>${esc(l.name)}</strong><span class="tk-quiet">${esc(readAge)}</span></div>
					${wins
						.map((w) => {
							if (w.state === "passed") {
								return `<div class="tk-quiet">${esc(w.label)}: reset, not read since</div>`;
							}
							const low = Number(w.percentLeft) < 20;
							const usedPct = Math.max(0, Math.min(100, Number(w.percentUsed) || 0));
							return `<div class="tk-budget-top">
								<span class="tk-budget-lbl">${low ? icon("triangle-alert", "li") : ""}<span>${esc(w.label)}</span></span>
								<span class="tk-mono">${esc(`${w.percentLeft}% left`)}${w.resets ? ` · ${esc(w.resets)}` : ""}</span>
							</div>
							<div class="tk-budget-track"><div class="tk-quota-fill${low ? " low" : ""}" style="width:${usedPct.toFixed(1)}%"></div></div>`;
						})
						.join("")}
				</div>`;
			})
			.join("")}</div>`;
	};

	const renderQuotasTile = () => `<section class="tk-tile">${renderQuotasBody()}</section>`;

	const renderMixHtml = (snap, useTokens) => {
		const mix = activeMix(snap);
		const total = Math.max(1, mix.totalTokens);
		const segs = [
			{ k: "Input", v: mix.input, cls: "tk-mix-input", sw: "var(--accent)" },
			{ k: "Cache Read", v: mix.cacheRead, cls: "tk-mix-cr", sw: "var(--ok)" },
			{ k: "Cache Write", v: mix.cacheWrite, cls: "tk-mix-cw", sw: "var(--warn)" },
			{ k: "Output", v: mix.output, cls: "tk-mix-output", sw: "var(--merged)" },
			{ k: "Thinking", v: mix.thinking, cls: "tk-mix-think", sw: "var(--red)" },
		];
		return `<section class="tk-tile">
			${mix.totalTokens === 0
				? `<div class="tk-quiet">No tokens in this selection.</div>`
				: `<div class="tk-mix-bar" role="img" aria-label="Token composition stacked bar">
					${segs.filter((s) => s.v > 0).map((s) => `<div class="tk-mix-seg ${s.cls}" style="width:${((s.v / total) * 100).toFixed(2)}%" data-tip="${esc(`${s.k}: ${fmtTok(s.v)} (${((s.v / total) * 100).toFixed(1)}%)`)}"></div>`).join("")}
				</div>
				<div class="tk-mix-legend">
					${segs.map((s) => `<div class="tk-leg-item"><span class="tk-leg-left"><span class="tk-swatch" style="background:${s.sw}" aria-hidden="true"></span>${esc(s.k)}</span><span class="tk-leg-val">${esc(fmtTok(s.v))}</span></div>`).join("")}
				</div>
				<div class="tk-mix-meta">
					<span class="tk-hint">${esc(state.inspect ? `${fmtCost(mix.totalCost)} · ${fmtTok(mix.totalTokens)} tok · ${mix.totalRequests} reqs` : snap.insightHint)}</span>
					<span class="tk-mono">${esc(`avg ${fmtTok(mix.avgTokensPerReq)}/req${useTokens ? "" : ` · ${fmtCost(mix.avgCostPerReq)}/req`}`)}</span>
				</div>`}
		</section>`;
	};

	const renderBreakdownHtml = (snap, useTokens) => {
		const tab = state.breakdownTab;
		let body = "";
		if (tab === "quotas") {
			body = renderQuotasBody();
		} else if (tab === "sources") {
			const list = snap.discoveredProviders || [];
			body = `<div class="tk-bars">${list
				.map((p) => `<div class="tk-bar-row${p.available ? "" : " dim"}" data-tip="${esc(`${p.dataDir}\n${p.available ? `${p.fileCount} files detected` : "Not found on this computer"}`)}">
					<span class="tk-bar-name">${esc(p.displayName)}</span>
					<span class="tk-quiet">${p.available ? `${p.fileCount} files` : "not found"}</span>
					<span class="tk-bar-val">${p.available ? "on" : "off"}</span>
					<span class="tk-bar-pct"></span>
				</div>`)
				.join("")}</div>`;
		} else {
			const items = tab === "clients" ? snap.clients || [] : snap.apiProviders || [];
			if (!items.length) {
				body = `<div class="tk-quiet">No ${tab === "clients" ? "client" : "API provider"} activity in this scope.</div>`;
			} else {
				const maxVal = Math.max(...items.map((x) => (useTokens ? x.tokens : x.cost)), 1e-9);
				body = `<div class="tk-bars">${items
					.map((item, idx) => {
						const v = useTokens ? item.tokens : item.cost;
						const wPct = Math.max(2, (v / maxVal) * 100);
						const active = tab === "clients" && state.providers.includes(item.id);
						const attr = tab === "clients" ? ` type="button" data-filter-provider="${esc(item.id)}"` : "";
						const tag = tab === "clients" ? "button" : "div";
						return `<${tag} class="tk-bar-row${active ? " active" : ""}"${attr} data-tip="${esc(`${item.label}\n${fmtCost(item.cost)} · ${fmtTok(item.tokens)} tok · ${item.requests} reqs\nCache hit: ${item.cacheHitPct.toFixed(1)}%${tab === "clients" ? "\nClick to filter" : ""}`)}">
							<span class="tk-bar-name">${esc(item.label)}</span>
							<span class="tk-bar-track"><span class="tk-bar-fill ${barFillCls(idx)}" style="width:${wPct.toFixed(1)}%"></span></span>
							<span class="tk-bar-val">${esc(useTokens ? fmtTok(item.tokens) : fmtCost(item.cost))}</span>
							<span class="tk-bar-pct">${esc(fmtPct(item.sharePct))}</span>
						</${tag}>`;
					})
					.join("")}</div>`;
			}
		}
		return `<section class="tk-tile">${body}</section>`;
	};

	const renderPaceHtml = (snap, useTokens) => {
		if (state.inspect) {
			const x = state.inspect.data;
			const scopeTotal = useTokens ? snap.activeScope.totalTokens : snap.activeScope.totalCost;
			const itemTotal = useTokens ? (x.totalTokens ?? x.tokens) : x.cost;
			const share = scopeTotal > 0 ? (itemTotal / scopeTotal) * 100 : 0;
			const liveSess = x.sessionId ? matchFluideSession(x.sessionId) : null;
			return `<section class="tk-tile">
				<div class="tk-kv-grid">
					<div class="tk-kv"><div class="tk-kv-k">Name</div><div class="tk-kv-v">${esc(state.inspect.label)}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Scope share</div><div class="tk-kv-v">${esc(fmtPct(share))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Cost</div><div class="tk-kv-v">${esc(fmtCost(x.cost))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Requests</div><div class="tk-kv-v">${esc((x.requests || 0).toLocaleString("en-US"))}</div></div>
				</div>
				${x.sessionId
					? `<div class="tk-sess-actions">
						<button type="button" class="btn quiet tk-tool-btn" data-copy-text="${esc(x.sessionId)}">${icon("file-text")}<span>Copy session ID</span></button>
						${liveSess ? `<button type="button" class="btn tk-tool-btn" data-open-session="${esc(liveSess.id)}">${icon("external-link")}<span>Open conversation</span></button>` : ""}
					</div>`
					: ""}
			</section>`;
		}

		const budgets = snap.budgets || [];
		const streak = snap.streak || {};
		const budgetsHtml = budgets.length
			? budgets
					.map((b) => {
						const pct = Math.min(100, b.pctUsed);
						const cls = b.status === "over" ? "over" : b.status === "warn" ? "warn" : "";
						return `<div class="tk-budget">
							<div class="tk-budget-top">
								<span>${esc(b.label)} <span class="tk-quiet">(${esc(b.source)})</span></span>
								<span class="tk-mono">${esc(`${fmtCost(b.spent)} / ${fmtCost(b.limit)} (${b.pctUsed.toFixed(0)}%)`)}</span>
							</div>
							<div class="tk-budget-track">
								<div class="tk-budget-fill ${cls}" style="width:${pct.toFixed(1)}%"></div>
								<div class="tk-budget-pace" style="left:${Math.min(99, Math.max(1, b.elapsedPct)).toFixed(1)}%" title="Expected elapsed pace"></div>
							</div>
						</div>`;
					})
					.join("")
			: `<div class="tk-quiet">No budget set. <a class="tk-link" href="fluide://settings/tokemon/dailyBudgetUsd">Set a daily budget</a> in Token usage settings or <code>config.toml</code>.</div>`;

		return `<section class="tk-tile">
			${budgetsHtml}
			<div class="tk-kv-grid">
				<div class="tk-kv"><div class="tk-kv-k">Active streak</div><div class="tk-kv-v">${esc(`${streak.activeDays || 0}d`)}</div></div>
				<div class="tk-kv"><div class="tk-kv-k">Best day</div><div class="tk-kv-v" title="${esc(streak.bestDayDate || "")}">${esc(useTokens ? fmtTok(streak.bestDayTokens) : fmtCost(streak.bestDayCost))}</div></div>
				<div class="tk-kv"><div class="tk-kv-k">Peak hour</div><div class="tk-kv-v">${esc(snap.rhythm?.peakHour != null ? `${String(snap.rhythm.peakHour).padStart(2, "0")}:00` : "—")}</div></div>
				<div class="tk-kv"><div class="tk-kv-k">Sessions (112d)</div><div class="tk-kv-v">${esc((snap.sessionShape?.sessionCount || 0).toLocaleString("en-US"))}</div></div>
			</div>
		</section>`;
	};

	const renderVelocityHtml = (snap, useTokens) => {
		const isToday = state.velocityTab === "today";
		const items = isToday ? snap.velocity?.todayHourly || [] : snap.velocity?.daily14d || [];
		const unavailable = isToday && !snap.velocity?.hourlyAvailable;
		return `<section class="tk-tile">
			${unavailable
				? `<div class="tk-quiet">Hourly buckets need the local cache database. Switch to 14d Trend for daily bars.</div>`
				: `<div class="tk-chart-wrap">${buildVelocitySvg(items, useTokens, (it) =>
						it.date
							? `${it.date}\n${fmtCost(it.cost)} · ${fmtTok(it.tokens)} tok · ${it.requests} reqs${it.dominantProvider ? `\nLead: ${it.dominantProvider}` : ""}\nClick to filter`
							: `${String(it.hour).padStart(2, "0")}:00\n${fmtCost(it.cost)} · ${fmtTok(it.tokens)} tok · ${it.requests} reqs${it.dominantProvider ? `\nLead: ${it.dominantProvider}` : ""}`,
					)}</div>
				<div class="tk-chart-foot">
					<span>${isToday ? "Today hourly · colored by lead client" : "Last 14 days · click a bar to filter date"}</span>
					${state.selectedDate && !isToday ? `<button type="button" class="btn quiet tk-tool-btn" data-clear-date="1">Clear ${esc(state.selectedDate)}</button>` : ""}
				</div>`}
		</section>`;
	};

	const renderExplorerHtml = (snap, useTokens) => {
		const tab = state.explorerTab;
		let body = "";
		if (tab === "heatmap") {
			body = `<div class="tk-heatmap-wrap">${buildHeatmapSvg(snap.heatmap || [], useTokens)}</div>
				<div class="tk-chart-foot"><span>16-week contribution intensity</span><span>${state.selectedDate ? `Filtered: ${esc(state.selectedDate)}` : "Click a day to filter"}</span></div>`;
		} else if (tab === "shape") {
			const sh = snap.sessionShape || {};
			body = sh.available
				? `<div class="tk-kv-grid">
					<div class="tk-kv"><div class="tk-kv-k">Median cost (P50)</div><div class="tk-kv-v">${esc(fmtCost(sh.medianCost))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">P90 session cost</div><div class="tk-kv-v">${esc(fmtCost(sh.p90Cost))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Median requests</div><div class="tk-kv-v">${esc(Math.round(sh.medianRequests))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">P90 requests</div><div class="tk-kv-v">${esc(Math.round(sh.p90Requests))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Avg tokens / session</div><div class="tk-kv-v">${esc(fmtTok(sh.avgTokens))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Top-3 concentration</div><div class="tk-kv-v">${esc(fmtPct(sh.top3SharePct))}</div></div>
				</div>
				<div class="tk-quiet">Computed over ${esc(sh.sessionCount.toLocaleString("en-US"))} sessions from the last 112 days.</div>`
				: `<div class="tk-quiet">Session distribution requires the local cache database.</div>`;
		} else {
			const rows = snap.topSessions || [];
			if (!rows.length) {
				body = `<div class="tk-quiet">No sessions recorded in this scope.</div>`;
			} else {
				const max = Math.max(...rows.map((r) => (useTokens ? r.totalTokens : r.cost)), 1e-9);
				const note = rows[0]?.outsideScope ? `<div class="tk-quiet">No sessions in ${esc(snap.activeScope.label)}; showing top all-time sessions.</div>` : "";
				body = `${note}<div class="tk-sess-list">${rows
					.map((s, i) => {
						const active = state.inspect?.kind === "Session" && state.inspect?.data?.sessionId === s.sessionId;
						const val = useTokens ? fmtTok(s.totalTokens) : fmtCost(s.cost);
						const w = Math.max(2, ((useTokens ? s.totalTokens : s.cost) / max) * 100);
						const matched = matchFluideSession(s.sessionId);
						return `<button type="button" class="tk-sess-row${active ? " active" : ""}" data-inspect-session="${esc(s.sessionId)}">
							<span class="tk-sess-top">
								<span class="tk-sess-name">#${i + 1} ${esc(s.model)}${matched ? " · in fluide" : ""}</span>
								<span class="tk-mono">${esc(val)}</span>
							</span>
							<span class="tk-bar-track"><span class="tk-bar-fill ${barFillCls(i)}" style="width:${w.toFixed(1)}%"></span></span>
							<span class="tk-sess-sub">
								<span>${esc(`${s.clientLabel} · ${s.date}`)}</span>
								<span>${esc(`${s.cacheHitPct.toFixed(0)}% hit · ${s.requests} req`)}</span>
							</span>
						</button>`;
					})
					.join("")}</div>`;
			}
		}
		return `<section class="tk-tile">${body}</section>`;
	};

	const renderRhythmHtml = (snap) => {
		const r = snap.rhythm || {};
		if (!r.available) {
			return `<section class="tk-tile"><div class="tk-quiet">Hourly weekday activity needs the local cache database.</div></section>`;
		}
		const mx = r.matrix || [];
		let maxCell = 0;
		for (const row of mx) for (const v of row) if (v > maxCell) maxCell = v;
		const cells = [];
		cells.push(`<span></span>`);
		for (let h = 0; h < 24; h++) {
			cells.push(`<span class="tk-mx-hr">${h % 6 === 0 ? String(h).padStart(2, "0") : ""}</span>`);
		}
		WEEKDAYS.forEach((day, d) => {
			cells.push(`<span class="tk-mx-lbl">${day}</span>`);
			for (let h = 0; h < 24; h++) {
				const v = mx[d]?.[h] || 0;
				const ratio = maxCell > 0 ? v / maxCell : 0;
				const lvl = v === 0 ? "" : ratio > 0.72 ? " l4" : ratio > 0.45 ? " l3" : ratio > 0.2 ? " l2" : " l1";
				cells.push(`<span class="tk-mx-cell${lvl}" data-tip="${esc(`${day} ${String(h).padStart(2, "0")}:00\n${fmtTok(v)} tokens`)}"></span>`);
			}
		});
		return `<section class="tk-tile">
			<div class="tk-profile-grid">
				<div class="tk-matrix-wrap"><div class="tk-matrix">${cells.join("")}</div></div>
				<div class="tk-kv-grid">
					<div class="tk-kv"><div class="tk-kv-k">Weekday share</div><div class="tk-kv-v">${esc(fmtPct(r.weekdaySharePct))}</div></div>
					<div class="tk-kv"><div class="tk-kv-k">Weekend share</div><div class="tk-kv-v">${esc(fmtPct(r.weekendSharePct))}</div></div>
					${(r.topHours || []).slice(0, 2).map((th, i) => `<div class="tk-kv"><div class="tk-kv-k">Top hour #${i + 1}</div><div class="tk-kv-v">${esc(`${String(th.hour).padStart(2, "0")}:00 (${fmtTok(th.tokens)})`)}</div></div>`).join("")}
				</div>
			</div>
		</section>`;
	};

	const sortedFilteredTableRows = (snap, tab) => {
		const rawList = tab === "daily" ? snap.dailyRows || [] : tab === "sessions" ? snap.sessionRows || [] : snap.modelRows || [];
		const q = state.search.trim().toLowerCase();
		let raw = state.selectedDate ? rawList.filter((r) => (r.date ? r.date === state.selectedDate : true)) : rawList;
		if (q) {
			raw = raw.filter((r) => JSON.stringify([r.model, r.clientLabel, r.apiProvider, r.date, r.sessionId]).toLowerCase().includes(q));
		}
		const dir = state.sortDir === "asc" ? 1 : -1;
		const col = state.sortCol;
		return [...raw].sort((a, b) => {
			if (col === "name") {
				const la = String(tab === "daily" ? a.date : a.model || a.sessionId || "");
				const lb = String(tab === "daily" ? b.date : b.model || b.sessionId || "");
				return la.localeCompare(lb) * dir;
			}
			const va = Number(a[col] ?? (col === "tokens" ? (a.totalTokens ?? a.tokens) : 0)) || 0;
			const vb = Number(b[col] ?? (col === "tokens" ? (b.totalTokens ?? b.tokens) : 0)) || 0;
			return (va - vb) * dir;
		});
	};

	const renderTableHtml = (snap, useTokens) => {
		const tab = state.tableTab;
		const rows = sortedFilteredTableRows(snap, tab);
		const totCost = rows.reduce((s, r) => s + (Number(r.cost) || 0), 0);
		const totTok = rows.reduce((s, r) => s + (Number(r.totalTokens ?? r.tokens) || 0), 0);
		const totReq = rows.reduce((s, r) => s + (Number(r.requests) || 0), 0);
		const sortMark = (k) => (state.sortCol === k ? (state.sortDir === "asc" ? " ↑" : " ↓") : "");

		return `<section class="tk-tile">
			<div class="tk-search-row">
				<input class="tk-search" type="search" placeholder="Filter model, client, API, date…" value="${esc(state.search)}" data-search="1" aria-label="Filter usage table" />
				<span class="tk-quiet">${esc(`${rows.length} rows`)}</span>
			</div>
			<div class="tk-table-scroll">
				<table class="tk-table">
					<thead>
						<tr>
							<th><button type="button" data-sort="name">${tab === "daily" ? "Date" : tab === "sessions" ? "Session / Model" : "Model"}${sortMark("name")}</button></th>
							<th><button type="button" data-sort="cacheHitPct">Cache${sortMark("cacheHitPct")}</button></th>
							<th><button type="button" data-sort="requests">Reqs${sortMark("requests")}</button></th>
							<th><button type="button" data-sort="tokens">Tokens${sortMark("tokens")}</button></th>
							${useTokens ? "" : `<th><button type="button" data-sort="cost">Cost${sortMark("cost")}</button></th>`}
						</tr>
					</thead>
					<tbody>
						${rows.length
							? rows
									.slice(0, 80)
									.map((r) => {
										const stableKey = `${tab}:${itemKey(tab, r)}`;
										const name = tab === "daily" ? r.date : tab === "sessions" ? `${r.model} · ${r.clientLabel}` : r.model;
										const sub = tab === "daily" ? (r.dominantProvider || "") : `${r.apiProvider} · ${r.clientLabel}`;
										const isAct = state.inspect?.rowKey === stableKey;
										return `<tr class="${isAct ? "active" : ""}" tabindex="0" aria-selected="${isAct}" data-inspect-row="${esc(stableKey)}">
											<td title="${esc(sub)}"><strong>${esc(name)}</strong>${sub ? `<div class="tk-quiet">${esc(sub)}</div>` : ""}</td>
											<td>${esc(`${(Number(r.cacheHitPct) || 0).toFixed(0)}%`)}</td>
											<td>${esc((Number(r.requests) || 0).toLocaleString("en-US"))}</td>
											<td>${esc(fmtTok(r.totalTokens ?? r.tokens))}</td>
											${useTokens ? "" : `<td>${esc(fmtCost(r.cost))}</td>`}
										</tr>`;
									})
									.join("")
							: `<tr><td colspan="${useTokens ? 4 : 5}" style="text-align:center" class="tk-quiet">No matching rows.</td></tr>`}
					</tbody>
					<tfoot>
						<tr>
							<td>Total</td>
							<td>—</td>
							<td>${esc(totReq.toLocaleString("en-US"))}</td>
							<td>${esc(fmtTok(totTok))}</td>
							${useTokens ? "" : `<td>${esc(fmtCost(totCost))}</td>`}
						</tr>
					</tfoot>
				</table>
			</div>
		</section>`;
	};

	const renderTileHeaderMeta = (tileId, snap, useTokens) => {
		switch (tileId) {
			case "ribbon":
				return { icon: "activity", title: "Burn & warmth", controlsHtml: "" };
			case "table":
				return {
					icon: "file-text",
					title: "Usage breakdown",
					controlsHtml: `<div class="tk-seg tk-pane-seg" role="group" aria-label="Table mode">
						<button type="button" data-ttab="models" aria-pressed="${state.tableTab === "models"}">Models</button>
						<button type="button" data-ttab="daily" aria-pressed="${state.tableTab === "daily"}">Daily</button>
						<button type="button" data-ttab="sessions" aria-pressed="${state.tableTab === "sessions"}">Sessions</button>
					</div>`,
				};
			case "mix": {
				const mix = activeMix(snap);
				const hitBadgeCls = mix.cacheHitPct >= 70 ? "ok" : mix.cacheHitPct >= 35 ? "warn" : "err";
				const title = state.inspect ? `Mix · ${state.inspect.label}` : "Cache & token mix";
				return {
					icon: "layers",
					title,
					controlsHtml: `<span class="tk-tile-badge ${hitBadgeCls}">${esc(`${mix.cacheHitPct.toFixed(1)}% hit`)}</span>${state.inspect ? `<button type="button" class="btn quiet tk-pane-chip-btn" data-clear-inspect="1">Clear</button>` : ""}`,
				};
			}
			case "breakdown":
				return {
					icon: "sliders-horizontal",
					title: "Breakdown",
					controlsHtml: `<div class="tk-seg tk-pane-seg" role="group" aria-label="Breakdown mode">
						<button type="button" data-btab="clients" aria-pressed="${state.breakdownTab === "clients"}">Clients</button>
						<button type="button" data-btab="api" aria-pressed="${state.breakdownTab === "api"}">APIs</button>
						<button type="button" data-btab="quotas" aria-pressed="${state.breakdownTab === "quotas"}">Quotas</button>
						<button type="button" data-btab="sources" aria-pressed="${state.breakdownTab === "sources"}">Sources</button>
					</div>`,
				};
			case "pace": {
				if (state.inspect) {
					return {
						icon: "search",
						title: `Inspect · ${state.inspect.kind}`,
						controlsHtml: `<button type="button" class="btn quiet tk-pane-chip-btn" data-clear-inspect="1">Clear</button>`,
					};
				}
				const proj = snap.projectedScopeCost;
				return {
					icon: "gauge",
					title: "Pace & forecast",
					controlsHtml: proj != null && !useTokens ? `<span class="tk-tile-badge">${esc(`Proj ${fmtCost(proj)}`)}</span>` : "",
				};
			}
			case "velocity": {
				const isToday = state.velocityTab === "today";
				return {
					icon: "activity",
					title: "Velocity",
					controlsHtml: `<div class="tk-seg tk-pane-seg" role="group" aria-label="Velocity chart mode">
						<button type="button" data-vtab="today" aria-pressed="${isToday}">Today 24h</button>
						<button type="button" data-vtab="daily14d" aria-pressed="${!isToday}">14d Trend</button>
					</div>`,
				};
			}
			case "explorer":
				return {
					icon: "layers",
					title: "Explorer",
					controlsHtml: `<div class="tk-seg tk-pane-seg" role="group" aria-label="Explorer mode">
						<button type="button" data-etab="sessions" aria-pressed="${state.explorerTab === "sessions"}">Sessions</button>
						<button type="button" data-etab="heatmap" aria-pressed="${state.explorerTab === "heatmap"}">16w Map</button>
						<button type="button" data-etab="shape" aria-pressed="${state.explorerTab === "shape"}">Shape</button>
					</div>`,
				};
			case "rhythm": {
				const r = snap.rhythm || {};
				return {
					icon: "clock",
					title: "24×7 activity",
					controlsHtml: r.available ? `<span class="tk-tile-badge">${esc(`Peak ${r.peakHour != null ? `${String(r.peakHour).padStart(2, "0")}:00` : "—"}`)}</span>` : "",
				};
			}
			case "quotas":
				return {
					icon: "gauge",
					title: "Subscription limits",
					controlsHtml: F.usageLeft?.reading ? `<span class="tk-tile-badge">via Usage left</span>` : "",
				};
			default:
				return { icon: "layout-grid", title: TILE_LABEL[tileId] || tileId, controlsHtml: "" };
		}
	};

	const renderTileContent = (tileId, snap, useTokens) => {
		switch (tileId) {
			case "ribbon":
				return renderRibbonContent(snap);
			case "table":
				return renderTableHtml(snap, useTokens);
			case "mix":
				return renderMixHtml(snap, useTokens);
			case "breakdown":
				return renderBreakdownHtml(snap, useTokens);
			case "pace":
				return renderPaceHtml(snap, useTokens);
			case "velocity":
				return renderVelocityHtml(snap, useTokens);
			case "explorer":
				return renderExplorerHtml(snap, useTokens);
			case "rhythm":
				return renderRhythmHtml(snap);
			case "quotas":
				return renderQuotasTile();
			default:
				return "";
		}
	};

	const renderNodeHtml = (node, bandIdx, path, share, snap, useTokens, openMenuId) => {
		const shareStyle = share != null ? `flex: ${share} 1 0` : "flex: 1 1 auto";
		if (!isSplit(node)) {
			const meta = renderTileHeaderMeta(node, snap, useTokens);
			const isInspected = Boolean(state.inspect && (node === "mix" || node === "pace"));
			const label = TILE_LABEL[node] || node;
			return `<div class="tk-pane${isInspected ? " inspecting" : ""}" data-tile="${esc(node)}" data-band="${bandIdx}" data-path="${path.join(",")}" style="${shareStyle}">
				<div class="tk-pane-bar" data-pane-drag-bar="${esc(node)}">
					<div class="tk-pane-left">
						<button type="button" class="tk-drag-handle" data-drag-tile="${esc(node)}" title="Drag to move, swap, or dock" aria-label="Drag ${esc(label)}">${icon("move", "li")}</button>
						<span class="tk-pane-icon" aria-hidden="true">${icon(meta.icon, "li")}</span>
						<span class="tk-pane-title" title="${esc(meta.title)}">${esc(meta.title)}</span>
					</div>
					<div class="tk-pane-right">
						${meta.controlsHtml}
						<button type="button" class="tk-pane-btn" data-pane-menu="${esc(node)}" aria-haspopup="menu" aria-expanded="${openMenuId === node}" title="Arrange or resize ${esc(label)}" aria-label="Arrange or resize ${esc(label)}">${icon("ellipsis", "li")}</button>
						<button type="button" class="tk-pane-btn danger" data-hide-tile="${esc(node)}" title="Remove ${esc(label)}" aria-label="Remove ${esc(label)}">${icon("x", "li")}</button>
					</div>
				</div>
				<div class="tk-pane-body">${renderTileContent(node, snap, useTokens)}</div>
				<div class="tk-resize-xy" data-resize-xy="${esc(node)}" title="Drag to resize width and height · double-click to reset" aria-label="Resize ${esc(label)}"></div>
			</div>`;
		}

		const isRow = node.d === "row";
		const pathStr = path.join(",");
		const parts = [];
		node.k.forEach((child, idx) => {
			if (idx > 0) {
				const orient = isRow ? "vertical" : "horizontal";
				const gutCls = isRow ? "tk-gut-x" : "tk-gut-y";
				const lbl = isRow ? "Resize columns" : "Resize stacked panes";
				parts.push(`<div class="${gutCls}" role="separator" aria-orientation="${orient}" aria-label="${lbl}" tabindex="0" data-split-gut="${bandIdx}:${pathStr}:${idx - 1}" title="Drag to resize · arrow keys adjust · double-click to equalize"></div>`);
			}
			parts.push(renderNodeHtml(child, bandIdx, [...path, idx], node.s[idx], snap, useTokens, openMenuId));
		});
		return `<div class="tk-split tk-split-${node.d}" data-dir="${node.d}" data-n="${node.k.length}" data-band="${bandIdx}" data-path="${pathStr}" style="${shareStyle}">${parts.join("")}</div>`;
	};

	const renderLayoutGridHtml = (snap, useTokens, layout, openMenuId) => {
		if (!layout.bands.length) {
			return `<div class="tk-state">
				${icon("layout-grid", "lb")}
				<h3>All panes are hidden</h3>
				<p>Restore panes from the Tiles menu or reset to the default layout.</p>
				<button type="button" class="btn main" data-reset-layout="1">${icon("rotate-ccw")}<span>Reset layout</span></button>
			</div>`;
		}
		const chunks = [`<div class="tk-band-sep" data-sep-idx="0" aria-hidden="true"></div>`];
		layout.bands.forEach((band, bandIdx) => {
			const multi = isSplit(band.node);
			const styleBits = [];
			if (band.height) styleBits.push(`height: ${band.height}px`);
			if (!multi && band.widthPct && band.widthPct < 100) styleBits.push(`max-width: ${band.widthPct}%`);
			chunks.push(`<div class="tk-band${multi ? " is-multi" : ""}${band.height ? " has-height" : ""}" data-band-idx="${bandIdx}"${styleBits.length ? ` style="${styleBits.join(";")}"` : ""}>
				<div class="tk-band-inner">${renderNodeHtml(band.node, bandIdx, [], null, snap, useTokens, openMenuId)}</div>
				<div class="tk-band-resize-y" role="separator" aria-orientation="horizontal" tabindex="0" data-band-resize-y="${bandIdx}" title="Drag to resize row height · arrow keys adjust · double-click to reset" aria-label="Resize row height"></div>
			</div>`);
			chunks.push(`<div class="tk-band-sep" data-sep-idx="${bandIdx + 1}" aria-hidden="true"></div>`);
		});
		return `<div class="tk-grid">${chunks.join("")}</div>`;
	};

	const renderTilesPopoverHtml = (layout) => `<div class="tk-tiles-pop" role="dialog" aria-label="Customize dashboard tiles">
		<div class="tk-pop-sec">
			<div class="tk-pop-title">Summary cards (pinned at top)</div>
			<div class="tk-pop-grid">
				${CARD_DEFS.map((c) => `<label class="tk-pop-item"><input type="checkbox" data-toggle-card="${esc(c.id)}" ${layout.cards[c.id] !== false ? "checked" : ""}><span>${esc(c.label)}</span></label>`).join("")}
			</div>
		</div>
		<div class="tk-pop-sec">
			<div class="tk-pop-title">Panes</div>
			<div class="tk-pop-grid">
				${TILE_DEFS.map((t) => `<label class="tk-pop-item"><input type="checkbox" data-toggle-tile="${esc(t.id)}" ${!layout.hidden.includes(t.id) ? "checked" : ""}><span>${esc(t.label)}</span></label>`).join("")}
			</div>
		</div>
		<div class="tk-pop-foot">
			<button type="button" class="btn quiet tk-tool-btn" data-reset-layout="1">${icon("rotate-ccw")}<span>Reset layout</span></button>
			<button type="button" class="btn tk-tool-btn" data-close-pop="1">Done</button>
		</div>
	</div>`;

	const copySummary = async () => {
		const s = state.snap;
		if (!s) return;
		const a = s.activeScope;
		const txt = `${a.label}: ${fmtCost(a.totalCost)} | ${fmtTok(a.totalTokens)} tokens | ${a.totalRequests} reqs | cache hit ${s.tokenMix.cacheHitPct.toFixed(1)}%${s.burnRate ? ` | burn ${s.burnRate.formatted}` : ""}`;
		try {
			await navigator.clipboard.writeText(txt);
			F.ui?.toast?.({ text: "Copied token usage summary", icon: "check" });
		} catch {
			F.ui?.toast?.({ text: txt, icon: "info" });
		}
	};

	const edgeLabel = (zone, targetId, inMultiBand, canStack) => {
		if (zone === "swap") return `Swap with ${TILE_LABEL[targetId] || targetId}`;
		if (zone === "band-above") return "New row above";
		if (zone === "band-below") return "New row below";
		if (zone === "left") return "Place left";
		if (zone === "right") return "Place right";
		if (zone === "top") return inMultiBand && canStack ? "Stack above" : "New row above";
		return inMultiBand && canStack ? "Stack below" : "New row below";
	};

	const previewBox = (rect, zone) => {
		const w = rect.right - rect.left;
		const h = rect.bottom - rect.top;
		if (zone === "swap") return { left: rect.left + 4, top: rect.top + 4, width: Math.max(20, w - 8), height: Math.max(20, h - 8) };
		if (zone === "left") return { left: rect.left, top: rect.top, width: w / 2, height: h };
		if (zone === "right") return { left: rect.left + w / 2, top: rect.top, width: w / 2, height: h };
		if (zone === "top" || zone === "band-above") return { left: rect.left, top: rect.top, width: w, height: Math.min(h / 2, zone === "band-above" ? Math.max(24, h * 0.25) : h / 2) };
		return { left: rect.left, top: rect.bottom - Math.min(h / 2, zone === "band-below" ? Math.max(24, h * 0.25) : h / 2), width: w, height: Math.min(h / 2, zone === "band-below" ? Math.max(24, h * 0.25) : h / 2) };
	};

	const hitPaneZone = (rect, x, y) => {
		const w = rect.right - rect.left;
		const h = rect.bottom - rect.top;
		if (!(w > 0) || !(h > 0)) return "swap";
		const rx = (x - rect.left) / w;
		const ry = (y - rect.top) / h;
		if (rx >= 0.28 && rx <= 0.72 && ry >= 0.28 && ry <= 0.72) return "swap";
		if (F.arrange?.nearest) {
			const e = F.arrange.nearest(rect, x, y, 0.5, ["left", "right", "top", "bottom"]);
			if (e) return e;
		}
		const dists = [
			["left", rx],
			["right", 1 - rx],
			["top", ry],
			["bottom", 1 - ry],
		];
		dists.sort((a, b) => a[1] - b[1]);
		return dists[0][0];
	};

	function createSurface({ inPanel = false } = {}) {
		const surfaceKey = inPanel ? "panel" : "page";
		const layoutStore = createLayoutStore(`tokemon.layout.v1.${surfaceKey}`, inPanel);
		let layout = layoutStore.get();
		let popOpen = false;
		let menuTileId = null;
		let isVisible = false;
		let dragLive = false;
		let activeCleanup = null;
		let clearDragFlagTimer = null;
		let recentlyDragged = false;

		const root = document.createElement("div");
		root.className = `tk-root${inPanel ? " tk-in-panel" : ""}`;
		root.tabIndex = -1;
		root.setAttribute("role", "region");
		root.setAttribute("aria-label", APP_TITLE);

		const headWrap = document.createElement("div");
		headWrap.className = "tk-head-wrap";
		const head = document.createElement("div");
		head.className = "tk-head";
		const popWrap = document.createElement("div");
		headWrap.append(head, popWrap);

		const body = document.createElement("div");
		body.style.display = "contents";

		const tipEl = document.createElement("div");
		tipEl.className = "tk-tip";
		tipEl.hidden = true;

		const dropEl = document.createElement("div");
		dropEl.className = "tk-drop-preview";
		dropEl.hidden = true;

		const paneMenuEl = document.createElement("div");
		paneMenuEl.className = "tk-pane-menu";
		paneMenuEl.setAttribute("role", "menu");
		paneMenuEl.hidden = true;

		root.append(headWrap, body, tipEl, dropEl, paneMenuEl);

		const closePaneMenu = ({ restoreFocus = false } = {}) => {
			const prevId = menuTileId;
			menuTileId = null;
			paneMenuEl.hidden = true;
			paneMenuEl.innerHTML = "";
			if (prevId) {
				const btn = root.querySelector(`[data-pane-menu="${cssEscape(prevId)}"]`);
				btn?.setAttribute("aria-expanded", "false");
				if (restoreFocus) btn?.focus({ preventScroll: true });
			}
		};

		const setLayout = (next) => {
			layout = layoutStore.save(next);
			render();
		};

		const unsubStore = layoutStore.on((updated) => {
			layout = updated;
			render();
		});

		const hideTip = () => {
			tipEl.hidden = true;
		};

		const showTip = (text, e) => {
			if (!text || dragLive) return hideTip();
			tipEl.textContent = text;
			tipEl.hidden = false;
			const rr = root.getBoundingClientRect();
			const left = Math.min(Math.max(8, e.clientX - rr.left + 12), Math.max(8, root.clientWidth - 230));
			const top = Math.max(8, e.clientY - rr.top + root.scrollTop + 14);
			tipEl.style.left = `${left}px`;
			tipEl.style.top = `${top}px`;
		};

		const openPaneMenu = (tileId, anchorEl) => {
			if (menuTileId === tileId && !paneMenuEl.hidden) {
				closePaneMenu({ restoreFocus: true });
				return;
			}
			const loc = findTileBand(layout.bands, tileId);
			if (!loc) return;
			const band = layout.bands[loc.bandIdx];
			const inSplit = isSplit(band.node);
			const prevBtn = root.querySelector(`[data-pane-menu="${cssEscape(menuTileId || "")}"]`);
			prevBtn?.setAttribute("aria-expanded", "false");

			menuTileId = tileId;
			anchorEl.setAttribute("aria-expanded", "true");
			const canMoveUp = loc.bandIdx > 0 || inSplit;
			const canMoveDown = loc.bandIdx < layout.bands.length - 1 || inSplit;
			const canBesidePrev = !inSplit && loc.bandIdx > 0;
			const prevBandFirstLeaf = canBesidePrev ? leavesOf(layout.bands[loc.bandIdx - 1].node)[0] : null;
			const canDockPrev = Boolean(canBesidePrev && prevBandFirstLeaf && canSplitInBand(layout.bands[loc.bandIdx - 1].node, prevBandFirstLeaf, "right"));
			const label = TILE_LABEL[tileId] || tileId;

			const item = (act, ic, text, disabled = false, danger = false) =>
				`<button type="button" class="tk-pm-item${danger ? " danger" : ""}" role="menuitem" data-pm-act="${act}" data-pm-tile="${esc(tileId)}"${disabled ? " disabled" : ""}>${icon(ic, "li")}<span>${esc(text)}</span></button>`;

			paneMenuEl.setAttribute("aria-label", `${label} actions`);
			paneMenuEl.innerHTML = `<div class="tk-pm-head">${esc(label)}</div>`
				+ item("up", "arrow-up", "Move up", !canMoveUp)
				+ item("down", "arrow-down", "Move down", !canMoveDown)
				+ (inSplit
					? item("own-row", "rows-3", "Move to own row")
					: item("beside-prev", "columns-2", "Place beside previous", !canDockPrev))
				+ `<div class="tk-pm-sep" role="separator"></div>`
				+ item("wider", "columns-2", "Wider")
				+ item("narrower", "columns-2", "Narrower")
				+ item("taller", "rows-3", "Taller")
				+ item("shorter", "rows-3", "Shorter")
				+ item("reset-size", "rotate-ccw", "Reset size")
				+ `<div class="tk-pm-sep" role="separator"></div>`
				+ item("remove", "eye-off", "Remove pane", false, true);

			paneMenuEl.hidden = false;
			const rr = root.getBoundingClientRect();
			const ar = anchorEl.getBoundingClientRect();
			const menuW = Math.max(176, paneMenuEl.offsetWidth || 184);
			const rawLeft = ar.right - rr.left - menuW;
			const maxLeft = Math.max(8, (root.clientWidth || rr.width || 320) - menuW - 8);
			paneMenuEl.style.left = `${Math.max(8, Math.min(maxLeft, rawLeft))}px`;
			paneMenuEl.style.top = `${Math.max(8, ar.bottom - rr.top + root.scrollTop + 4)}px`;
			paneMenuEl.querySelector("button:not([disabled])")?.focus({ preventScroll: true });
		};

		const resetPaneSize = (tileId) => {
			const next = cloneObj(layout);
			const loc = findTileBand(next.bands, tileId);
			if (!loc) return;
			const band = next.bands[loc.bandIdx];
			delete band.height;
			delete band.widthPct;
			for (let len = loc.path.length - 1; len >= 0; len--) {
				const split = nodeAt(band.node, loc.path.slice(0, len));
				if (isSplit(split)) equalizeSplitShares(split);
			}
			setLayout(next);
		};

		const adjustPaneWidth = (tileId, deltaShare, deltaPct) => {
			const next = cloneObj(layout);
			const loc = findTileBand(next.bands, tileId);
			if (!loc) return;
			const band = next.bands[loc.bandIdx];
			const rowAnc = findAncestorSplit(band.node, loc.path, "row");
			if (rowAnc) {
				if (rowAnc.childIdx < rowAnc.split.k.length - 1) {
					shiftSplitShare(rowAnc.split, rowAnc.childIdx, deltaShare);
				} else if (rowAnc.childIdx > 0) {
					shiftSplitShare(rowAnc.split, rowAnc.childIdx - 1, -deltaShare);
				}
			} else if (!isSplit(band.node)) {
				const cur = Number.isFinite(band.widthPct) ? band.widthPct : 100;
				const nextPct = Math.max(MIN_WIDTH_PCT, Math.min(100, Math.round(cur + deltaPct)));
				if (nextPct >= 100) delete band.widthPct;
				else band.widthPct = nextPct;
			}
			setLayout(next);
		};

		const adjustPaneHeight = (tileId, deltaPx, deltaShare) => {
			const next = cloneObj(layout);
			const loc = findTileBand(next.bands, tileId);
			if (!loc) return;
			const band = next.bands[loc.bandIdx];
			const colAnc = findAncestorSplit(band.node, loc.path, "col");
			if (colAnc) {
				if (colAnc.childIdx < colAnc.split.k.length - 1) {
					shiftSplitShare(colAnc.split, colAnc.childIdx, deltaShare);
				} else if (colAnc.childIdx > 0) {
					shiftSplitShare(colAnc.split, colAnc.childIdx - 1, -deltaShare);
				}
				setLayout(next);
				return;
			}
			const bandEl = root.querySelector(`.tk-band[data-band-idx="${loc.bandIdx}"]`);
			const measured = bandEl?.getBoundingClientRect().height || 0;
			const cur = Number.isFinite(band.height) ? band.height : measured > 0 ? measured : 260;
			band.height = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(cur + deltaPx)));
			setLayout(next);
		};

		const hideTileWithUndo = (tileId) => {
			const prev = cloneObj(layout);
			const next = cloneObj(layout);
			if (!next.hidden.includes(tileId)) next.hidden.push(tileId);
			next.bands = removeTileFromBands(next.bands, tileId);
			setLayout(next);
			F.ui?.toast?.({
				text: `Removed ${TILE_LABEL[tileId] || tileId}`,
				icon: "eye-off",
				action: { label: "Undo", run: () => setLayout(prev) },
			});
		};

		const runPaneMenuAction = (act, tileId) => {
			const loc = findTileBand(layout.bands, tileId);
			if (!loc) return closePaneMenu();
			const band = layout.bands[loc.bandIdx];
			const inSplit = isSplit(band.node);

			if (act === "remove") {
				closePaneMenu();
				hideTileWithUndo(tileId);
				return;
			}
			if (act === "up") {
				if (inSplit) setLayout(moveTileToOwnBand(layout, tileId, { before: true }));
				else if (loc.bandIdx > 0) {
					const next = cloneObj(layout);
					const [b] = next.bands.splice(loc.bandIdx, 1);
					next.bands.splice(loc.bandIdx - 1, 0, b);
					setLayout(next);
				}
			} else if (act === "down") {
				if (inSplit) setLayout(moveTileToOwnBand(layout, tileId, { before: false }));
				else if (loc.bandIdx < layout.bands.length - 1) {
					const next = cloneObj(layout);
					const [b] = next.bands.splice(loc.bandIdx, 1);
					next.bands.splice(loc.bandIdx + 1, 0, b);
					setLayout(next);
				}
			} else if (act === "own-row") {
				setLayout(moveTileToOwnBand(layout, tileId, { before: false }));
			} else if (act === "beside-prev" && loc.bandIdx > 0) {
				const targetId = leavesOf(layout.bands[loc.bandIdx - 1].node).slice(-1)[0];
				if (targetId) setLayout(moveTile(layout, tileId, targetId, "right"));
			} else if (act === "wider") {
				adjustPaneWidth(tileId, 0.08, 12);
			} else if (act === "narrower") {
				adjustPaneWidth(tileId, -0.08, -12);
			} else if (act === "taller") {
				adjustPaneHeight(tileId, 64, 0.08);
			} else if (act === "shorter") {
				adjustPaneHeight(tileId, -64, -0.08);
			} else if (act === "reset-size") {
				resetPaneSize(tileId);
			}
			closePaneMenu({ restoreFocus: true });
		};

		const renderBodyHtml = () => {
			if (!state.snap && state.loading) {
				return `<div class="tk-state" role="status">
					${icon("refresh-cw", "lb tk-spin")}
					<h3>Reading token usage…</h3>
					<p>Loading local usage logs, cache economics, and live rate.</p>
				</div>`;
			}
			if (!state.snap && state.error) {
				const missing = state.error.code === "not_installed";
				return `<div class="tk-state" role="alert">
					${icon("triangle-alert", "lb")}
					<h3>${missing ? "Token usage backend is not installed" : "Could not read token usage"}</h3>
					<p>${esc(state.error.message || "Unknown error.")}</p>
					${state.error.hint ? `<p>${esc(state.error.hint)}</p>` : ""}
					<div class="tk-tools">
						<button type="button" class="btn main" data-refresh="1">${icon("refresh-cw")}<span>Retry</span></button>
						${missing ? `<a class="btn" href="fluide://settings/tokemon/tokemonPath">Set path</a>` : ""}
					</div>
				</div>`;
			}
			const snap = state.snap;
			if (!snap || (!state.providers.length && snap.cards.every((c) => !c.requests && !c.tokens))) {
				return `<div class="tk-state">
					${icon("gauge", "lb")}
					<h3>No token logs yet</h3>
					<p>Run a coding agent to record usage, then press Refresh.</p>
					<button type="button" class="btn main" data-refresh="1">${icon("refresh-cw")}<span>Refresh</span></button>
				</div>`;
			}
			const useTokens = state.metric === "tokens";
			const staleBanner =
				snap.stale || state.error
					? `<div class="tk-banner err" role="status">
						<span class="tk-banner-text">${icon("triangle-alert")}<span>Showing last good read (${esc(timeAgo(snap.generatedAt))}). ${esc(snap.staleReason || state.error?.message || "")}</span></span>
						<button type="button" class="btn quiet tk-tool-btn" data-refresh="1">Retry</button>
					</div>`
					: "";
			const filterChips = [];
			for (const p of state.providers) {
				filterChips.push(`<span class="tk-chip">Client: ${esc(p)} <button type="button" data-unfilter-provider="${esc(p)}" aria-label="Remove filter ${esc(p)}">×</button></span>`);
			}
			if (state.selectedDate) {
				filterChips.push(`<span class="tk-chip">Date: ${esc(state.selectedDate)} <button type="button" data-clear-date="1" aria-label="Clear date filter">×</button></span>`);
			}
			const filterStrip = filterChips.length ? `<div class="tk-filters">${filterChips.join("")}<button type="button" class="btn quiet tk-tool-btn" data-clear-filters="1">Clear all</button></div>` : "";
			const notices = (snap.warnings || []).map((message) => `<div class="tk-banner" role="status">${esc(message)}</div>`).join("");

			return `${staleBanner}${notices}
				${filterStrip}
				${renderSummaryHtml(snap, useTokens, layout)}
				${renderLayoutGridHtml(snap, useTokens, layout, menuTileId)}`;
		};

		const render = () => {
			const prevScroll = root.scrollTop;
			const active = root.contains(document.activeElement) ? document.activeElement : null;
			const attr = active?.getAttributeNames().find((name) => name.startsWith("data-"));
			const attrVal = attr ? active.getAttribute(attr) : null;
			const activeSearch = root.contains(document.activeElement) && document.activeElement?.getAttribute?.("data-search") === "1";
			const selStart = activeSearch ? document.activeElement.selectionStart : null;
			const upd = state.snap?.generatedAt ? timeAgo(state.snap.generatedAt) : "";
			const hiddenCount = layout.hidden.length + CARD_DEFS.filter((c) => layout.cards[c.id] === false).length;

			head.innerHTML = `<div class="tk-brand">
				<span class="tk-brand-icon" aria-hidden="true">${icon("gauge")}</span>
				<h2 class="tk-title">${APP_TITLE}</h2>
			</div>
			<div class="tk-tools">
				<div class="tk-seg" role="group" aria-label="Metric mode">
					<button type="button" aria-label="Cost in dollars" data-metric="cost" aria-pressed="${state.metric === "cost"}">$</button>
					<button type="button" aria-label="Tokens" data-metric="tokens" aria-pressed="${state.metric === "tokens"}">Tok</button>
				</div>
				<button type="button" class="btn quiet tk-tool-btn" data-toggle-compare="1" aria-pressed="${state.showCompare}" title="Compare against previous period">${state.showCompare ? "Δ on" : "Δ off"}</button>
				<button type="button" class="btn quiet tk-tool-btn" data-toggle-pop="1" aria-expanded="${popOpen}" title="Show, hide, or reset tiles">${icon("layout-grid")}<span>Tiles</span>${hiddenCount ? `<span class="tk-badge-count">${hiddenCount}</span>` : ""}</button>
				<button type="button" class="btn quiet tk-tool-btn" data-copy-summary="1" ${state.snap ? "" : "disabled"} title="Copy summary">${icon("file-text")}</button>
				<button type="button" class="btn quiet tk-tool-btn${state.loading ? " busy" : ""}" data-refresh="1" ${state.loading ? "disabled" : ""} title="Refresh">${icon("refresh-cw", state.loading ? "li tk-spin" : "li")}${upd ? `<span class="tk-updated">${esc(upd)}</span>` : ""}</button>
			</div>`;

			popWrap.innerHTML = popOpen ? renderTilesPopoverHtml(layout) : "";
			body.innerHTML = renderBodyHtml();
			root.scrollTop = prevScroll;

			if (activeSearch) {
				const inp = body.querySelector("[data-search]");
				if (inp) {
					inp.focus();
					if (selStart != null) inp.setSelectionRange(selStart, selStart);
				}
			} else if (attr && attrVal != null && !paneMenuEl.contains(active)) {
				const next = [...root.querySelectorAll(`[${attr}]`)].find((el) => el.getAttribute(attr) === attrVal);
				next?.focus({ preventScroll: true });
			}
		};

		// -------- Drag & Resize (uses fluide.arrange when available, with clean fallback) --------
		const startPointerTrack = (e, { move, end }) => {
			const onMove = (ev) => move(ev);
			const onUp = (ev) => {
				cleanup();
				end(ev, ev?.type === "pointercancel");
			};
			const cleanup = () => {
				root.removeEventListener("pointermove", onMove);
				root.removeEventListener("pointerup", onUp);
				root.removeEventListener("pointercancel", onUp);
				if (activeCleanup === cleanup) activeCleanup = null;
			};
			activeCleanup?.();
			activeCleanup = cleanup;
			try {
				e.target.setPointerCapture?.(e.pointerId);
			} catch {}
			root.addEventListener("pointermove", onMove);
			root.addEventListener("pointerup", onUp);
			root.addEventListener("pointercancel", onUp);
		};

		const beginTileDrag = (e, srcId) => {
			if (e.button !== 0) return;
			e.preventDefault();
			hideTip();
			closePaneMenu();

			const srcPane = root.querySelector(`.tk-pane[data-tile="${cssEscape(srcId)}"]`);
			let target = null;
			let landBlock = null;
			let hotSep = null;
			let began = false;
			let committed = false;

			const clearSep = () => {
				if (hotSep) {
					hotSep.classList.remove("hot");
					hotSep = null;
				}
			};
			const ensureLandBlock = () => {
				if (!landBlock && F.arrange?.block) {
					landBlock = F.arrange.block();
				}
				return landBlock;
			};
			const showPreview = (rect, text) => {
				const blk = ensureLandBlock();
				if (blk) {
					blk.show({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }, `<span>${esc(text)}</span>`);
					dropEl.hidden = true;
				} else {
					const rr = root.getBoundingClientRect();
					dropEl.hidden = false;
					dropEl.textContent = text;
					dropEl.style.left = `${rect.left - rr.left}px`;
					dropEl.style.top = `${rect.top - rr.top + root.scrollTop}px`;
					dropEl.style.width = `${rect.width}px`;
					dropEl.style.height = `${rect.height}px`;
				}
			};
			const hidePreview = () => {
				clearSep();
				landBlock?.hide?.();
				dropEl.hidden = true;
			};
			const cleanupDragOverlays = () => {
				srcPane?.classList.remove("dragging");
				hidePreview();
				landBlock?.remove?.();
				landBlock = null;
				dragLive = false;
				if (activeCleanup === cleanupDragOverlays) activeCleanup = null;
			};

			const handleMove = (ev) => {
				if (!ev) return;
				const x = ev.clientX;
				const y = ev.clientY;

				// 1. Check band separator strips first (always allows dragging out to a full-width row)
				const seps = [...root.querySelectorAll(".tk-band-sep")];
				for (const sep of seps) {
					const r = sep.getBoundingClientRect();
					if (r.width > 0 && x >= r.left && x <= r.right && y >= r.top - 5 && y <= r.bottom + 5) {
						const sepIdx = Number(sep.dataset.sepIdx);
						clearSep();
						sep.classList.add("hot");
						hotSep = sep;
						target = { kind: "sep", sepIdx };
						landBlock?.hide?.();
						dropEl.hidden = true;
						return;
					}
				}
				clearSep();

				// 2. Check outer 12px top/bottom edge of a multi-tile band to insert a new full-width band
				const multiBands = [...root.querySelectorAll(".tk-band.is-multi")];
				for (const bandEl of multiBands) {
					const br = bandEl.getBoundingClientRect();
					if (br.width > 0 && br.height > 28 && x >= br.left && x <= br.right && y >= br.top && y <= br.bottom) {
						const nearTop = y - br.top <= 12;
						const nearBot = br.bottom - y <= 12;
						if (nearTop || nearBot) {
							const bIdx = Number(bandEl.dataset.bandIdx);
							const firstLeaf = leavesOf(layout.bands[bIdx]?.node)[0];
							if (firstLeaf) {
								const zone = nearTop ? "band-above" : "band-below";
								target = { kind: "pane", id: firstLeaf, zone };
								showPreview(previewBox(br, zone), edgeLabel(zone, firstLeaf, true, false));
								return;
							}
						}
					}
				}

				// 3. Check individual panes (center = swap, left/right = row split, top/bottom = column stack in multi-band or new row)
				const panes = [...root.querySelectorAll(".tk-pane")];
				let hit = null;
				for (const p of panes) {
					if (p.dataset.tile === srcId) continue;
					const r = p.getBoundingClientRect();
					if (r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
						hit = { id: p.dataset.tile, rect: r };
						break;
					}
				}
				if (!hit) {
					target = null;
					hidePreview();
					return;
				}
				const tgtLoc = findTileBand(layout.bands, hit.id);
				const tgtBandNode = tgtLoc ? layout.bands[tgtLoc.bandIdx]?.node : null;
				const inMulti = isSplit(tgtBandNode);
				const zone = hitPaneZone(hit.rect, x, y);
				const canStack = canSplitInBand(tgtBandNode, hit.id, zone);
				target = { kind: "pane", id: hit.id, zone };
				showPreview(previewBox(hit.rect, zone), edgeLabel(zone, hit.id, inMulti, canStack));
			};

			const handleEnd = (_ev, cancelled) => {
				const hadBegan = began;
				cleanupDragOverlays();
				if (cancelled) {
					// Upstream arrange.js calls unkeep() synchronously inside stop(), firing a synthetic
					// pointercancel right before the real pointerup end(ev, false). Keep `target` for the
					// current tick so the real drop commits; clear it on a standalone cancel.
					queueMicrotask(() => {
						if (!committed) target = null;
					});
					return;
				}
				if (committed) return;
				committed = true;
				const finalTarget = target;
				target = null;
				if (hadBegan) {
					recentlyDragged = true;
					clearTimeout(clearDragFlagTimer);
					clearDragFlagTimer = setTimeout(() => {
						recentlyDragged = false;
					}, 0);
				}
				if (finalTarget) {
					if (finalTarget.kind === "sep") {
						setLayout(insertTileAsBand(layout, srcId, finalTarget.sepIdx));
					} else if (finalTarget.kind === "pane" && finalTarget.id !== srcId) {
						setLayout(moveTile(layout, srcId, finalTarget.id, finalTarget.zone));
					}
				}
			};

			if (F.arrange?.drag) {
				F.arrange.drag(e, {
					ghost: () => `${icon("move", "li")}<span>${esc(TILE_LABEL[srcId] || srcId)}</span>`,
					begin: () => {
						began = true;
						dragLive = true;
						activeCleanup = cleanupDragOverlays;
						srcPane?.classList.add("dragging");
						ensureLandBlock();
					},
					move: handleMove,
					end: handleEnd,
				});
			} else {
				began = true;
				dragLive = true;
				srcPane?.classList.add("dragging");
				startPointerTrack(e, { move: handleMove, end: handleEnd });
			}
		};

		const beginSplitGutterResize = (e, bandIdx, pathStr, leftIdx) => {
			const band = layout.bands[bandIdx];
			if (!band) return;
			const path = pathStr ? pathStr.split(",").map(Number) : [];
			const split = nodeAt(band.node, path);
			if (!isSplit(split) || !split.k[leftIdx] || !split.k[leftIdx + 1]) return;
			const splitEl = root.querySelector(`.tk-split[data-band="${bandIdx}"][data-path="${pathStr}"]`);
			if (!splitEl) return;
			const kids = [...splitEl.children].filter((el) => el.classList.contains("tk-pane") || el.classList.contains("tk-split"));
			const aEl = kids[leftIdx];
			const bEl = kids[leftIdx + 1];
			if (!aEl || !bEl) return;

			const isRow = split.d === "row";
			const bandEl = root.querySelector(`.tk-band[data-band-idx="${bandIdx}"]`);
			if (!isRow && bandEl && !Number.isFinite(band.height)) {
				const lockedH = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(bandEl.getBoundingClientRect().height || 360)));
				band.height = lockedH;
				bandEl.style.height = `${lockedH}px`;
				bandEl.classList.add("has-height");
			}
			const aRect = aEl.getBoundingClientRect();
			const bRect = bEl.getBoundingClientRect();
			const startA = isRow ? aRect.width : aRect.height;
			const startB = isRow ? bRect.width : bRect.height;
			const pairPx = startA + startB;
			if (!(pairPx > 0)) return;
			const pairShare = split.s[leftIdx] + split.s[leftIdx + 1];
			const startPos = isRow ? e.clientX : e.clientY;
			const minPx = Math.min(isRow ? MIN_PANE_W : MIN_PANE_H, pairPx * 0.4);

			const move = (ev) => {
				if (!ev) return;
				const delta = (isRow ? ev.clientX : ev.clientY) - startPos;
				const nextA = Math.max(minPx, Math.min(pairPx - minPx, startA + delta));
				const shareA = roundShare((nextA / pairPx) * pairShare);
				const shareB = roundShare(pairShare - shareA);
				split.s[leftIdx] = shareA;
				split.s[leftIdx + 1] = shareB;
				aEl.style.flexGrow = String(shareA);
				bEl.style.flexGrow = String(shareB);
			};
			const end = () => {
				dragLive = false;
				setLayout(layout);
			};

			dragLive = true;
			if (F.arrange?.divider) F.arrange.divider(e, { cursor: isRow ? "col" : "row", move, end });
			else {
				e.preventDefault();
				startPointerTrack(e, { move, end });
			}
		};

		const beginBandHeightResize = (e, bandIdx) => {
			const band = layout.bands[bandIdx];
			const bandEl = root.querySelector(`.tk-band[data-band-idx="${bandIdx}"]`);
			if (!band || !bandEl) return;
			const startY = e.clientY;
			const startH = bandEl.getBoundingClientRect().height || band.height || 240;

			const move = (ev) => {
				if (!ev) return;
				const nextH = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(startH + (ev.clientY - startY))));
				band.height = nextH;
				bandEl.style.height = `${nextH}px`;
				bandEl.classList.add("has-height");
			};
			const end = () => {
				dragLive = false;
				setLayout(layout);
			};

			dragLive = true;
			if (F.arrange?.divider) F.arrange.divider(e, { cursor: "row", move, end });
			else {
				e.preventDefault();
				startPointerTrack(e, { move, end });
			}
		};

		const beginCornerResize = (e, tileId) => {
			const loc = findTileBand(layout.bands, tileId);
			const paneEl = root.querySelector(`.tk-pane[data-tile="${cssEscape(tileId)}"]`);
			const bandEl = loc ? root.querySelector(`.tk-band[data-band-idx="${loc.bandIdx}"]`) : null;
			if (!loc || !paneEl || !bandEl) return;

			const band = layout.bands[loc.bandIdx];
			const startX = e.clientX;
			const startY = e.clientY;

			// X axis target: nearest enclosing row split, else solo band widthPct
			const rowAnc = findAncestorSplit(band.node, loc.path, "row");
			let xEls = null;
			let xStartA = 0;
			let xPairPx = 0;
			let xPairShare = 0;
			let xIdx = 0;
			let xSign = 1;
			if (rowAnc) {
				const rowPathStr = rowAnc.parentPath.join(",");
				const rowEl = root.querySelector(`.tk-split[data-band="${loc.bandIdx}"][data-path="${rowPathStr}"]`);
				const kids = rowEl ? [...rowEl.children].filter((el) => el.classList.contains("tk-pane") || el.classList.contains("tk-split")) : [];
				const hasNext = rowAnc.childIdx < rowAnc.split.k.length - 1;
				xIdx = hasNext ? rowAnc.childIdx : rowAnc.childIdx - 1;
				xSign = hasNext ? 1 : -1;
				if (kids[xIdx] && kids[xIdx + 1]) {
					const rA = kids[rowAnc.childIdx].getBoundingClientRect();
					const rOther = kids[hasNext ? xIdx + 1 : xIdx].getBoundingClientRect();
					xEls = [kids[xIdx], kids[xIdx + 1]];
					xStartA = rA.width;
					xPairPx = rA.width + rOther.width;
					xPairShare = rowAnc.split.s[xIdx] + rowAnc.split.s[xIdx + 1];
				}
			}
			const bandTotalW = bandEl.parentElement?.getBoundingClientRect().width || bandEl.getBoundingClientRect().width;
			const soloStartW = paneEl.getBoundingClientRect().width;

			// Y axis target: nearest enclosing col split with a sibling below, else band height
			const colAnc = findAncestorSplit(band.node, loc.path, "col", { requireNextSibling: true });
			let yEls = null;
			let yStartA = 0;
			let yPairPx = 0;
			let yPairShare = 0;
			if (colAnc) {
				const colPathStr = colAnc.parentPath.join(",");
				const colEl = root.querySelector(`.tk-split[data-band="${loc.bandIdx}"][data-path="${colPathStr}"]`);
				const kids = colEl ? [...colEl.children].filter((el) => el.classList.contains("tk-pane") || el.classList.contains("tk-split")) : [];
				if (kids[colAnc.childIdx] && kids[colAnc.childIdx + 1]) {
					const rA = kids[colAnc.childIdx].getBoundingClientRect();
					const rB = kids[colAnc.childIdx + 1].getBoundingClientRect();
					yEls = [kids[colAnc.childIdx], kids[colAnc.childIdx + 1]];
					yStartA = rA.height;
					yPairPx = rA.height + rB.height;
					yPairShare = colAnc.split.s[colAnc.childIdx] + colAnc.split.s[colAnc.childIdx + 1];
				}
			}
			const startBandH = bandEl.getBoundingClientRect().height || band.height || 260;

			const move = (ev) => {
				if (!ev) return;
				const dx = ev.clientX - startX;
				const dy = ev.clientY - startY;

				// Update X
				if (rowAnc && xEls && xPairPx > 0) {
					const minPx = Math.min(MIN_PANE_W, xPairPx * 0.4);
					const selfNext = Math.max(minPx, Math.min(xPairPx - minPx, xStartA + dx * xSign));
					const shareSelf = roundShare((selfNext / xPairPx) * xPairShare);
					const shareOther = roundShare(xPairShare - shareSelf);
					if (xSign === 1) {
						rowAnc.split.s[xIdx] = shareSelf;
						rowAnc.split.s[xIdx + 1] = shareOther;
						xEls[0].style.flexGrow = String(shareSelf);
						xEls[1].style.flexGrow = String(shareOther);
					} else {
						rowAnc.split.s[xIdx] = shareOther;
						rowAnc.split.s[xIdx + 1] = shareSelf;
						xEls[0].style.flexGrow = String(shareOther);
						xEls[1].style.flexGrow = String(shareSelf);
					}
				} else if (!isSplit(band.node) && bandTotalW > 0) {
					const pct = Math.max(MIN_WIDTH_PCT, Math.min(100, Math.round(((soloStartW + dx) / bandTotalW) * 100)));
					if (pct >= 100) {
						delete band.widthPct;
						bandEl.style.maxWidth = "";
					} else {
						band.widthPct = pct;
						bandEl.style.maxWidth = `${pct}%`;
					}
				}

				// Update Y
				if (colAnc && yEls && yPairPx > 0) {
					const minPx = Math.min(MIN_PANE_H, yPairPx * 0.4);
					const nextA = Math.max(minPx, Math.min(yPairPx - minPx, yStartA + dy));
					const shareA = roundShare((nextA / yPairPx) * yPairShare);
					const shareB = roundShare(yPairShare - shareA);
					colAnc.split.s[colAnc.childIdx] = shareA;
					colAnc.split.s[colAnc.childIdx + 1] = shareB;
					yEls[0].style.flexGrow = String(shareA);
					yEls[1].style.flexGrow = String(shareB);
				} else {
					const nextH = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(startBandH + dy)));
					band.height = nextH;
					bandEl.style.height = `${nextH}px`;
					bandEl.classList.add("has-height");
				}
			};
			const end = () => {
				dragLive = false;
				setLayout(layout);
			};

			dragLive = true;
			if (F.arrange?.divider) F.arrange.divider(e, { cursor: "col", move, end });
			else {
				e.preventDefault();
				startPointerTrack(e, { move, end });
			}
		};

		const onPointerDown = (e) => {
			const t = e.target;
			if (!t?.closest) return;
			const dragBtn = t.closest("[data-drag-tile]");
			if (dragBtn) return void beginTileDrag(e, dragBtn.dataset.dragTile);
			const dragBar = t.closest("[data-pane-drag-bar]");
			if (dragBar && !t.closest("button, a, input, select, .tk-seg, .tk-pane-right")) {
				return void beginTileDrag(e, dragBar.dataset.paneDragBar);
			}
			const gut = t.closest("[data-split-gut]");
			if (gut) {
				const [bStr, pathStr, idxStr] = gut.dataset.splitGut.split(":");
				return void beginSplitGutterResize(e, Number(bStr), pathStr, Number(idxStr));
			}
			const bandRy = t.closest("[data-band-resize-y]");
			if (bandRy) return void beginBandHeightResize(e, Number(bandRy.dataset.bandResizeY));
			const rxy = t.closest("[data-resize-xy]");
			if (rxy) return void beginCornerResize(e, rxy.dataset.resizeXy);
		};

		const onDblClick = (e) => {
			const t = e.target;
			if (!t?.closest) return;
			const gut = t.closest("[data-split-gut]");
			if (gut) {
				const [bStr, pathStr] = gut.dataset.splitGut.split(":");
				const next = cloneObj(layout);
				const band = next.bands[Number(bStr)];
				const path = pathStr ? pathStr.split(",").map(Number) : [];
				const split = band ? nodeAt(band.node, path) : null;
				if (isSplit(split) && equalizeSplitShares(split)) setLayout(next);
				return;
			}
			const bandRy = t.closest("[data-band-resize-y]");
			if (bandRy) {
				const next = cloneObj(layout);
				const band = next.bands[Number(bandRy.dataset.bandResizeY)];
				if (band) {
					delete band.height;
					setLayout(next);
				}
				return;
			}
			const rxy = t.closest("[data-resize-xy]");
			if (rxy) resetPaneSize(rxy.dataset.resizeXy);
		};

		const onChange = (e) => {
			const t = e.target;
			if (!t?.getAttribute) return;
			const cardId = t.getAttribute("data-toggle-card");
			if (cardId) {
				const next = cloneObj(layout);
				next.cards[cardId] = Boolean(t.checked);
				setLayout(next);
				return;
			}
			const tileId = t.getAttribute("data-toggle-tile");
			if (tileId) {
				const next = cloneObj(layout);
				if (t.checked) {
					next.hidden = next.hidden.filter((x) => x !== tileId);
					if (!findTileBand(next.bands, tileId)) next.bands.push({ node: tileId });
				} else {
					if (!next.hidden.includes(tileId)) next.hidden.push(tileId);
					next.bands = removeTileFromBands(next.bands, tileId);
				}
				setLayout(next);
			}
		};

		const onClick = (e) => {
			if (recentlyDragged) {
				e.preventDefault();
				return;
			}
			const t = e.target;
			if (!t?.closest) return;
			const pmItem = t.closest("[data-pm-act]");
			if (pmItem && !pmItem.disabled) {
				runPaneMenuAction(pmItem.dataset.pmAct, pmItem.dataset.pmTile);
				return;
			}
			if (menuTileId && !t.closest(".tk-pane-menu") && !t.closest("[data-pane-menu]")) {
				closePaneMenu();
			}
			if (popOpen && !t.closest(".tk-tiles-pop") && !t.closest("[data-toggle-pop]")) {
				popOpen = false;
				render();
			}
			const paneMenuBtn = t.closest("[data-pane-menu]");
			if (paneMenuBtn) {
				openPaneMenu(paneMenuBtn.dataset.paneMenu, paneMenuBtn);
				return;
			}
			if (t.closest("[data-toggle-pop]")) {
				popOpen = !popOpen;
				render();
				return;
			}
			if (t.closest("[data-close-pop]")) {
				popOpen = false;
				render();
				return;
			}
			if (t.closest("[data-reset-layout]")) {
				popOpen = false;
				closePaneMenu();
				layout = layoutStore.reset();
				render();
				F.ui?.toast?.({ text: "Reset Token usage layout", icon: "rotate-ccw" });
				return;
			}
			if (t.closest("[data-show-all-cards]")) {
				const next = cloneObj(layout);
				for (const d of CARD_DEFS) next.cards[d.id] = true;
				setLayout(next);
				return;
			}
			const hideCard = t.closest("[data-hide-card]");
			if (hideCard) {
				const cardId = hideCard.dataset.hideCard;
				const prev = cloneObj(layout);
				const next = cloneObj(layout);
				next.cards[cardId] = false;
				setLayout(next);
				F.ui?.toast?.({
					text: `Hid ${CARD_DEFS.find((d) => d.id === cardId)?.label || cardId} card`,
					icon: "eye-off",
					action: { label: "Undo", run: () => setLayout(prev) },
				});
				return;
			}
			const hideTile = t.closest("[data-hide-tile]");
			if (hideTile) {
				closePaneMenu();
				hideTileWithUndo(hideTile.dataset.hideTile);
				return;
			}
			const openSess = t.closest("[data-open-session]");
			if (openSess) {
				F.session?.open?.(openSess.dataset.openSession);
				return;
			}
			const scopeBtn = t.closest("[data-scope]");
			if (scopeBtn) {
				state.scope = scopeBtn.dataset.scope;
				state.inspect = null;
				state.selectedDate = null;
				void loadSnapshot({ force: false });
				renderAll();
				return;
			}
			const metricBtn = t.closest("[data-metric]");
			if (metricBtn) {
				state.metric = metricBtn.dataset.metric;
				state.sortCol = state.metric;
				state.sortDir = "desc";
				renderAll();
				return;
			}
			if (t.closest("[data-toggle-compare]")) {
				state.showCompare = !state.showCompare;
				renderAll();
				return;
			}
			if (t.closest("[data-copy-summary]")) {
				void copySummary();
				return;
			}
			const copyTxt = t.closest("[data-copy-text]");
			if (copyTxt) {
				navigator.clipboard?.writeText?.(copyTxt.dataset.copyText).then(() => F.ui?.toast?.({ text: "Copied session ID", icon: "check" }), () => {});
				return;
			}
			if (t.closest("[data-refresh]")) {
				F.usageLeft?.reading?.refresh?.();
				void loadSnapshot({ force: true });
				return;
			}
			const btab = t.closest("[data-btab]");
			if (btab) {
				state.breakdownTab = btab.dataset.btab;
				if (state.breakdownTab === "quotas") F.usageLeft?.reading?.refresh?.();
				renderAll();
				return;
			}
			const vtab = t.closest("[data-vtab]");
			if (vtab) {
				state.velocityTab = vtab.dataset.vtab;
				state.velocityTabUserPicked = true;
				renderAll();
				return;
			}
			const etab = t.closest("[data-etab]");
			if (etab) {
				state.explorerTab = etab.dataset.etab;
				renderAll();
				return;
			}
			const ttab = t.closest("[data-ttab]");
			if (ttab) {
				state.tableTab = ttab.dataset.ttab;
				state.selectedDate = null;
				state.inspect = null;
				renderAll();
				return;
			}
			const sortBtn = t.closest("[data-sort]");
			if (sortBtn) {
				const c = sortBtn.dataset.sort;
				if (state.sortCol === c) state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
				else {
					state.sortCol = c;
					state.sortDir = c === "name" ? "asc" : "desc";
				}
				renderAll();
				return;
			}
			const fp = t.closest("[data-filter-provider]");
			if (fp) {
				state.inspect = null;
				const id = fp.dataset.filterProvider;
				if (state.providers.includes(id)) state.providers = state.providers.filter((x) => x !== id);
				else state.providers = [...state.providers, id];
				void loadSnapshot({ force: true });
				return;
			}
			const ufp = t.closest("[data-unfilter-provider]");
			if (ufp) {
				state.inspect = null;
				state.providers = state.providers.filter((x) => x !== ufp.dataset.unfilterProvider);
				void loadSnapshot({ force: true });
				return;
			}
			if (t.closest("[data-clear-filters]")) {
				state.inspect = null;
				state.providers = [];
				state.selectedDate = null;
				state.search = "";
				void loadSnapshot({ force: true });
				return;
			}
			if (t.closest("[data-clear-date]")) {
				state.selectedDate = null;
				renderAll();
				return;
			}
			if (t.closest("[data-clear-inspect]")) {
				state.inspect = null;
				renderAll();
				return;
			}
			const vd = t.closest("[data-vdate],[data-hmdate]");
			if (vd) {
				const d = vd.dataset.vdate || vd.dataset.hmdate;
				state.selectedDate = state.selectedDate === d ? null : d;
				state.tableTab = "daily";
				state.search = "";
				state.inspect = null;
				renderAll();
				return;
			}
			const isess = t.closest("[data-inspect-session]");
			if (isess && state.snap) {
				const sid = isess.dataset.inspectSession;
				const s = (state.snap.topSessions || []).find((x) => x.sessionId === sid);
				if (s) {
					state.inspect = { kind: "Session", label: s.model, rowKey: `sessions:${sid}`, data: s };
					renderAll();
				}
				return;
			}
			const irow = t.closest("[data-inspect-row]");
			if (irow && state.snap) {
				const rowKey = irow.dataset.inspectRow;
				const sep = rowKey.indexOf(":");
				const tab = sep >= 0 ? rowKey.slice(0, sep) : state.tableTab;
				const stable = sep >= 0 ? rowKey.slice(sep + 1) : rowKey;
				const list = tableRows(state.snap);
				const item = list.find((r) => itemKey(tab, r) === stable);
				if (item) {
					state.inspect = {
						kind: tab === "daily" ? "Day" : tab === "sessions" ? "Session" : "Model",
						label: tab === "daily" ? item.date : item.model,
						rowKey,
						data: item,
					};
					renderAll();
				}
			}
		};

		const onInput = (e) => {
			if (e.target?.getAttribute?.("data-search") === "1") {
				state.search = e.target.value;
				renderAll();
			}
		};

		const onMove = (e) => {
			const hit = e.target?.closest?.("[data-tip]");
			if (hit) showTip(hit.getAttribute("data-tip"), e);
			else hideTip();
		};

		const onKey = (e) => {
			// Keyboard navigation inside the pane arrange/resize menu
			if (!paneMenuEl.hidden && paneMenuEl.contains(e.target)) {
				const items = [...paneMenuEl.querySelectorAll("button:not([disabled])")];
				const idx = items.indexOf(e.target);
				if (e.key === "Escape") {
					e.preventDefault();
					closePaneMenu({ restoreFocus: true });
					return;
				}
				if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
					if (!items.length) return;
					e.preventDefault();
					const nextIdx =
						e.key === "Home"
							? 0
							: e.key === "End"
								? items.length - 1
								: e.key === "ArrowDown"
									? (idx + 1) % items.length
									: idx <= 0
										? items.length - 1
										: idx - 1;
					items[nextIdx]?.focus({ preventScroll: true });
					return;
				}
				if ((e.key === "Enter" || e.key === " ") && idx >= 0) {
					e.preventDefault();
					items[idx].click();
					return;
				}
			}

			// Keyboard resizing on split gutters
			const gut = e.target?.closest?.("[data-split-gut]");
			if (gut) {
				const [bStr, pathStr, idxStr] = gut.dataset.splitGut.split(":");
				const bandIdx = Number(bStr);
				const childIdx = Number(idxStr);
				const path = pathStr ? pathStr.split(",").map(Number) : [];
				const next = cloneObj(layout);
				const split = next.bands[bandIdx] ? nodeAt(next.bands[bandIdx].node, path) : null;
				if (isSplit(split)) {
					const isRow = split.d === "row";
					if ((isRow && e.key === "ArrowLeft") || (!isRow && e.key === "ArrowUp")) {
						e.preventDefault();
						if (shiftSplitShare(split, childIdx, -0.05)) setLayout(next);
						return;
					}
					if ((isRow && e.key === "ArrowRight") || (!isRow && e.key === "ArrowDown")) {
						e.preventDefault();
						if (shiftSplitShare(split, childIdx, 0.05)) setLayout(next);
						return;
					}
					if (e.key === "Enter" || e.key === "0") {
						e.preventDefault();
						if (equalizeSplitShares(split)) setLayout(next);
						return;
					}
				}
			}

			// Keyboard resizing on band bottom height handle
			const bandRy = e.target?.closest?.("[data-band-resize-y]");
			if (bandRy) {
				const bandIdx = Number(bandRy.dataset.bandResizeY);
				const next = cloneObj(layout);
				const band = next.bands[bandIdx];
				if (band) {
					const bandEl = root.querySelector(`.tk-band[data-band-idx="${bandIdx}"]`);
					const cur = Number.isFinite(band.height) ? band.height : bandEl?.getBoundingClientRect().height || 260;
					if (e.key === "ArrowUp") {
						e.preventDefault();
						band.height = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(cur - 32)));
						setLayout(next);
						return;
					}
					if (e.key === "ArrowDown") {
						e.preventDefault();
						band.height = Math.max(MIN_BAND_HEIGHT, Math.min(MAX_BAND_HEIGHT, Math.round(cur + 32)));
						setLayout(next);
						return;
					}
					if (e.key === "Enter" || e.key === "0") {
						e.preventDefault();
						delete band.height;
						setLayout(next);
						return;
					}
				}
			}

			if (["Enter", " "].includes(e.key) && e.target.matches("[data-inspect-row], [data-vdate], [data-hmdate]")) {
				e.preventDefault();
				onClick(e);
			} else if (e.key === "r" && !e.metaKey && !e.ctrlKey && e.target?.tagName !== "INPUT") {
				e.preventDefault();
				void loadSnapshot({ force: true });
			} else if (e.key === "Escape") {
				if (menuTileId) {
					closePaneMenu({ restoreFocus: true });
				} else if (popOpen) {
					popOpen = false;
					render();
				} else if (state.inspect) {
					state.inspect = null;
					renderAll();
				} else if (state.selectedDate) {
					state.selectedDate = null;
					renderAll();
				}
			}
		};

		root.addEventListener("pointerdown", onPointerDown);
		root.addEventListener("dblclick", onDblClick);
		root.addEventListener("change", onChange);
		root.addEventListener("click", onClick);
		root.addEventListener("input", onInput);
		root.addEventListener("mousemove", onMove);
		root.addEventListener("mouseleave", hideTip);
		root.addEventListener("keydown", onKey);

		const inst = {
			el: root,
			render,
			visible: () => isVisible,
			onShow: () => {
				isVisible = true;
				layout = layoutStore.get();
				bindUsageLeft();
				F.usageLeft?.reading?.refresh?.();
				render();
				void loadSnapshot({ force: false });
				scheduleRefresh();
			},
			onHide: () => {
				isVisible = false;
				popOpen = false;
				closePaneMenu();
				hideTip();
				if (!anyVisible()) clearRefreshTimer();
			},
			destroy: () => {
				isVisible = false;
				instances.delete(inst);
				clearTimeout(clearDragFlagTimer);
				if (dragLive) {
					activeCleanup?.();
					window.dispatchEvent(new Event("pointercancel"));
				} else {
					activeCleanup?.();
				}
				closePaneMenu();
				unsubStore?.();
				root.removeEventListener("pointerdown", onPointerDown);
				root.removeEventListener("dblclick", onDblClick);
				root.removeEventListener("change", onChange);
				root.removeEventListener("click", onClick);
				root.removeEventListener("input", onInput);
				root.removeEventListener("mousemove", onMove);
				root.removeEventListener("mouseleave", hideTip);
				root.removeEventListener("keydown", onKey);
			},
		};
		instances.add(inst);
		render();
		return inst;
	}

	// Register side-panel tab (safe whether side-panel loads before, after, or is off)
	const panelSurf = createSurface({ inPanel: true });
	panelSurf.el.hidden = true;
	const tabIcon = icon("gauge", "lu");
	const tabHandle = F.window.panel.tab({
		id: ID,
		label: APP_TITLE,
		el: panelSurf.el,
		icon: tabIcon,
		order: 75,
		tip: `${APP_TITLE}  ⌘⌥T`,
		onShow() {
			panelSurf.el.hidden = false;
			panelSurf.onShow();
		},
		onHide() {
			panelSurf.el.hidden = true;
			panelSurf.onHide();
		},
	});

	const pageSurf = createSurface();
	pageSurf.el.hidden = true;
	pageSurf.el.id = "tokemonView";
	me.slot("pages").add({
		id: ID,
		label: APP_TITLE,
		icon: tabIcon,
		order: 65,
		words: "token usage cost cache burn rate quota limits dashboard tokemon",
		view: pageSurf.el,
		open() {
			pageSurf.el.hidden = false;
			pageSurf.onShow();
		},
		close() {
			pageSurf.el.hidden = true;
			pageSurf.onHide();
		},
	});

	// App-wide shortcut declared in extension.toml [[keys]]
	const undefKey = F.keys?.define?.({
		id: "tokemon.open",
		keys: "⌘⌥T",
		title: `${APP_TITLE} (side panel)`,
		group: "Panels",
		run: () => {
			if (tabHandle.registered) tabHandle.toggle();
			else F.window.pages.toggle(ID);
		},
	});

	me?.keep?.(() => {
		disposed = true;
		clearRefreshTimer();
		unsubUsageLeft?.();
		unsubUsageLeft = null;
		if (typeof undefKey === "function") undefKey();
		panelSurf.destroy();
		pageSurf.destroy();
	});
})();
