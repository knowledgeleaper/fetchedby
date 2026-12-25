export const THEME_TOKENS = `
:root {
  color-scheme: light;
  --page: #ffffff; --surface: #ffffff; --ink: #0d0f0c; --ink-2: #50544a; --rule: #e1e1d8; --axis: #b9b9ae;
  --accent: #0d0f0c; --agents: #2f6df6; --people: #8a8a80; --unconfirmed: #e0701a; --code: #f1f1ea;
  --night: #0d0f0c; --lime: #d4ff3a; --underline: #a6d10f; --shadow: #0d0f0c;
}
@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --page: #0d0f0c; --surface: #15180f; --ink: #f1f3ea; --ink-2: #a3a796; --rule: #2a2e22; --axis: #474c3c;
    --accent: #d4ff3a; --agents: #6f9bff; --people: #7d8174; --unconfirmed: #f08a35; --code: #1b1f14;
    --night: #070806; --underline: #d4ff3a; --shadow: #d4ff3a;
  }
}`;

export const HERO_STYLES = `
.band { background: var(--night); color: #f4f5ee; border-bottom: 2px solid var(--night); }
.band header.site { border-bottom-color: rgba(255,255,255,.12); margin-bottom: 0; }
.band header.site .mark { color: #fff; }
.band header.site nav a { color: rgba(244,245,238,.68); }
.band header.site nav a:hover, .band header.site nav a[aria-current] { color: #fff; }
.band header.site nav .account { border-left-color: rgba(255,255,255,.15); }
.band .mode-toggle, .band header.site button.menu { color: rgba(244,245,238,.75); border-color: rgba(255,255,255,.22); }
.site-hero { padding: 3rem 0 3.5rem; }
.site-hero h1 { color: #fff; font-size: clamp(2.3rem, 5.5vw, 3.6rem); line-height: 1.02; letter-spacing: -.04em; font-weight: 850; margin-bottom: 1.25rem; max-width: 22ch; }
.site-hero .lede { color: rgba(244,245,238,.78); font-size: 1.2rem; }
.site-hero .muted, .site-hero .small.muted { color: rgba(244,245,238,.6); }
.site-hero a { color: var(--lime); text-decoration-color: rgba(212,255,58,.5); }
.site-hero :not(pre) > code { background: rgba(255,255,255,.1); color: #fff; }
.site-hero .check-form, .site-hero .actions { margin-top: 2rem; }
.site-hero .actions { display: flex; flex-wrap: wrap; gap: .75rem 1rem; align-items: center; }
.site-hero .actions a.button:not(#_) { box-shadow: 4px 4px 0 rgba(212,255,58,.35); }
.site-hero .actions a.button:not(.primary):not(#_) { background: transparent; color: #fff; border-color: rgba(255,255,255,.6); box-shadow: none; }
.site-hero .check-form label { color: rgba(244,245,238,.85); }
.site-hero .check-form input[type="text"]:not(#_) { border-color: #fff; box-shadow: none; }
.site-hero .check-form button:not(#_) { box-shadow: 4px 4px 0 rgba(212,255,58,.35); border-color: var(--lime); }
@media (prefers-color-scheme: dark) { .band { border-bottom-color: var(--lime); } }
`;

// Loaded after each page's own styles; :not(#_) lifts these rules over page selectors without touching every page
export const SKIN_STYLES = `
h1, h2, h3 { font-weight: 800; letter-spacing: -.025em; }
h2 { font-size: 1.45rem; }
a { color: var(--ink); text-decoration-color: var(--underline); text-decoration-thickness: 2px; text-underline-offset: 3px; }
a:hover { background: var(--lime); color: #0d0f0c; text-decoration-color: transparent; }
header.site nav a:hover, footer.site a:hover, a.button:hover, .mark:hover { background: none; }
th { font: 600 .72rem/1.4 ui-monospace, "SF Mono", Menlo, Consolas, monospace; text-transform: uppercase; letter-spacing: .07em; }
:is(input[type="text"], input[type="email"], input[type="url"], input[type="password"], input:not([type]), select, textarea):not(#_) {
  border: 2px solid var(--ink); border-radius: 8px; background: var(--surface); color: var(--ink); padding: .65rem .8rem;
}
:is(input, select, textarea):focus-visible { outline: 3px solid var(--lime); outline-offset: 1px; }
:is(a.button, .check-form button, .audit button, form.buy button, .waitlist button, .confess button, header.site nav a.try):not(#_) {
  display: inline-block; font-weight: 750; border: 2px solid var(--ink); border-radius: 8px; padding: .6rem 1.15rem;
  background: var(--surface); color: var(--ink); text-decoration: none; box-shadow: 3px 3px 0 var(--shadow); transition: transform .08s, box-shadow .08s; cursor: pointer;
}
:is(a.button.primary, .agency-cta a.button, .cta a.button:only-of-type, .check-form button, .audit button, form.buy button, .waitlist button, header.site nav a.try):not(#_) {
  background: var(--lime); color: #0d0f0c; border-color: #0d0f0c;
}
:is(a.button, .check-form button, .audit button, form.buy button, .waitlist button, .confess button):not(#_):hover { transform: translate(-1px, -1px); box-shadow: 5px 5px 0 var(--shadow); }
header.site nav a.try:not(#_) { padding: .3rem .8rem; box-shadow: none; }
:is(.answer, div.cta, .next-step, .verdict, .paths section, .audit-box, .proof div, .example .answer):not(#_) {
  border: 2px solid var(--ink); border-radius: 12px; background: var(--surface); box-shadow: 5px 5px 0 var(--shadow);
}
.answer:not(#_) { border-left-width: 10px; }
.answer.good:not(#_) { border-left-color: #1f9d55; } .answer.warn:not(#_) { border-left-color: #e0701a; } .answer.bad:not(#_) { border-left-color: #e5372b; }
.readiness .dial { border-width: 6px; }
.readiness .dial strong { font-weight: 850; letter-spacing: -.04em; }
pre { border: 2px solid var(--ink); border-radius: 8px; }
.range a:not(#_) { border: 2px solid var(--ink); border-radius: 8px; color: var(--ink); font-weight: 600; }
.range a[aria-current]:not(#_) { background: var(--ink); color: var(--page); }
p.hero { font-weight: 850; letter-spacing: -.045em; }
footer.site a { text-decoration: none; }
footer.site a:hover { color: var(--ink); text-decoration: underline; text-decoration-color: var(--underline); }
.proof div:not(#_) { box-shadow: 3px 3px 0 var(--shadow); }
`;
