export type AgentPurpose = 'answers' | 'search' | 'training';

export interface CheckedAgent {
  token: string;
  operator: string;
  purpose: AgentPurpose;
  // Absent for agents checked only against robots.txt: they fetch from networks that firewalls verify, so a test fetch proves nothing
  userAgent?: string;
}

const ua = (product: string, contact: string) => `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ${product}; +${contact}`;

export const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const CHECKED_AGENTS: CheckedAgent[] = [
  { token: 'ChatGPT-User', operator: 'OpenAI', purpose: 'answers', userAgent: ua('ChatGPT-User/1.0', 'https://openai.com/bot') },
  { token: 'Claude-User', operator: 'Anthropic', purpose: 'answers', userAgent: ua('Claude-User/1.0', 'Claude-User@anthropic.com') },
  { token: 'Perplexity-User', operator: 'Perplexity', purpose: 'answers', userAgent: ua('Perplexity-User/1.0', 'https://perplexity.ai/perplexity-user') },
  { token: 'OAI-SearchBot', operator: 'OpenAI', purpose: 'search', userAgent: ua('OAI-SearchBot/1.0', 'https://openai.com/searchbot') },
  { token: 'Claude-SearchBot', operator: 'Anthropic', purpose: 'search', userAgent: ua('Claude-SearchBot/1.0', 'claude-searchbot@anthropic.com') },
  { token: 'PerplexityBot', operator: 'Perplexity', purpose: 'search', userAgent: ua('PerplexityBot/1.0', 'https://perplexity.ai/perplexitybot') },
  { token: 'GPTBot', operator: 'OpenAI', purpose: 'training', userAgent: ua('GPTBot/1.2', 'https://openai.com/gptbot') },
  { token: 'ClaudeBot', operator: 'Anthropic', purpose: 'training', userAgent: ua('ClaudeBot/1.0', 'claudebot@anthropic.com') },
  { token: 'Google-Extended', operator: 'Google', purpose: 'training' },
  { token: 'Applebot-Extended', operator: 'Apple', purpose: 'training' },
  { token: 'CCBot', operator: 'Common Crawl', purpose: 'training' },
];

export const PURPOSE_LABELS: Record<AgentPurpose, { title: string; detail: string }> = {
  answers: { title: 'AI answers', detail: 'Fetched when someone asks ChatGPT, Claude or Perplexity about your page.' },
  search: { title: 'AI search', detail: 'Indexes your pages so AI search can find and cite them.' },
  training: { title: 'AI training', detail: 'Collects pages to train future models. Blocking these is a choice many sites make.' },
};
