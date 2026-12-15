---
name: ai-readiness-check
description: Find the pages of a website that AI assistants and AI search indexers failed to read (errors, rate limits, pages empty until JavaScript runs) and explain how to fix each one. Use when the user asks whether ChatGPT, Perplexity or other AI tools can read their site.
---

# AI readiness check

1. Call `list_sites` and pick the site.
2. Call `inspect_ai_readiness` with the `siteId` and `windowHours: 168`.
3. Call `query_metric` with `metric: "ai_fetch_error_rate"` and the same window for the overall failure rate.

Report:
- The overall share of AI fetches that failed.
- Each failing page with the visitor (for example ChatGPT-User), the status code or problem, and how many times it happened. Group repeats.
- A fix for each kind of problem: a 403 usually means a firewall or bot rule is blocking that visitor; a 429 means rate limiting; an empty page means the content only appears after JavaScript runs, so serve it in the HTML.

Rules:
- If nothing failed, say so plainly; that's a good result.
- Don't recommend blocking or allowing a particular AI company. That's the user's choice. Explain the trade-off if they ask.
