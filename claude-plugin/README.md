# FetchedBy plugin for Claude

FetchedBy is web analytics that tells human visitors apart from automated ones: AI assistants, AI search indexers, training crawlers, automated browsers and other bots. This plugin connects Claude to your FetchedBy account so you can ask about your website's traffic in plain language.

## What it includes

- **The FetchedBy connector**: the remote MCP server at `https://fetchedby.com/mcp`. You approve the connection on fetchedby.com, and the plugin itself stores nothing.
- **Three skills**:
  - `site-traffic-report`: people versus automated visitors, where visits came from, and advice drawn from your data.
  - `email-campaign-check`: real clicks on UTM-tagged campaign links versus email-security link scanners and other bots.
  - `ai-readiness-check`: pages AI assistants and AI search indexers failed to read, and how to fix them.

## What it runs, sends and fetches

The plugin runs no local code. The skills are instructions only. Every action is a read from the FetchedBy MCP server at `https://fetchedby.com/mcp`, for the sites your FetchedBy account can see. It can't change your sites or billing, and it sends nothing to any other service.

## Requirements

A FetchedBy account with at least one site. A free 14-day trial is available at https://fetchedby.com/try, or you can self-host FetchedBy (MIT licensed).

## Support

- Docs: https://fetchedby.com/docs
- Privacy policy: https://fetchedby.com/privacy
- Terms: https://fetchedby.com/terms
