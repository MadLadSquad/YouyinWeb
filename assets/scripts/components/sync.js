'use strict';
// Server profile mode: the profile of a signed-in user lives on the Youyin API, which owns the game
// (hearts, gems, the streak, freezes, the shop, rounds) and keeps the deck and settings in sync across
// devices. Concatenated into the core bundle after account.js and before index.js; main() calls
// enterServerMode() when shouldUseServerProfile() says so.
//
// In server mode window.profileData keeps the shape of the anonymous cardData, so every page script
// works unchanged, but it is a cache of the account:
//   - IndexedDB "serverProfile" holds it, so a page paints at once and the deck works offline; the
//     anonymous "cardData" is left untouched (signing out, or turning sync off, goes back to it).
//   - IndexedDB "syncState" holds the sync cursor and, per item, the version and content the API last
//     confirmed. Everything that differs from that is a local change still to be pushed, which is why
//     the deck pages keep calling saveProfileData exactly as before: syncNow() works the changes out.
//   - The counters (hearts, gems, streak, …) come from GET /v1/game and the answers of the shop and of
//     rounds; local copies are only ever for display.
//
// Merging follows mergeProfiles in index.js: a change on this device to a field wins over the server's
// copy of that same field, every other field takes the server's value.

const SERVER_PROFILE_KEY = "serverProfile";
const SYNC_STATE_KEY = "syncState";
const SYNC_PAGE_SIZE = 2000;
// POST /v1/sync takes at most this many changes at once, and the API caps request bodies at 256 KiB
const MAX_PUSH_CHANGES = 500;
const MAX_PUSH_BYTES = 200 * 1024;
const SYNC_DEBOUNCE_MS = 1500;
// The account (its id) whose offer to bring this device's deck in was declined here
const LOCAL_IMPORT_DECLINED_KEY = "localImportDeclined";

window.serverMode = false;
// What GET /v1/game adds to the counters: { unlimitedLives, maxHearts, prices: {heart, streakFreeze}, today }
window.serverGame = null;

/**
 * Whether this device keeps the anonymous local profile although signed in: the Plus "cross-device
 * sync" switch turned off. Without Plus the switch is locked and the account's profile is used again
 * @returns { boolean }
 */
function localOnlyMode()
{
    return window.localStorage.getItem(SYNC_MODE_KEY) === "local" && hasEntitlement("sync");
}
window.localOnlyMode = localOnlyMode;

/**
 * @returns { boolean } - Whether this page should use the account's profile
 */
function shouldUseServerProfile()
{
    return signedIn() && !localOnlyMode();
}
window.shouldUseServerProfile = shouldUseServerProfile;

/**
 * A banned or suspended account is shown read-only: its deck as this device last had it, without
 * asking the API for the game or syncing (both answer 403 account_banned / account_suspended) and
 * without rounds or shop purchases. Billing, devices, activity and notification settings stay open
 * to it. Edits made meanwhile stay unsynced and go out once the restriction ends
 * @returns { boolean }
 */
function accountReadOnly()
{
    return window.serverMode === true && accountRestriction() !== null;
}
window.accountReadOnly = accountReadOnly;

function emptyServerProfile()
{
    return {
        sessions: 0,
        streak: 0,
        lastDate: 0,
        lastStreakDay: 0,
        lastLevelReduceDay: 0,
        totalTimeInSessions: 0,
        cards: [],
        phrases: [],
        activityByDay: {},
        gems: 0,
        streakFreezes: 0,
        streakGoal: 0,
        frozenDays: [],
        hearts: window.MAX_HEARTS,
        lastHeartsRefillDay: localDayIndex(new Date()),
        gameModifiers: { extensive: false, levelReduce: 0 },
        heartsOn: false,
    };
}

function newSyncState()
{
    return { cursor: 0, items: {}, settings: null };
}

/**
 * Removes the server profile cache from this device (signing out)
 * @returns { Promise<void> }
 */
function forgetServerProfile()
{
    return Promise.all([
        idbDelete(SERVER_PROFILE_KEY),
        idbDelete(SYNC_STATE_KEY),
    ]).then(() => {}).catch(() => {});
}
window.forgetServerProfile = forgetServerProfile;

// ------------------------------------------- Deck items -------------------------------------------

/**
 * The API's key of a card or phrase: a card's character followed by its variant, a phrase's text.
 * The same identity mergeProfiles and mergeDeckIntoProfile use
 * @param { string } kind - "card" or "phrase"
 * @param { Object } value
 * @returns { string }
 */
function deckItemKey(kind, value)
{
    return kind === "card" ? value.character + (value.variant || "") : value.phrase;
}

/**
 * JSON with object keys sorted, so the same content always compares equal (the API stores items as
 * JSONB, which reorders keys)
 * @param { * } value
 * @returns { string }
 */
function canonicalJSON(value)
{
    if (value === undefined)
        return "null";
    if (value === null || typeof value !== "object")
        return JSON.stringify(value);
    if (Array.isArray(value))
        return "[" + value.map(canonicalJSON).join(",") + "]";
    return "{" + Object.keys(value).filter((k) => value[k] !== undefined).sort()
        .map((k) => JSON.stringify(k) + ":" + canonicalJSON(value[k])).join(",") + "}";
}

// Rust's char::is_control, which the API checks text fields with
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F-\u009F]/;

function syncableText(value, min, max)
{
    if (value === undefined || value === null)
        return min === 0;
    if (typeof value !== "string")
        return false;
    const length = toCharacters(value).length;
    return length >= min && length <= max && !CONTROL_CHARACTER.test(value);
}

/**
 * The checks the API makes on an item (deck::check in the backend), so one bad card can't make every
 * push fail: pushes are all or nothing. An item that fails stays on this device only
 * @param { string } kind
 * @param { Object } value
 * @returns { boolean }
 */
function syncableItem(kind, value)
{
    if (value === null || typeof value !== "object" || Array.isArray(value))
        return false;
    if (new TextEncoder().encode(JSON.stringify(value)).length > 4096)
        return false;
    if (kind === "card")
    {
        if (!syncableText(value.character, 1, 8) || !syncableText(value.variant, 0, 16))
            return false;
    }
    else if (!syncableText(value.phrase, 1, 64))
        return false;
    if (!syncableText(value.name, 0, 200))
        return false;
    if (value.definitions !== undefined)
    {
        if (!Array.isArray(value.definitions) || value.definitions.length > 32)
            return false;
        if (value.definitions.some((d) => typeof d !== "string" || toCharacters(d).length > 1000))
            return false;
    }
    if (value.knowledge !== undefined && value.knowledge !== null)
    {
        if (typeof value.knowledge !== "number" || !(value.knowledge >= 0 && value.knowledge <= window.MAX_KNOWLEDGE_LEVEL))
            return false;
    }
    return true;
}
window.syncableItem = syncableItem;

function listOf(profile, kind)
{
    return kind === "card" ? profile.cards : profile.phrases;
}

/**
 * Field by field: the server's copy, with every field this device changed since base taken from the
 * local copy instead
 * @param { Object } server
 * @param { Object } local
 * @param { Object } base
 * @returns { Object }
 */
function mergeItemFields(server, local, base)
{
    const merged = Object.assign({}, server);
    const keys = new Set([...Object.keys(local), ...Object.keys(base)]);
    for (const key of keys)
    {
        if (canonicalJSON(local[key]) === canonicalJSON(base[key]))
            continue;
        if (local[key] === undefined)
            delete merged[key];
        else
            merged[key] = local[key];
    }
    return merged;
}

/**
 * Applies one item from the API (a pulled change or the server's copy in a sync conflict) to the
 * profile, keeping what this device changed and hasn't pushed yet
 * @param { Object } profile
 * @param { Object } state - The sync state
 * @param { { kind: string, key: string, version: (number|null), deleted: boolean, value: (Object|null) } } item
 */
function applyRemoteItem(profile, state, item)
{
    const list = listOf(profile, item.kind);
    if (list === undefined)
        return;

    const id = item.kind + ":" + item.key;
    const base = state.items[id];
    const index = list.findIndex((v) => deckItemKey(item.kind, v) === item.key);
    const local = index >= 0 ? list[index] : undefined;
    const bLocalChanged = local !== undefined && (base === undefined || canonicalJSON(local) !== base.json);

    if (item.deleted || item.value === null)
    {
        // Edited here meanwhile: the edit wins and brings the item back
        if (!bLocalChanged && index >= 0)
            list.splice(index, 1);
        delete state.items[id];
        return;
    }

    let value = item.value;
    if (local === undefined)
    {
        // Deleted here and not pushed yet: the deletion wins, unless the item is new to this device
        if (base !== undefined && item.version === base.version)
            return;
        if (base === undefined || item.version !== base.version)
            list.push(value);
    }
    else if (bLocalChanged && base !== undefined)
        list[index] = mergeItemFields(value, local, JSON.parse(base.json));
    else
        list[index] = value;

    if (item.version !== null)
        state.items[id] = { version: item.version, json: canonicalJSON(value) };
}

// --------------------------------------------- Settings ---------------------------------------------

/**
 * The account settings as this device has them. theme and language are the device's own
 * localStorage values, the same ones the pickers write
 * @param { Object } profile
 * @returns { Object }
 */
function currentSettings(profile)
{
    const modifiers = profile.gameModifiers || {};
    return {
        gameModifiers: {
            extensive: modifiers.extensive === true,
            levelReduce: Number(modifiers.levelReduce) || 0,
        },
        theme: window.localStorage.getItem(window.THEME_KEY) || "default",
        language: window.localStorage.getItem("language") || effectiveLanguage(),
        hearts: profile.heartsOn === true,
    };
}

/**
 * Takes a theme chosen on another device, the way the theme picker commits one
 * @param { string } id
 */
function adoptTheme(id)
{
    if (typeof id !== "string" || id === window.localStorage.getItem(window.THEME_KEY))
        return;
    // Stored at once: the sync that is running reads it back (currentSettings), and would otherwise
    // push the old theme over the one it just took. Painted once the catalogue has the palette
    window.localStorage.setItem(window.THEME_KEY, id);
    window.loadThemeCatalogue().then(() => {
        if (id !== "default" && !(window.themes && window.themes[id]))
            return;
        window.applyTheme(id);
        if (id === "default")
            window.localStorage.removeItem(window.THEME_PALETTE_KEY);
        else
            window.cacheThemePalette(window.themes[id]);
    }).catch(() => {});
}

/**
 * Applies the account settings from the API: fields changed on this device since the last sync keep
 * this device's value (and are pushed), the rest take the server's
 * @param { Object } profile
 * @param { Object } state
 * @param { { version: number, data: Object } | null } remote
 */
function applyRemoteSettings(profile, state, remote)
{
    if (remote === null)
    {
        state.settings = null;
        return;
    }

    const data = remote.data || {};
    const local = currentSettings(profile);
    const base = state.settings !== null ? JSON.parse(state.settings.json) : null;
    const merged = {};
    for (const key of new Set([...Object.keys(data), ...Object.keys(local)]))
    {
        const bChangedHere = base !== null && canonicalJSON(local[key]) !== canonicalJSON(base[key]);
        merged[key] = bChangedHere || data[key] === undefined ? local[key] : data[key];
    }

    if (merged.gameModifiers !== null && typeof merged.gameModifiers === "object")
    {
        profile.gameModifiers = {
            extensive: merged.gameModifiers.extensive === true,
            levelReduce: Number(merged.gameModifiers.levelReduce) || 0,
        };
    }
    profile.heartsOn = merged.hearts === true;
    adoptTheme(merged.theme);
    // A language chosen on another device: the next page load moves there (locale-redirect.js)
    if (SUPPORTED_LOCALES.some((l) => l.value === merged.language))
        window.localStorage.setItem("language", merged.language);

    state.settings = { version: remote.version, json: canonicalJSON(data) };
}

// ----------------------------------------------- Game -----------------------------------------------

/**
 * Copies the game as the API answers it (GET /v1/game, the shop, a finished round) into a profile, in
 * cardData's own field names
 * @param { Object } profile
 * @param { Object } game
 */
function applyGameTo(profile, game)
{
    if (!game || typeof game !== "object")
        return;

    profile.hearts = game.hearts;
    profile.lastHeartsRefillDay = game.lastHeartsRefillDay || 0;
    profile.gems = game.gems;
    profile.streak = game.streak;
    profile.lastStreakDay = game.lastStreakDay || 0;
    profile.streakFreezes = game.streakFreezes;
    profile.frozenDays = Array.isArray(game.frozenDays) ? game.frozenDays : [];
    profile.streakGoal = game.streakGoal;
    if (game.streakGoalPeak)
        profile.streakGoalPeak = game.streakGoalPeak;
    else
        delete profile.streakGoalPeak;
    profile.sessions = game.sessions;
    profile.totalTimeInSessions = game.totalTimeInSessions;
    profile.lastLevelReduceDay = game.lastLevelReduceDay || 0;
    if (game.activityByDay && typeof game.activityByDay === "object")
        profile.activityByDay = game.activityByDay;

    window.serverGame = {
        unlimitedLives: game.unlimitedLives === true,
        maxHearts: game.maxHearts || window.MAX_HEARTS,
        prices: game.prices || null,
        today: game.today,
    };
}

/**
 * Applies a game answer to this page's profile and to the cached copy, and repaints every readout
 * @param { Object } game
 */
function applyServerGame(game)
{
    const prevActivity = canonicalJSON((window.profileData && window.profileData.activityByDay) || {});
    const prevToday = window.serverGame !== null ? window.serverGame.today : null;
    applyGameTo(window.profileData, game);
    persistServerCounters(window.profileData);
    renderUnlimitedLives();
    refreshStreakReadouts();
    if (window.renderTodayProgress)
        window.renderTodayProgress();
    if (window.setProfileCardData)
        window.setProfileCardData();
    if (window.renderActivityCalendar && $("activity-calendar-container") !== null
        && (canonicalJSON(window.profileData.activityByDay || {}) !== prevActivity || window.serverGame.today !== prevToday))
        window.renderActivityCalendar("activity-calendar-container");
    if (window.syncSettingsControls)
        window.syncSettingsControls();
    if (window.renderSessionIdle)
        window.renderSessionIdle();
}
window.applyServerGame = applyServerGame;

/**
 * The local calendar day the game is currently on: the API's day in the account's time zone while
 * in server mode (once GET /v1/game has answered), otherwise the device's own localDayIndex. Keeps
 * today's progress, the streak flame and the week strip in step with the API whenever the account's
 * time zone differs from the browser's
 * @returns { number }
 */
function currentGameDay()
{
    if (window.serverMode && window.serverGame !== null && typeof window.serverGame.today === "number")
        return window.serverGame.today;
    return localDayIndex(new Date());
}
window.currentGameDay = currentGameDay;

/**
 * Whether mistakes cost no hearts: Plus, with the hearts setting off. The API says so for the
 * account's profile; a device kept local-only applies the same rule to its own game
 * @returns { boolean }
 */
function unlimitedLives()
{
    if (window.serverMode)
        return window.serverGame !== null && window.serverGame.unlimitedLives === true;
    return localOnlyMode() && hasEntitlement("unlimited_lives")
        && window.profileData !== null && window.profileData.heartsOn !== true;
}
window.unlimitedLives = unlimitedLives;

/**
 * Hides the hearts wherever they would mean nothing: a Plus round spends none
 */
function renderUnlimitedLives()
{
    document.body.classList.toggle("unlimited-lives", unlimitedLives());
}
window.renderUnlimitedLives = renderUnlimitedLives;

/**
 * GET /v1/game: the API runs the day's checks (hearts refill, streak expiry with freezes, the level
 * reduction) and answers the counters
 * @returns { Promise<void> }
 */
async function refreshServerGame()
{
    if (accountReadOnly())
        return;
    const game = await apiFetch("GET", "/v1/game");
    applyServerGame(game);
}
window.refreshServerGame = refreshServerGame;

/**
 * Whether a price the shop would charge is known; the API's prices win over the app's own formula
 * @returns { { heart: number, streakFreeze: number } | null }
 */
function serverPrices()
{
    return window.serverMode && window.serverGame !== null ? window.serverGame.prices : null;
}
window.serverPrices = serverPrices;

/**
 * A purchase or a goal change at the API. Shows the API's reason when it refuses
 * @param { string } method
 * @param { string } path
 * @param { Object } body
 * @returns { Promise<boolean> }
 */
let bGameActionBusy = false;

async function serverGameAction(method, path, body)
{
    // One at a time: a double click on a shop button must not buy twice
    if (bGameActionBusy)
        return false;
    if (accountReadOnly())
    {
        showToast(accountRestrictionText(), "warning");
        return false;
    }
    bGameActionBusy = true;
    try
    {
        applyServerGame(await apiFetch(method, path, { body: body }));
        return true;
    }
    catch (err)
    {
        const reasons = {
            not_enough_gems: lc.account_not_enough_gems,
            hearts_full: lc.hearts_full,
            freezes_full: lc.streak_freeze_full,
            unlimited_lives: lc.plus_unlimited_lives_on,
        };
        showToast(reasons[err.code] || describeApiError(err), "warning");
        refreshServerGame().catch(() => {});
        return false;
    }
    finally
    {
        bGameActionBusy = false;
    }
}
window.serverGameAction = serverGameAction;

// ----------------------------------------------- Sync -----------------------------------------------

// The profile fields the API owns. In server mode this page's values of these always win over the
// cache's: they came from the API's latest answer
const SERVER_GAME_FIELDS = ["hearts", "lastHeartsRefillDay", "gems", "streak", "lastStreakDay",
    "streakFreezes", "frozenDays", "streakGoal", "streakGoalPeak", "sessions", "totalTimeInSessions",
    "lastLevelReduceDay", "activityByDay", "lastDate"];

/**
 * Copies the counters into the cached server profile, and nothing else: the cached deck may already
 * hold changes this page hasn't adopted yet
 * @param { Object } profile
 * @returns { Promise<void> }
 */
function persistServerCounters(profile)
{
    const values = {};
    for (const field of SERVER_GAME_FIELDS)
        values[field] = profile[field] === undefined ? undefined : structuredClone(profile[field]);

    return withSyncLock(async () => {
        const cached = await idbGet(SERVER_PROFILE_KEY);
        if (cached === null)
            return;
        for (const field of SERVER_GAME_FIELDS)
        {
            if (values[field] === undefined)
                delete cached[field];
            else
                cached[field] = values[field];
        }
        await idbPut(SERVER_PROFILE_KEY, cached);
    }).catch((err) => console.error("Error: failed to cache the account's game", err));
}

/**
 * saveProfileData in server mode. The cached copy may hold synced changes this page hasn't adopted
 * yet (a round or the card editor postpones that), so what this page changed since profileBase is
 * replayed onto it, as mergeProfiles does for a stale tab, rather than written over it. The counters
 * are the API's, so this page's values of them are kept as they are. Then a sync is scheduled
 * @param { Object } local - A snapshot of this page's profile
 * @returns { Promise<void> }
 */
function saveServerProfile(local)
{
    return withSyncLock(async () => {
        const fresh = await idbGet(SERVER_PROFILE_KEY);
        const merged = (fresh !== null && profileBase !== null) ? mergeProfiles(profileBase, local, fresh) : local;
        for (const field of SERVER_GAME_FIELDS)
        {
            if (local[field] === undefined)
                delete merged[field];
            else
                merged[field] = local[field];
        }
        await idbPut(SERVER_PROFILE_KEY, merged);
    }).then(() => {
        profileBase = local;
        scheduleSync();
    });
}
window.saveServerProfile = saveServerProfile;

/**
 * The local changes since the last sync, as POST /v1/sync takes them
 * @param { Object } profile
 * @param { Object } state
 * @returns { { changes: Array, settings: (Object|null) } }
 */
function computeSyncChanges(profile, state)
{
    const changes = [];
    const present = new Set();
    for (const kind of ["card", "phrase"])
    {
        for (const value of listOf(profile, kind))
        {
            if (!syncableItem(kind, value))
                continue;
            const key = deckItemKey(kind, value);
            const id = kind + ":" + key;
            if (present.has(id))
                continue;
            present.add(id);
            const base = state.items[id];
            if (base === undefined)
                changes.push({ kind: kind, key: key, base_version: null, value: value });
            else if (canonicalJSON(value) !== base.json)
                changes.push({ kind: kind, key: key, base_version: base.version, value: value });
        }
    }
    for (const id of Object.keys(state.items))
    {
        if (present.has(id))
            continue;
        const split = id.indexOf(":");
        changes.push({ kind: id.slice(0, split), key: id.slice(split + 1), base_version: state.items[id].version, value: null });
    }

    let settings = null;
    const data = currentSettings(profile);
    if (state.settings === null || canonicalJSON(data) !== state.settings.json)
        settings = { base_version: state.settings === null ? null : state.settings.version, data: data };

    return { changes: changes, settings: settings };
}

const syncTextEncoder = new TextEncoder();

/**
 * Picks one POST /v1/sync batch that stays inside both the API's item cap (MAX_PUSH_CHANGES) and
 * its 256 KiB request body limit (MAX_PUSH_BYTES)
 * @param { { changes: Array, settings: (Object|null) } } pending
 * @returns { { changes: Array, settings: (Object|null) } }
 */
function selectPushBatch(pending)
{
    const settingsBytes = pending.settings !== null
        ? syncTextEncoder.encode(JSON.stringify(pending.settings)).length + 16
        : 0;
    if (pending.changes.length === 0)
        return { changes: [], settings: pending.settings };

    const changes = [];
    let bytes = 32; // {"changes":[]}
    let settings = null;
    const firstBytes = syncTextEncoder.encode(JSON.stringify(pending.changes[0])).length;
    if (pending.settings !== null && bytes + settingsBytes + firstBytes <= MAX_PUSH_BYTES)
    {
        settings = pending.settings;
        bytes += settingsBytes;
    }

    const limit = Math.min(pending.changes.length, MAX_PUSH_CHANGES);
    for (let i = 0; i < limit; i++)
    {
        const change = pending.changes[i];
        const size = (i === 0 ? firstBytes : syncTextEncoder.encode(JSON.stringify(change)).length) + 1;
        if (changes.length > 0 && bytes + size > MAX_PUSH_BYTES)
            break;
        changes.push(change);
        bytes += size;
    }
    return { changes: changes, settings: settings };
}

/**
 * Pushes this device's changes. On a conflict (another device changed the same items) merges the
 * server's copies in and tries again
 * @param { Object } profile
 * @param { Object } state
 * @returns { Promise<void> }
 */
async function pushChanges(profile, state)
{
    // Batches go out until nothing is left; only conflicts are retried a bounded number of times
    let conflicts = 0;
    for (;;)
    {
        const pending = computeSyncChanges(profile, state);
        if (pending.changes.length === 0 && pending.settings === null)
            return;

        const batch = selectPushBatch(pending);
        const body = { changes: batch.changes };
        if (batch.settings !== null)
            body.settings = batch.settings;

        try
        {
            const res = await apiFetch("POST", "/v1/sync", { body: body });
            for (const c of batch.changes)
            {
                const id = c.kind + ":" + c.key;
                if (c.value === null)
                    delete state.items[id];
                else
                    state.items[id] = { version: res.version, json: canonicalJSON(c.value) };
            }
            if (batch.settings !== null)
                state.settings = { version: res.version, json: canonicalJSON(batch.settings.data) };
        }
        catch (err)
        {
            if (!(err instanceof ApiError) || err.code !== "sync_conflict" || ++conflicts > 5)
                throw err;
            const itemConflicts = err.data.conflicts || [];
            for (const item of itemConflicts)
            {
                if (item.version === null)
                    delete state.items[item.kind + ":" + item.key];
                else
                    applyRemoteItem(profile, state, item);
            }
            // The API returns settings: null both when settings did NOT conflict (only items did)
            // and when settings conflicted against an absent row. Only overwrite state.settings
            // when the server returned a newer settings object or when no items conflicted
            if (batch.settings !== null && (err.data.settings !== null && err.data.settings !== undefined || itemConflicts.length === 0))
                applyRemoteSettings(profile, state, err.data.settings || null);
        }
    }
}

/**
 * Pulls what changed on the server since the cursor
 * @param { Object } profile
 * @param { Object } state
 * @returns { Promise<void> }
 */
async function pullChanges(profile, state)
{
    for (;;)
    {
        const res = await apiFetch("GET", `/v1/sync?since=${state.cursor}&limit=${SYNC_PAGE_SIZE}`);
        for (const item of res.items)
            applyRemoteItem(profile, state, item);
        if (res.settings)
            applyRemoteSettings(profile, state, res.settings);
        state.cursor = res.cursor;
        if (!res.more)
            return;
    }
}

function withSyncLock(fn)
{
    if (navigator.locks && typeof navigator.locks.request === "function")
        return navigator.locks.request("youyin-sync", fn);
    return fn();
}

let syncInFlight = null;
let bSyncAgain = false;

/**
 * Pushes this device's changes and pulls everyone else's. Works on the cached copy in IndexedDB under
 * a lock shared by every tab, so two tabs never push the same change twice, then hands the result to
 * the page (unless a round is being played, which picks it up when it ends)
 * @param { { pullOnly?: boolean, forceAdopt?: boolean } } [options]
 * @returns { Promise<void> }
 */
function syncNow(options = {})
{
    if (!window.serverMode || accountReadOnly())
        return Promise.resolve();
    if (syncInFlight !== null)
    {
        bSyncAgain = true;
        return syncInFlight;
    }

    syncInFlight = withSyncLock(async () => {
        const profile = (await idbGet(SERVER_PROFILE_KEY)) || structuredClone(window.profileData);
        const state = (await idbGet(SYNC_STATE_KEY)) || newSyncState();
        try
        {
            if (options.pullOnly !== true)
                await pushChanges(profile, state);
            await pullChanges(profile, state);
        }
        finally
        {
            await idbPut(SERVER_PROFILE_KEY, profile);
            await idbPut(SYNC_STATE_KEY, state);
        }
        adoptSyncedProfile(profile, options.forceAdopt === true);
    }).finally(() => {
        syncInFlight = null;
        if (bSyncAgain)
        {
            bSyncAgain = false;
            syncNow().catch(() => {});
        }
    });
    return syncInFlight;
}
window.syncNow = syncNow;

let syncTimer = null;
let lastSyncErrorCode = null;

/**
 * Syncs shortly after a change, so a burst of edits goes out as one push
 */
function scheduleSync()
{
    if (!window.serverMode || accountReadOnly())
        return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
        syncNow().then(() => {
            lastSyncErrorCode = null;
        }).catch((err) => {
            if (!isTransientApiError(err))
            {
                console.error("Error: sync failed", err);
                if (err instanceof ApiError && (err.code === "deck_full" || err.code === "account_banned" || err.code === "account_suspended") && lastSyncErrorCode !== err.code)
                {
                    lastSyncErrorCode = err.code;
                    showToast(describeApiError(err), "warning");
                }
                // Restricted since the snapshot was taken: fetch it, which turns read-only mode on
                if (err instanceof ApiError && (err.code === "account_banned" || err.code === "account_suspended"))
                    refreshAccount().catch(() => {});
            }
        });
    }, SYNC_DEBOUNCE_MS);
}
window.scheduleSync = scheduleSync;

let pendingSyncedProfile = null;

/**
 * Makes a freshly synced profile this page's, and repaints. Postponed while a round is played or the
 * card editor is open, both of which hold work a swap would lose
 * @param { Object } profile
 */
function adoptSyncedProfile(profile, bForce = false)
{
    if (!bForce && (window.bInTest || pageNameFromPath(location.pathname) === "deck-edit-card"))
    {
        pendingSyncedProfile = profile;
        return;
    }
    pendingSyncedProfile = null;

    const bDeckChanged = canonicalJSON(window.profileData.cards) !== canonicalJSON(profile.cards)
        || canonicalJSON(window.profileData.phrases) !== canonicalJSON(profile.phrases);
    const bHeartsChanged = (window.profileData.heartsOn === true) !== (profile.heartsOn === true);
    const bModifiersChanged = canonicalJSON(window.profileData.gameModifiers) !== canonicalJSON(profile.gameModifiers);
    // Counters stay as this page has them: GET /v1/game is their source, not the cache
    for (const key of ["cards", "phrases", "gameModifiers", "heartsOn"])
        window.profileData[key] = profile[key];
    window.gameModifiers = window.profileData.gameModifiers;
    profileBase = structuredClone(window.profileData);

    renderUnlimitedLives();
    refreshStreakReadouts();
    if (bHeartsChanged && window.serverMode)
        refreshServerGame().catch(() => {});
    if ((bModifiersChanged || bHeartsChanged) && window.syncSettingsControls)
        window.syncSettingsControls();
    if (bDeckChanged && window.setProfileCardData)
        window.setProfileCardData();
    if (bDeckChanged && window.onDeckSynced)
        window.onDeckSynced();
}

/**
 * Takes a synced profile that arrived while a round was being played
 */
function adoptPendingSyncedProfile()
{
    if (pendingSyncedProfile !== null)
        adoptSyncedProfile(pendingSyncedProfile);
}
window.adoptPendingSyncedProfile = adoptPendingSyncedProfile;

/**
 * Records the knowledge levels a finished round set on the server: the profile takes them, and the
 * sync state too, so they don't read as local edits to push back
 * @param { Array<{ kind: string, key: string, knowledge: number }> } items
 * @param { number } version - The version the round's changes took
 * @returns { Promise<void> }
 */
function applyRoundKnowledge(items, version)
{
    return withSyncLock(async () => {
        const cached = await idbGet(SERVER_PROFILE_KEY);
        const state = (await idbGet(SYNC_STATE_KEY)) || newSyncState();
        for (const profile of [window.profileData, cached])
        {
            if (!profile)
                continue;
            for (const item of items)
            {
                const value = listOf(profile, item.kind).find((v) => deckItemKey(item.kind, v) === item.key);
                if (value !== undefined)
                    value.knowledge = item.knowledge;
            }
        }
        for (const item of items)
        {
            const id = item.kind + ":" + item.key;
            const value = listOf(window.profileData, item.kind).find((v) => deckItemKey(item.kind, v) === item.key);
            // Only an item this device had in sync moves on: one with unpushed edits keeps them
            if (value !== undefined && state.items[id] !== undefined)
            {
                const base = JSON.parse(state.items[id].json);
                base.knowledge = item.knowledge;
                if (canonicalJSON(base) === canonicalJSON(value))
                    state.items[id] = { version: version, json: canonicalJSON(value) };
            }
        }
        if (cached)
            await idbPut(SERVER_PROFILE_KEY, cached);
        await idbPut(SYNC_STATE_KEY, state);
    });
}
window.applyRoundKnowledge = applyRoundKnowledge;

// ---------------------------------------- Entering the mode ----------------------------------------

/**
 * Offers to bring this device's anonymous deck into the account, once per account (the API takes it
 * only once). Only the deck and the settings move: the API never trusts counters from a device
 * @param { Object } localProfile - The anonymous cardData
 * @param { Object } localModifiers - The anonymous gameModifiers
 * @returns { Promise<void> }
 */
function offerLocalImport(localProfile, localModifiers)
{
    const cards = (localProfile.cards || []).length;
    const phrases = (localProfile.phrases || []).length;

    return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "char-load-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "local-import-title");

        const box = addElement("div", "", "", "char-load-box account-modal-box", "", overlay);
        addElement("h2", lc.account_import_title, "local-import-title", "char-load-title", "", box);
        addElement("p", lc.account_import_body
            .replace("{cards}", (cards === 1 ? lc.count_cards_one : lc.count_cards).replace("{count}", cards))
            .replace("{phrases}", (phrases === 1 ? lc.count_phrases_one : lc.count_phrases).replace("{count}", phrases)),
            "", "char-load-subtitle", "", box);
        addElement("p", lc.account_import_note, "", "t-meta account-modal-note", "", box);

        const actions = addElement("div", "", "", "account-modal-actions", "", box);
        const skip = addElement("button", lc.account_import_skip, "", "card-button-edit card-button-secondary", "", actions);
        skip.type = "button";
        const accept = addElement("button", lc.account_import_accept, "", "card-button-edit", "", actions);
        accept.type = "button";

        const close = () => {
            overlay.remove();
            resolve();
        };
        // Declining is remembered for this account on this device; the account page still offers it
        skip.addEventListener("click", () => {
            window.localStorage.setItem(LOCAL_IMPORT_DECLINED_KEY, accountSnapshot().id);
            close();
        });
        accept.addEventListener("click", async () => {
            accept.disabled = true;
            skip.disabled = true;
            try
            {
                const res = await apiFetch("POST", "/v1/sync/import", { body: {
                    cards: localProfile.cards || [],
                    phrases: localProfile.phrases || [],
                    gameModifiers: localModifiers || undefined,
                    theme: window.localStorage.getItem(window.THEME_KEY) || undefined,
                    language: window.localStorage.getItem("language") || undefined,
                } });
                showToast(lc.account_import_done
                    .replace("{count}", (res.cards_added || 0) + (res.phrases_added || 0)), "success");
                await refreshAccount().catch(() => {});
                // The imported items reach this device with the next pull
                if (window.serverMode)
                    scheduleSync();
            }
            catch (err)
            {
                if (err.code !== "already_imported")
                    showToast(describeApiError(err), "warning");
            }
            close();
        });

        document.body.appendChild(overlay);
        trapModalFocus(overlay);
        accept.focus();
    });
}

/**
 * Whether this device's anonymous deck can still be brought into the account: the API takes it once
 * per account, and only a deck with something in it is worth offering
 * @param { Object } localProfile
 * @param { boolean } [bEvenIfDeclined] - Offer it although it was declined here before
 * @returns { boolean }
 */
function localImportAvailable(localProfile, bEvenIfDeclined = false)
{
    const me = accountSnapshot();
    if (me === null || me.local_profile_imported !== false || accountRestriction() !== null || !localProfile)
        return false;
    if (!bEvenIfDeclined && window.localStorage.getItem(LOCAL_IMPORT_DECLINED_KEY) === me.id)
        return false;
    return ((localProfile.cards || []).length + (localProfile.phrases || []).length) > 0;
}

/**
 * The account page's way back to the offer, once declined: reads this device's anonymous deck, which
 * a page on the account's profile doesn't hold in memory
 * @returns { Promise<boolean> } - Whether there is one to offer
 */
async function offerDeviceDeckImport(bOnlyCheck = false)
{
    let localProfile = null;
    let localModifiers = null;
    try
    {
        localProfile = await idbGet(window.CARD_DATA_KEY);
        localModifiers = await idbGet(window.GAME_MODIFIERS_KEY);
    }
    catch (e)
    {
        return false;
    }
    if (!localImportAvailable(localProfile, true))
        return false;
    if (!bOnlyCheck)
        await offerLocalImport(localProfile, localModifiers);
    return true;
}
window.offerDeviceDeckImport = offerDeviceDeckImport;

/**
 * A small blocking notice while the account's profile is downloaded for the first time on this device
 * @returns { HTMLElement }
 */
function showAccountLoading()
{
    const overlay = document.createElement("div");
    overlay.className = "char-load-overlay";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-busy", "true");
    const box = addElement("div", "", "", "char-load-box account-modal-box", "", overlay);
    addElement("h2", lc.account_loading_title, "", "char-load-title", "", box);
    addElement("p", lc.account_loading_body, "", "char-load-subtitle", "", box);
    document.body.appendChild(overlay);
    return overlay;
}

/**
 * Switches this page to the account's profile. From the cache when there is one (then synced in the
 * background); on a device that has never had it, downloaded first, behind a small notice. Offers to
 * bring this device's anonymous deck in, once per account. If the account can't be reached and
 * nothing is cached, the page stays on the local profile and says so
 * @returns { Promise<boolean> } - Whether the page now uses the account's profile
 */
async function enterServerMode()
{
    const localProfile = window.profileData;
    const localModifiers = window.gameModifiers;

    let cached = null;
    try
    {
        cached = await idbGet(SERVER_PROFILE_KEY);
    }
    catch (e) {}

    if (localImportAvailable(localProfile))
        await offerLocalImport(localProfile, localModifiers);

    window.serverMode = true;

    // Read-only (see accountReadOnly): show the account as this device last had it, or an empty one,
    // without asking the API, which would refuse both the game and the sync
    if (accountReadOnly())
    {
        window.profileData = cached !== null ? cached : emptyServerProfile();
        if (!window.profileData.gameModifiers)
            window.profileData.gameModifiers = { extensive: false, levelReduce: 0 };
        window.gameModifiers = window.profileData.gameModifiers;
        profileBase = structuredClone(window.profileData);
        renderUnlimitedLives();
        return true;
    }

    if (cached === null)
    {
        const notice = showAccountLoading();
        window.profileData = emptyServerProfile();
        window.gameModifiers = window.profileData.gameModifiers;
        try
        {
            await idbPut(SERVER_PROFILE_KEY, window.profileData);
            await idbPut(SYNC_STATE_KEY, newSyncState());
            // Fresh device: pull the account's deck and settings first instead of pushing empty
            // defaults, and adopt the result even on deck-edit-card (the editor hasn't started yet)
            const [game] = await Promise.all([
                apiFetch("GET", "/v1/game"),
                syncNow({ pullOnly: true, forceAdopt: true }),
            ]);
            applyGameTo(window.profileData, game);
            await withSyncLock(async () => {
                const synced = (await idbGet(SERVER_PROFILE_KEY)) || window.profileData;
                applyGameTo(synced, game);
                await idbPut(SERVER_PROFILE_KEY, synced);
            });
        }
        catch (err)
        {
            console.error("Error: could not load the account profile", err);
            window.serverMode = false;
            window.profileData = localProfile;
            window.gameModifiers = localModifiers;
            await forgetServerProfile();
            showToast(lc.account_unreachable, "warning");
            notice.remove();
            return false;
        }
        notice.remove();
    }
    else
    {
        window.profileData = cached;
        if (!window.profileData.gameModifiers)
            window.profileData.gameModifiers = { extensive: false, levelReduce: 0 };
        window.gameModifiers = window.profileData.gameModifiers;

        // Fresh numbers and everyone else's changes, without holding the page up
        refreshServerGame().catch(() => {});
        syncNow().catch(() => {});
    }

    profileBase = structuredClone(window.profileData);
    renderUnlimitedLives();
    return true;
}
window.enterServerMode = enterServerMode;

// Back in view: other devices may have changed things
document.addEventListener("visibilitychange", () => {
    if (window.serverMode && document.visibilityState === "visible")
        scheduleSync();
});
window.addEventListener("online", () => scheduleSync());
