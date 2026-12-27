import assert from 'node:assert/strict';
import test from 'node:test';
import { pathWithLinkTags } from '../src/linkTags.ts';
import { selfTrackerTags } from '../src/selfTracking.ts';
import { sourceTag } from '../src/trafficSources.ts';

test('a fixed tracker path keeps only the link tags from the visited URL', () => {
  assert.equal(pathWithLinkTags('/amibotornot', '/'), '/amibotornot');
  assert.equal(pathWithLinkTags('/amibotornot', '/?utm=tribe'), '/amibotornot?utm=tribe');
  assert.equal(pathWithLinkTags('/amibotornot', '/?t=secret&utm_source=hn&utm_campaign=launch&rdt_cid=9'), '/amibotornot?utm_source=hn&utm_campaign=launch&rdt_cid=9');
  assert.equal(sourceTag(pathWithLinkTags('/amibotornot', '/?utm=tribe')), 'tribe');
});

test('the tracker path attribute cannot break out of its quotes', () => {
  const tags = selfTrackerTags(undefined, 'https://fetchedby.test', { path: pathWithLinkTags('/amibotornot', '/?utm="><script>x</script>') });
  assert.doesNotMatch(tags, /"><script>x/);
  assert.match(tags, /data-path="\/amibotornot\?utm=%22%3E%3Cscript%3Ex%3C%2Fscript%3E"/);
});
