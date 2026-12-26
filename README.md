# Token usage for fluide

A fluide plugin that brings a customizable tiled token-usage dashboard into fluide as both a **side-panel tab** (`⌘⌥T`) and a **full sidebar page**, plus matching read-only agent tools (`tokemon_summary`, `tokemon_sessions`).

Stage: `prototype` (tier 2: local standalone plugin package).

## What it does

- **Summary cards pinned at the top (`Today`, `This Week`, `This Month`, `All Time`)**: clickable to switch active scope, with cost/token primary toggle, period-over-period delta badges, inline sparklines, and individual hide/show toggles.
- **Customizable dynamic split-tree tiling**:
  - Drag any pane by its move handle (or header title bar) onto another pane's **center** to swap, **left/right** edge to place side-by-side, or **top/bottom** edge to stack inside a column (or place on its own row).
  - Drop onto a **row separator** (or outer edge of a split row) to pull a pane back into its own full-width row.
  - Drag **horizontal/vertical split gutters** between adjacent panes to share width or height (arrow keys adjust, double-click equalizes).
  - Drag a row's **bottom height handle** or any pane's **bottom-right corner grip** to resize width and height together (double-click resets).
  - Unified single-row pane headers include each pane's mode tabs/badges, a **`⋯` keyboard-accessible arrange/resize menu** (Move up/down, Move to own row / Place beside previous, Wider/Narrower, Taller/Shorter, Reset size, Remove pane), and `×` remove with **Undo** toast.
  - Layouts persist separately for the **side panel** and **full page** via `fluide.lib.stored` (automatically migrating older `v1` row layouts to `v2` split-tree bands), surviving restarts and syncing across windows. Narrow containers fold multi-column splits cleanly without overwriting your saved wide layout.
- **Reuses fluide's existing capabilities**:
  - **`arrange`**: drag previews, pointer shields, and resize dividers (with a standalone fallback when off).
  - **`usage-left`**: live subscription quotas (5-hour / weekly limits and reset times) in both **Subscription limits** and **Breakdown → Quotas**.
  - **`fluide.session`**: matching sessions show **in fluide** and offer **Open conversation** inside the inspector.
  - **`fluide.lib.stored`**: cross-window persistent layout preferences.
- **Panes included**: Burn & warmth ribbon, Usage breakdown (`Models` / `Daily` / `Sessions` with search, sorting, and stable row selection), Cache & token mix (with Inspector mode), Breakdown (`Clients` / `APIs` / `Quotas` / `Sources`), Pace & forecast (budgets, projection, streak, best day, peak hour), Velocity (`Today 24h` / `14d Trend`), Explorer (`Sessions` / `16w Map` / `Shape` with top-3 concentration %), 24×7 activity matrix, and Subscription limits.

## Data sources

Runs offline and read-only on the local machine via [`tokemon`](https://github.com/mm65x/tokemon) (`status`, `report`, `sessions`, `discover`, `budget`, `mcp --offline --no-watch` for `get_burn_rate`, and optional read-only `usage.db` + `pricing_compact.json` cache via a worker thread). Subscription quotas come from fluide's own `usage-left` plugin.

## Install

```sh
pi install git:github.com/mm65x/fluide-tokemon
```

Or install from a local checkout:

```sh
pi install /path/to/fluide-tokemon
```

## Tests

```sh
npm test
```
