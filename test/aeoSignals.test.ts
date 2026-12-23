import assert from 'node:assert/strict';
import test from 'node:test';
import { aeoFindings } from '../src/aeoFindings.ts';
import { aeoSignals } from '../src/aeoSignals.ts';

const NOW = new Date('2026-12-23T12:00:00Z');

test('AEO signals read contact routes, schema.org types and freshness from the raw HTML', () => {
  const rich = aeoSignals(`<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization"},{"@type":["SoftwareApplication","WebSite"],"dateModified":"2026-12-01T00:00:00Z"}]}</script>
<a href="mailto:hi@example.com">Email</a><time datetime="2031-01-01">launch</time>`, NOW);
  assert.equal(rich.contact, 'email');
  assert.deepEqual(rich.schemaTypes, ['Organization', 'SoftwareApplication', 'WebSite']);
  assert.equal(rich.latestDate, '2026-12-01T00:00:00.000Z', 'a future date is ignored');
  assert.deepEqual(aeoFindings(rich, NOW).map((f) => f.tone), ['good', 'good', 'good']);

  const hidden = aeoSignals('<a href="/cdn-cgi/l/email-protection#abc"><span class="__cf_email__">[email&#160;protected]</span></a>', NOW);
  assert.equal(hidden.contact, 'obfuscated');
  assert.match(aeoFindings(hidden, NOW)[0].text, /Email Address Obfuscation/);

  assert.equal(aeoSignals('<a href="/contact-us">Talk to us</a>', NOW).contact, 'page');
  assert.equal(aeoSignals('<a href="/x">Contact</a>', NOW).contact, 'page');
  assert.equal(aeoSignals('<script type="application/ld+json">{"contactPoint":{"@type":"ContactPoint"}}</script>', NOW).contact, 'schema');

  const bare = aeoSignals('<p>Hello</p><meta property="article:modified_time" content="2023-02-01">', NOW);
  assert.equal(bare.contact, 'none');
  assert.deepEqual(bare.schemaTypes, []);
  assert.deepEqual(aeoFindings(bare, NOW).map((f) => f.tone), ['warn', 'warn', 'info']);
  assert.match(aeoFindings(bare, NOW)[2].text, /Feb 2023/);

  assert.equal(aeoFindings(aeoSignals('<a href="/changelog">What changed</a>', NOW), NOW)[2].tone, 'good');
});
