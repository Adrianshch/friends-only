# FriendsOnly for Instagram

Use Instagram in Safari or Chrome without the parts built to keep you scrolling. You keep messages, your friends' posts and stories, and posting.

| Blocked | Still works |
|---|---|
| Explore page, hashtag and location pages | DMs (inbox, threads, new message search) |
| Reels feed (`/reels/`), "more reels with this sound" | Home feed, switched to **Following**: only accounts you follow, newest first |
| Global search (sidebar Search button, search panel) | Stories, friends' profiles and their posts and reels |
| Scrolling from a reel someone DM'd you on to other reels | A reel or post shared in DMs opens on its own |
| "More posts from…" under a shared post | Searching your **Following** and **Followers** lists |
| "Suggested for you" blocks, sponsored posts | Posting photos, reels and stories, editing your profile |
| Posts grid on profiles you don't follow | Notifications, settings |

The **people button** (bottom right) opens *Find a friend*, which is your Following list with Instagram's own search box, plus shortcuts to Followers, Messages and the Following feed. Open your own profile once and the script picks up your username for these shortcuts. You can also set it from the button.

## Files

| File | What it is |
|---|---|
| `friends-only.user.js` | The whole tool. It's a userscript, and also the content script of the Chrome extension. |
| `manifest.json` | Lets Chrome/Edge load this folder as an extension, if you don't want Tampermonkey. |
| `index.html` | Install page for GitHub Pages: open it on any device and tap **Install**. |
| `test/routes.test.js` | Tests for the blocking rules (`node test/routes.test.js`). |

---

## Deploy it on GitHub

### 1. Put the files in a repository

**In the browser (no Git needed):**
1. Go to github.com → **+** → **New repository**. Name it e.g. `friends-only`. Choose **Public**, since GitHub Pages is free for public repos. Click **Create repository**.
2. On the new repo page, click **uploading an existing file**.
3. Drag in `friends-only.user.js`, `manifest.json`, `index.html`, `README.md` and the `test` folder. Click **Commit changes**.

**Or with Git:**
```bash
cd friends-only
```
```bash
git init && git add . && git commit -m "FriendsOnly for Instagram"
```
```bash
git branch -M main && git remote add origin https://github.com/YOUR-USERNAME/friends-only.git && git push -u origin main
```

### 2. Turn on GitHub Pages
1. In the repo: **Settings → Pages**.
2. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to **main**, folder **/ (root)**. Click **Save**.
3. After a minute your install page is live at
   `https://YOUR-USERNAME.github.io/friends-only/`
   and the script itself is at
   `https://YOUR-USERNAME.github.io/friends-only/friends-only.user.js`

### 3. (Optional, recommended) Turn on auto-updates
Open `friends-only.user.js` on GitHub, click the pencil, and add these two lines inside the `// ==UserScript==` header, under `@version`:
```
// @updateURL    https://YOUR-USERNAME.github.io/friends-only/friends-only.user.js
// @downloadURL  https://YOUR-USERNAME.github.io/friends-only/friends-only.user.js
```
After that, whenever you change the script, raise `@version` (e.g. `1.0.0` → `1.0.1`) and every device picks up the change on its own.

---

## Install it on each device

Open `https://YOUR-USERNAME.github.io/friends-only/` on the device. The page has the same steps as below.

### iPhone / iPad: Safari
1. Install **Userscripts** (free, by Justin Wasack) from the App Store and open it once.
2. **Settings → Apps → Safari → Extensions → Userscripts**: turn it on. Set *instagram.com* (or *All Websites*) to **Allow**.
3. In Safari, open your install page and tap **Install the script**. Tap the extensions icon in the address bar → **Userscripts** → **Install**.
4. Go to **instagram.com** in Safari and log in.

> Chrome on iPhone can't run extensions or userscripts, so use Safari there.
> **Delete the Instagram app.** If it's installed, iOS opens instagram.com links in the app and skips the script. You can also use Screen Time to block the app.
> If you add instagram.com to your Home Screen, turn **off** "Open as Web App". Extensions only run inside Safari itself.

### Mac: Safari
1. Install **Userscripts** from the Mac App Store and open it once.
2. **Safari → Settings → Extensions**: tick Userscripts and allow it on instagram.com.
3. Open your install page → **Install the script** → Userscripts toolbar button → **Install**.

### Computer: Chrome / Edge / Brave / Firefox
**Option A: Tampermonkey (recommended, updates on its own)**
1. Install **Tampermonkey** (or Violentmonkey) from your browser's extension store.
2. Chrome/Edge: go to `chrome://extensions` → Tampermonkey → **Details** → turn on **Allow User Scripts**.
3. Open your install page → **Install the script** → **Install**.

**Option B: as its own extension (no Tampermonkey)**
1. Download the repo: **Code → Download ZIP**, then unzip it.
2. Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the unzipped folder.
   To update later, download again and click the reload icon on the extension.

### Android
Chrome for Android doesn't support extensions. Use **Firefox**:
1. Install Firefox → menu → **Extensions** → add **Tampermonkey** (or Violentmonkey).
2. Open your install page in Firefox → **Install the script** → confirm.

---

## Settings

At the top of `friends-only.user.js`:

```js
const CONFIG = {
  homeFeed: 'following',   // 'following' | 'favorites' | 'default'
  lockSharedPosts: true,   // a post/reel from DMs can't lead on to other posts
  strictProfiles: true,    // hide the grid on profiles you don't follow
  hideSuggestions: true,
  hideAds: true,
  showButton: true,
  debug: false,            // logs to the browser console
};
```

## How it works and its limits

- **Blocking by address** is the solid part. Explore, `/reels/`, hashtag and search pages are caught before Instagram even loads, or as soon as the address changes inside the app, and you're sent to your Following feed. Links to them don't respond when clicked.
- **Single reel from DMs.** If you open a post or reel from anywhere other than your feed or a profile (DMs, notifications, a link), it's "locked". Swiping or scrolling to a different one sends you straight back, the swipeable `/reels/<id>/` viewer is replaced by the single `/reel/<id>/` page, and "More posts from…" is hidden. Close it or go back to your DMs to unlock.
- **Hiding page parts** (Search button, suggestions, ads, the profile grid of people you don't follow) depends on Instagram's page layout and **English** labels such as "Search", "Suggested for you" and "Sponsored". Instagram changes its site often, so something may slip through after an update. Set `debug: true` and adjust the selectors in the script when that happens. If your Instagram is in another language, switch it to English or add your language's words to the patterns in the script.
- **DM search** stays on, because you need it to start a chat. It searches all of Instagram, so that's the one place you could still look up a stranger. If you open a profile you don't follow, its posts are hidden.
- Posting stories from a **computer** isn't something Instagram's website supports, with or without this tool. On a phone, mobile Safari lets you post stories and posts.
- Everything runs on your own device. Nothing is sent anywhere, and the only thing it stores is your username, kept in the browser for the shortcut.
