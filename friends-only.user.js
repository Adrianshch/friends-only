// ==UserScript==
// @name         FriendsOnly for Instagram
// @namespace    friends-only-instagram
// @version      1.0.0
// @description  Instagram without the rabbit holes: no Explore, no Reels feed, no global search. DMs, friends' posts, stories and posting keep working.
// @match        https://www.instagram.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/*
 * One file, three ways to run it:
 *   - as a userscript (Userscripts app in Safari on iPhone/iPad/Mac, Tampermonkey/Violentmonkey elsewhere)
 *   - as a Chrome/Edge extension (manifest.json in this folder points at this file)
 *   - in Node, where it only exports its routing rules so they can be tested
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Settings you can change
  // ---------------------------------------------------------------------------
  const CONFIG = {
    // Which home feed to force: 'following' = only accounts you follow, newest first;
    // 'favorites' = only your Favorites list; 'default' = leave Instagram's feed alone.
    homeFeed: 'following',
    // A post or reel opened from DMs (or from a link) can't lead you on to other posts or reels.
    lockSharedPosts: true,
    // On profiles of accounts you don't follow, hide their posts grid.
    strictProfiles: true,
    // Hide "Suggested for you" blocks (feed, sidebar, profiles).
    hideSuggestions: true,
    // Hide "Sponsored" posts in the feed.
    hideAds: true,
    // Show the small floating button (Find a friend, Messages, Friends' feed).
    showButton: true,
    debug: false,
  };

  // ---------------------------------------------------------------------------
  // Routing rules (pure functions, tested in test/routes.test.js)
  // ---------------------------------------------------------------------------

  // First path segments that are Instagram pages, not usernames.
  const RESERVED = new Set([
    'explore', 'reels', 'reel', 'p', 'tv', 'stories', 'direct', 'accounts', 'about', 'legal',
    'developer', 'emails', 'challenge', 'web', 'api', 'graphql', 'oauth', 'session', 'sessions',
    'privacy', 'terms', 'create', 'your_activity', 'notifications', 'nametag', 'qr', 'lite',
    'press', 'help', 'ar', 'threads', 'topics', 'locations', 'directory', 'push', 'data', 'download',
  ]);

  function parseRoute(pathname, search) {
    const segs = String(pathname || '/').split('/').filter(Boolean);
    const first = (segs[0] || '').toLowerCase();
    const params = new URLSearchParams(search || '');

    if (!segs.length) return { kind: 'home', variant: params.get('variant') || '' };

    if (first === 'explore') return { kind: 'blocked', what: 'Explore' };
    if (first === 'web' && (segs[1] || '').toLowerCase() === 'search') return { kind: 'blocked', what: 'Search' };

    if (first === 'reels') {
      // /reels/ is the endless feed; /reels/audio/... is "more reels with this sound".
      if (!segs[1] || segs[1].toLowerCase() === 'audio') return { kind: 'blocked', what: 'The Reels feed' };
      // /reels/<id>/ is the swipeable viewer: allowed, but only as a single reel.
      return { kind: 'post', type: 'reel', id: segs[1], viewer: true };
    }
    if ((first === 'p' || first === 'reel' || first === 'tv') && segs[1]) {
      return { kind: 'post', type: first === 'reel' ? 'reel' : 'p', id: segs[1], viewer: false };
    }
    // Newer style: /<username>/p/<id>/ and /<username>/reel/<id>/
    const second = (segs[1] || '').toLowerCase();
    if (segs.length >= 3 && (second === 'p' || second === 'reel') && !RESERVED.has(first)) {
      return { kind: 'post', type: second, id: segs[2], owner: segs[0], viewer: false };
    }

    if (first === 'direct') return { kind: 'direct' };
    if (first === 'stories') return { kind: 'stories' };

    if (!RESERVED.has(first) && /^[a-z0-9._]{1,30}$/i.test(segs[0])) {
      return {
        kind: 'profile',
        user: segs[0],
        tab: second,
        friendsList: second === 'followers' || second === 'following',
      };
    }
    return { kind: 'other' };
  }

  function homeUrl(cfg) {
    return cfg.homeFeed === 'default' ? '/' : '/?variant=' + cfg.homeFeed;
  }

  function postUrl(lock) {
    return (lock.type === 'reel' ? '/reel/' : '/p/') + lock.id + '/';
  }

  // Where you came from decides whether a post is "locked":
  // posts reached from your feed, a profile, or another unlocked post can be browsed freely
  // (they're your friends' posts); anything else (DMs, notifications, a link) is locked to that one post.
  const FREE_BROWSE_FROM = new Set(['home', 'profile', 'post']);

  /**
   * route: where we are now; prev: where we were (null on a fresh page load);
   * lock: { id, type } or null. Returns { action: 'ok' | 'redirect', url?, message?, lock }.
   */
  function decide(route, prev, lock, cfg) {
    const home = homeUrl(cfg);
    switch (route.kind) {
      case 'blocked':
        return { action: 'redirect', url: home, message: route.what + ' is switched off.', lock: null };

      case 'home':
        if (cfg.homeFeed !== 'default' && route.variant !== cfg.homeFeed) {
          return { action: 'redirect', url: home, lock: null };
        }
        return { action: 'ok', lock: null };

      case 'post': {
        let next = lock || null;
        if (cfg.lockSharedPosts) {
          if (next && next.id !== route.id) {
            if (prev) {
              // Swiped/scrolled/clicked on to a different post while locked: go back.
              return {
                action: 'redirect',
                url: postUrl(next),
                message: 'Only the post that was shared with you can be viewed.',
                lock: next,
              };
            }
            next = null; // fresh page load of a different link: that becomes the new lock
          }
          if (!next && !(prev && FREE_BROWSE_FROM.has(prev.kind))) {
            next = { id: route.id, type: route.type };
          }
        }
        if (route.viewer) return { action: 'redirect', url: '/reel/' + route.id + '/', lock: next };
        return { action: 'ok', lock: next };
      }

      default:
        return { action: 'ok', lock: null };
    }
  }

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { parseRoute, decide, homeUrl, CONFIG };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) return;
  if (window.__friendsOnlyLoaded) return;
  window.__friendsOnlyLoaded = true;

  // ---------------------------------------------------------------------------
  // Browser side
  // ---------------------------------------------------------------------------
  const KEY_LOCK = 'fo_lock';
  const KEY_FLASH = 'fo_flash';
  const KEY_REDIRECTS = 'fo_redirects';
  const KEY_USER = 'fo_username';
  const log = (...a) => CONFIG.debug && console.log('[FriendsOnly]', ...a);

  const store = {
    get(area, k) { try { return window[area].getItem(k); } catch (e) { return null; } },
    set(area, k, v) { try { v == null ? window[area].removeItem(k) : window[area].setItem(k, v); } catch (e) { /* storage off */ } },
  };

  // CSS goes in before Instagram renders anything, so blocked buttons never flash.
  const css = document.createElement('style');
  css.id = 'friends-only-css';
  css.textContent = `
    a[href="/explore/"], a[href="/reels/"],
    a[href="#"]:has(svg[aria-label="Search"]) { display: none !important; }
    [data-fo-hide] { display: none !important; }
    html.fo-locked [data-fo-lockhide] { display: none !important; }
    html.fo-stranger [data-fo-stranger] { display: none !important; }
    html.fo-redirecting body { visibility: hidden !important; }
  `;
  (document.head || document.documentElement).appendChild(css);

  const state = {
    href: null,
    route: null,
    lock: null,
    scrollLock: false,
    toasted: new Set(),
  };
  try { state.lock = JSON.parse(store.get('sessionStorage', KEY_LOCK) || 'null'); } catch (e) { state.lock = null; }

  function setLock(lock) {
    state.lock = lock || null;
    store.set('sessionStorage', KEY_LOCK, lock ? JSON.stringify(lock) : null);
    document.documentElement.classList.toggle('fo-locked', !!lock);
    if (!lock) document.querySelectorAll('[data-fo-lockhide]').forEach((n) => n.removeAttribute('data-fo-lockhide'));
  }

  // Guard against redirect loops if Instagram ever changes its URLs.
  function redirectAllowed() {
    const now = Date.now();
    let hist = [];
    try { hist = JSON.parse(store.get('sessionStorage', KEY_REDIRECTS) || '[]'); } catch (e) { /* ignore */ }
    hist = hist.filter((t) => now - t < 8000);
    if (hist.length >= 4) return false;
    hist.push(now);
    store.set('sessionStorage', KEY_REDIRECTS, JSON.stringify(hist));
    return true;
  }

  function go(url, message) {
    if (message) store.set('sessionStorage', KEY_FLASH, message);
    document.documentElement.classList.add('fo-redirecting');
    location.replace(url);
  }

  function onRouteChange() {
    const route = parseRoute(location.pathname, location.search);
    const prev = state.route;
    const d = decide(route, prev, state.lock, CONFIG);
    log('route', route, 'prev', prev, '->', d);
    state.route = route;
    state.scrollLock = false;
    document.documentElement.classList.remove('fo-stranger');
    setLock(d.lock);

    if (d.action === 'redirect') {
      if (redirectAllowed()) return go(d.url, d.message);
      // Couldn't redirect safely. Fall back to something that still keeps you out.
      if (route.kind === 'post' && route.viewer && (!d.lock || d.lock.id === route.id)) {
        setLock({ id: route.id, type: 'reel' });
        state.scrollLock = true; // stay on this reel, but no swiping on to the next one
      } else {
        ui.showBlocker(d.message || 'This page is switched off.');
        schedulePass(0);
        return;
      }
    }
    ui.hideBlocker();
    schedulePass(0);
  }

  function tick() {
    if (location.href !== state.href) {
      state.href = location.href;
      onRouteChange();
    }
  }

  // ---------------------------------------------------------------------------
  // Page clean-up (runs whenever Instagram changes the page)
  // ---------------------------------------------------------------------------
  const SUGGEST_RE = /^(Suggested for you|Suggested posts|Suggestions for you|Discover people|Similar accounts)$/i;
  const AD_RE = /^(Sponsored|Ad)$/;
  const MORE_RE = /^More (posts|reels) from/i;

  function scanText(root) {
    const out = { suggest: [], ads: [], more: [] };
    if (!root) return out;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const v = n.nodeValue;
      if (!v || v.length > 60) continue;
      const t = v.trim();
      if (!t) continue;
      const el = n.parentElement;
      if (!el) continue;
      if (SUGGEST_RE.test(t)) out.suggest.push(el);
      else if (AD_RE.test(t)) out.ads.push(el);
      else if (MORE_RE.test(t)) out.more.push(el);
    }
    return out;
  }

  const btnText = (b) => (b.textContent || '').trim();
  function countFollowButtons(el) {
    let c = 0;
    el.querySelectorAll('button, [role="button"]').forEach((b) => { if (/^Follow$/i.test(btnText(b))) c++; });
    return c;
  }

  function hideSearchButtons() {
    document.querySelectorAll('svg[aria-label="Search"], svg[aria-label="Similar accounts"]').forEach((svg) => {
      const host = svg.closest('a, button, [role="link"], [role="button"]');
      if (!host || host.hasAttribute('data-fo-hide')) return;
      // A magnifying glass inside a search *field* (e.g. in DMs) is left alone.
      if (host.querySelector('input') || (host.parentElement && host.parentElement.querySelector('input'))) return;
      host.setAttribute('data-fo-hide', '');
    });
  }

  function nearHeading(el, levels) {
    let cur = el;
    for (let i = 0; i < levels && cur; i++) {
      cur = cur.parentElement;
      const h = cur && cur.querySelector('h1, h2, [role="heading"]');
      if (h) return btnText(h);
    }
    return '';
  }

  function guardSearchInputs(route) {
    const pageAllowed = route.kind === 'direct' || (route.kind === 'profile' && route.friendsList) ||
      location.pathname.startsWith('/create');
    document.querySelectorAll('input[aria-label="Search input"], input[type="search"]').forEach((inp) => {
      const isGlobal = /^search$/i.test(nearHeading(inp, 8));
      const ok = !isGlobal && (pageAllowed || inp.closest('[role="dialog"]'));
      if (ok) {
        if (inp.dataset.foBlocked) {
          inp.readOnly = false;
          inp.placeholder = inp.dataset.foPlaceholder || 'Search';
          delete inp.dataset.foBlocked;
        }
        return;
      }
      if (inp.dataset.foBlocked) return;
      inp.dataset.foBlocked = '1';
      inp.dataset.foPlaceholder = inp.placeholder || '';
      inp.readOnly = true;
      inp.placeholder = 'Search is off - use Find a friend';
      if (document.activeElement === inp) inp.blur();
    });
  }

  function hideSuggestionBlock(label) {
    if (label.closest('[data-fo-hide]')) return;
    const article = label.closest('article');
    if (article) return article.setAttribute('data-fo-hide', '');
    let cur = label;
    for (let i = 0; i < 12; i++) {
      const p = cur.parentElement;
      if (!p || p === document.body || p.matches('main, [role="main"], nav, header') ||
          p.querySelector('main, nav, article, header')) return;
      cur = p;
      if (countFollowButtons(cur) >= 2) return cur.setAttribute('data-fo-hide', '');
    }
  }

  function hideMorePosts(route, labels) {
    const isOther = (a) => {
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('/')) return false;
      const r = parseRoute(href.split('?')[0], '');
      return r.kind === 'post' && r.id !== route.id;
    };
    const others = Array.from(document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')).filter(isOther);
    others.forEach((a) => a.setAttribute('data-fo-lockhide', ''));
    const need = Math.min(3, others.length) || 1;
    const countOthers = (el) => Array.from(el.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')).filter(isOther).length;
    const selfSel = 'a[href*="/' + CSS.escape(route.id) + '/"]';
    labels.forEach((label) => {
      let cur = label;
      let chosen = null;
      for (let i = 0; i < 12; i++) {
        const p = cur.parentElement;
        if (!p || p === document.body || p.matches('main, [role="main"], [role="dialog"]')) break;
        if (p.querySelector('video') || p.querySelector(selfSel)) break; // that's the post itself
        cur = p;
        if (countOthers(cur) >= need) { chosen = cur; break; }
      }
      (chosen || label).setAttribute('data-fo-lockhide', '');
    });
  }

  function followState() {
    const header = document.querySelector('main header') || document.querySelector('header');
    if (!header) return 'unknown';
    const els = header.querySelectorAll('button, [role="button"], a');
    for (const b of els) {
      const t = btnText(b);
      if (/^edit profile$/i.test(t)) return 'self';
      if (/^following$/i.test(t)) return 'following';
      if (/^(follow|follow back|requested)$/i.test(t)) return 'not-following';
    }
    return 'unknown';
  }

  function strictProfile(route) {
    const s = followState();
    if (s === 'self' && !store.get('localStorage', KEY_USER)) {
      store.set('localStorage', KEY_USER, route.user);
      ui.toast('Saved @' + route.user + ' as you. "Find a friend" is ready.');
    }
    if (!CONFIG.strictProfiles) return;
    const stranger = s === 'not-following';
    document.documentElement.classList.toggle('fo-stranger', stranger);
    if (!stranger) return;
    document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]').forEach((a) => a.setAttribute('data-fo-stranger', ''));
    const key = 'stranger:' + route.user;
    if (!state.toasted.has(key)) {
      state.toasted.add(key);
      ui.toast("You don't follow @" + route.user + ', so their posts are hidden.');
    }
  }

  function pass() {
    if (!document.body) return;
    const route = state.route || {};
    ui.ensure();
    hideSearchButtons();
    guardSearchInputs(route);

    const wantSuggest = CONFIG.hideSuggestions && (route.kind === 'home' || route.kind === 'profile');
    const wantAds = CONFIG.hideAds && route.kind === 'home';
    const wantMore = route.kind === 'post' && !!state.lock;
    if (wantSuggest || wantAds || wantMore) {
      const found = scanText(document.body);
      if (wantSuggest) found.suggest.forEach(hideSuggestionBlock);
      if (wantAds) found.ads.forEach((el) => { const a = el.closest('article'); if (a) a.setAttribute('data-fo-hide', ''); });
      if (wantMore) hideMorePosts(route, found.more);
    }
    if (route.kind === 'profile') strictProfile(route);
  }

  let passTimer = null;
  function schedulePass(delay) {
    if (passTimer) return;
    passTimer = setTimeout(() => {
      passTimer = null;
      try { pass(); } catch (err) { log('pass failed', err); }
    }, delay == null ? 350 : delay);
  }

  // ---------------------------------------------------------------------------
  // Floating button, toasts and the "blocked" screen (in a shadow root so Instagram's CSS can't touch it)
  // ---------------------------------------------------------------------------
  const ui = (() => {
    let host = null;
    let root = null;
    let pendingToast = null;
    let blockerMsg = null;

    const ICON_PEOPLE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 5.4"/></svg>';

    const STYLE = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
      .fab {
        position: fixed; right: 12px; bottom: calc(68px + env(safe-area-inset-bottom, 0px));
        width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer;
        background: #111; color: #fff; display: grid; place-items: center;
        box-shadow: 0 4px 14px rgba(0,0,0,.25); opacity: .9; z-index: 2147483646;
        -webkit-tap-highlight-color: transparent;
      }
      .fab:hover { opacity: 1; }
      @media (min-width: 768px) { .fab { right: 24px; bottom: 100px; } }
      .menu {
        position: fixed; right: 12px; bottom: calc(120px + env(safe-area-inset-bottom, 0px)); width: 250px;
        background: #fff; color: #111; border-radius: 14px; padding: 6px; z-index: 2147483646;
        box-shadow: 0 10px 30px rgba(0,0,0,.22); border: 1px solid rgba(0,0,0,.08);
      }
      @media (min-width: 768px) { .menu { right: 24px; bottom: 152px; } }
      .menu[hidden], .blocker[hidden] { display: none; }
      .menu button {
        display: block; width: 100%; text-align: left; border: 0; background: none; color: inherit;
        font-size: 15px; padding: 11px 12px; border-radius: 9px; cursor: pointer;
      }
      .menu button:hover, .menu button:focus-visible { background: rgba(0,0,0,.06); outline: none; }
      .menu .sub { display: block; font-size: 12px; opacity: .6; margin-top: 2px; }
      .menu .note { font-size: 12px; opacity: .6; padding: 8px 12px 6px; border-top: 1px solid rgba(0,0,0,.08); margin-top: 4px; }
      .toast {
        position: fixed; left: 50%; top: 16px; transform: translate(-50%, -20px); opacity: 0;
        background: #111; color: #fff; font-size: 14px; padding: 10px 16px; border-radius: 999px;
        max-width: calc(100vw - 32px); text-align: center; pointer-events: none;
        transition: opacity .2s, transform .2s; z-index: 2147483647;
      }
      .toast.show { opacity: 1; transform: translate(-50%, 0); }
      .blocker {
        position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center;
        background: #fafafa; color: #111; padding: 24px; text-align: center;
      }
      .blocker h1 { font-size: 22px; margin: 0 0 8px; }
      .blocker p { font-size: 15px; opacity: .7; margin: 0 0 20px; }
      .blocker .row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
      .blocker button {
        font-size: 15px; padding: 10px 18px; border-radius: 10px; border: 1px solid rgba(0,0,0,.15);
        background: #fff; color: inherit; cursor: pointer;
      }
      .blocker button.primary { background: #111; color: #fff; border-color: #111; }
      @media (prefers-color-scheme: dark) {
        .fab { background: #f2f2f2; color: #111; }
        .menu { background: #262626; color: #f5f5f5; border-color: rgba(255,255,255,.1); }
        .menu button:hover, .menu button:focus-visible { background: rgba(255,255,255,.08); }
        .menu .note { border-color: rgba(255,255,255,.1); }
        .toast { background: #f2f2f2; color: #111; }
        .blocker { background: #000; color: #f5f5f5; }
        .blocker button { background: #262626; border-color: rgba(255,255,255,.2); }
        .blocker button.primary { background: #f5f5f5; color: #111; border-color: #f5f5f5; }
      }
    `;

    function me() { return store.get('localStorage', KEY_USER); }

    function askUsername() {
      const v = window.prompt('Your Instagram username (for the "Find a friend" shortcut):', me() || '');
      if (v == null) return null;
      const clean = v.trim().replace(/^@/, '');
      if (!/^[a-z0-9._]{1,30}$/i.test(clean)) { toast("That doesn't look like a username."); return null; }
      store.set('localStorage', KEY_USER, clean);
      return clean;
    }

    function openList(which) {
      const u = me() || askUsername();
      if (u) location.assign('/' + u + '/' + which + '/');
    }

    function ensure() {
      if (host && host.isConnected) return;
      if (!document.body) return;
      host = document.createElement('div');
      host.id = 'friends-only-ui';
      root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `
        <style>${STYLE}</style>
        <button class="fab" part="fab" aria-label="FriendsOnly menu" aria-expanded="false">${ICON_PEOPLE}</button>
        <div class="menu" role="menu" hidden>
          <button data-act="friend" role="menuitem">Find a friend<span class="sub">Search the people you follow</span></button>
          <button data-act="followers" role="menuitem">My followers</button>
          <button data-act="dms" role="menuitem">Messages</button>
          <button data-act="feed" role="menuitem">Friends' feed</button>
          <button data-act="user" role="menuitem">Set my username<span class="sub" data-me></span></button>
          <div class="note">Explore, Reels and search are switched off.</div>
        </div>
        <div class="toast" role="status" aria-live="polite"></div>
        <div class="blocker" hidden>
          <div>
            <h1>Not here</h1>
            <p data-msg></p>
            <div class="row">
              <button class="primary" data-act="feed">Friends' feed</button>
              <button data-act="dms">Messages</button>
              <button data-act="back">Go back</button>
            </div>
          </div>
        </div>`;
      const fab = root.querySelector('.fab');
      const menu = root.querySelector('.menu');
      fab.hidden = !CONFIG.showButton;
      const setMenu = (open) => {
        menu.hidden = !open;
        fab.setAttribute('aria-expanded', String(open));
        if (open) root.querySelector('[data-me]').textContent = me() ? '@' + me() : 'Not set';
      };
      fab.addEventListener('click', () => setMenu(menu.hidden));
      root.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-act]');
        if (!b) return;
        setMenu(false);
        const act = b.dataset.act;
        if (act === 'friend') openList('following');
        else if (act === 'followers') openList('followers');
        else if (act === 'dms') location.assign('/direct/inbox/');
        else if (act === 'feed') location.assign(homeUrl(CONFIG));
        else if (act === 'user') { if (askUsername()) toast('Saved.'); }
        else if (act === 'back') history.length > 1 ? history.back() : location.assign(homeUrl(CONFIG));
      });
      document.addEventListener('click', (e) => { if (!menu.hidden && !e.composedPath().includes(host)) setMenu(false); }, true);
      document.body.appendChild(host);

      if (blockerMsg) showBlocker(blockerMsg);
      if (pendingToast) { const t = pendingToast; pendingToast = null; toast(t); }
    }

    let toastTimer = null;
    function toast(msg) {
      if (!root) { pendingToast = msg; return; }
      const el = root.querySelector('.toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
    }

    function showBlocker(msg) {
      blockerMsg = msg;
      if (!root) return;
      root.querySelector('[data-msg]').textContent = msg;
      root.querySelector('.blocker').hidden = false;
    }

    function hideBlocker() {
      blockerMsg = null;
      if (root) root.querySelector('.blocker').hidden = true;
    }

    return { ensure, toast, showBlocker, hideBlocker };
  })();

  // ---------------------------------------------------------------------------
  // Event hooks
  // ---------------------------------------------------------------------------

  // Stop clicks on blocked links (hashtags, Explore, other posts while locked) before Instagram handles them.
  window.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a) return;
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    const r = parseRoute(url.pathname, url.search);
    const d = decide(r, state.route, state.lock, CONFIG);
    if (d.action !== 'redirect') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (r.kind === 'blocked' || (r.kind === 'post' && d.url !== '/reel/' + r.id + '/')) {
      ui.toast(d.message || 'That is switched off.');
      return;
    }
    setLock(d.lock);
    location.assign(d.url);
  }, true);

  // Blocked search boxes can't be typed into.
  window.addEventListener('focusin', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.foBlocked) {
      t.blur();
      ui.toast('Search is off. Use "Find a friend" to search people you follow.');
    }
  }, true);

  // In the swipeable reels viewer (fallback only), no scrolling on to the next reel.
  const isTyping = (el) => el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName));
  const blockScroll = (e) => { if (state.scrollLock) { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('wheel', blockScroll, { capture: true, passive: false });
  window.addEventListener('touchmove', blockScroll, { capture: true, passive: false });
  window.addEventListener('keydown', (e) => {
    if (!state.scrollLock || isTyping(e.target)) return;
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'j', 'k'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  window.addEventListener('popstate', tick);
  setInterval(tick, 250);
  tick(); // runs at document-start: blocked pages redirect before Instagram even loads

  const flash = store.get('sessionStorage', KEY_FLASH);
  if (flash) { store.set('sessionStorage', KEY_FLASH, null); ui.toast(flash); }

  new MutationObserver(() => schedulePass()).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => schedulePass(0));
})();
