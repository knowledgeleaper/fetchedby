import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

test('public pages carry a schema.org summary, a version and an email link Cloudflare leaves readable', async () => {
  process.env.AGENTPULSE_CONTACT_EMAIL = 'hello@example.com';
  try {
    const store = new AnalyticsStore(':memory:', 'salt');
    const home = await call(store, 'GET', '/');
    const ld = home.text.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
    assert.ok(ld, 'structured data present');
    const graph = JSON.parse(ld)['@graph'];
    assert.equal(graph[0]['@type'], 'Organization');
    assert.equal(graph[0].email, 'hello@example.com');
    assert.equal(graph[1].name, 'FetchedBy');
    assert.ok(graph[1].softwareVersion);
    assert.match(home.text, /<span class="build">Version /);
    assert.match(home.text, /<!--email_off--><a href="mailto:hello@example.com">/);
    assert.match(home.text, /href="\/contact"/);

    const contact = await call(store, 'GET', '/contact');
    assert.equal(contact.status, 200);
    assert.match(contact.text, /mailto:hello@example.com/);
  } finally {
    delete process.env.AGENTPULSE_CONTACT_EMAIL;
  }
});

test('the agency page pitches AEO proof, offers the free audit and is linked from every page', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const page = await call(store, 'GET', '/agencies');
  assert.equal(page.status, 200);
  assert.match(page.text, /Prove your AEO work to clients/);
  assert.match(page.text, /<form class="audit" method="get" action="\/check">/);
  assert.match((await call(store, 'GET', '/')).text, /href="\/agencies">For agencies/);
});
