---
id: wordpress
title: WordPress Plugin
sidebar_position: 11
description: Add FetchedBy to a WordPress site with the plugin, which counts people in the browser and AI fetchers from the server.
---

# WordPress Plugin

The FetchedBy plugin adds the page script to every page and also reports each visit from your server, so it counts the AI assistants and crawlers that never run JavaScript as well as people. The two reports of one visit are merged, so nothing is counted twice.

## Install

1. Download [fetchedby-wordpress.zip](/downloads/fetchedby-wordpress.zip).
2. In WordPress go to **Plugins → Add New → Upload Plugin**, choose the file, then **Install Now** and **Activate**.
3. Open **Settings → FetchedBy**, paste your site ID and save. No site yet? Start a [free 14-day trial](/try).

Visits appear in your dashboard within a minute. Logged-in editors and administrators aren't counted.

## Settings

| Setting | What it does |
|---|---|
| Site ID | The site to count visits for, as shown in your dashboard |
| Ingest key | Only if you set one for the site |
| Also count visits from the server | On by default. Reports each request from WordPress itself, which is how AI fetchers such as ChatGPT and Perplexity are seen |
| Server address | `https://fetchedby.com`, or your own server if you self-host |

## Page caching

Full-page caches (WP Rocket, LiteSpeed Cache, W3 Total Cache, Cloudflare APO) serve pages without running WordPress. Those visits are counted by the page script alone, which sees people and browser agents but not AI fetchers that skip JavaScript. Uncached requests, including most first visits from AI fetchers, are still reported from the server.

## Behind Cloudflare or a proxy

The plugin reads the visitor's address from Cloudflare's `CF-Connecting-IP` header, or from `X-Forwarded-For` when WordPress sits behind a proxy on a private network. That keeps network labels right, for example telling ChatGPT on OpenAI's network apart from a script that only claims to be ChatGPT.

## Shopify and other platforms

On Shopify, Squarespace, Wix and similar hosted platforms, add the page script from [Adding Sites & Tracking](/docs/setup-tracking) to the theme. Server-side counting needs access to the server, so on those platforms AI fetchers that skip JavaScript aren't seen.
