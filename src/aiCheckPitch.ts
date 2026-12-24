import type { CheckGoal } from './checkGoal.ts';

export type CheckPitch = 'question' | 'firewall' | 'keepout';

// Visitors from an ad should land on the same promise the ad made
export const pitchFor = (utmContent: string | null, goal: CheckGoal): CheckPitch => (goal === 'out' ? 'keepout' : utmContent === 'firewall' ? 'firewall' : 'question');

const PITCHES: Record<CheckPitch, { headline: string; lede: string }> = {
  keepout: {
    headline: 'Can you keep AI out of your site?',
    lede: 'A free check: FetchedBy loads your page as GPTBot, ClaudeBot, ChatGPT, Perplexity and other AI agents do, reads your robots.txt and opt-out tags, and scores out of 10 how well your site keeps AI out, with the lines to add. No sign-up.',
  },
  question: {
    headline: 'Can ChatGPT read your site?',
    lede: 'A free check: FetchedBy loads your page the way ChatGPT, Claude, Perplexity and other AI agents do, reads your robots.txt, and gives your site an AI-readiness score out of 10, with what to fix. No sign-up.',
  },
  firewall: {
    headline: 'Is your firewall hiding your site from ChatGPT?',
    lede: 'Many sites block AI assistants by accident: a Cloudflare setting, a robots.txt rule, or pages that are empty until JavaScript runs. Check yours in about 10 seconds and get an AI-readiness score out of 10. Free, no sign-up.',
  },
};

export const pitchCopy = (pitch: CheckPitch) => PITCHES[pitch];

export const EXAMPLE_STYLES = `
.example { margin: 1.75rem 0 1rem; }
.example .label { font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); margin: 0 0 .35rem; }
.example .answer { margin-top: 0; }
.example .rows { display: grid; grid-template-columns: max-content 1fr; gap: .2rem 1rem; margin-top: .6rem; font-size: .95rem; }
.example .rows .ok { color: #2e9e5b; } .example .rows .no { color: #d1453b; }`;

// A made-up result, shown before the first check so visitors know what they'll get
export const EXAMPLE_RESULT = `<div class="example" aria-label="Example result"><p class="label">Example result</p>
<div class="answer warn"><div class="readiness mid"><div class="dial" role="img" aria-label="AI readiness 6 out of 10"><div><strong>6</strong><span>/10</span></div></div><p class="what">AI readiness</p></div><p class="call">Partly: 4 of 6 AI assistants get through.</p><p class="muted small">https://yourshop.com/</p>
<div class="rows"><span>ChatGPT-User</span><span class="no">✕ Turned away (bot challenge)</span><span>OAI-SearchBot</span><span class="no">✕ Turned away (bot challenge)</span>
<span>Claude-User</span><span class="ok">✓ Got the page</span><span>Perplexity-User</span><span class="ok">✓ Got the page</span></div>
<p class="small muted" style="margin:.6rem 0 0">Plus robots.txt, AI search and training crawlers, the AEO basics (structured data, contact, freshness), and what to change.</p></div></div>`;
