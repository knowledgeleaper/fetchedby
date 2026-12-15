---
name: email-campaign-check
description: Check how many clicks on an email, CRM or ad campaign came from real people rather than email-security link scanners (Mimecast, Proofpoint, Cisco, Barracuda) and other bots, and which campaign variants converted. Use when the user asks about campaign clicks, click rates or UTM-tagged links.
---

# Email campaign check

1. Call `list_sites` and pick the site the campaign links point to.
2. Call `query_metric` with `metric: "campaigns"` and `windowHours: 168`, or longer if the campaign went out earlier.
3. Find the campaign the user named by its `campaign` value (the link's `utm_campaign`). If none matches, list the campaigns that do exist.

For each campaign, report:
- Total clicks, then how many were people, link scanners, other bots and unconfirmed browsers.
- `peopleShare` as the real-click rate, and compare it with the click count the user's email tool reported, if they gave one.
- Conversions, and the best `utm_content` variant by people and conversions.

Rules:
- Explain once that corporate email-security gateways open every link before the recipient sees it, which inflates the click rates email tools report.
- Microsoft Safe Links runs from Azure and usually shows as "unconfirmed", not as a link scanner. Say so when unconfirmed is high.
- If there are no campaigns, explain that links need `utm_campaign`, `utm_source`, `utm_medium` and optionally `utm_content` tags; the FetchedBy docs page on email and CRM campaigns has examples.
