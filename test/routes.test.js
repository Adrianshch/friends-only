// Run with: node test/routes.test.js
const assert = require('node:assert/strict');
const { parseRoute, decide, CONFIG } = require('../friends-only.user.js');

const cfg = { ...CONFIG };
const R = (path, search) => parseRoute(path, search || '');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }

test('Explore, hashtags, search and the Reels feed are blocked', () => {
  for (const p of ['/explore/', '/explore', '/explore/tags/cats/', '/explore/search/', '/explore/locations/1/x/',
    '/reels/', '/reels', '/reels/audio/123/', '/web/search/topsearch/']) {
    assert.equal(R(p).kind, 'blocked', p);
    assert.equal(decide(R(p), R('/'), null, cfg).action, 'redirect', p);
  }
});

test('Home is forced to the Following feed', () => {
  assert.deepEqual(decide(R('/'), null, null, cfg), { action: 'redirect', url: '/?variant=following', lock: null });
  assert.equal(decide(R('/', '?variant=home'), null, null, cfg).action, 'redirect');
  assert.equal(decide(R('/', '?variant=following'), null, null, cfg).action, 'ok');
  assert.equal(decide(R('/'), null, null, { ...cfg, homeFeed: 'default' }).action, 'ok');
});

test('DMs, stories, profiles, follower lists and posting are allowed', () => {
  for (const p of ['/direct/inbox/', '/direct/t/123/', '/stories/alice/123/', '/alice/', '/alice/reels/',
    '/alice/following/', '/alice/followers/', '/create/style/', '/accounts/edit/']) {
    assert.equal(decide(R(p), R('/'), null, cfg).action, 'ok', p);
  }
  assert.equal(R('/alice/following/').friendsList, true);
});

test('A reel opened from DMs is locked to that one reel', () => {
  const d = decide(R('/reel/AAA/'), R('/direct/t/1/'), null, cfg);
  assert.deepEqual(d, { action: 'ok', lock: { id: 'AAA', type: 'reel' } });
  // Scrolling on to the next reel sends you back.
  const d2 = decide(R('/reel/BBB/'), R('/reel/AAA/'), d.lock, cfg);
  assert.equal(d2.action, 'redirect');
  assert.equal(d2.url, '/reel/AAA/');
  // Comments page of the same reel is fine.
  assert.equal(decide(R('/reel/AAA/comments/'), R('/reel/AAA/'), d.lock, cfg).action, 'ok');
  // Leaving clears the lock.
  assert.equal(decide(R('/direct/t/1/'), R('/reel/AAA/'), d.lock, cfg).lock, null);
});

test('The swipeable /reels/<id>/ viewer becomes a single /reel/<id>/ page', () => {
  const d = decide(R('/reels/AAA/'), R('/direct/t/1/'), null, cfg);
  assert.equal(d.action, 'redirect');
  assert.equal(d.url, '/reel/AAA/');
  assert.deepEqual(d.lock, { id: 'AAA', type: 'reel' });
  // After the reload (no previous page) the stored lock still matches.
  assert.equal(decide(R('/reel/AAA/'), null, d.lock, cfg).action, 'ok');
});

test("Friends' posts from the feed or a profile can be browsed freely", () => {
  assert.equal(decide(R('/p/X1/'), R('/alice/'), null, cfg).lock, null);
  assert.equal(decide(R('/p/X2/'), R('/p/X1/'), null, cfg).action, 'ok');
  assert.equal(decide(R('/alice/p/X3/'), R('/', '?variant=following'), null, cfg).lock, null);
});

test('Opening a new link in a fresh page replaces an old lock', () => {
  const d = decide(R('/p/NEW/'), null, { id: 'OLD', type: 'p' }, cfg);
  assert.deepEqual(d, { action: 'ok', lock: { id: 'NEW', type: 'p' } });
});

test('Username-style post URLs are parsed', () => {
  assert.deepEqual(R('/alice/p/XYZ/'), { kind: 'post', type: 'p', id: 'XYZ', owner: 'alice', viewer: false });
  assert.deepEqual(R('/alice/reel/XYZ/'), { kind: 'post', type: 'reel', id: 'XYZ', owner: 'alice', viewer: false });
});

console.log(`\n${passed} tests passed`);
