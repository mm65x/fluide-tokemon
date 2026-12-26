---
name: tokemon
description: "Query live cross-provider coding-agent token usage, cost, cache hit rate, burn rate, budgets, and top sessions. Use when the user asks about token spend, costs across tools, cache efficiency, or how busy today/this week/this month has been."
---

# Token usage

Use `tokemon_summary` and `tokemon_sessions` to read the same multi-provider usage data shown in the **Token usage** side-panel tab (`⌘⌥T`) and sidebar page.

- `tokemon_summary({ scope, providers? })` — totals, USD cost, tokens, cache hit %, estimated cache savings, rolling 60m burn rate, cache warmth countdown, budgets, clients, API providers, and insight hint.
- `tokemon_sessions({ scope, limit?, providers? })` — top sessions ranked by cost (falling back to all-time if the chosen window has no sessions yet).

Both tools are read-only and run offline against the local SQLite cache and cached LiteLLM pricing table provided by `tokemon`.
