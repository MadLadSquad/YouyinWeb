'use strict';
// hanzi-writer factory. Wraps the vendored HanziWriter with the site-wide defaults and reads stroke
// data from the local IndexedDB chunk cache (character-database.js). Loaded only on the pages that
// draw characters (index/deck/deck-edit-card). On index and deck-edit-card the shared hanzi-writer
// vendor bundle is loaded up front; on deck it is loaded lazily on first card hover via
// window.loadHanziWriter().

// ------------------- CONSTANT BLOCK EDIT IF RUNNING ON A CUSTOM SYSTEM ------------------
window.CARD_WRITER_SIZE = 100;
// Writer size for the per-character widgets on phrase cards. Sized so the rendered glyph matches a
// normal h1 full-width character (the glyph fills size minus WRITER_PADDING on each side)
window.PHRASE_CARD_WRITER_SIZE = 50;
window.CARD_WRITER_STROKE_ANIMATION_SPEED = 1.25;
window.CARD_WRITER_DELAY_BETWEEN_STROKES = 50;

window.WRITER_PADDING = 5;
// The hanzi-writer colours (WRITER_RADICAL_COLOUR, WRITER_STROKE_COLOUR, WRITER_OUTLINE_COLOUR)
// are owned by theme.js, which runs first (it's in <head>) and sets them from the active theme
// ---------------------------------- CONSTANT BLOCK END ----------------------------------

// Published URL of the shared hanzi-writer vendor script, injected by layouts/_partials/assets.html
const HANZI_WRITER_SRC = "{{ .hanziVendor }}";

/**
 * Lazily loads the shared hanzi-writer vendor bundle the first time it is needed (used by deck.js
 * on first card hover so browsing/searching a deck never downloads or parses hanzi-writer). Resolves
 * immediately when HanziWriter is already loaded and dedupes concurrent calls; clears the cached
 * promise on error so retries work if the network recovers.
 * @returns { Promise<void> }
 */
window.loadHanziWriter = function ()
{
    if (typeof window.HanziWriter !== "undefined")
        return Promise.resolve();
    if (window.__hanziWriterPromise)
        return window.__hanziWriterPromise;

    window.__hanziWriterPromise = new Promise(function (resolve, reject) {
        const script = document.createElement("script");
        script.src = HANZI_WRITER_SRC;
        script.onload = function () { resolve(); };
        script.onerror = function () {
            window.__hanziWriterPromise = null;
            script.remove();
            reject(new Error("Error: failed to load hanzi-writer"));
        };
        document.head.appendChild(script);
    });
    return window.__hanziWriterPromise;
};

/**
 * hanzi-writer's data loader. Reads synchronously from window.characterData when the character's
 * chunk is already cached in memory; otherwise loads just that character's chunk from IndexedDB
 * asynchronously via ensureCharactersLoaded() and hands the data to hanzi-writer's onLoad callback.
 * Missing characters are reported through onError so the writer never hangs.
 * @param { string } character - Character key (plus optional variant postfix)
 * @param { function(Object): void } [onLoad] - HanziWriter async load callback
 * @param { function(Error): void } [onError] - HanziWriter error callback
 * @returns { Object|undefined }
 */
function charDataLoader(character, onLoad, onError)
{
    const data = window.characterData[character];
    if (data !== undefined)
        return data;

    if (typeof onLoad === "function" && window.hasCharacterStrokeData && window.hasCharacterStrokeData(character))
    {
        window.ensureCharactersLoaded([character]).then(() => {
            const loaded = window.characterData[character];
            if (loaded !== undefined)
                onLoad(loaded);
            else if (typeof onError === "function")
                onError(new Error(`No stroke data for "${character}"`));
        }, (err) => {
            if (typeof onError === "function")
                onError(err);
        });
        return;
    }

    if (typeof onError === "function")
        onError(new Error(`No stroke data for "${character}"`));
    return undefined;
}

/**
 * Creates a hanzi-writer instance with the site-wide defaults (colours, padding, data loader)
 * @param { string } targetId - ID of the element that hosts the writer
 * @param { string } character - Character (plus optional variant postfix) to render
 * @param { Object } overrides - Per-call hanzi-writer options merged over the defaults
 * @returns { Object } - The writer instance
 */
function createWriter(targetId, character, overrides)
{
    return HanziWriter.create(targetId, character, Object.assign({
        padding: window.WRITER_PADDING,
        strokeColor: window.WRITER_STROKE_COLOUR,
        outlineColor: window.WRITER_OUTLINE_COLOUR,
        radicalColor: window.WRITER_RADICAL_COLOUR,
        charDataLoader: charDataLoader,
        // Without a handler hanzi-writer rethrows a failed load as an unhandled rejection. A missing
        // character simply renders nothing on a card or preview; the practice page passes its own
        // handler to skip the character instead
        onLoadCharDataError: () => {},
    }, overrides));
}

/**
 * Creates the small animated writer used on deck and preview cards
 * @param { string } targetId - ID of the element that hosts the writer
 * @param { string } character - Character (plus optional variant postfix) to render
 * @param { number } size - Width/height in pixels. Defaults to the standard card writer size
 * @returns { Object } - The writer instance
 */
function createCardWriter(targetId, character, size = window.CARD_WRITER_SIZE)
{
    return createWriter(targetId, character, {
        width: size,
        height: size,
        showOutline: true,
        strokeAnimationSpeed: window.CARD_WRITER_STROKE_ANIMATION_SPEED,
        delayBetweenStrokes: window.CARD_WRITER_DELAY_BETWEEN_STROKES,
    });
}
