---
id: numbers-differ
title: Why Your Numbers Differ
sidebar_position: 9
description: Why FetchedBy, Google Analytics and Cloudflare report different visitor counts for the same site, and how to close each gap.
---

# Why your numbers differ from Google Analytics and Cloudflare

Put FetchedBy, Google Analytics and Cloudflare on the same site and you'll get three different answers. None of them is wrong: each one counts something different. On a typical site the order is:

**Cloudflare > FetchedBy > Google Analytics**

| Tool | What it counts | Why its number looks the way it does |
|---|---|---|
| **Cloudflare** | Every request that reaches its network: pages, images, scripts, bots, scanners and AI crawlers. | The highest number. "Unique visitors" means distinct IP addresses, so one person on wifi and then on their phone counts twice, and every bot counts too. Most of it isn't people. |
| **Google Analytics** | Browsers that run its script, aren't blocking it and, in the EU and UK, accepted the cookie banner. | The lowest number for people. Ad blockers and declined banners typically hide 20–40% of real visitors. It filters out known bots and never sees AI fetchers at all. |
| **FetchedBy** | Browsers that run its script, labelled as people or browser agents. If you also send your server or CDN logs, it adds every AI fetcher and crawler. | In between. It sets no cookies, so there's no banner to decline and it sees more people than Google Analytics. It sees visitors that don't run scripts only if your server sends them. |

## The gaps, and how to close them

### FetchedBy shows more people than Google Analytics

That's expected. Visitors who decline a cookie banner or block Google's script are still counted, because FetchedBy needs neither cookies nor consent. Some ad blockers block FetchedBy too, but fewer of them do.

### Cloudflare shows far more visitors than FetchedBy

Cloudflare counts requests, not people. Most of the difference is bots, crawlers, uptime checks and scanners that never load a page in a browser. FetchedBy files those under *Unconfirmed browsers* and the bot categories instead of counting them as people.

### FetchedBy shows few or no AI assistants

ChatGPT, Claude and Perplexity fetch pages without running JavaScript, so the page script never sees them. To count them, send a line per request from your server, CDN or a Cloudflare Worker to `/api/ingest`: see [Step 3 of the setup guide](/docs/setup-tracking#step-3-add-edge-middleware-for-ai-fetchers-recommended). When both arrive for the same page view they're merged, not counted twice.

If your site runs on a hosted builder such as Webflow, Squarespace or Wix, you can't add server code. If Cloudflare sits in front of the site, a Worker on your domain can still forward requests. Otherwise, FetchedBy counts people and browser agents only, and the dashboard says so.

### Session and visitor counts don't match

Each tool defines them differently. Google Analytics uses a cookie that lasts up to two years. FetchedBy groups visits on its servers from a visitor hash that changes daily, with a session ending after 30 idle minutes, and Cloudflare uses IP addresses. Compare page views between tools rather than visitors: page views are the closest like-for-like number.

## A real example

One small shop had all three tools on its site. Cloudflare said there were no bots, Google Analytics said nearly everything came from bot farms in Singapore and China, and FetchedBy found mostly Meta's crawler and about 60 real people. [Read how the three answers fit together](/stories/three-tools-three-answers).

## Which number to use

- **How many people read your site:** FetchedBy's *People* count. It's closer to the truth than Google Analytics because consent and blockers hide less of it.
- **How much load your server handles:** Cloudflare's request count.
- **Which AI assistants read and recommend you:** FetchedBy, with server logs sent.
