import { createInterface } from 'node:readline';
import type { AnalyticsStore } from './db.ts';
import { buildOverviewReport, querySemanticMetric, SEMANTIC_METRICS } from './metrics.ts';
import { siteInsights } from './insights.ts';
import { fullAccess, type McpScope } from './mcpScope.ts';
import { callTrackingTool, TRACKING_READ_TOOLS, TRACKING_TOOL_NAMES, TRACKING_WRITE_TOOLS } from './mcpTrackingTools.ts';
import { listSessionJourneys } from './sessionJourneys.ts';
import type { IngestPayload } from './types.ts';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: 'list_sites',
    annotations: { title: 'List sites', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'List all registered websites/properties tracked in FetchedBy along with 24h event counts.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_metrics',
    annotations: { title: 'List metrics', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'List all deterministic semantic analytics metrics supported by FetchedBy.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'query_metric',
    annotations: { title: 'Query a metric', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: `Query a semantic metric: ${Object.keys(SEMANTIC_METRICS).join(', ')}. list_metrics describes what each one returns.`,
    inputSchema: {
      type: 'object',
      properties: {
        metric: { type: 'string' },
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        windowHours: { type: 'number', default: 24 },
      },
      required: ['metric'],
    },
  },
  {
    name: 'get_overview',
    annotations: { title: 'Get the overview', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'Get the unified multi-actor overview (humans, browser agents, AI proxies, indexers, MCP tools, and readiness issues).',
    inputSchema: {
      type: 'object',
      properties: {
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        windowHours: { type: 'number', default: 24 },
      },
    },
  },
  {
    name: 'get_recommendations',
    annotations: { title: 'Get recommendations', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'Tailored advice for growing this site\'s traffic and conversions, from fixed rules over its own data: AI agents failing at checkout, pages AI assistants can\'t read, AI assistants sending visitors, landing pages people leave, buying pages that don\'t convert, missing conversion tracking, and how automated the traffic is. Each item has a level (act, watch, good), the finding, advice and the data behind it.',
    inputSchema: {
      type: 'object',
      properties: {
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        windowHours: { type: 'number', default: 168 },
      },
    },
  },
  {
    name: 'inspect_ai_readiness',
    annotations: { title: 'Inspect AI readiness', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'Inspect HTTP errors, rate limits, and empty JS shells encountered by AI user-proxies and search indexers.',
    inputSchema: {
      type: 'object',
      properties: {
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        windowHours: { type: 'number', default: 24 },
      },
    },
  },
  {
    name: 'list_sessions',
    annotations: { title: 'List sessions', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'List recent browser sessions with each visitor\'s journey: pages in order, time on each page, and whether it was a human or an agent.',
    inputSchema: {
      type: 'object',
      properties: {
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        limit: { type: 'number', default: 20 },
      },
    },
  },
  {
    name: 'list_recent_events',
    annotations: { title: 'List recent events', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'List the most recent raw events across Edge, Browser JS, and MCP surfaces.',
    inputSchema: {
      type: 'object',
      properties: {
        siteId: { type: 'string', description: 'From list_sites; optional when you can read only one site' },
        limit: { type: 'number', default: 25 },
      },
    },
  },
  {
    name: 'get_credit',
    annotations: { title: 'Get credit balance', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: 'The prepaid FetchedBy credit on this account: balance, daily spending cap, recent spending, and the API endpoints for spending it or getting a card payment link to add more.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'rotate_token',
    // Replaces the token in use: the client must save the new one
    annotations: { title: 'Rotate API token', readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    description: 'Replace the bearer token this connection uses. Returns a new token; the current one stops working immediately, so the MCP configuration needs the new token before the next call.',
    inputSchema: { type: 'object', properties: {} },
  },
  ...TRACKING_READ_TOOLS,
  ...TRACKING_WRITE_TOOLS,
];

export const MCP_TOOL_SUMMARIES = MCP_TOOLS.map((t) => ({ name: t.name, description: t.description }));

export const MCP_SERVER_VERSION = '0.2.0';

// A connection only sees the token, credit and rule-changing tools when it may use them, so directory apps stay read-only unless allowed
export const toolsFor = (scope: Pick<McpScope, 'rotateToken' | 'credit' | 'trackingEditor'>) =>
  MCP_TOOLS.filter((t) => (t.name !== 'rotate_token' || scope.rotateToken) && (t.name !== 'get_credit' || scope.credit) && (scope.trackingEditor || !TRACKING_WRITE_TOOLS.includes(t)));

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export function handleMcpRequest(
  store: AnalyticsStore,
  req: JsonRpcRequest,
  scope: McpScope = fullAccess(store)
): Record<string, unknown> | null {
  if (req.method === 'notifications/initialized') {
    return null;
  }

  if (req.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: req.id ?? null,
      result: {
        protocolVersion: PROTOCOL_VERSIONS.includes(String(req.params?.protocolVersion)) ? req.params?.protocolVersion : PROTOCOL_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'fetchedby', version: MCP_SERVER_VERSION },
      },
    };
  }

  if (req.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: req.id ?? null,
      result: { tools: toolsFor(scope) },
    };
  }

  if (req.method === 'tools/call') {
    const params = req.params ?? {};
    const toolName = String(params.name ?? '');
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    const siteId = typeof args.siteId === 'string' && args.siteId ? args.siteId : scope.defaultSiteId();
    const windowHours = typeof args.windowHours === 'number' ? args.windowHours : 24;

    try {
      let data: unknown;
      if (toolName !== 'list_sites' && toolName !== 'list_metrics' && toolName !== 'rotate_token' && toolName !== 'get_credit') scope.assertReadable(siteId);
      if (toolName === 'rotate_token') {
        if (!scope.rotateToken) throw new Error('This connection has no rotatable token (a server environment token, or a local stdio connection).');
        const { token } = scope.rotateToken();
        data = { token, note: 'Your previous token no longer works. Replace it in your MCP configuration now.' };
      } else if (toolName === 'get_credit') {
        if (!scope.credit) throw new Error('This connection has no prepaid credit: apps connected through sign-in, and local connections, only read analytics.');
        data = scope.credit();
      } else if (toolName === 'list_sites') {
        data = scope.sites();
      } else if (toolName === 'list_metrics') {
        data = Object.values(SEMANTIC_METRICS).map((m) => ({ name: m.name, description: m.description }));
      } else if (toolName === 'query_metric') {
        data = querySemanticMetric(store, String(args.metric ?? ''), siteId, windowHours);
      } else if (toolName === 'get_overview') {
        data = buildOverviewReport(store, siteId, windowHours);
      } else if (toolName === 'get_recommendations') {
        // Advice needs a week of data, unlike the other tools' 24-hour default
        const hours = typeof args.windowHours === 'number' ? args.windowHours : 168;
        data = { siteId, windowHours: hours, recommendations: siteInsights(store, siteId, hours) };
      } else if (toolName === 'inspect_ai_readiness') {
        const overview = buildOverviewReport(store, siteId, windowHours);
        data = {
          siteId,
          windowHours,
          issues: overview.aiReadinessIssues,
          correlations: overview.agentToHumanCorrelations,
        };
      } else if (toolName === 'list_sessions') {
        const limit = typeof args.limit === 'number' ? Math.min(args.limit, 100) : 20;
        data = listSessionJourneys(store, siteId, limit);
      } else if (TRACKING_TOOL_NAMES.has(toolName)) {
        data = callTrackingTool(store, scope, toolName, siteId, args);
      } else if (toolName === 'list_recent_events') {
        const limit = typeof args.limit === 'number' ? Math.min(args.limit, 200) : 25;
        data = store.listRecent(siteId, limit);
      } else {
        return {
          jsonrpc: '2.0',
          id: req.id ?? null,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        };
      }

      return {
        jsonrpc: '2.0',
        id: req.id ?? null,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id: req.id ?? null,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id: req.id ?? null,
    error: { code: -32601, message: `Method not found: ${req.method}` },
  };
}

/**
 * Starts a stdio MCP server so Claude Code, Cursor, or Claude Desktop can query FetchedBy directly.
 */
export function startStdioMcpServer(store: AnalyticsStore): void {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed) as JsonRpcRequest;
      const res = handleMcpRequest(store, req);
      if (res) {
        process.stdout.write(`${JSON.stringify(res)}\n`);
      }
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
        })}\n`
      );
    }
  });
}

/**
 * Helper SDK for external MCP server builders to report tool-call telemetry into FetchedBy.
 */
export async function instrumentMcpTool<T>(
  options: {
    endpoint: string;
    siteId?: string;
    clientName: string;
    clientVersion?: string;
    toolName: string;
    sessionId?: string;
  },
  fn: () => Promise<T>
): Promise<T> {
  const started = Date.now();
  let success = true;
  try {
    return await fn();
  } catch (err) {
    success = false;
    throw err;
  } finally {
    const payload: IngestPayload = {
      siteId: options.siteId ?? 'default',
      sessionId: options.sessionId,
      surface: 'mcp_tool',
      eventName: 'mcp_call',
      path: `/mcp/${options.toolName}`,
      mcpClientName: options.clientName,
      mcpClientVersion: options.clientVersion,
      mcpToolName: options.toolName,
      mcpSuccess: success,
      durationMs: Date.now() - started,
      statusCode: success ? 200 : 500,
    };
    fetch(options.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }
}
