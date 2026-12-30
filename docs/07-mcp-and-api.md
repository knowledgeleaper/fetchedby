---
id: mcp-and-api
title: MCP Server & Semantic API
sidebar_position: 7
description: Query analytics from Claude Code or Cursor via MCP, and instrument your own MCP servers.
---

# MCP Server & Semantic API

FetchedBy works on **both sides** of the Model Context Protocol (MCP):
1. **FetchedBy as an MCP Server:** Your coding or ops agents query FetchedBy directly over stdio JSON-RPC 2.0.
2. **FetchedBy as MCP Telemetry:** Your own remote MCP servers report tool-call usage, latency, and failures into FetchedBy.

```mermaid title="FetchedBy as an MCP server, and as telemetry for yours"
flowchart LR
  subgraph External["Your Product's MCP Server"]
    TOOL["Tool Handler<br/>(instrumentMcpTool)"]
  end

  subgraph AP["FetchedBy"]
    ING["POST /api/ingest"]
    DB[("SQLite Events")]
    SRV["Stdio MCP Server<br/>(npm run mcp)"]
  end

  subgraph Dev["Developer / Ops Agent"]
    CLAUDE["Claude Code / Cursor"]
  end

  TOOL -- "mcp_call latency & success" --> ING --> DB
  DB --> SRV <-- "JSON-RPC 2.0" --> CLAUDE
```

## Connecting Claude or ChatGPT

**Claude (claude.ai and Claude Desktop):** Settings → Connectors → Add custom connector, with the URL `https://fetchedby.com/mcp`. **ChatGPT:** add the [FetchedBy app](https://chatgpt.com/plugins/plugin_asdk_app_6b21c07bdeb081919893a0a3d25a0f69) from ChatGPT's app directory. Either one opens a FetchedBy page where you approve the connection with your site's API token, or your dashboard email and password. Lost the token? Get a new one by email at `/account/recover` first.

Connected apps can read your sites' analytics. On the approval page you can also tick **Also let it change what FetchedBy tracks**, which lets the app add and remove [tracking rules](#tracking-rules) on sites you own; leave it unticked and the app stays read-only. Rotating all your tokens, or recovering a lost one by email, disconnects them; connect again afterwards. This uses standard OAuth 2.1 with PKCE and dynamic client registration, so any MCP client that supports OAuth works the same way.

Each app that registers is logged step by step: registered, opened the approval page, approved or cancelled, connected, and which tools it calls. Only the app, step, time and account are kept, never tokens or what was asked. A server owner sees every app in the dashboard's *Connected Apps* section, or with `node src/cli.ts apps [--days 7]`, and gets an email when an app finishes connecting if `AGENTPULSE_NOTIFY_EMAIL` is set. The live-data page shows how many apps registered and connected, and names only apps that are calling tools.

## Querying FetchedBy from Claude Code or Cursor

**Hosted (or any running server):** connect to the remote MCP endpoint over Streamable HTTP, using the API token for your site:

```bash
claude mcp add --transport http fetchedby https://fetchedby.com/mcp \
  --header "Authorization: Bearer $AGENTPULSE_TOKEN"
```

For Cursor or Claude Desktop, add a server with URL `https://fetchedby.com/mcp` and the same `Authorization` header. A token only sees the sites it belongs to; if it has one site, tools don't need a `siteId`. A self-hosted server serves the same endpoint at `/mcp`.

**Self-hosted, local:** start the stdio MCP server against your SQLite database:

```bash
AGENTPULSE_DB=/data/agentpulse.sqlite npm run mcp
```

Exposed MCP tools:
- `list_sites` — Lists all tracked sites and 24h event counts.
- `list_metrics` — Lists all semantic metrics and descriptions.
- `query_metric` — Executes a deterministic metric (e.g. `actor_breakdown`, `traffic_sources`, `page_actions`, `session_summary`, `ai_fetch_error_rate`, `mcp_tool_success_rate`, `human_conversion_rate`; `list_metrics` has them all).
- `get_overview` — Returns the unified multi-actor report, top pages, and correlations.
- `inspect_ai_readiness` — Surfaces HTTP `403`/`429` blocks, empty JS shells, and AI-to-human correlations.
- `list_recent_events` — Returns recent raw events across Edge, JS, and MCP surfaces.
- `list_clickables`, `list_tracking_rules`, `preview_tracking_rule` — What visitors click, and the site's [tracking rules](#tracking-rules).
- `add_tracking_rule`, `remove_tracking_rule`, `restore_tracking_rule`, `set_goal` — Change the rules, and choose which rule counts as an engaged visit for [ad click feedback](/docs/ad-click-feedback). Available to API tokens on sites you own, and to apps you allowed to change tracking.

## Tracking rules

A tracking rule names something visitors do, so FetchedBy counts it: a **click** on an element or link, a form **submit**, reaching a **page**, **scroll**ing through at least a percentage of a page, or spending at least some **time** on it. Rules are matched on the server against visits already recorded, so a new rule counts past visits too, and nothing on your site changes. They can't read what visitors type.

Ask Claude something like *"Count people who click Book a demo on the pricing page"*. It calls `list_clickables` to find the element, `preview_tracking_rule` to show what the rule would have counted, then `add_tracking_rule`. For example:

```json
{ "name": "Book demo", "kind": "click", "page": "/pricing", "selector": "#hero a.btn-primary" }
```

Selectors use tag, `#id` and `.class` parts only (up to four, e.g. `section#hero > a`), matched against the element path the tracker records with each click. `page`, `text` and `target` take `*` as a wildcard. Removing a rule keeps it in the history with who removed it, and `restore_tracking_rule` brings it back. A site can have up to 50 rules.

## Rotating your API token

Tokens don't expire. If one leaks (a committed `.mcp.json`, a shell history, a screenshot), replace it:

```bash
curl -X POST https://fetchedby.com/api/tokens/rotate -H "Authorization: Bearer $TOKEN"
```

The response has the new token, shown once. The token you called with stops working immediately, so update your MCP configuration straight away. Over MCP, the `rotate_token` tool does the same. Signed in to the dashboard, **New API token** replaces all your tokens at once.

`GET /api/tokens` lists your tokens by their last four characters, with when each was created and last used (to the hour), so you can spot one you no longer use.

## Instrumenting Your Own MCP Server

Wrap any async MCP tool handler with `instrumentMcpTool` from `src/mcp.ts`:

```ts
import { instrumentMcpTool } from './src/mcp.ts';

const result = await instrumentMcpTool(
  {
    endpoint: 'https://fetchedby.com/api/ingest',
    siteId: 'docs-mcp',
    clientName: 'Claude Desktop',
    toolName: 'search_docs',
  },
  async () => runSearchDocs(query)
);
```

## CI Deploy Guardrails (`check`)

Run `node src/cli.ts check --site my-blog` in CI or post-deploy hooks. It exits with code `1` if `ai_fetch_error_rate` exceeds `10%` and outputs any newly detected `empty_js_shell` warnings.
