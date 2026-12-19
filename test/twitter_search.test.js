const { test } = require('node:test');
const assert = require('node:assert/strict');
const { searchTwitter } = require('../Scripts/twitter_search');

test('Top search stops at a terminal cursor and never mixes the two keys', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin + url.pathname, 'https://api.blipbird.com/twitter/tweet/advanced_search');
    assert.equal(url.searchParams.get('queryType'), 'Top');
    assert.match(url.searchParams.get('query'), /since_time:\d+/);
    assert.equal(options.headers['X-API-Key'], 'new');
    assert.equal(options.redirect, 'error');
    return Response.json({ tweets: [{ id: '1' }], has_next_page: false, next_cursor: 'terminal' });
  });
  const result = await searchTwitter('shopify_developer', 'old', undefined, undefined, ' new ');
  assert.equal(result.tweets.length, 1);
  assert.equal(request.mock.callCount(), 1);
});

test('a legacy 410 stops all remaining groups and omits the response body', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.host, 'api.twitterapi.io');
    assert.equal(options.headers['X-API-Key'], 'old');
    return new Response('sensitive diagnostic', { status: 410 });
  });
  const result = await searchTwitter('python_node_flutter_developer', 'old', undefined, undefined, ' ');
  assert.equal(result.log[0].error, 'X search HTTP 410');
  assert.equal(request.mock.callCount(), 1);
});

test('follows the next page and deduplicates overlapping results', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    if (!url.searchParams.has('cursor')) {
      return Response.json({ tweets: [{ id: '1' }], has_next_page: true, next_cursor: 'a+b' });
    }
    assert.equal(url.searchParams.get('cursor'), 'a+b');
    return Response.json({ tweets: [{ id: '1' }, { id: '2' }], has_next_page: false });
  });
  const result = await searchTwitter('app_developer', undefined, undefined, undefined, 'new');
  assert.deepEqual(result.tweets.map(post => post.id), ['1', '2']);
  assert.equal(result.log[0].pages, 2);
});

test('failure envelopes count as search errors', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ status: 'error', tweets: [] }));
  const result = await searchTwitter('app_developer', undefined, undefined, undefined, 'new');
  assert.equal(result.searchErrors, 1);
});
