import assert from 'node:assert/strict';
import test from 'node:test';
import type { Clickable } from '../src/clickables.ts';
import { demoClicksSection } from '../src/demoClicksSection.ts';

test('the demo click list shows the rule each click would make, escaped, and nothing when there are no clicks', () => {
  assert.equal(demoClicksSection([], 10, 'Last 7 days'), '');
  const click: Clickable = { kind: 'link', text: 'Try <b>free</b>', selector: 'header > nav > a.btn', target: '/try', page: '/', depth: 0, people: 3, peopleSessions: 2, agents: 1 };
  const html = demoClicksSection([click], 40, 'Last 7 days');
  assert.match(html, /Track this/);
  assert.match(html, /Try &lt;b&gt;free&lt;\/b&gt;/);
  assert.match(html, /<code>header &gt; nav &gt; a\.btn<\/code>/);
  assert.match(html, /2 people, 5% of people's visits, plus 1 by agents/);
  assert.doesNotMatch(html, /<b>free<\/b>/);
});
