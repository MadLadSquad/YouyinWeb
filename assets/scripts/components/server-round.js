'use strict';
// Rounds of a signed-in user, played by the API's rules (see ../YouyinBackend, "Play"): the round is
// started at the API with the items it will hold, every counted error is reported as it happens (the
// API spends the heart), and the results go back at the end. The API scores the items, pays the gems
// and moves the streak; the practice page shows what it answers. Loaded on the practice page only,
// before scripts/pages/main-page.js, which calls into it only while window.serverMode is set.

window.serverRound = null;

// A finish that couldn't be delivered (offline, the tab closing), retried on the next visit
const PENDING_ROUND_FINISH_KEY = "pendingRoundFinish";
// How long the end of a round waits for mistake reports still in flight
const MISTAKE_FLUSH_TIMEOUT_MS = 3000;

/**
 * Whether the practice page can draw an item: a card needs stroke data, a phrase at least one
 * character with it. The API refuses results without strokes, so an item the writer would skip is
 * left out of the round before it starts
 * @param { Object } item
 * @param { boolean } bPhrase
 * @returns { boolean }
 */
function serverPlayable(item, bPhrase)
{
    // Items that failed syncableItem() were never pushed to the API and would make POST /v1/rounds
    // fail with 409 unknown_items
    if (typeof window.syncableItem === "function" && !window.syncableItem(bPhrase ? "phrase" : "card", item))
        return false;
    if (!window.characterDatabaseLoaded || !window.characterDatabaseLoaded())
        return true;
    if (!bPhrase)
        return window.hasCharacterStrokeData(item.character + (item.variant || ""));
    const cards = (window.profileData && window.profileData.cards) || [];
    return toCharacters(item.phrase).some((c) => {
        const match = cards.find((card) => card.character === c);
        const variant = match && match.variant ? match.variant : "";
        return window.hasCharacterStrokeData(c + variant);
    });
}

/**
 * The items of the round about to start, in play order: the session's capped cards, then its capped
 * phrases. Indexes into this list are what mistakes and results refer to
 * @returns { Array<{ kind: string, key: string }> }
 */
function serverRoundItems()
{
    const cards = window.sessionCards.slice(0, sessionRevisionCount(window.sessionCards));
    const phrases = window.sessionPhrases.slice(0, sessionRevisionCount(window.sessionPhrases));
    return [
        ...cards.map((c) => ({ kind: "card", key: c.character + (c.variant || "") })),
        ...phrases.map((p) => ({ kind: "phrase", key: p.phrase })),
    ];
}

/**
 * Starts a round at the API. Unsynced cards are pushed first (the API only plays items it knows)
 * @returns { Promise<boolean> } - Whether the round may begin
 */
async function startServerRound()
{
    // The idle screen already holds the start button back; this covers any other way in
    if (accountReadOnly())
    {
        showToast(accountRestrictionText(), "warning");
        return false;
    }

    // Each item once (the API refuses a round that repeats one), and only what can be drawn
    const seen = new Set();
    const once = (key) => !seen.has(key) && seen.add(key);
    window.sessionCards = window.sessionCards.filter((c) => serverPlayable(c, false) && once("card:" + c.character + (c.variant || "")));
    window.sessionPhrases = window.sessionPhrases.filter((p) => serverPlayable(p, true) && once("phrase:" + p.phrase));
    const items = serverRoundItems();
    if (window.sessionCards.length === 0 || items.length === 0)
    {
        showToast(lc.round_nothing_playable, "warning");
        return false;
    }

    const start = () => apiFetch("POST", "/v1/rounds", { body: { items: items } });
    let res;
    try
    {
        await syncNow();
        try
        {
            res = await start();
        }
        catch (err)
        {
            // Added on this device a moment ago and not synced yet: sync, then once more
            if (!(err instanceof ApiError) || err.code !== "unknown_items")
                throw err;
            await syncNow();
            res = await start();
        }
    }
    catch (err)
    {
        if (err instanceof ApiError && err.code === "out_of_hearts")
        {
            refreshServerGame().catch(() => {});
            showToast(lc.out_of_hearts_note, "warning");
        }
        else if (isTransientApiError(err))
            showToast(lc.round_needs_connection, "warning");
        else
            showToast(describeApiError(err), "warning");
        return false;
    }

    window.serverRound = {
        id: res.id,
        items: items,
        cardCount: items.filter((i) => i.kind === "card").length,
        itemCount: items.length,
        unlimited: res.unlimitedLives === true,
        acked: 0,
        mistakes: Promise.resolve(),
        results: {},
        activeAtStart: 0,
    };
    applyServerGame(res.game);
    return true;
}
window.startServerRound = startServerRound;

/**
 * The round item the writer is on: a card's index, or the phrase's after all the cards
 * @returns { number }
 */
function serverItemIndex()
{
    const round = window.serverRound;
    return window.bInPhrase ? round.cardCount + window.currentPhraseIndex : window.currentIndex;
}
window.serverItemIndex = serverItemIndex;

/**
 * Sends one mistake report. Numbered when it is sent, so a report the API refuses doesn't leave a
 * gap: errors that never got reported are charged by the finish instead
 * @param { Object } round
 * @param { number } item
 */
async function sendServerMistake(round, item)
{
    for (let attempt = 0; attempt < 4; attempt++)
    {
        const seq = round.acked + 1;
        try
        {
            const res = await apiFetch("POST", `/v1/rounds/${round.id}/mistakes`, { body: { seq: seq, item: item } });
            round.acked = seq;
            if (round !== window.serverRound)
                return;
            window.profileData.hearts = res.hearts;
            refreshStreakReadouts();
            if (res.outOfHearts && !round.unlimited)
                showOutOfHeartsModal();
            return;
        }
        catch (err)
        {
            if (err instanceof ApiError && err.code === "invalid_seq" && typeof err.data.expected === "number")
            {
                round.acked = err.data.expected - 1;
                continue;
            }
            if (err instanceof ApiError && err.code === "out_of_hearts")
            {
                if (round === window.serverRound)
                {
                    window.profileData.hearts = 0;
                    refreshStreakReadouts();
                    showOutOfHeartsModal();
                }
                return;
            }
            if (!isTransientApiError(err))
                return;
            await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
    }
}

/**
 * Reports a counted error of the item being written
 */
function reportServerMistake()
{
    const round = window.serverRound;
    if (round === null)
        return;
    const item = serverItemIndex();
    round.mistakes = round.mistakes.then(() => sendServerMistake(round, item));
}
window.reportServerMistake = reportServerMistake;

/**
 * Adds one finished character to its item's result: its strokes, its counted errors and the active
 * time it took. A phrase gathers all of its characters, and extensive mode's later passes add onto
 * the first: the API takes one result per item
 * @param { number } item - serverItemIndex() at the time the character was finished
 * @param { number } strokes
 * @param { number } errors
 */
function recordServerResult(item, strokes, errors)
{
    const round = window.serverRound;
    if (round === null || item < 0)
        return;

    flushSessionTime();
    const result = round.results[item] || (round.results[item] = { item: item, strokes: 0, errors: 0, duration_ms: 0 });
    result.strokes += strokes;
    result.errors += errors;
    result.duration_ms += Math.max(0, Math.round(window.roundActiveTime - round.activeAtStart));
    round.activeAtStart = window.roundActiveTime;
}
window.recordServerResult = recordServerResult;

/**
 * Marks the start of the next character's active time
 */
function markServerCharacterStart()
{
    if (window.serverRound !== null)
        window.serverRound.activeAtStart = window.roundActiveTime;
}
window.markServerCharacterStart = markServerCharacterStart;

function storePendingFinish(pending)
{
    try
    {
        window.localStorage.setItem(PENDING_ROUND_FINISH_KEY, JSON.stringify(pending));
    }
    catch (e) {}
}

function clearPendingFinish(id)
{
    try
    {
        const stored = JSON.parse(window.localStorage.getItem(PENDING_ROUND_FINISH_KEY));
        if (stored && stored.id === id)
            window.localStorage.removeItem(PENDING_ROUND_FINISH_KEY);
    }
    catch (e) {}
}

/**
 * Ends the round at the API and applies what it answers: the counters, the gems it paid and the
 * knowledge levels it set. completed is false for a round left early (End round, out of hearts, the
 * tab closing): what was played is still scored and paid, but it doesn't count towards the streak.
 * The finish is kept until delivered, so a lost connection only delays it
 * @param { boolean } completed
 * @param { { keepalive?: boolean } } [options] - keepalive for a page being closed
 * @returns { Promise<Object|null> } - The API's answer, { rejected: true } for a round it refused, or
 *          null when it couldn't be reached
 */
async function finishServerRound(completed, options = {})
{
    const round = window.serverRound;
    if (round === null)
        return null;
    window.serverRound = null;

    // The API accepts strokes in 1..=64 * keyChars per item (extensive mode can repeat a high-stroke
    // character up to 5 times, which could otherwise exceed 64 strokes and fail with invalid_results)
    const results = Object.values(round.results).sort((a, b) => a.item - b.item)
        .filter((r) => r.strokes > 0)
        .map((r) => {
            const item = round.items && round.items[r.item];
            const maxStrokes = item ? 64 * Math.max(1, toCharacters(item.key).length) : r.strokes;
            return Object.assign({}, r, {
                strokes: Math.min(r.strokes, maxStrokes),
                duration_ms: Math.min(r.duration_ms, 3600000),
            });
        });
    // Nothing was finished (e.g. left early or ran out of hearts on the first item): leave the
    // round to be abandoned instead of posting empty results, which would trip errors_below_reported
    // if any mistake was already reported on that unfinished item
    if (results.length === 0)
    {
        if (!options.keepalive)
        {
            await Promise.race([round.mistakes, new Promise((r) => setTimeout(r, MISTAKE_FLUSH_TIMEOUT_MS))]);
            refreshServerGame().catch(() => {});
        }
        return null;
    }

    // A completed round must have a result for every item, or the API takes it for a forged one
    const body = { completed: completed && results.length === round.itemCount, results: results };
    storePendingFinish({ id: round.id, body: body });

    if (!options.keepalive)
        await Promise.race([round.mistakes, new Promise((r) => setTimeout(r, MISTAKE_FLUSH_TIMEOUT_MS))]);

    try
    {
        const res = await apiFetch("POST", `/v1/rounds/${round.id}/finish`, { body: body, keepalive: options.keepalive === true });
        clearPendingFinish(round.id);
        applyServerGame(res.game);
        if (Array.isArray(res.items) && res.items.length > 0)
            await applyRoundKnowledge(res.items, res.version);
        return res;
    }
    catch (err)
    {
        if (err instanceof ApiError && err.code === "round_rejected")
        {
            clearPendingFinish(round.id);
            showToast(lc.round_rejected, "warning");
            refreshServerGame().catch(() => {});
            return { rejected: true };
        }
        if (isTransientApiError(err))
        {
            showToast(lc.round_finish_pending, "info");
            return null;
        }
        clearPendingFinish(round.id);
        showToast(describeApiError(err), "warning");
        refreshServerGame().catch(() => {});
        return null;
    }
}
window.finishServerRound = finishServerRound;

/**
 * Delivers a finish that couldn't be sent before (the tab closed, or the connection was lost)
 */
async function retryPendingRoundFinish()
{
    let pending = null;
    try
    {
        pending = JSON.parse(window.localStorage.getItem(PENDING_ROUND_FINISH_KEY));
    }
    catch (e) {}
    // A restricted account's finish would be refused (403) and then dropped as delivered: keep it
    // until the restriction ends
    if (!pending || !pending.id || accountReadOnly())
        return;

    try
    {
        const res = await apiFetch("POST", `/v1/rounds/${pending.id}/finish`, { body: pending.body });
        clearPendingFinish(pending.id);
        applyServerGame(res.game);
        if (Array.isArray(res.items) && res.items.length > 0)
            await applyRoundKnowledge(res.items, res.version);
    }
    catch (err)
    {
        // Already finished, or abandoned by the API: nothing left to deliver
        if (!isTransientApiError(err))
            clearPendingFinish(pending.id);
    }
}
window.retryPendingRoundFinish = retryPendingRoundFinish;
