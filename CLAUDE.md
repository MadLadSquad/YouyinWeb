# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code), Gemini and other AI agents when working with code in this repository.

To understand this file, interpret all strings that mention (except when explicitly documenting these variables) `{{ cannonical_url }}`, `{{ trademark }}`, `{{ marketplace_url }}`, `{{ marketplace_cdn_url }}`, `{{ char_data_url }}` and others as the values of the `params:` section in `hugo.yaml`.

## Project overview

The web page is a static, multipage language-learning website that teaches users to *write* characters from various scripts (Chinese Hanzi, Japanese Kana/Kanji, Greek, Zhuyin, etc.). The application code is plain CSS/vanilla JS — no frameworks, no module system, no runtime bundler. The pages are built by **Hugo** (a single Go binary), which also concatenates, minifies and fingerprints every asset.

The deployed site is a static-assets Cloudflare Worker (`wrangler.jsonc`) serving `{{ cannonical_url }}/`. Its root (`/`) is the **landing page**, a marketing page for first-time visitors (see "Landing page" below); the app itself lives in the locale directories (`/en_US/`, `/bg_BG/`, `/ro_RO/`).

## Build / develop / deploy

The only build dependency is **Hugo extended 0.165+** (a single Go binary). There is no npm, no
package.json, no submodule and no compile step.

- **Build:** `./build.sh` — writes the whole site to `public/`.
- **Build + serve:** `./run.sh` (or `./build.sh --serve`) — serves `public/` on
  `http://localhost:8080`. `hugo server` is deliberately *not* used: it renders from memory under
  Hugo's lowercased locale directories, so the rename step below (and therefore every link) would
  not apply.
- **Build output:** `public/`, git-ignored. Never edit it directly.
- **Deploy:** `wrangler.jsonc` publishes `public/` as a static-assets Cloudflare Worker (no server
  code; `not_found_handling` serves the 404 page). `./build.sh` is the build command and must run
  before `wrangler deploy` — plain `hugo` is not enough, see below. Nothing else — no
  post-processing, no `sed` passes. The only GitHub workflow is `release.yml`, which archives a tag.
  `static/_headers` (the landing page's CSP, on the landing paths only) and `static/_redirects` (the
  old root URLs of the app) are published with it; `run.sh`'s Python server ignores both.
- **The build needs the network.** Besides the app's vendored libraries, the landing page fetches
  hanzi-writer, the stroke data of every character it draws and its Ubuntu font files at build time.
  All of it is cached under `resources/`; the build fails if a fetch fails.

`build.sh` does three things around the Hugo run:

1. Writes `data/lastmod.yaml` from git history, which dates the sitemap (this replaces the old
   `.github/update-sitemap-lastmod.py`).
2. Renames `public/en_us` → `public/en_US` and friends. Hugo lowercases the language *key* when it
   derives an output directory, and the cased names are part of the site's public URLs
   (`SUPPORTED_LOCALES` in `language-selector.js`, the `language` localStorage value, existing
   bookmarks). Every link in the templates is built from `params.dir` rather than `.RelPermalink`,
   so the rename is all that is needed.
3. Moves the landing page to the root. Hugo can only render it inside a language, at
   `/en_US/landing/`, so `public/en_US/landing/index.html` becomes `public/index.html` (over Hugo's
   meta-refresh stub), and `public/en_US/404.html` is copied to `public/404.html` for Cloudflare's
   root 404 and the service worker's offline fallback. (Until the landing page moved in, this step
   copied the whole English app over the root; those root URLs now redirect, `static/_redirects`.)

It then fails the build if any `{{ ... }}` directive reached the output — a file that carries one
but is not run through `resources.ExecuteAsTemplate` would otherwise silently ship the literal text.

There are no unit tests and no linter. Don't add tooling without asking.

## Template system

Pages are Hugo layouts in `layouts/`, one per page, plus `baseof.html` and the partials in
`layouts/_partials/`. The pages carry no content of their own, so instead of content files they are
declared once in `layouts/_partials/pages.gotmpl` and instantiated per locale by the content
adapters in `content/<locale>/_content.gotmpl`.

- `{{ partial "t.html" (dict "k" "key") }}` — translation lookup. Add `"ctx" (dict "errors" 0)` to
  fill `{placeholder}`s, and `"loc" "bg_BG"` to read a specific locale.
- `{{ site.Params.trademark }}` — variables, from `hugo.yaml`'s `params:` section.
- `{{ partial "url.html" (dict "slug" "deck") }}` — an internal link in the current locale
  (`/en_US/deck/`). Always use this instead of writing a path; see the locale-casing note above.
- Translations live in `data/translations/<locale>.yaml` (`en_US`, `bg_BG`, `ro_RO`) as
  `key:` / `  other: "text"`. They are read through `data/` rather than Hugo's `i18n` function
  because `i18n` is bound to the language being rendered, and `assets/sw.js` has to enumerate
  *every* locale's bundles from one render pass.
- **Plurals:** a few keys have a baked `<key>` / `<key>_one` pair (e.g. `streak_days_count`), which
  the JS picks between at runtime. This deliberately avoids go-i18n's plural categories: Romanian's
  CLDR rules add a `few` form the source wording has no text for.
- **Brand name in strings:** never hardcode the site's name inside translation strings. Write the
  placeholder `{brand}` instead (e.g. `other: "Welcome to {brand}"`); the `t.html` partial
  substitutes `params.trademark` on every lookup, so the product name lives only in `hugo.yaml`.
  Other literal placeholders that *are* filled at runtime by JS (e.g. `{streak}`, see `i18n.js`)
  follow the same `{name}` convention but are substituted in the browser, not at build time.

**`assets/scripts/data/i18n.js` is special:** it is a Hugo template of
`lc.foo = {{ partial "t.html" (dict "k" "foo" "loc" $.loc) | jsonify }};` lines, built once per
locale, so runtime JS code can read translated strings via the global `lc` object. It names its
locale explicitly because the asset pipeline builds all three locales from a single render pass.
When code needs a translated string from JS (not just from HTML), add the key here as well as to the
translation files. `jsonify` emits the JS string literal, so a translation containing a quote or a
backslash is safe.

Other scripts carry build-time variables too and are run through the template engine. The two boot
scripts are templated where the boot bundle is built: `data/theme.js` (the fingerprinted
`themes-data.js` URL) and `data/locale-redirect.js` (the locale list). The page scripts
`data/character-database.js` and `pages/marketplace.js` (CDN URLs) are listed in `$templated` in
`layouts/_partials/assets.html`; any other page script with a `{{ ... }}` in it must be added there
too.

## Asset pipeline

`layouts/_partials/assets.html` builds every bundle. Each is concatenated, minified and
fingerprinted, so a page costs **five requests** (document, boot, CSS, core, page) instead of the
~32 the old unbundled build made. Each JS bundle opens with a single `"use strict"` directive: the
core and hanzi page bundles start with vendored code, which would otherwise push our files' own
directives out of first position and leave all of our code in sloppy mode.

- **`boot`** — `browser-support.js` + `locale-redirect.js` + `theme.js`. A blocking `<script>` in
  `<head>`: the gate must run before any storage access, a visitor with a stored language is sent
  into their locale directory before the page renders or the app starts (this is what makes the
  installed app's `start_url: "/en_US/"` cheap for a non-English user), and the theme is applied
  before the stylesheet paints.
- **`app.css`** — every stylesheet plus the vendored `driver.css` and the generated `@font-face`
  rules, in one locale-independent bundle. `driver.css` must stay before `tutorial.css` so the
  theme-aware `.tutorial-popover` overrides win the cascade.
- **`core.<locale>`** — `i18n.js` and the shared chrome, in the order the old shared footer loaded
  them. The only locale-varying bundle.
- **`page.<slug>`** — the page's own scripts. `window.bootstrap()` sits between the two halves,
  exactly where the shared footer used to start `main()`: the scripts before it only *define* things
  `main()`'s async continuations reach for, and the ones after it read `window.storageReady` at
  their top level. Adding a page means adding an entry to the `$pages` table here.

**Third-party code is vendored at build time.** `params.vendor` in `hugo.yaml` pins hanzi-writer,
driver.js, twemoji and (via `data/font.yaml`) the Ubuntu webfont; `resources.GetRemote` fetches them
during the build and they are concatenated into the bundles above. The running site therefore makes **no cross-origin request** for code, styles or fonts. Two
runtime data sources are still remote by design — the character database on `params.char_data_url` and the marketplace decks on `params.marketplace_cdn_url` (both on the same R2 CDN) — as are the emoji SVGs
twemoji swaps in. Bump a version by editing `hugo.yaml`. Note that `params.vendor` keys must be
lowercase: Hugo lowercases config map keys, so a camelCase lookup silently returns nil.

URLs are directory URLs (`/en_US/deck/`), which the static host serves natively — the old build's
`.html`-stripping `sed` pass and the `.htaccess` rewrite are gone (`.htaccess` has been deleted). Never write a page path by hand
in a template (use `url.html`) or in JS (use `window.pageUrl(slug, query)`).

## Runtime architecture

The app is a set of independent pages (`index`, `deck`, `marketplace`, `account`, `privacy`, `licenses`, `404`, plus `deck-edit-card` opened from the deck page). There is **no module system**: the scripts communicate through globals on `window`, and the bundler simply concatenates them in a fixed order (no two of them declare the same top-level name). Every page loads `assets/scripts/index.js` via the shared core bundle, which defines the globals the page scripts rely on:

- **Storage:** All deck/session *profile* state lives in **IndexedDB** (database `site`, object store `profile`) under two keys. UI-only settings (`theme`, `language`), the onboarding-tutorial state (`tutorialDone`, `tutorialStep`, `tutorialMode`) and the privacy-consent answer (`privacyAccepted`) deliberately stay in `localStorage` — they're tiny and read synchronously before render. The landing page shares the origin and adds two keys of its own, `landingDone` and `currency` (see "Landing page"); `privacyAccepted` and `language` are read by it too, so don't rename them without updating `assets/landing/js/gate.js`.
  - `cardData` — `{ sessions, streak, lastDate, lastStreakDay, lastLevelReduceDay, totalTimeInSessions, activityByDay, gems, streakFreezes, streakGoal, streakGoalPeak, frozenDays, hearts, lastHeartsRefillDay, cards: [...], phrases: [...] }`. See `example-schema.json`. `cards` are single characters; `phrases` are multi-character sequences. `activityByDay` is a flat `localDayIndex -> session-count` map (written by `recordSessionActivity` in `assets/scripts/pages/main-page.js`) that powers the account-page activity heatmap. `gems`/`streakFreezes`/`streakGoal` back the gem economy (see the streak-freeze section below); a `streakGoal` of `0` means the user has never chosen one. The lists keep the user's order: a practice session shuffles its own copies (`window.sessionCards` / `window.sessionPhrases` in `main-page.js`), never the profile's, because the deck page and the editor's `?edit=N` links index the stored order. Card objects have a `variant` field that distinguishes Chinese/Kanji/Hanja rendering of the same codepoint (legacy decks without it are migrated by `fixLegacyCharacterVariants` in `assets/scripts/index.js`).
  - `gameModifiers` — `{ extensive, levelReduce }`. `assets/scripts/index.js#main()` defensively initializes both keys in memory if either is missing. `saveProfileData(obj)` / `saveGameModifiers()` write the in-memory global to IndexedDB and **return a promise** — `await` it (or `.then`) before navigating/reloading, otherwise the page teardown can abort the write, and give fire-and-forget calls a `.catch(() => {})` because a failed write rejects. A save the user asked for should `.catch(reportSaveFailure)` instead, which tells them it failed. Both are **no-ops until the privacy policy has been accepted** (`privacyConsentGiven()`), which is what keeps the consent-exempt privacy and licenses pages from writing anything.
  - **Startup repairs:** `main()` fills in defaults and runs the field migrations in memory only, recording whether anything changed; `persistStartupChanges` writes them (and moves legacy `localStorage` data into IndexedDB) once consent has been given.
  - **Cross-tab consistency:** successful saves (and "Clear account data") are announced on a `BroadcastChannel`, and a tab that hears one reloads as soon as it is visible and idle (not mid-round, not in the card editor). A tab that saves while stale doesn't overwrite the other tab's write: `saveProfileData` reads the stored profile back and `mergeProfiles` replays this tab's changes onto it (counters as deltas, cards/phrases entry by entry, other fields only if this tab changed them), diffed against `profileBase`, the snapshot this tab last read or wrote. A stale tab never writes over a profile that was deleted meanwhile.
  - **Deck imports:** the file import on the deck page and the marketplace import both go through `mergeDeckIntoProfile` in `index.js`, which validates and normalises every entry, rejects the whole file if any entry is unusable, and skips cards (character + variant) and phrases the user already has.
  - **Async load + gating:** IndexedDB is asynchronous, so `main()` is `async` and exposes `window.storageReady`. To optimize load sequence, startup is split across readiness signals:
    - `window.profileReady` resolves once the profile and modifiers are loaded and the footer select boxes are initialized (enables deck shells/streaks to render immediately).
    - `window.charDataReady` resolves once the character stroke database is ready in memory.
    - `window.storageReady` remains the final "everything is loaded" promise that resolves when `main()` completes.
    Every page-script entry point that needs character data must run inside `window.storageReady.then(...)` or wait for `charDataReady`.
  - **Missing stroke data:** `charDataLoader` in `writer.js` reports a character that isn't in the database through hanzi-writer's error callback instead of staying silent (which left the writer waiting forever). `createWriter` installs a no-op `onLoadCharDataError`; the practice page passes `writerOnMissingCharacter`, which skips the character without scoring it. The card editor refuses to save a card that isn't exactly one character, has no stroke data (when the database is loaded) or duplicates an existing card.
  - **Browser-support gate:** `assets/scripts/data/browser-support.js` is first in the render-blocking `boot` bundle, ahead of `theme.js` and of `<body>`. If a privacy/lockdown profile blocks the APIs the app hard-depends on (e.g. IndexedDB), it sets `window.UNSUPPORTED` and renders a blocking overlay. `main()` checks this flag first and returns a never-resolving promise, so none of the readiness promises ever resolve and every page script stays dormant. The JavaScript-disabled case is handled separately by the `<noscript>` block in the header partial.
  - **Legacy migration:** `loadProfileData()` reads IndexedDB first; if a key is empty but the old `localStorage` entry exists, it reads that into memory, and `persistStartupChanges` copies it into IndexedDB and removes the `localStorage` key once consent has been given (one-time move). If IndexedDB is entirely unavailable, it falls back to reading `localStorage` in memory for the session.
- **Globals & API Structure:**
  - **`assets/scripts/index.js` (Core Globals & Storage):** `MAX_KNOWLEDGE_LEVEL`, time unit constants (`HOUR_UNIX`, `MINUTE_UNIX`, `SECOND_UNIX`), `window.profileData`, `window.gameModifiers`, storage promises (`storageReady`, `profileReady`, `charDataReady`), IndexedDB wrappers (`openDB`, `idbGet`, `idbPut`, `idbDelete`), DOM/animation helpers (`$`, `addElement`, `addTextNode`, `toCharacters`, `runEventAfterAnimation`), `localDayIndex` (the timezone-independent day number every daily system uses), `downloadJSON`, deck import (`mergeDeckIntoProfile`), and profile persistence (`saveProfileData`, `saveGameModifiers`).
  - **`assets/scripts/components/writer.js` (HanziWriter Wrappers):** `CARD_WRITER_SIZE`, `PHRASE_CARD_WRITER_SIZE`, `createWriter`, `createCardWriter`, and the database loader `charDataLoader`. Note that `charDataLoader` reads synchronously from the in-memory `window.characterData` map populated by `assets/scripts/data/character-database.js` instead of triggering network requests.
  - **`assets/scripts/data/character-database.js` (Database Sync):** `window.characterData`, `loadCharacterDataFromIDB`, `fetchUpstreamManifest`, `downloadChunks`, `firstTimeDownload`, and `backgroundUpdate` which keep the stroke data updated from CDN chunks and cached locally.
  - **`assets/scripts/components/language-selector.js` (Language Selection):** `setLanguage`, `setLanguageBox`, `redirectWithLanguage`, `effectiveLanguage`, `persistDetectedLanguage` and `SUPPORTED_LOCALES`. A language detected from the browser is used (and redirected to) at once but only stored after privacy consent; a language the user picks is stored immediately. `assets/scripts/data/locale-redirect.js` in the boot bundle repeats the redirect early for a stored language.
  - **`assets/scripts/components/select-box.js` (Popup Plumbing):** `createPopupController` and the shared `window.popupControllers` registry — the single document-level click/keydown handling for all button-triggered popups (language/variant/theme). Each closed popup is `display:none` to avoid mobile overflow.
  - **`assets/scripts/data/theme.js` (Theme Injection):** `applyPalette`, `applyTheme`, `cacheThemePalette`, `loadThemeCatalogue`, and `defaultTheme` (loaded synchronously in `<head>`). Paints the active theme at boot from a small cached palette; the full ~190-palette catalogue lives in `assets/scripts/data/themes-data.js` (`window.themes`) and is loaded **lazily** via `loadThemeCatalogue()` (when the theme picker opens or a one-time palette-cache heal runs), keeping the bulky table off the critical render path. The `default` entry is mirrored in both files — keep them in sync.
  - **`assets/scripts/components/theme-selector.js` (Theme UI):** theme select-picker popup.
  - **`assets/scripts/components/daily-streak.js` (Streak & Daily Resets):** `renderStreakField`, `updateDailyStreak`, `checkStreakExpiry`, `applyDailyLevelReduction`, and the midnight scheduler (`msUntilNextLocalMidnight`, `scheduleDailyMidnightCheck`). A day counts towards the streak once that day's completed rounds reach `streakGoal` (one round while no goal is set); `updateDailyStreak` runs after `recordSessionActivity` for that reason. `checkStreakExpiry` is the **only** place `streak` is ever zeroed, and therefore the only place streak freezes are spent — one per missed day, each advancing `lastStreakDay` (so the streak survives but never grows on a frozen day) and recording the day in `frozenDays` (which the streak panel's week strip colours ice blue; merged across tabs as a union) — and only when the wallet covers every missed day, since otherwise the streak ends anyway. `runDailyChecks` runs it together with `applyDailyLevelReduction` and saves once.
  - **Gem economy:** 10 gems (`GEMS_PER_ITEM`) per completed card and per completed *whole* phrase, awarded by `awardItemGems` in `assets/scripts/pages/main-page.js` and floated up the screen by `floatGemsGain`. They buy streak freezes (max `MAX_STREAK_FREEZES`) from the account-page shop. The price comes from `streakFreezeCost(streakFreezePriceGoal())` in `assets/scripts/index.js` — `STREAK_FREEZE_COST_DAYS` days of practice at the user's own daily goal, i.e. four days × `goal` rounds × `MAX_SESSION_REVISION_ITEMS × 2` items × 10 gems. Change the goal through `setStreakGoal`: lowering it records the previous price level in `streakGoalPeak`, which keeps freezes at that price for `STREAK_FREEZE_COST_DAYS` days so the goal can't be dropped just to buy cheaply.
  - **`assets/scripts/components/hearts.js` (Hearts):** `MAX_HEARTS` (10) a day, refilled by `refillDailyHearts` from `runDailyChecks` in `daily-streak.js`. `writerOnMistake` in `main-page.js` spends one (`spendHeart`) per *counted* error (the `window.errors++` branch; backwards strokes don't count), and the last one pauses the round on `showOutOfHeartsModal`: the user can buy hearts there (each one pops into its slot) and continue from the same stroke, or end the round through `leaveRoundOutOfHearts`, the same save-and-leave path as "End round" (not counted towards the streak). Continue stays disabled while no heart is held, and the popup's time is not counted as practice (`bRoundPausedForHearts` in `flushSessionTime`). At zero the idle screen disables the start button and offers `buyHeart`. A heart costs `heartCost()` gems (one full round's payout, `GEMS_PER_ITEM × MAX_SESSION_REVISION_ITEMS × 2`) and buying never exceeds `MAX_HEARTS`. The red app-bar chip's panel is built by `createHeartsPanel` on the shared `createAppBarPanel` plumbing. `hearts` is a `PROFILE_COUNTERS` entry, clamped to `[0, MAX_HEARTS]` by `mergeProfiles`.
  - **`assets/scripts/components/privacy-consent.js` (Privacy Gate):** `privacyConsentGiven`, `showPrivacyConsentModal` and `awaitPrivacyConsent` — the blocking, first-thing-you-see modal that requires the user to accept `privacy.html` before the app does anything the policy describes. `main()` awaits it *before* `maybeStartTutorial` (which also leaves the privacy and licenses pages alone, so the policy opened from the modal isn't redirected away), before `resolveProfileReady` (so the tutorial, the streak-goal prompt and every page script stay dormant behind it) and before the service-worker registration and character-database download, which are additionally guarded by `privacyConsentGiven()`. The answer stored in `localStorage` is `PRIVACY_POLICY_VERSION`, not a bare flag — bump that constant after a material change to the policy to re-prompt everyone once. The privacy page itself is exempt from the modal (so the policy stays readable) but still counts as un-consented, so nothing downloads there either.
  - **`assets/scripts/components/streak-goal.js` (Daily Goal Prompt):** `streakGoalText` (shared wording of a goal value) and `showStreakGoalModal`, the blocking prompt that collects `profileData.streakGoal` when it is still `0`. Loaded on `index.html` and `account.html` only. Returning users are caught by its own `profileReady` gate; first-time users are handed off from the tutorial outro in `assets/scripts/components/tutorial/main-page.js` so the two never fight over the screen.
  - **`assets/scripts/components/activity-calendar.js` (Activity Heatmap):** GitHub-style year heatmap on the account page, built from `profileData.activityByDay`. Cell colour is pure-CSS (a `data-level` attribute + `color-mix` in `assets/styles/components/activity-calendar.css`) so it retints with the theme automatically.
  - **`assets/scripts/components/char-loading-ui.js` (Download UI):** builders for the blocking first-visit download modal and the non-blocking background-update pill, driven by the download logic in `character-database.js`.
  - **`assets/scripts/components/emoji.js` (Twemoji):** `parseEmojis` / `initEmojiReplacement` — replaces native emoji with Twemoji SVGs site-wide (the library is vendored into the core bundle and fetches the SVGs matching its own version from jsDelivr, as CORS requests so the service worker can cache them; a `MutationObserver` covers dynamically added content). Because that is a third-party request, `main()` only starts it once privacy consent has been given.
  - **`assets/scripts/utils/fuzzy-match.js` + `assets/scripts/components/card-search.js` (Search):** `fuzzyMatch` (case-insensitive subsequence matcher) plus shared query normalisation (`normaliseSearchQuery`, `stripDiacritics`), multi-field matching, debounce and results-fade wiring for the deck and marketplace search bars.
  - **`assets/scripts/utils/format.js` (Formatting):** localized string formatters like `getLocalisedTimePostfix`.
  - **`assets/scripts/pages/main-page.js` (Practice Logic):** `fisherYates` helper for card/phrase shuffling; `recordSessionActivity` (writes `activityByDay`).
- **Per-page scripts (under `assets/scripts/pages/` and `assets/scripts/utils/`):**
  - `assets/scripts/pages/main-page.js` — the practice session: drives the vendored `hanzi-writer` to grade strokes, advances the user through cards/phrases, computes errors and time-spent.
  - `assets/scripts/pages/deck.js` / `assets/scripts/pages/deck-new.js` — renders the deck page (stats card + lists of cards and phrases) and the new/edit-card flow.
  - `assets/scripts/pages/account.js` — the account page: profile stats, game-modifier settings (`setupGameModifiers`), the activity calendar, and data management (`clearAccountData`).
  - `assets/scripts/pages/marketplace.js` — loads deck lists from `{{ marketplace_cdn_url }}/...` (the deck repository's layout, mirrored on the R2 CDN) and imports them into the user's deck (IndexedDB).
  - `assets/scripts/utils/IME.js` — Romaji↔Kana and pinyin tone-mark conversion using `soundTables` (loaded from data files).
- **Onboarding tutorial (`assets/scripts/components/tutorial.js` + `assets/scripts/components/tutorial/*.js`):** A first-visit, cross-page guided tour. Because it spans pages and waits on real events (character-database download, a marketplace import committing, a practice session finishing), it's a small state machine persisted in `localStorage` (`tutorialStep`/`Done`/`Mode`): each page renders the slice matching the current step, awaits the action, advances, then navigates on. `tutorial.js` is the cross-page core (state machine, shared helpers, Driver.js wrapper, per-page `tutDispatch`); the per-page stage functions live in `assets/scripts/components/tutorial/` (`main-page.js`, `marketplace.js`, `deck.js`, `deck-new.js`, `account.js`) and load only on their page. Element highlighting uses **Driver.js** (`window.driver.js.driver`, vendored into the core bundle, with `driver.css` in `app.css`).

When adding strings that get rendered from JS into the DOM, you must (a) add the translation entry to every `data/translations/<locale>.yaml`, and (b) expose it through `assets/scripts/data/i18n.js` as `lc.<key> = {{ partial "t.html" (dict "k" "<key>" "loc" $.loc) | jsonify }};`. Strings used only inside layouts need step (a) only. A key missing from a locale falls back to `en_US` with a build warning; a key missing everywhere fails the build.

## Landing page

The landing page at `/` and its "Plus is coming soon" page (`/en_US/coming-soon/`) are a separate,
English-only (en-GB copy) marketing site folded into this Hugo project. Everything it owns is
namespaced so it never meets the app's files: `layouts/landing.html`, `layouts/coming-soon.html`,
`layouts/_partials/landing/`, `assets/landing/`, `data/landing/` (read as `hugo.Data.landing.*`),
`params.landing` in `hugo.yaml` (snake_case keys) and the hand-run tools in `scripts/landing/`.

- **Declared for en_US only**, by two `$.AddPage` calls in `content/en_US/_content.gotmpl` (not in
  `pages.gotmpl`). Both templates are **standalone** (no `{{ define }}`), so the app's `baseof.html`,
  its bundles and `root-files.html` never wrap them; they call `layouts/_partials/landing/shell.html`,
  which writes the whole document. The landing page renders at `/en_US/landing/` and `build.sh`
  moves it to the root, so its canonical URL, `og:url` and JSON-LD `@id`s are built from
  `cannonical_url`, never from `.Permalink` or `site.Home` (which is `/en_US/`).
- **Who sees it.** `assets/landing/js/gate.js`, render-blocking and first in the landing `<head>`:
  - A click (or middle click) on any link marked `data-start` — every button into the app,
    `landing.app_url` — stores `landingDone=1`. Give any new app link `data-start` too.
  - On `/` (without `?home`), a visitor with `landingDone` **or** `privacyAccepted` is sent with
    `location.replace` to `/<stored language>/` (`en_US` if none is stored) before anything paints.
    So existing app users and installed apps skip the landing page as well.
  - `/?home` always shows the landing page: link to the landing page from anywhere else as
    `/?home#section`, never bare `/` (`layouts/_partials/landing/func/anchor.html`). On the
    landing page itself, section links are bare `#section` fragments so they never reload it.
  - Without JavaScript, with storage blocked and for crawlers, the landing page always shows. The
    service worker covers offline launches (see the service-worker note above).
  - Both keys, and `currency` (the pricing section's saved currency), are stored before privacy
    consent; privacy policy section 6 (`privacy_s6_p3`) says so. Change both together.
- **Its own CSP.** `static/_headers` sends `default-src 'none'`, `script-src 'self'`,
  `style-src 'self'` and `connect-src 'none'` on `/`, `/en_US/coming-soon/*` and `/landing/*`
  only (never `/*`: it would stop the app downloading its data). On those pages a `style`
  attribute, a `<style>` block, an inline script, a `fetch` or anything from another origin is
  blocked in the browser **without failing the build**. Styles set through the CSSOM are allowed,
  which is all hanzi-writer does. Every third-party file is fetched at build time and gets an entry
  in `data/licenses.yaml`.
- **Characters** are drawn at build time from stroke data (`landing.vendor.stroke_data`, one JSON
  per `key` of `data/landing/characters.yaml`) as static SVGs by `landing/glyph.html`, then animated
  by hanzi-writer (`assets/landing/js/modules/writers.js`, `practice.js`), which `shell.html`
  concatenates ahead of `js.Build` of `assets/landing/js/main.js`, on the landing page only. The
  stroke data and currencies reach the bundle as `@params`; the page fetches nothing at run time.
  Keep the static drawing's 1064-unit viewBox and the live writer's padding (`size × 20 / 1064`) in
  step. Nothing animates under `prefers-reduced-motion`.
- **Pricing** is CSS, not JavaScript: billing radios and a `<details id="currency">` popup, read
  with `:has()` (fallbacks via `data-billing`/`data-currency` on `<html>`). Both prices of every
  plan are written down per currency in `data/landing/plans.yaml`, never derived; templates never
  print a price directly (`landing/money.html`, `landing/func/price.html`).
- **CSS** is plain files in `assets/landing/css/`, concatenated in filename order (the prefix is the
  cascade order), with `css-templates/fonts.css` first and `css-templates/currency.css` last. Colours
  are tokens in `00-tokens.css`, from the app's light theme.
- **Build-time checks** (`errorf`): a section naming a character missing from
  `data/landing/characters.yaml` (`func/character.html`) or with no stroke data (`func/strokes.html`);
  a plan's price maps lacking or naming an unknown currency (`money.html`); a currency's yearly
  discount below the sticker's (`func/yearly-off.html`); an unknown FAQ placeholder
  (`func/fill.html`), icon (`icon.html`) or emoji (`emoji.html`); a currency flag missing from the
  flag font (`sections/pricing.html`, `css-templates/currency.css`).
- **Checks after `./build.sh`** (no tests): `grep -c 'style=' public/index.html
  public/en_US/coming-soon/index.html` must print 0 for each, and `grep -c '<span\|{off}\|&#'
  public/llms.txt` must print 0. In a browser, with `static/_headers` applied: no CSP violation in
  the console, the hero loops, the practice demo grades strokes, billing and currency switch,
  reduced motion keeps every character static, and with JavaScript off every character is drawn
  and the pricing still switches.
- **Hand-run tools** in `scripts/landing/`: `og-image.sh` (renders `assets/landing/images/og.png`
  with headless Chrome after a build), `twemoji-fonts.sh` (cuts the flag and emoji fonts; a new
  emoji needs an entry there, in `landing/emoji.html` and in the `unicode-range` of
  `css-templates/fonts.css`) and `figure-widths.py` (the price font's advance widths).
- **Open TODOs:** the contact address (`landing.contact_email`, `static/.well-known/security.txt`)
  and the Plus prices outside euro. On Plus launch day: set `landing.plus_url` to the checkout,
  `landing.plus_coming_soon` to false, and change the "coming soon" copy.

## Other notable things

- The character stroke database is downloaded once in chunks, cached in IndexedDB, and held in memory; there is no per-character network fetch during sessions, and no writer uses hanzi-writer's own CDN loader (the tutorial intro's writers wait for the local database too). An interrupted first download is resumed from `CharDownloadProgress` on the next visit; a failed one shows a notice (`showCharLoadError`).
- Marketplace decks live in `YouyinPublicDeckRepository` (fetched at runtime from its mirror on `params.marketplace_cdn_url`).
- Service worker (`assets/sw.js`) pre-caches the app shell for offline use as a PWA. Its `STATIC_ASSETS` list and its `CACHE_NAME` are **generated from the asset pipeline** — it enumerates every locale's bundles and hashes the result — so there is nothing to hand-maintain and no `CACHE_NAME` to bump. Third-party code is vendored into the bundles, so nothing cross-origin is precached. Runtime data from the hosts in `CDN_HOSTS` (jsDelivr plus `params.additional_cdn_hosts`, which must include the `char_data_url` and `marketplace_cdn_url` hosts) goes into a separate `data-v2` cache that survives deploys — except the character database, which the page already keeps in IndexedDB and the worker leaves alone. Fingerprinted bundles, stylesheets and fonts are served cache-first; pages and other same-origin files network-first, with a cached page served after a 3 s timeout on a slow connection. Of the root only `/404.html` is cached: a page load of `/` (without `?home`) is answered with a redirect to `/en_US/` (`isRootNavigation`), because the worker only exists after privacy consent and a consenting visitor has been through the landing page. That also covers installed apps whose manifest still names `/` as `start_url`; the manifest now has `"id": "/"` (keeping installed apps' identity) and `"start_url": "/en_US/"`. The home page is listed as its directory URL (`/en_US/`) rather than a document: a duplicate URL would make `cache.addAll` reject and fail the whole install.
- **SEO / AI discoverability:** `assets/robots.txt` (welcomes general and AI/LLM crawlers), `assets/llms.txt` (LLM-oriented site summary) and `assets/sitemap.xml` are templates published to the site root by `layouts/_partials/root-files.html`, alongside `sw.js` and `manifest.json`. `layouts/_partials/head.html` carries Open Graph/Twitter meta, `hreflang` alternates and JSON-LD structured data. Hugo's own sitemap is disabled: it emits Hugo's lowercased locale directories, and the `hreflang`/`x-default` entries have to be written by hand anyway. `x-default` is the default locale's page (`/en_US/...`), not the root, which is the landing page; the sitemap lists the landing page and its coming soon page separately, without alternates. `llms.txt` also carries the landing page's content (plans, prices, FAQ) from `data/landing/`. `<lastmod>` comes from `data/lastmod.yaml`, which `build.sh` regenerates from git (a page's date only moves when its layout, the shared chrome, or the translations changed).
- **Open-source licenses page:** `layouts/licenses.html` lists every third-party component from `data/licenses.yaml` with its full license text, fetched at build time by `layouts/_partials/license-text.html` (so the page makes no cross-origin request). Vendored entries (`vendor: <key>`, `font: true`) derive their version and license URL from `params.vendor` / `data/font.yaml`, so bumping a version updates the page automatically. **Adding a vendored library, a runtime data source or any other third-party asset means adding an entry there too**, plus its `licenses_used_for_<id>` translation in every locale. Like the privacy page, it is exempt from the privacy-consent modal (`onPrivacyPolicyPage` in `privacy-consent.js`).
- `.gitignore` covers Hugo's outputs: `public/` (the build), `resources/` (Hugo's cache of the fetched vendor libraries and compiled assets) and the generated `data/lastmod.yaml`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
