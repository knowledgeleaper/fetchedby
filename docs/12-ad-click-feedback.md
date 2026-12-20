---
id: ad-click-feedback
title: Ad Click Feedback (Reddit & Meta)
sidebar_position: 12
description: Tell Reddit and Meta which ad clicks were people who engaged, so their delivery learns from real visitors instead of every click.
---

# Ad Click Feedback (Reddit & Meta)

Ad networks optimise for whatever you tell them counts. If they only see clicks, they learn to find more clicks, including the accidental taps, in-app bounces and automated visits that never read a page. FetchedBy already tells those apart from people. Ad click feedback sends the network one event for each click that turned into a person who engaged, so the network learns to find more of them.

## What counts as engaged

A visit that arrived with the network's click ID on the link, was confirmed as a person by the page script, and then did at least one of these:

- scrolled the page;
- opened a second page;
- clicked a named button or link, or sent a form.

Automated visitors, link scanners and people who left without doing anything are never sent.

### Choosing your own goal

That default suits most sites, but you can make it stricter. Pick one of the site's [tracking rules](/docs/mcp-and-api#tracking-rules) as its goal, for example *clicked Sign up* or *saw 50% of the pricing page*, and only ad clicks whose visitor then did that are sent. Ask Claude to *"make Signup clicks the goal for ad feedback"*, or call the MCP tool `set_goal` with the rule's id. It shows how many ad clicks from the last 6 days would count under the goal and under the default, per network, so you can see the change before the network does. `set_goal` with `clear: true` goes back to the default, and if the goal's rule is removed the default applies again.

Choose a goal that still happens often enough for the network to learn from: see *Using it to optimise* below.

## What is sent

| | Reddit | Meta (Facebook, Instagram) |
|---|---|---|
| Click ID read from the link | `rdt_cid` | `fbclid` |
| API | Conversions API | Conversions API |
| Event | `PAGE_VISIT` by default; also `LEAD`, `SIGN_UP`, `ADD_TO_CART`, `PURCHASE` | `ViewContent` by default; also `Lead`, `CompleteRegistration`, `Contact`, `StartTrial`, `Subscribe`, `Schedule`, `SubmitApplication`, `AddToCart`, `InitiateCheckout`, `Purchase` |
| With each event | click ID, click time | click ID (as `fbc`), click time, page address, browser user agent |

Each click is sent once; an event ID based on the click ID lets the network drop any repeat. No IP address, name or email is sent. Both networks refuse events older than 7 days, so clicks are sent within 10 minutes of being seen and never after 6 days.

For Meta, the page address is built from the site's domain, so set the domain on the site. The browser's user agent is kept only on visits that arrive with an `fbclid`, because Meta requires it.

## Using it to optimise

Use the network's conversion objective with the same event as its goal: on Reddit a Conversions campaign optimising for **Page Visit**, on Meta a Sales or Leads campaign optimising for **View content**. Networks need about 20 (Reddit) to 50 (Meta) events a week per ad group or ad set before delivery settles, which is why the default event is an engaged visit rather than a sale.

## Turning it on

On hosted FetchedBy, ask us to turn it on for your site; you'll need the network's pixel or dataset ID and a Conversions API access token. Self-hosted, set these in `.env`:

| Variable | What to put |
|---|---|
| `AGENTPULSE_REDDIT_PIXEL_ID` | The pixel ID from Reddit Events Manager |
| `AGENTPULSE_REDDIT_CAPI_TOKEN` | A Conversions API access token from Reddit Events Manager |
| `AGENTPULSE_REDDIT_SITE` | The FetchedBy site ID whose ad clicks to send |
| `AGENTPULSE_REDDIT_EVENT` | Optional, default `PAGE_VISIT` |
| `AGENTPULSE_REDDIT_TEST_ID` | Optional. Sends one event to Reddit's event testing and records nothing; remove it to go live |
| `AGENTPULSE_META_PIXEL_ID` | The dataset (pixel) ID from Meta Events Manager |
| `AGENTPULSE_META_CAPI_TOKEN` | Events Manager → Settings → Conversions API → Generate access token |
| `AGENTPULSE_META_SITE` | The FetchedBy site ID whose ad clicks to send |
| `AGENTPULSE_META_EVENT` | Optional, default `ViewContent` |
| `AGENTPULSE_META_TEST_CODE` | Optional, from Events Manager → Test events. Sends one event there and records nothing; remove it to go live |

The server logs `Ad conversions: …` at start-up with what is on, and `ad_conversions_sent` or `ad_conversions_failed` as it works. Keep the tokens out of version control.
