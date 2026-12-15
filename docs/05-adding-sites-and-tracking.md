---
id: setup-tracking
title: Adding Sites & Tracking
sidebar_position: 5
description: How to register websites, install the head script, correlate Edge requests, and send custom events.
---

# Adding Sites & Setting Up Tracking

FetchedBy supports multiple independent websites out of the box, isolated by `siteId`.

## Step 1: Register a Site

- **Dashboard UI:** Sign in at `/` and click **`+ Add Site`** in the header.
- **API:** `POST /api/sites` with an owner session cookie or `Bearer` token:

```bash
curl -X POST https://fetchedby.com/api/sites \
  -H "Authorization: Bearer $AGENTPULSE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"siteId":"my-blog","name":"My Blog","domain":"blog.example.com","ingestKey":"optional-key"}'
```

- **Hosted on fetchedby.com:** start a [free 14-day trial](/try), [buy a site by card](/buy), or let an agent pay with x402. All three are described in [Plans, Trial & Billing](/docs/plans-and-billing).

- **Zero-config auto-registration:** If a site does not have an `ingestKey`, sending any event with `siteId: "my-blog"` automatically registers it in the `sites` table.

## Step 2: Add the Script to `<head>`

Place this in the `<head>` of your site to track human visits, Web Vitals duration, custom events, and browser-use agent signals:

```html
<script
  defer
  src="https://fetchedby.com/tracker.js"
  data-site="my-blog"
  data-endpoint="https://fetchedby.com/api/ingest"
></script>
```

:::tip
If you configured an `ingestKey` on that site, append `?key=your-ingest-key` to `data-endpoint` (for example, `https://fetchedby.com/api/ingest?key=your-ingest-key`).
:::

Send custom conversion or product events anywhere in your frontend JavaScript:

```js
window.agentpulse?.track('signup', { plan: 'pro' });
```

### Traffic sources

Every page view records where it came from: the referring site (Google, Hacker News, Product Hunt, ChatGPT and so on) or a tag in the link. Tag links you share yourself with `?utm_source=newsletter`, `?ref=newsletter` or `?source=newsletter`, and add `utm_campaign=` to tell posts apart, e.g. `https://example.com/?utm_source=producthunt&utm_campaign=launch-day`.

Moving between your own pages isn't counted as a source. The script learns which hosts your pages are served from, with or without `www`, and setting the site's domain helps too.

Read them with `GET /api/metric/traffic_sources?siteId=my-blog`, or MCP `query_metric` with `traffic_sources`. Each source is split into people, agents and unconfirmed browsers, with its top landing pages and campaigns. The dashboard shows the same table.

### Email and CRM campaigns

Most email and CRM tools (HubSpot, Mailchimp, Salesforce, Klaviyo) can add UTM tags to every link they send. FetchedBy reads `utm_campaign`, `utm_source`, `utm_medium` and `utm_content`, for example `https://example.com/pricing?utm_source=hubspot&utm_medium=email&utm_campaign=dec-renewal&utm_content=button-a`.

The click rate your email tool reports counts every time a link was opened, and many of those openings aren't people. Corporate email-security gateways open each link before the message reaches the inbox, to check it for malware. FetchedBy sees the visit itself and splits each campaign's clicks into:

| Column | What it counts |
|---|---|
| People | Visits where the page script confirmed a real browser in use |
| Unconfirmed | A browser address bar, but the page script never ran. Often Microsoft Safe Links, which runs from Azure and can't be told apart by network alone |
| Link scanners | Visits from the networks of email-security gateways: Mimecast, Proofpoint, Cisco Secure Email, Barracuda, Retarus, AppRiver, Zix, Hornetsecurity, Abnormal Security and Trend Micro |
| Other bots | Any other automated visitor |
| Real clicks | People as a share of all clicks |
| Conversions | People's sessions that reached a goal such as `signup` or `purchase` |

`utm_content` variants are listed per campaign with their people and conversions, so you can compare version A with version B. Read the report with `GET /api/metric/campaigns?siteId=my-blog&windowHours=168`, or MCP `query_metric` with `campaigns`. The dashboard shows the last 7 days.

### Page actions

The script also records what visitors do on a page, with no extra code:

- **Button clicks**, named by the button's `data-fb-action`, `aria-label` or first 40 characters of text
- **Outbound links** (to another site) and **downloads** (`.pdf`, `.zip`, `.csv` and similar, or links with `download`), with the link's address
- **Form submissions**, named by the form's `data-fb-action`, `name` or `id`, with where it posts to. **What was typed into a form is never sent.**

Ordinary links within your site aren't recorded as actions; the page view on the next page already counts them. To give any element a clear name, add `data-fb-action`:

```html
<button data-fb-action="add_to_cart">Add to cart</button>
```

Read them with `GET /api/metric/page_actions?siteId=my-blog`, or MCP `query_metric` with `page_actions`. Each action, including your `track()` events, is split into people, agents and unconfirmed browsers, so you can see which agents click your buttons and submit your forms. To record no actions, add `data-actions="off"` to the script tag.

### Recommendations

FetchedBy turns your own data into advice: AI agents trying and failing to check out, pages AI assistants can't read, AI assistants that send you visitors, landing pages people leave straight away, buying pages nobody converts on, missing conversion tracking, and traffic that's mostly automated. Each item says what was found, what to do, and how much data it rests on; nothing shows until there's enough data to say something useful.

It's in the weekly email under "What to do this week", on the dashboard, from `GET /api/metric/recommendations?siteId=my-blog&windowHours=168`, and from the MCP tool `get_recommendations`. Recording goals with `track('signup')` or `track('purchase')` makes the advice much sharper.

### Sessions

The script groups each visitor's pageviews into a **session**. A random ID is kept in `localStorage` on your own domain, shared across tabs. No cookies are used, and a session ends after 30 idle minutes. Single-page-app route changes (`history.pushState`, back/forward) count as pageviews, and a `page_exit` event records time on each page.

- `GET /api/sessions?siteId=my-blog`: recent sessions, each with its pages in order and time on page
- `GET /api/metric/session_summary?siteId=my-blog`: sessions, pages per session, bounce rate, duration and entry/exit pages, by actor type
- MCP tool `list_sessions`

To store nothing in the browser (e.g. before consent), add `data-sessions="off"` to the script tag. Pageviews are still counted, without session grouping.

## Step 3: Add Edge Middleware for AI Fetchers (Recommended)

Because `ChatGPT-User`, `Claude-User`, and `PerplexityBot` do not run `<script>` tags, forward HTTP requests from your server or Cloudflare Worker using `buildEdgeEvent`:

```mermaid title="How a server event and a page-script event merge into one visit"
sequenceDiagram
  participant Visitor as Visitor / AI Fetcher
  participant Edge as Your Server / Edge Worker
  participant AP as FetchedBy (/api/ingest)

  Visitor->>Edge: GET /pricing
  Edge->>AP: POST http_edge event (traceId=abc, statusCode=200, htmlBodySample)
  Edge-->>Visitor: HTML with <meta name="agentpulse-trace" content="abc">
  alt Visitor runs JavaScript (Human or Browser Agent)
    Visitor->>AP: tracker.js sends web_js event (traceId=abc, pointerEntropy)
    Note over AP: Same traceId -> merged into 1 row!
  else Visitor is Non-JS AI Fetcher
    Note over AP: Remains recorded as ai_user_proxy / ai_search_indexer
  end
```

In Node / Next.js / Edge middleware:

```ts
import { buildEdgeEvent } from './src/edge.ts';

const { traceId, payload } = buildEdgeEvent({
  siteId: 'my-blog',
  method: req.method,
  path: url.pathname,
  userAgent: req.headers.get('user-agent') ?? undefined,
  ip: req.headers.get('cf-connecting-ip') ?? undefined,
  statusCode: 200,
  htmlBodySample: html,
  // Lets FetchedBy spot programs that send a browser user agent but not the headers real browsers send
  secFetch: { mode: req.headers.get('sec-fetch-mode') ?? undefined, dest: req.headers.get('sec-fetch-dest') ?? undefined },
});

// Inject <meta name="agentpulse-trace" content="${traceId}"> into <head>
```

Passing `secFetch` is recommended. Every current browser sends `Sec-Fetch-Mode` and `Sec-Fetch-Dest`; a request with a browser user agent and neither is counted as a bot (`Browser-Impersonator`) instead of a person. Very old browsers (Safari before 16.4) don't send them and would be miscounted the same way.
