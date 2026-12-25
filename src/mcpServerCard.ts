import { MCP_SERVER_VERSION, toolsFor } from './mcp.ts';

export const SERVER_CARD_PATH = '/.well-known/mcp/server-card.json';

// Lets directories and scanners see the tools without connecting: /mcp itself must keep answering 401 without a token,
// because that 401 is what starts the sign-in in Claude and ChatGPT
export function mcpServerCard(publicUrl: string) {
  return {
    serverInfo: { name: 'fetchedby', title: 'FetchedBy', version: MCP_SERVER_VERSION },
    description: 'Analytics that tells people from AI agents: which AI assistants, crawlers and agents read your site, next to your real visitors.',
    websiteUrl: publicUrl,
    documentationUrl: `${publicUrl}/llms.txt`,
    iconUrl: `${publicUrl}/favicon.ico`,
    transport: { type: 'streamable-http', url: `${publicUrl}/mcp` },
    capabilities: { tools: { listChanged: false } },
    authentication: {
      required: true,
      schemes: ['oauth2', 'bearer'],
      oauthProtectedResource: `${publicUrl}/.well-known/oauth-protected-resource`,
      note: 'Claude and ChatGPT sign in with OAuth. Other clients send "Authorization: Bearer <token>"; a free trial at /try gives one.',
    },
    // What an app connected through sign-in sees; site owners who allow it also get the tracking-rule editing tools
    tools: toolsFor({}),
  };
}
