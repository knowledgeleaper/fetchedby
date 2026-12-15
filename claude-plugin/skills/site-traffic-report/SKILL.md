---
name: site-traffic-report
description: Report who visited a website tracked in FetchedBy, separating people from AI assistants, AI search indexers, training crawlers, automated browsers and other bots, with where they came from and what to do next. Use when the user asks about their site's traffic, visitors, bots, crawlers or AI assistants.
---

# Site traffic report

1. Call `list_sites`. If the user has more than one site and didn't name one, ask which, or report on the busiest.
2. Call `get_overview` with the `siteId` and a `windowHours` that matches the question (24 for "today", 168 for "this week", 720 for "this month").
3. Call `query_metric` with `metric: "traffic_sources"` and the same window for where visits arrived from.
4. Call `get_recommendations` for advice drawn from the site's own data.

Report in this order:
- People versus automated visitors, with the counts. Name the biggest automated visitors (for example "ChatGPT-User", "Meta crawler").
- The top sources for people, and any AI assistant (ChatGPT, Perplexity, Claude) that sent visitors.
- At most three recommendations, each with the evidence behind it.

Rules:
- "Unconfirmed" means a browser that never ran the page script. Don't count it as a person or as a bot; say what it is.
- Quote the numbers the tools return. Don't estimate figures the tools didn't give.
- If the site has no events yet, say so: the site needs the FetchedBy tracking tag added to its pages, which the setup guide in the FetchedBy docs explains.
