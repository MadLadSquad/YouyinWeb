'use strict';
// ----------------------------- Character database storage layer -------------------------------
// The character stroke database (20,000+ characters, >50 MB) is downloaded once (all chunks),
// cached per-chunk in IndexedDB, and indexed by a lightweight CharChunkKeys table (~80 KB) mapping
// each character key to its chunk index.
//
// On every return visit, startup reads ONLY CharManifest + CharChunkKeys in a single IndexedDB
// transaction (~2-5 ms) to populate window.charChunkIndex. Individual chunks are loaded lazily on
// demand via ensureCharactersLoaded() in batched single-transaction reads and cached in
// window.characterData, avoiding >50 MB of eager IndexedDB deserialization on every page load.
// A low-priority background task diffs the upstream manifest against the stored one and updates
// only changed chunks.
//
// This file is loaded only on the pages that actually draw characters (index/deck/deck-edit-card —
// see pageNeedsCharacterData in index.js); the IndexedDB helpers (idbGet/idbPut/idbGetMany/
// idbPutMany/idbDelete/idbDeleteMany) and the loading UI live in index.js and char-loading-ui.js.

// ------------------- CONSTANT BLOCK EDIT IF RUNNING ON A CUSTOM SYSTEM ------------------
window.CHARACTER_MANIFEST_URL = "{{ site.Params.char_data_url }}/character-map-chunks.json";
window.CHARACTER_CHUNK_URL_BASE = "{{ site.Params.char_data_url }}/character-map-chunks/character-map-full-";
// Chunks are fetched in batches so only a handful of requests are in flight at once
window.CHARACTER_CHUNK_BATCH_SIZE = 5;
// Each manifest/chunk fetch is retried a few times to ride out transient failures
window.CHARACTER_FETCH_RETRIES = 4;
window.CHARACTER_FETCH_RETRY_DELAY_MS = 600;
// ---------------------------------- CONSTANT BLOCK END ----------------------------------

// In-memory cache of loaded character stroke objects, keyed by character (including regional
// variant postfix, e.g. "漢-jp"). Populated on demand per chunk via ensureCharactersLoaded().
window.characterData = Object.create(null);

// Full character -> chunk index map built at startup from CharChunkKeys (~80 KB in IndexedDB).
// Lets validation (deck-new.js) and variant checks answer O(1) synchronously without loading any
// stroke polygons into RAM.
window.charChunkIndex = new Map();

// IndexedDB keys inside the shared profile store
window.CHAR_MANIFEST_KEY = "CharManifest";
window.CHAR_CHUNK_PREFIX = "CharChunk:";
window.CHAR_CHUNK_KEYS_KEY = "CharChunkKeys";
window.CHAR_DOWNLOAD_PROGRESS_KEY = "CharDownloadProgress";

// Chunk indices currently loaded into window.characterData, plus deduped in-flight IDB reads
const loadedCharChunks = new Set();
const pendingChunkLoads = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Yields control back to the browser between slices of long synchronous work (such as the one-time
 * migration of an existing user's chunks into CharChunkKeys), keeping INP responsive. Uses
 * scheduler.yield() where available with a setTimeout fallback for Safari.
 * @returns { Promise<void> }
 */
function yieldToMain()
{
    if ("scheduler" in window && "yield" in window.scheduler)
        return window.scheduler.yield();
    return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Converts a downloaded chunk array into a { charKey: content } map for cheap merging
 * @param { Array<{ char: string, content: Object }> } arr - The chunk exactly as downloaded
 * @returns { Object<string, Object> } - Map from character key to its hanzi-writer content
 */
function chunkArrayToMap(arr)
{
    const map = Object.create(null);
    for (let i = 0; i < arr.length; i++)
        map[arr[i].char] = arr[i].content;
    return map;
}

/**
 * Whether a manifest has the shape the download logic indexes into: a chunk count and one content
 * hash per chunk.
 * @param { * } manifest - The parsed manifest
 * @returns { boolean }
 */
function isValidCharManifest(manifest)
{
    return manifest !== null && typeof manifest === "object" &&
        Number.isInteger(manifest.num) && manifest.num >= 0 &&
        Array.isArray(manifest.version) && manifest.version.length >= manifest.num;
}

/**
 * Populates window.charChunkIndex from an array of per-chunk key lists
 * @param { Array<string[]|null> } chunkKeys - chunkKeys[chunkIndex] = array of character keys
 */
function indexChunkKeys(chunkKeys)
{
    window.charChunkIndex.clear();
    for (let i = 0; i < chunkKeys.length; i++)
    {
        const keys = chunkKeys[i];
        if (!Array.isArray(keys))
            continue;
        for (let j = 0; j < keys.length; j++)
            window.charChunkIndex.set(keys[j], i);
    }
}

/**
 * Whether the character stroke database has been indexed/loaded. O(1) synchronous check.
 * @returns { boolean }
 */
function characterDatabaseLoaded()
{
    return window.charChunkIndex.size > 0;
}
window.characterDatabaseLoaded = characterDatabaseLoaded;

/**
 * Whether stroke data exists in the database for a given character key (including variant postfix).
 * O(1) synchronous check against the lightweight index — loads no stroke polygons into memory.
 * @param { string } character - Character key (e.g. "好" or "骨-jp")
 * @returns { boolean }
 */
function hasCharacterStrokeData(character)
{
    return window.characterData[character] !== undefined || window.charChunkIndex.has(character);
}
window.hasCharacterStrokeData = hasCharacterStrokeData;

/**
 * Ensures the chunks containing the requested character keys are loaded from IndexedDB into
 * window.characterData. Deduplicates concurrent calls and reads all needed chunks in a single
 * IndexedDB transaction.
 * @param { Iterable<string> } characters - Character keys (with optional variant postfix) to load
 * @returns { Promise<void> }
 */
async function ensureCharactersLoaded(characters)
{
    if (!characters)
        return;

    const toFetch = [];
    const toFetchSet = new Set();
    const waitPromises = [];
    const seenPending = new Set();

    for (const ch of characters)
    {
        if (!ch || window.characterData[ch] !== undefined)
            continue;
        const idx = window.charChunkIndex.get(ch);
        if (idx === undefined || loadedCharChunks.has(idx))
            continue;
        const pending = pendingChunkLoads.get(idx);
        if (pending !== undefined)
        {
            if (!seenPending.has(pending))
            {
                seenPending.add(pending);
                waitPromises.push(pending);
            }
            continue;
        }
        if (!toFetchSet.has(idx))
        {
            toFetchSet.add(idx);
            toFetch.push(idx);
        }
    }

    if (toFetch.length > 0)
    {
        const batchPromise = (async () => {
            try
            {
                const keys = toFetch.map((i) => window.CHAR_CHUNK_PREFIX + i);
                const chunks = await idbGetMany(keys);
                let deadline = performance.now() + 50;
                for (let n = 0; n < toFetch.length; n++)
                {
                    const chunk = chunks[n];
                    if (chunk !== null)
                        Object.assign(window.characterData, chunk);
                    loadedCharChunks.add(toFetch[n]);
                    if (n + 1 < toFetch.length && performance.now() >= deadline)
                    {
                        await yieldToMain();
                        deadline = performance.now() + 50;
                    }
                }
            }
            finally
            {
                for (let n = 0; n < toFetch.length; n++)
                    pendingChunkLoads.delete(toFetch[n]);
            }
        })();

        for (let n = 0; n < toFetch.length; n++)
            pendingChunkLoads.set(toFetch[n], batchPromise);
        waitPromises.push(batchPromise);
    }

    if (waitPromises.length > 0)
        await Promise.all(waitPromises);
}
window.ensureCharactersLoaded = ensureCharactersLoaded;

/**
 * Loads the stored character database index from IndexedDB into window.charChunkIndex.
 * Normal return visits read ONLY CharManifest + CharChunkKeys in a single IndexedDB transaction
 * (~2-5 ms, ~80 KB) and defer reading stroke polygons until characters are actually needed.
 * Existing users whose IndexedDB predates CharChunkKeys transparently run a one-time migration
 * that builds and persists the index while yielding to the main thread every 50 ms.
 * @returns { Promise<Object|null> } - The stored manifest, or null when nothing has been downloaded
 */
async function loadCharacterDataFromIDB()
{
    const [manifest, storedKeys] = await idbGetMany([window.CHAR_MANIFEST_KEY, window.CHAR_CHUNK_KEYS_KEY]);
    if (!isValidCharManifest(manifest))
        return null;

    // Fast path: index already stored. No stroke chunks are deserialized at startup.
    // An index with a hole in it is rebuilt below instead: trusting it would hide that chunk for good.
    // (Array.from, because every() skips the holes of a sparse array)
    if (Array.isArray(storedKeys) && storedKeys.length === manifest.num &&
        Array.from(storedKeys).every((keys) => Array.isArray(keys)))
    {
        indexChunkKeys(storedKeys);
        loadedCharChunks.clear();
        window.characterData = Object.create(null);
        return manifest;
    }

    // One-time migration for existing users who cached chunks before CharChunkKeys existed:
    // read all chunks in a single transaction, extract their key lists (yielding every 50 ms so
    // the UI stays responsive), and persist CharChunkKeys for instant startup on every future visit.
    const chunkKeyNames = Array.from({ length: manifest.num }, (_, i) => window.CHAR_CHUNK_PREFIX + i);
    const chunks = await idbGetMany(chunkKeyNames);

    const chunkKeys = new Array(manifest.num);
    window.charChunkIndex.clear();
    loadedCharChunks.clear();
    window.characterData = Object.create(null);

    let deadline = performance.now() + 50;
    for (let i = 0; i < manifest.num; i++)
    {
        const chunk = chunks[i];
        const keys = chunk !== null ? Object.keys(chunk) : [];
        chunkKeys[i] = keys;
        for (let j = 0; j < keys.length; j++)
            window.charChunkIndex.set(keys[j], i);

        // Release the chunk reference as soon as its keys are indexed so GC can reclaim the polygons
        chunks[i] = null;

        if (i + 1 < manifest.num && performance.now() >= deadline)
        {
            await yieldToMain();
            deadline = performance.now() + 50;
        }
    }

    // Best-effort persist of the index so subsequent loads hit the fast path
    idbPut(window.CHAR_CHUNK_KEYS_KEY, chunkKeys).catch(() => {});
    return manifest;
}

/**
 * Fetches a URL, retrying a few times with a delay between attempts to ride out transient failures
 * @param { string } url - The URL to fetch
 * @param { Object } [options] - fetch() options
 * @returns { Promise<Response> } - The successful (ok) response
 */
async function fetchWithRetry(url, options)
{
    const attempts = navigator.onLine === false ? 1 : window.CHARACTER_FETCH_RETRIES;
    let lastErr = null;
    for (let attempt = 0; attempt < attempts; attempt++)
    {
        try
        {
            const response = await fetch(url, options);
            if (!response.ok)
                throw new Error(`HTTP ${response.status}`);
            return response;
        }
        catch (err)
        {
            lastErr = err;
            if (attempt < attempts - 1)
                await sleep(window.CHARACTER_FETCH_RETRY_DELAY_MS);
        }
    }
    throw lastErr;
}

/**
 * Fetches the upstream chunk manifest { num, version: [...] }
 * @param { Object } [fetchOptions] - Extra fetch() options (e.g. { priority: "low" } in background)
 * @returns { Promise<Object|null> }
 */
async function fetchUpstreamManifest(fetchOptions)
{
    try
    {
        const opts = Object.assign({ cache: "no-store" }, fetchOptions);
        const response = await fetchWithRetry(window.CHARACTER_MANIFEST_URL, opts);
        const manifest = await response.json();
        if (!isValidCharManifest(manifest))
        {
            console.warn("Error: the character manifest is malformed", manifest);
            return null;
        }
        return manifest;
    }
    catch (err)
    {
        console.warn("Error: could not fetch character manifest", err);
        return null;
    }
}

/**
 * Downloads the given chunk indices in batches, persisting each whole batch (plus optional extra
 * entries such as download progress) in a single IndexedDB transaction, and recording each chunk's
 * character key list into chunkKeysOut.
 * @param { number[] } indices - Chunk indices to download
 * @param { function(number, number): void } onProgress - Called with (completed, total)
 * @param { function(number[]): Array<[string, *]>|null } [buildExtraWrites] - Optional extra IDB
 *        entries to commit atomically in the same batch transaction
 * @param { Object } [fetchOptions] - Optional fetch() options (e.g. { priority: "low" })
 * @param { Array<string[]> } [chunkKeysOut] - Receives Object.keys(map) at chunkKeysOut[index]
 * @returns { Promise<void> }
 */
async function downloadChunks(indices, onProgress, buildExtraWrites, fetchOptions, chunkKeysOut)
{
    const total = indices.length;
    let done = 0;
    for (let i = 0; i < indices.length; i += window.CHARACTER_CHUNK_BATCH_SIZE)
    {
        const batch = indices.slice(i, i + window.CHARACTER_CHUNK_BATCH_SIZE);
        const downloaded = await Promise.all(batch.map(async (index) => {
            const response = await fetchWithRetry(`${window.CHARACTER_CHUNK_URL_BASE}${index}.json`, fetchOptions);
            const map = chunkArrayToMap(await response.json());
            done++;
            if (onProgress)
                onProgress(done, total);
            return { index, map };
        }));

        const entries = downloaded.map(({ index, map }) => [window.CHAR_CHUNK_PREFIX + index, map]);
        if (buildExtraWrites)
        {
            const extra = buildExtraWrites(batch);
            if (extra && extra.length > 0)
                entries.push(...extra);
        }

        // Persist the whole batch (plus progress state) in a single IndexedDB transaction
        await idbPutMany(entries);

        for (const { index, map } of downloaded)
        {
            const keys = Object.keys(map);
            if (chunkKeysOut)
                chunkKeysOut[index] = keys;
            for (let j = 0; j < keys.length; j++)
                window.charChunkIndex.set(keys[j], index);
            // Keep already-loaded chunks in sync in memory; do not retain all 50+ MB of unloaded
            // chunks in RAM when they aren't needed yet
            if (loadedCharChunks.has(index))
                Object.assign(window.characterData, map);
        }
    }
}

/**
 * First-visit path: downloads the entire character database behind a blocking progress modal and
 * stores it (chunks + CharChunkKeys index + manifest) in IndexedDB. Resumes interrupted downloads.
 * @returns { Promise<void> }
 */
async function firstTimeDownload()
{
    const manifest = await fetchUpstreamManifest();
    if (manifest === null)
    {
        console.error("Error: character database unavailable on first load");
        showCharLoadError();
        return;
    }

    const overlay = showCharLoadOverlay();
    try
    {
        const chunkKeys = new Array(manifest.num);
        const progress = await idbGet(window.CHAR_DOWNLOAD_PROGRESS_KEY);
        const stored = new Set();
        if (progress !== null && Array.isArray(progress.done) && Array.isArray(progress.version))
        {
            const candidates = progress.done.filter((i) =>
                Number.isInteger(i) && i < manifest.num && progress.version[i] === manifest.version[i]);
            const chunks = await idbGetMany(candidates.map((i) => window.CHAR_CHUNK_PREFIX + i));
            candidates.forEach((i, n) => {
                const chunk = chunks[n];
                if (chunk === null)
                    return;
                const keys = Object.keys(chunk);
                chunkKeys[i] = keys;
                for (let j = 0; j < keys.length; j++)
                    window.charChunkIndex.set(keys[j], i);
                stored.add(i);
            });
        }

        const indices = [];
        for (let i = 0; i < manifest.num; i++)
            if (!stored.has(i))
                indices.push(i);

        const state = { version: manifest.version, done: Array.from(stored) };
        updateCharLoadOverlay(overlay, stored.size, manifest.num);
        await downloadChunks(
            indices,
            (done) => updateCharLoadOverlay(overlay, stored.size + done, manifest.num),
            (batch) => {
                state.done.push(...batch);
                return [[window.CHAR_DOWNLOAD_PROGRESS_KEY, state]];
            },
            undefined,
            chunkKeys);

        // Commit manifest and chunk-key index atomically once every chunk is stored
        await idbPutMany([
            [window.CHAR_MANIFEST_KEY, manifest],
            [window.CHAR_CHUNK_KEYS_KEY, chunkKeys],
        ]);
        await idbDelete(window.CHAR_DOWNLOAD_PROGRESS_KEY);
    }
    catch (err)
    {
        console.error("Error: character database download failed", err);
        showCharLoadError();
    }
    finally
    {
        hideCharLoadOverlay(overlay);
    }
}

/**
 * Return-visit path: diffs the upstream manifest against the stored one at low network priority
 * and re-downloads only the chunks whose content hash changed. Updates CharChunkKeys and refreshes
 * only the chunks currently loaded in memory.
 * @param { Object } localManifest - The manifest currently stored in IndexedDB
 * @returns { Promise<void> }
 */
async function backgroundUpdate(localManifest)
{
    // Deprioritize background update fetches so they never contend with critical page assets or
    // user-initiated requests (Fetch Priority API)
    const lowPriority = { priority: "low" };
    const upstream = await fetchUpstreamManifest(lowPriority);
    if (upstream === null)
        return;

    const changed = [];
    for (let i = 0; i < upstream.num; i++)
        if (i >= localManifest.num || upstream.version[i] !== localManifest.version[i])
            changed.push(i);

    const removed = [];
    for (let i = upstream.num; i < localManifest.num; i++)
        removed.push(i);

    if (changed.length === 0 && removed.length === 0)
        return;

    const pill = showCharUpdatePill();
    try
    {
        let chunkKeys = await idbGet(window.CHAR_CHUNK_KEYS_KEY);
        if (!Array.isArray(chunkKeys) || chunkKeys.length !== localManifest.num)
        {
            // The stored index is missing (writing it is best-effort in loadCharacterDataFromIDB).
            // Rebuild it from the one in memory: starting empty would store an index that only knows the
            // chunks downloaded below, and every other character would stay missing from then on
            chunkKeys = Array.from({ length: localManifest.num }, () => []);
            for (const [key, index] of window.charChunkIndex)
                chunkKeys[index].push(key);
        }
        chunkKeys.length = upstream.num;

        if (changed.length > 0)
            await downloadChunks(
                changed,
                (done, total) => updateCharUpdatePill(pill, done, total),
                null,
                lowPriority,
                chunkKeys);

        if (removed.length > 0)
            await idbDeleteMany(removed.map((i) => window.CHAR_CHUNK_PREFIX + i));

        await idbPutMany([
            [window.CHAR_MANIFEST_KEY, upstream],
            [window.CHAR_CHUNK_KEYS_KEY, chunkKeys],
        ]);

        // Refresh the chunks cached in memory into a fresh map, so removed and moved characters are
        // cleaned up without loading the entire 50+ MB database. The live map is only swapped once the
        // new one is complete: a round scores each character from it synchronously, so it must never be
        // seen empty. The loop picks up chunks that a concurrent ensureCharactersLoaded() adds meanwhile
        const data = Object.create(null);
        const refreshed = new Set();
        for (;;)
        {
            const pending = Array.from(loadedCharChunks).filter((i) => i < upstream.num && !refreshed.has(i));
            if (pending.length === 0)
                break;
            const chunks = await idbGetMany(pending.map((i) => window.CHAR_CHUNK_PREFIX + i));
            for (let n = 0; n < pending.length; n++)
            {
                if (chunks[n] !== null)
                    Object.assign(data, chunks[n]);
                refreshed.add(pending[n]);
            }
        }

        indexChunkKeys(chunkKeys);
        window.characterData = data;
        loadedCharChunks.clear();
        for (const index of refreshed)
            loadedCharChunks.add(index);
    }
    catch (err)
    {
        console.error("Error: background character update failed", err);
    }
    finally
    {
        hideCharUpdatePill(pill);
    }
}
