=== FetchedBy ===
Contributors: fetchedby
Tags: analytics, ai, bots, crawlers, chatgpt
Requires at least: 5.6
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.1.1
License: MIT
License URI: https://opensource.org/licenses/MIT

Analytics that separates people from AI assistants, crawlers and bots, including AI fetchers that never run JavaScript.

== Description ==

FetchedBy labels every visit to your site: a person, an AI assistant fetching a page for someone (ChatGPT, Claude, Perplexity), an AI search or training crawler, a browser agent, or another bot. It also flags pages AI couldn't read, such as pages that return errors to AI fetchers.

Most AI fetchers never run JavaScript, so script-based analytics never sees them. This plugin adds the FetchedBy page script and also reports each visit from your server, then merges the two so every visit is counted once.

* People and AI agents in one dashboard
* Email and CRM campaigns: real clicks separated from email-security link scanners
* Weekly email report, and answers in Claude or ChatGPT through the FetchedBy connector
* Logged-in editors and administrators are not counted

Not sure whether AI can read your site at all? The free check at https://fetchedby.com/check shows what ChatGPT, Claude, Perplexity and AI search crawlers get from your pages, no account needed.

= External service =

This plugin sends visit data to FetchedBy (https://fetchedby.com), or to your own FetchedBy server if you set one. For each page request it sends the page address and referrer with their query strings removed, except campaign tags such as utm_source, and the user agent, IP address, response status and a few request headers used to tell browsers from bots. FetchedBy keeps the network and country an address belongs to and a daily salted hash for counting unique visitors; it does not store the IP address itself. The page script stores nothing in the visitor's browser and sets no cookies; visits are grouped into sessions on the FetchedBy server.

* Terms: https://fetchedby.com/terms
* Privacy: https://fetchedby.com/privacy

FetchedBy is open source (MIT) and can be self-hosted: https://github.com/knowledgeleaper/fetchedby

== Installation ==

1. Install and activate the plugin.
2. Start a free trial at https://fetchedby.com/try, or add a site in your FetchedBy dashboard, and copy its site ID.
3. In WordPress, open Settings, then FetchedBy, paste the site ID and save.

== Frequently Asked Questions ==

= Does it work with page caching? =

Yes. Cached pages are served without WordPress running, so those visits are counted by the page script alone, which sees people and browser agents. Uncached requests are also counted from the server, which catches AI fetchers that never run JavaScript.

= Does it slow pages down? =

The page script loads with defer. The server-side report is sent after the page has been delivered where the server supports it (PHP-FPM), and otherwise with a half-second limit.

== Changelog ==

= 1.1.1 =
* Sign-in, password reset, sign-up and activation pages (wp-login.php, wp-signup.php, wp-activate.php) are no longer reported.
* Page addresses and referrers are sent without their query strings, except campaign tags (utm_* and ad click IDs), so reset keys, login names, tokens and nonces never leave the site.

= 1.1.0 =
* The page script is now loaded with wp_enqueue_script (deferred), so caching and optimisation plugins can handle it.
* Tidier handling of request details sent to FetchedBy.

= 1.0.0 =
* First release.
