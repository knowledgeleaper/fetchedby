# FetchedBy plugin for Claude

FetchedBy is web analytics that tells people apart from AI agents: AI assistants, AI search indexers, training crawlers, browser agents and other bots. This plugin connects Claude to your FetchedBy account so you can ask about your website's traffic in plain language.

## What it includes

- **The FetchedBy connector** (`.mcp.json`): the remote MCP server at `https://fetchedby.com/mcp`. You sign in with OAuth on fetchedby.com; the plugin holds no keys or secrets.
- **Three skills**:
  - `site-traffic-report`: people versus automated visitors, where visits came from, and advice drawn from your data.
  - `email-campaign-check`: real clicks on UTM-tagged campaign links versus email-security link scanners and other bots.
  - `ai-readiness-check`: pages AI assistants and AI search indexers failed to read, and how to fix them.

## What it runs, sends and fetches

The plugin runs no local code. The skills are instructions only. Every action is a call to the FetchedBy MCP server at `https://fetchedby.com/mcp`, made with the access you grant when you sign in. Apps connected this way can only read analytics for the sites your account can see; they can't change sites, settings or billing. The plugin sends nothing to any other service.

## Requirements

A FetchedBy account with at least one site. A free 14-day trial is available at https://fetchedby.com/try, or you can self-host FetchedBy (MIT licensed).

## Support

- Docs: https://fetchedby.com/docs
- Privacy policy: https://fetchedby.com/privacy
- Terms: https://fetchedby.com/terms
