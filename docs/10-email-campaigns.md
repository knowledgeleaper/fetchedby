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
| Unconfirmed | A browser address bar, but the page script never ran. Often Microsoft Safe Links, which runs from Azure and can't be told apart by network alone |
| Link scanners | Visits from the networks of email-security gateways: Mimecast, Proofpoint, Cisco Secure Email, Barracuda, Retarus, AppRiver, Zix, Hornetsecurity, Abnormal Security and Trend Micro |
| Other bots | Any other automated visitor |
| Real clicks | People as a share of all clicks |
| Conversions | People's sessions that reached a goal such as `signup` or `purchase` |

`utm_content` variants are listed per campaign with their people and conversions, so you can compare version A with version B. Read the report with `GET /api/metric/campaigns?siteId=my-blog&windowHours=168`, or MCP `query_metric` with `campaigns`. The dashboard shows the last 7 days.
