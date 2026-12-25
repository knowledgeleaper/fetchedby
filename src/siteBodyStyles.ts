// The content area below the hero band and the closing footer band; loaded last so it wins over page styles
export const BODY_STYLES = `
main { padding-bottom: 3rem; }
main > h2, main > section > h2 {
  font-size: clamp(1.65rem, 3.4vw, 2.2rem); font-weight: 850; letter-spacing: -.035em; line-height: 1.08;
  margin: 4.25rem 0 1.1rem; padding-top: 1.2rem; border-top: 3px solid var(--ink); position: relative;
}
main > h2::before, main > section > h2::before { content: ""; position: absolute; left: 0; top: -3px; width: 3.5rem; height: .55rem; background: var(--lime); border: 3px solid var(--ink); border-top: 0; }
main h3 { font-size: 1.15rem; font-weight: 800; letter-spacing: -.02em; }
main > p, main > section > p, main li { font-size: 1.05rem; }
main .lede { font-size: 1.25rem; font-weight: 500; letter-spacing: -.01em; }
main ul:not(.findings) { list-style: square; padding-left: 1.3rem; }
main ul:not(.findings) li::marker { color: var(--underline); font-size: 1.3em; }
main ul:not(.findings) li { padding-left: .2rem; margin: .35rem 0; }
thead th { border-bottom: 2px solid var(--ink); color: var(--ink); }
main pre:not(#_) { background: var(--night); color: #e9f7c2; border: 2px solid var(--night); box-shadow: 4px 4px 0 var(--lime); }
main pre code { background: none; color: inherit; }
:not(pre) > code:not(#_) { background: rgba(212,255,58,.38); color: var(--ink); border-radius: 4px; }
dl.kinds dt::before { content: ""; display: inline-block; width: .6em; height: .6em; margin-right: .55em; background: var(--lime); border: 2px solid var(--ink); vertical-align: .05em; }
details > summary { font-weight: 700; }
hr { border: 0; border-top: 3px solid var(--ink); margin: 3rem 0; }
.foot-band { background: var(--night); color: rgba(244,245,238,.7); margin-top: 3rem; }
.foot-band footer.site:not(#_) { margin: 0; padding: 2.75rem 0 2.5rem; border-top: 0; color: rgba(244,245,238,.6); }
.foot-band footer.site a:not(#_) { color: rgba(244,245,238,.78); }
.foot-band footer.site a:not(#_):hover { color: var(--lime); background: none; text-decoration-color: var(--lime); }
.foot-band .sign-off { font-size: clamp(2rem, 6vw, 3.4rem); font-weight: 850; letter-spacing: -.045em; line-height: 1; color: #fff; margin: 0; padding-top: 3rem; }
.foot-band .sign-off span { color: var(--lime); }
@media (prefers-color-scheme: dark) {
  :not(pre) > code:not(#_) { background: rgba(212,255,58,.16); color: var(--ink); }
  .foot-band { border-top: 2px solid var(--lime); }
}
`;
