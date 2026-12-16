---
id: email-campaigns
title: Email & CRM Campaigns
sidebar_position: 10
description: Track email and CRM campaigns with UTM tags, and see real clicks separated from email-security link scanners.
---

# Email & CRM Campaigns

Most email and CRM tools (HubSpot, Mailchimp, Salesforce, Klaviyo) can add UTM tags to every link they send. FetchedBy reads `utm_campaign`, `utm_source`, `utm_medium` and `utm_content`, for example `https://example.com/pricing?utm_source=hubspot&utm_medium=email&utm_campaign=dec-renewal&utm_content=button-a`.

The click rate your email tool reports counts every time a link was opened, and many of those openings aren't people. Corporate email-security gateways open each link before the message reaches the inbox, to check it for malware. FetchedBy sees the visit itself and splits each campaign's clicks into:

| Column | What it counts |
|---|---|
| People | Visits where the page script confirmed a real browser in use |
| Unconfirmed | A browser address bar, but the page script never ran |
| Link scanners | Visits from the networks of email-security gateways: Mimecast, Proofpoint, Cisco Secure Email, Barracuda, Retarus, AppRiver, Zix, Hornetsecurity, Abnormal Security and Trend Micro. Also scanners that run a full browser in the cloud, such as Microsoft Safe Links: a visit from a data-centre network that opens another tagged link within 5 seconds, which nobody reading the email does |
| Other bots | Any other automated visitor |
| Real clicks | People as a share of all clicks |
| Conversions | People's sessions that reached a goal such as `signup` or `purchase` |

Mail clients sometimes wrap a long link at a hyphen, so a click can arrive as `dec-` instead of `dec-renewal`; those clicks are counted with the full campaign. Short campaign names avoid it.

`utm_content` variants are listed per campaign with their people and conversions, so you can compare version A with version B. Read the report with `GET /api/metric/campaigns?siteId=my-blog&windowHours=168`, or MCP `query_metric` with `campaigns`. The dashboard shows the last 7 days.
