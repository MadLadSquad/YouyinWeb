'use strict';

/**
 * The export button callback. Stringifies the current data and exports it.
 */
function updateExportButton()
{
    downloadJSON("deck.yydeck.json", {
        cards: window.profileData.cards,
        phrases: window.profileData.phrases
    });
}

/**
 * The import deck button callback, wired to the file input's "change" event.
 * @param { Event } f - The change event from the #fileupload input
 */
function importDeck(f) {
    const input = f.target;
    const file = input.files[0];

    // Clear the input's selection right away. A file input fires "change" only when the chosen value
    // differs from the current one, so leaving the previous file selected means re-picking that same
    // file (e.g. after declining the confirm below) emits no event and the import silently no-ops.
    // `file` already holds the selected File, so clearing the input doesn't affect the read below.
    input.value = "";

    if (!file)
        return;

    let bExecuted = confirm(lc.import_deck_confirm_text);
    if (bExecuted)
    {
        const reader = new FileReader();
        reader.addEventListener("load", (e) => {
            // mergeDeckIntoProfile validates the whole file before touching the profile, so a file that
            // isn't JSON or isn't a deck leaves the deck exactly as it was
            try
            {
                mergeDeckIntoProfile(JSON.parse(e.target.result.toString()));
            }
            catch (err)
            {
                console.error("Error: could not import the deck file", err);
                alert(lc.import_deck_invalid);
                return;
            }

            // Wait for the IndexedDB write to commit before reloading, otherwise the reload can
            // tear the page down before the transaction flushes
            saveProfileData(window.profileData).then(() => document.location.reload()).catch(reportSaveFailure);
        });
        reader.addEventListener("error", () => alert(lc.import_deck_invalid));
        reader.readAsText(file);
    }
}

function clearDeck() {
    let bExecuted = confirm(lc.clear_deck_confirm_text);
    if (bExecuted)
    {
        let dt = window.profileData;
        dt.cards = [];
        dt.phrases = [];

        saveProfileData(dt).then(() => document.location.reload()).catch(reportSaveFailure);
    }
}

// A deck can hold a couple thousand cards, so the lists are virtualized: items are partitioned into
// blocks and only blocks near the viewport keep their card shells in the DOM, the rest collapse to a
// spacer of the block's last-measured height (see blockObserver / buildBlocks). This keeps the live
// DOM proportional to the viewport rather than to the deck. On top of that, each card's writer — the
// expensive part, an animated SVG — is only instantiated once the card scrolls near the viewport
// (cardWriterObserver). The two lookup maps below are prebuilt once so per-card construction stays
// O(1) instead of scanning the whole deck for every card.
//
// Each block lays out its own grid, so a block whose card count isn't a whole number of rows would
// leave a ragged partial row at the boundary with the next block. To avoid that, a block holds an
// exact multiple of the current column count (DECK_ROWS_PER_BLOCK rows). The column count is read
// from the realized grid and the blocks are rebuilt whenever it changes (see renderDeckLists).

// How many grid rows make up one virtualization block. Block size is this times the live column
// count, so a wide screen (more columns) gets proportionally larger blocks. More rows per block means
// a wider DOM window but fewer block boundaries
window.DECK_ROWS_PER_BLOCK = 12;
// How far beyond the viewport a block is kept live, so fast scrolling doesn't reveal un-rendered gaps
window.DECK_BLOCK_HYDRATE_MARGIN = "800px";
// Rough rendered height (px) of one card row, used to estimate a not-yet-rendered block's spacer
// height before it has ever been measured. Tracks the card's contain-intrinsic-size plus the row gap
// (measured after the tile redesign: a character-card row is ~347px, plus the 14px grid gap)
window.DECK_ROW_HEIGHT_ESTIMATE = 360;
// How far ahead of the viewport a card's writer is hydrated, so it's ready by the time it's visible.
// Kept smaller than the block margin so a card's block always exists before its writer is wanted
window.DECK_WRITER_HYDRATE_MARGIN = "400px";
// Debounce window (ms) for reacting to viewport resizes (orientation changes, window drags)
window.DECK_RESIZE_DEBOUNCE_MS = 200;

// Map: character -> array of phrase names that contain it. Prebuilt from the deck's phrases so the
// "part of" list on each character card is a single lookup rather than a scan over every phrase
let deckPhraseMembership = null;
// Map: character -> variant postfix, taken from the matching character card (first one wins)
let deckCharacterVariants = null;
// Shared IntersectionObserver that hydrates each card's writer when it nears the viewport
let cardWriterObserver = null;
// Shared IntersectionObserver that renders/collapses whole blocks as they enter/leave the viewport
let blockObserver = null;
// The non-empty lists to virtualize: [{ items, indices, container, domOffset }]. Kept so a resize that
// changes the column count can rebuild every block at the new row-aligned size. `indices` maps each
// (possibly filtered) item back to its original position in profileData (see buildBlocks)
let deckLists = [];
// Column count the blocks were last built for, so a resize only rebuilds when it actually changes
let deckColumnCount = 0;
// The originally-non-empty lists the search filters over: [{ items, container, header, domOffset }].
// Distinct from deckLists, which holds only the currently-matching subset to render
let deckSearchSources = [];

/**
 * Builds the character -> [phrase names] membership map from the deck's phrases
 * @param { Array } phrases - The deck's phrase objects
 * @returns { Map<string, string[]> } - Each character mapped to the phrases that contain it
 */
function buildPhraseMembership(phrases)
{
    const map = new Map();
    for (const p of phrases)
    {
        // A character that appears twice in a phrase should still list that phrase only once
        const seen = new Set();
        for (const ch of toCharacters(p.phrase))
        {
            if (seen.has(ch))
                continue;
            seen.add(ch);
            if (!map.has(ch))
                map.set(ch, []);
            map.get(ch).push(p.name || "");
        }
    }
    return map;
}

/**
 * Builds the character -> variant postfix map from the deck's character cards
 * @param { Array } cards - The deck's character card objects
 * @returns { Map<string, string> } - Each character mapped to its variant postfix
 */
function buildCharacterVariants(cards)
{
    const map = new Map();
    for (const c of cards)
        if (!map.has(c.character))
            map.set(c.character, c.variant || "");
    return map;
}

/**
 * Resolves the variant postfix for a phrase character by looking it up in the prebuilt map.
 * Phrases don't store per-character variants, so we borrow it from the character card if one exists.
 * @param { string } character - The single character to resolve
 * @returns { string } - The variant postfix (e.g. "-jp"), or "" if no matching card exists
 */
function findCharacterVariant(character)
{
    return (deckCharacterVariants && deckCharacterVariants.get(character)) || "";
}

/**
 * Creates the IntersectionObserver that lazily hydrates card writers. Each observed card stores a
 * hydrateWriter() closure; the first time the card crosses into the pre-load margin we run it once
 * (drawing the resting outline) and stop observing. This caps the initial render at roughly a
 * screenful of cards instead of drawing one per card in the whole deck
 * @returns { IntersectionObserver } - The configured observer
 */
function createCardWriterObserver()
{
    return new IntersectionObserver((entries, observer) => {
        const ready = [];
        const chars = [];
        for (const entry of entries)
        {
            if (!entry.isIntersecting)
                continue;
            observer.unobserve(entry.target);

            const card = entry.target;
            const hydrate = card.hydrateWriter;
            card.hydrateWriter = null;
            if (!hydrate)
                continue;

            ready.push({ card, hydrate });
            if (card.hydrateChars)
            {
                for (let i = 0; i < card.hydrateChars.length; i++)
                    chars.push(card.hydrateChars[i]);
                card.hydrateChars = null;
            }
        }
        if (ready.length === 0)
            return;

        // Card shells render on profileReady before the character index is ready; wait for the
        // index, then batch-load ONLY the needed chunk(s) for this viewport batch in a single IDB
        // transaction before drawing static outlines.
        window.charDataReady
            .then(() => window.ensureCharactersLoaded ? window.ensureCharactersLoaded(chars) : undefined)
            // A failed read must not leave the batch unhydrated: these cards are no longer observed, so
            // nothing would retry them. Whatever is in memory is drawn, and hovering loads the rest
            .catch((err) => console.error("Error: failed to load stroke data for the deck", err))
            .then(() => {
                for (let i = 0; i < ready.length; i++)
                    if (ready[i].card.isConnected)
                        ready[i].hydrate();
            });
    }, { rootMargin: window.DECK_WRITER_HYDRATE_MARGIN });
}

// SVG namespace for the hand-built static outlines (createElement won't do for SVG elements)
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Draws a cheap, static outline of a character into a target element from the stroke data already in
 * memory: a single filled <path> (all strokes merged), with none of hanzi-writer's animation
 * controller, clip paths or per-stroke machinery — a fraction of the cost of a writer instance. This
 * is what a resting card shows; the full writer is only built when the card is hovered (see below).
 *
 * The transform replicates hanzi-writer's Positioner exactly so the static glyph lines up with the
 * animated one: the stroke data lives in a 1024-wide box whose y runs from -124 to 900 with the
 * y-axis pointing up, hence the vertical flip and the -124*scale vertical offset
 * @param { HTMLElement } targetEl - The element to draw the outline into
 * @param { string } character - Character (plus optional variant postfix) to draw
 * @param { number } size - Width/height in pixels, matching the writer that replaces it on hover
 * @returns { boolean } - True if an outline was drawn, false when no stroke data exists for the char
 */
function createStaticOutline(targetEl, character, size)
{
    const data = window.characterData[character];
    if (!data || !data.strokes)
        return false;

    const GLYPH_SIZE = 1024;        // hanzi-writer glyph box width/height
    const GLYPH_Y_MIN = -124;       // the glyph box's lowest y (data y-axis points up)
    const p = window.WRITER_PADDING;
    const scale = (size - 2 * p) / GLYPH_SIZE;
    const tx = p;
    const ty = size - p - (-GLYPH_Y_MIN) * scale;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);

    // Merge every stroke into one filled <path>. Each stroke's "d" is its own subpath (it starts with
    // a moveto), so joining them is valid path data, and the default nonzero fill renders their union
    // solid — visually identical to one filled path per stroke, but a single SVG node per card
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", data.strokes.join(" "));
    // Filled from the theme's CSS variable (set by theme.js), so a theme change recolours it live
    path.style.setProperty("fill", "var(--writer-stroke-colour)");
    path.setAttribute("transform", `translate(${tx}, ${ty}) scale(${scale}, ${-scale})`);
    svg.appendChild(path);
    targetEl.appendChild(svg);
    return true;
}

/**
 * Constructs a card HTML element
 * @param { Object } it - Struct for the card data
 * @param { number } index - Used to create UUIDs. For normal cards, it's offset by the number of phrases
 * @param { HTMLElement } container - HTML element to attach to
 * @param { number } localIndex - non-unique index
 */
function constructCard(it, index, container, localIndex)
{
    // Add parent div
    let div = addElement("div", "", `card-container-${index}`, "card deck-card", "", container)

    // The character render div reserves space via CSS (card-writer-target / phrase-card-writers) so
    // hydrating its writer later doesn't shift layout
    const target = it["character"]
                                    ? addElement("div", "", `card-character-target-div-${index}`, "card-writer-target", "", div)
                                    : addElement("div", "", `card-character-target-div-${index}`, "phrase-card-writers", "", div);

    // Name and knowledge used to share one <h3> ("好 2.4/4"). They are separated so the level can be
    // a labelled bar — a reading and a progress figure are not the same kind of information
    addElement("h3", it.name || "", "", "deck-card-name", "", div);

    const knowledge = it.knowledge || 0;
    const level = addElement("div", "", "", "deck-card-level", "", div);
    const levelHead = addElement("div", "", "", "deck-card-level-head", "", level);
    addElement("span", lc.deck_knowledge_label, "", "stat-label", "", levelHead);
    addElement("span", `${formatDecimal(knowledge)}/${window.MAX_KNOWLEDGE_LEVEL}`, "", "deck-card-level-value", "", levelHead);
    const bar = addElement("div", "", "", "bar deck-card-bar", "", level);
    const fill = addElement("i", "", "", "", "", bar);
    fill.style.setProperty("width", (knowledge / window.MAX_KNOWLEDGE_LEVEL) * 100 + "%");

    addElement("p", `${lc.deck_definitions}`, "", "stat-label deck-card-definitions-label", "", div);

    // Add the list to the card and fill it with elements
    let list = addElement("ol", "", "", "deck-card-definitions", "", div);
    for (const f of (it.definitions || []))
        addElement("li", `${f}`, "", "", "", list);

    // If it's a character, list the phrases that contain it. Looked up from the prebuilt membership
    // map, so this is a single lookup instead of a scan over every phrase for every card.
    // The <p> and its lc.part_of prefix are load-bearing: scripts/components/tutorial/deck.js finds
    // the "part of a phrase" card by scanning each card's <p> children for that exact prefix
    if (it["character"])
    {
        const phraseNames = deckPhraseMembership.get(it.character);
        if (phraseNames && phraseNames.length > 0)
        {
            const partOf = addElement("div", "", "", "deck-card-partof", "", div);
            addElement("p", `${lc.part_of}:`, "", "stat-label", "", partOf);
            let ol = addElement("ol", "", "", "deck-card-partof-list", "", partOf);
            for (const name of phraseNames)
                addElement("li", `${name}`, "", "chip", "", ol);
        }
    }

    // Create the "Edit" button and add an onclick event that redirects to the new card page. It stays
    // a descendant of #card-container-<index> — the tutorial resolves the card from the button with
    // closest('[id^="card-container-"]') — and keeps card-button-edit so its ripple still fires the
    // handler that runEventAfterAnimation installs
    const footer = addElement("div", "", "", "deck-card-footer", "", div);
    // Bordered (secondary), not ghost: on a card the button sits against the card surface with no
    // adjacent control to contrast with, and a borderless one read as a line of body text rather
    // than something to click
    let editButton = addElement("button", lc.deck_card_edit, `card-edit-button-${index}`, "card-button-edit card-button-secondary deck-card-edit", `${localIndex}`, footer)
    // The original index in profileData (localIndex) is what the editor looks the entry up by. It is
    // also stamped on the button as data-value, which scripts/components/tutorial/deck.js reads
    const editQuery = `?${it["phrase"] ? "phrase-" : ""}edit=${localIndex}`;
    runEventAfterAnimation(editButton, "click", () =>
    {
        location.href = window.pageUrl("deck-edit-card", editQuery);
    });

    // Defer the writer — the expensive, SVG-heavy part of a card — until it nears the viewport. The
    // observer batches chunk loading across all intersecting cards and runs this closure once.
    if (it["character"])
    {
        const fullCharacter = it.character + (it.variant || "");
        div.hydrateChars = [fullCharacter];
        div.hydrateWriter = () =>
        {
            // Draw the cheap static outline at rest; hanzi-writer itself is lazy-loaded and the
            // animated writer is built only on first hover.
            createStaticOutline(target, fullCharacter, window.CARD_WRITER_SIZE);

            let writer = null;
            let bLoadingWriter = false;
            target.addEventListener('mouseenter', async function()
            {
                if (writer === null)
                {
                    if (bLoadingWriter)
                        return;
                    bLoadingWriter = true;
                    try
                    {
                        await window.loadHanziWriter();
                    }
                    catch (err)
                    {
                        bLoadingWriter = false;
                        return;
                    }
                    if (!div.isConnected)
                        return;
                    // Swap the static outline for a real hanzi-writer on first hover
                    target.replaceChildren();
                    writer = createCardWriter(`card-character-target-div-${index}`, fullCharacter);
                    div.writers = [writer];
                    bLoadingWriter = false;
                }
                writer.animateCharacter();
            });
        };
    }
    else
    {
        const phraseChars = toCharacters(it.phrase);
        const fullChars = phraseChars.map((ch) => ch + findCharacterVariant(ch));
        div.hydrateChars = fullChars;
        div.hydrateWriter = () =>
        {
            // Draw each phrase character as a cheap static outline at rest. hanzi-writer is
            // lazy-loaded on first hover and animations are chained sequentially.
            const charTargets = [];
            for (let c = 0; c < phraseChars.length; c++)
            {
                const charTargetId = `card-phrase-character-target-div-${index}-${c}`;
                const charEl = addElement("div", "", charTargetId, "phrase-card-character", "", target);
                createStaticOutline(charEl, fullChars[c], window.PHRASE_CARD_WRITER_SIZE);
                charTargets.push({ id: charTargetId, character: fullChars[c], el: charEl });
            }

            let writers = null;
            let bLoadingWriters = false;
            let bAnimating = false;
            target.addEventListener('mouseenter', async function()
            {
                if (writers === null)
                {
                    if (bLoadingWriters)
                        return;
                    bLoadingWriters = true;
                    try
                    {
                        await window.loadHanziWriter();
                    }
                    catch (err)
                    {
                        bLoadingWriters = false;
                        return;
                    }
                    if (!div.isConnected)
                        return;
                    // Swap each static outline for a real writer on first hover, and stash them on the
                    // card so the block teardown can stop them
                    writers = [];
                    for (const ct of charTargets)
                    {
                        ct.el.replaceChildren();
                        writers.push(createCardWriter(ct.id, ct.character, window.PHRASE_CARD_WRITER_SIZE));
                    }
                    div.writers = writers;
                    bLoadingWriters = false;
                }

                // Guard against a fresh hover restarting the sequence while it's still running
                if (bAnimating)
                    return;
                bAnimating = true;
                for (const writer of writers)
                    await writer.animateCharacter();
                bAnimating = false;
            });
        };
    }

    cardWriterObserver.observe(div);
}

/**
 * Reads the realized number of grid columns by dropping a throwaway .deck-block into the container and
 * asking the browser how many tracks auto-fill resolved to. Reading the computed grid rather than
 * recomputing it from width + gap keeps us correct regardless of rem-based gaps or sub-pixel rounding.
 * The probe is added and removed within this synchronous call, so it never paints
 * @param { HTMLElement } container - The section the blocks live in
 * @returns { number } - The number of columns the deck grid currently has (at least 1)
 */
function getDeckColumnCount(container)
{
    // Reuse an existing block when one is already mounted so resizes don't mutate the DOM to probe
    const existing = container.firstElementChild;
    if (existing && existing.classList.contains("deck-block"))
    {
        const template = getComputedStyle(existing).gridTemplateColumns;
        const count = (template && template !== "none") ? template.split(" ").length : 1;
        return Math.max(1, count);
    }

    const probe = document.createElement("div");
    probe.className = "deck-block";
    container.appendChild(probe);
    const template = getComputedStyle(probe).gridTemplateColumns;
    probe.remove();
    const count = (template && template !== "none") ? template.split(" ").length : 1;
    return Math.max(1, count);
}

/**
 * Estimates the rendered height of a block before it has ever been laid out, from the column count and
 * the number of cards in the block
 * @param { number } columns - The deck grid's current column count
 * @param { number } itemCount - How many cards the block holds
 * @returns { number } - Estimated block height in pixels
 */
function estimateBlockHeight(columns, itemCount)
{
    return Math.ceil(itemCount / columns) * window.DECK_ROW_HEIGHT_ESTIMATE;
}

/**
 * Pushes a section's refined per-block height estimate onto every block that is still an
 * un-measured spacer, so the scrollbar settles once the first block of the section has been measured
 * @param { Object } section - The section descriptor (its blocks share one running estimate)
 */
function applySpacerEstimate(section)
{
    for (const block of section.blocks)
        if (!block.rendered && block.measuredHeight === null)
            block.el.style.minHeight = `${section.estimate}px`;
}

/**
 * Builds a block's card shells and records how tall it ends up, so its spacer can match once it's
 * later collapsed. The first block measured in a section also seeds the spacer estimate used for
 * every block that hasn't been rendered yet
 * @param { Object } block - The block descriptor to render
 */
function renderBlock(block)
{
    if (block.rendered)
        return;
    block.rendered = true;

    // Build the cards into a fragment and attach it in one shot, so a block's worth of inserts is a
    // single DOM mutation rather than one per card. localIndex is the card's original index in the
    // unfiltered profileData list (the edit page navigates by it, so it must survive filtering); the
    // DOM id uses the dense position (offset past the phrases) purely so ids stay unique
    block.el.style.minHeight = "";
    const fragment = document.createDocumentFragment();
    for (let j = 0; j < block.items.length; j++)
    {
        const pos = block.start + j;
        constructCard(block.items[j], block.domOffset + pos, fragment, block.indices[j]);
    }
    block.el.appendChild(fragment);

    // Defer the height read to the next frame. Several blocks can render in a single observer
    // callback while scrolling fast; measuring each one inline would force a synchronous reflow
    // between every build (layout thrash). Batching the reads into a frame lets the first read lay
    // out once and the rest come back from a clean layout
    measureBlockSoon(block);
}

// Pending block measurements batched into a single animation frame: every offsetHeight read runs
// before any applySpacerEstimate minHeight write, preventing interleaved read/write layout thrash
// when multiple blocks enter the viewport in the same scroll frame.
let pendingMeasureBlocks = [];
let measureRafId = null;

function flushPendingBlockMeasures()
{
    measureRafId = null;
    const blocks = pendingMeasureBlocks;
    pendingMeasureBlocks = [];

    const sectionsToUpdate = new Set();
    // Phase 1: all layout reads
    for (let i = 0; i < blocks.length; i++)
    {
        const block = blocks[i];
        if (!block.rendered)
            continue;
        block.measuredHeight = block.el.offsetHeight;
        if (block.section.estimate === null && block.measuredHeight > 0)
        {
            block.section.estimate = block.measuredHeight;
            sectionsToUpdate.add(block.section);
        }
    }
    // Phase 2: all style writes
    for (const section of sectionsToUpdate)
        applySpacerEstimate(section);
}

/**
 * Queues a freshly rendered block to be measured on the next animation frame.
 * @param { Object } block - The block descriptor to measure
 */
function measureBlockSoon(block)
{
    pendingMeasureBlocks.push(block);
    if (measureRafId === null)
        measureRafId = requestAnimationFrame(flushPendingBlockMeasures);
}

/**
 * Stops a hanzi-writer instance so a tear-down doesn't leave an animation's requestAnimationFrame loop
 * running against detached SVG nodes (which would keep them alive until the animation happened to
 * finish). pauseAnimation is feature-checked because the CDN build's API can vary
 * @param { Object } writer - The hanzi-writer instance to stop
 */
function cleanupWriter(writer)
{
    if (writer && typeof writer.pauseAnimation === "function")
    {
        try
        {
            writer.pauseAnimation();
        }
        catch (e)
        {
            // A writer that never started animating can throw; nothing to stop in that case
        }
    }
}

/**
 * Collapses a rendered block back to an empty spacer of the height it last occupied, so scroll
 * position is preserved while its DOM (cards and their writers) is released
 * @param { Object } block - The block descriptor to tear down
 */
function teardownBlock(block)
{
    if (!block.rendered)
        return;
    block.rendered = false;

    // Stop any live writers first so their animation loops let go of the SVG we're about to detach
    for (const card of block.el.children)
        if (card.writers)
            for (const writer of card.writers)
                cleanupWriter(writer);

    const height = block.measuredHeight || block.section.estimate || block.initialEstimate;
    block.el.style.minHeight = `${height}px`;
    // replaceChildren() with no arguments empties the block; the removed card divs drop out of the
    // writer observer (it holds them weakly) and are garbage-collected along with their writers
    block.el.replaceChildren();
}

/**
 * Creates the IntersectionObserver that drives block virtualization: a block renders when it enters
 * the pre-load margin and collapses back to a spacer when it leaves
 * @returns { IntersectionObserver } - The configured observer
 */
function createBlockObserver()
{
    return new IntersectionObserver((entries) => {
        for (const entry of entries)
        {
            const block = entry.target.blockData;
            if (!block)
                continue;
            if (entry.isIntersecting)
                renderBlock(block);
            else
                teardownBlock(block);
        }
    }, { rootMargin: window.DECK_BLOCK_HYDRATE_MARGIN });
}

/**
 * Partitions a list of cards/phrases into virtualization blocks. Each block holds a whole number of
 * grid rows (DECK_ROWS_PER_BLOCK × columns cards) so its boundary always lands on a row boundary and
 * never leaves a ragged partial row. Each block starts life as an empty spacer div of estimated
 * height and is observed; the block observer fills it in and empties it again as it scrolls in and out
 * @param { Array } items - The card or phrase objects to virtualize
 * @param { number[] } indices - Original index in profileData for each item (parallel to items). The
 *                               edit button navigates by this, so it must survive filtering even when
 *                               the dense list position no longer matches the original index
 * @param { HTMLElement } container - The section to append the blocks to
 * @param { number } domOffset - Added to each card's global position to form its unique DOM id (cards
 *                               are offset past the phrases so the two lists' ids never collide)
 * @param { number } columns - The deck grid's current column count, so blocks stay row-aligned
 */
function buildBlocks(items, indices, container, domOffset, columns)
{
    const blockSize = columns * window.DECK_ROWS_PER_BLOCK;
    const section = { blocks: [], estimate: null };
    for (let start = 0; start < items.length; start += blockSize)
    {
        const blockItems = items.slice(start, start + blockSize);
        const el = document.createElement("div");
        el.className = "deck-block";
        const initialEstimate = estimateBlockHeight(columns, blockItems.length);
        el.style.minHeight = `${initialEstimate}px`;

        const block = {
            items: blockItems,
            indices: indices.slice(start, start + blockSize),
            start,
            domOffset,
            el,
            initialEstimate,
            rendered: false,
            measuredHeight: null,
            section,
        };
        el.blockData = block;
        section.blocks.push(block);
        container.appendChild(el);
        blockObserver.observe(el);
    }
}

/**
 * (Re)builds every virtualized list from deckLists at the current column count. Used for the initial
 * render and again whenever a resize changes the column count — the observers are recreated and the
 * containers cleared so blocks are re-partitioned row-aligned to the new width
 */
function renderDeckLists()
{
    // Fresh observers each build so stale block/card observations from the previous layout are dropped
    if (blockObserver)
        blockObserver.disconnect();
    if (cardWriterObserver)
        cardWriterObserver.disconnect();
    cardWriterObserver = createCardWriterObserver();
    blockObserver = createBlockObserver();

    // Column count is the same for both sections (same width), so measure once and reuse it
    deckColumnCount = deckLists.length > 0 ? getDeckColumnCount(deckLists[0].container) : 0;
    for (const list of deckLists)
    {
        list.container.replaceChildren();
        buildBlocks(list.items, list.indices, list.container, list.domOffset, deckColumnCount);
    }
}

/**
 * Rebuilds the deck whenever a resize changes how many columns fit, so blocks stay row-aligned (and
 * the boundary packing stays clean) across orientation changes and window drags. Debounced, and a
 * no-op when the column count is unchanged so ordinary resizes don't churn the DOM
 */
function setupDeckResizeHandler()
{
    let resizeTimer = null;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (deckLists.length > 0 && getDeckColumnCount(deckLists[0].container) !== deckColumnCount)
                renderDeckLists();
        }, window.DECK_RESIZE_DEBOUNCE_MS);
    });
}

/**
 * Pre-normalises a deck item's searchable fields (name, glyph(s), definitions) once at load so
 * filtering doesn't re-run Unicode NFD decomposition and lowercasing across every card per keystroke.
 * @param { Object } item - A card or phrase object
 * @returns { string[] } - Lower-cased, diacritic-folded field strings
 */
function normaliseDeckSearchFields(item)
{
    const out = [];
    if (item.name)
        out.push(normaliseSearchQuery(item.name));
    const glyph = item.character || item.phrase;
    if (glyph)
        out.push(normaliseSearchQuery(glyph));
    if (item.definitions)
        for (let i = 0; i < item.definitions.length; i++)
            if (item.definitions[i])
                out.push(normaliseSearchQuery(item.definitions[i]));
    return out;
}

/**
 * Filters the deck to the cards/phrases matching the query and rebuilds the virtualized lists.
 * @param { string } rawQuery - The raw value of the search box
 * @param { boolean } animate - Whether to fade the results in (skipped on the initial render)
 */
function applyDeckSearch(rawQuery, animate)
{
    const query = normaliseSearchQuery(rawQuery);

    deckLists = [];
    for (const source of deckSearchSources)
    {
        const items = [];
        const indices = [];
        for (let i = 0; i < source.items.length; i++)
            if (searchMatchesNormalized(query, source.normalized[i]))
            {
                items.push(source.items[i]);
                indices.push(i);
            }

        if (source.count !== null)
            source.count.textContent = items.length;

        if (items.length > 0)
        {
            source.header.style.display = "";
            deckLists.push({ items, indices, container: source.container, domOffset: source.domOffset });
        }
        else
        {
            source.header.style.display = "none";
            source.container.replaceChildren();
        }
    }

    renderDeckLists();

    // Light fade-in on the freshly filtered results (skipped on the initial render). deckLists holds
    // only the visible lists, so this animates exactly the grids that now have content
    if (animate)
        animateSearchResults(deckLists.map((list) => list.container));
}

/**
 * The line under the page title: how much is in the deck and how well it is known.
 */
function renderDeckSummary()
{
    const el = $("deck-summary");
    if (el === null)
        return;

    const data = window.profileData;

    let knowledge = 0;
    for (const card of data.cards)
        knowledge += card.knowledge || 0;
    knowledge /= data.cards.length;
    if (isNaN(knowledge))
        knowledge = 0;

    el.textContent = lc.deck_summary
        .replace("{cards}", (data.cards.length === 1 ? lc.count_cards_one : lc.count_cards).replace("{count}", data.cards.length))
        .replace("{phrases}", (data.phrases.length === 1 ? lc.count_phrases_one : lc.count_phrases).replace("{count}", data.phrases.length))
        .replace("{knowledge}", `${formatDecimal(knowledge)}/${window.MAX_KNOWLEDGE_LEVEL}`);
}

/**
 * Wires the deck toolbar's overflow menu. Reuses createPopupController so it shares the site's single
 * document-level outside-click/Escape handling with the language and theme pickers, and so only one
 * popup can ever be open at a time
 */
function setupDeckOverflowMenu()
{
    const button = $("deck-more-button");
    const popup = $("deck-more-popup");
    if (button === null || popup === null)
        return;

    const controller = createPopupController(button, popup);

    // The menu's own entries navigate or open a confirm, so close it as soon as one is used. These
    // are plain click listeners rather than runEventAfterAnimation: the buttons' real handlers are
    // already wired that way in deckmain, and this only needs to dismiss the popup
    for (const option of popup.querySelectorAll(".overflow-option"))
        option.addEventListener("click", () => controller.close());
}

/**
 * Wires the Plus Anki import: the package is sent to the API as it is, which adds its notes to the
 * account's deck; a sync then brings them here
 */
function setupAnkiImport()
{
    const button = $("import-anki-button");
    const input = $("anki-upload");
    if (button === null || input === null)
        return;

    button.addEventListener("click", () => {
        if (!hasEntitlement("anki_import"))
        {
            explainPlusLock();
            return;
        }
        // Into the account's deck, which a local-only device doesn't show
        if (!window.serverMode)
        {
            showToast(lc.anki_needs_sync, "info");
            return;
        }
        if (accountReadOnly())
        {
            showToast(accountRestrictionText(), "warning");
            return;
        }
        input.click();
    });

    const MAX_ANKI_PACKAGE_BYTES = 25 * 1024 * 1024;
    input.addEventListener("change", async () => {
        const file = input.files[0];
        input.value = "";
        if (!file)
            return;
        if (file.size > MAX_ANKI_PACKAGE_BYTES)
        {
            showToast(lc.anki_import_too_large, "warning");
            return;
        }

        showToast(lc.anki_import_running, "info");
        try
        {
            const res = await apiFetch("POST", "/v1/import/anki", { raw: file, contentType: "application/octet-stream" });
            const added = (res.cards_added || 0) + (res.phrases_added || 0);
            showToast(lc.anki_import_done.replace("{count}", added)
                .replace("{skipped}", (res.skipped_existing || 0) + (res.skipped_notes || 0)), "success");
            await syncNow();
        }
        catch (err)
        {
            if (err instanceof ApiError && err.status === 413)
                showToast(lc.anki_import_too_large, "warning");
            else if (err instanceof ApiError && err.code === "invalid_package")
                showToast(lc.anki_import_invalid, "warning");
            else
                showToast(describeApiError(err), "warning");
        }
    });
}

/**
 * Main function for the deck page
 */
function deckmain()
{
    setupAnkiImport();
    // Another device changed the deck: draw the page again from the new one
    window.onDeckSynced = () => location.reload();

    // The header summary line and the overflow menu holding import/export/clear. The marketplace
    // used to be a fourth entry here, but it is one of the four destinations in the nav and the tab
    // bar, so the menu was offering a second way to the same page
    renderDeckSummary();
    setupDeckOverflowMenu();

    // Get the elements and load their onclick events, holy shit that's massive! That's what she said!
    // Export and import run straight from the click rather than after the ripple: opening the file
    // picker and starting a download need the click's user activation, which stricter browsers no
    // longer grant to a handler deferred until a transition ends
    $("export-deck-button").addEventListener("click", updateExportButton);
    runEventAfterAnimation($("clear-deck-button"), "click", clearDeck);
    $("import-deck-button").addEventListener("click", function(){
        $("fileupload").click();
    });
    $("fileupload").addEventListener("change", importDeck);

    runEventAfterAnimation($("new-card-button"), "click", function() { location.href = window.pageUrl("deck-edit-card", "?new") });
    runEventAfterAnimation($("new-phrase-button"), "click", function() { location.href = window.pageUrl("deck-edit-card", "?phrase-new") });

    const data = window.profileData;
    let cardsContainer = $("deck-characters-section");
    let phrasesContainer = $("deck-phrases-section");

    // Prebuild the per-card lookup maps once so constructCard stays cheap for every card in a
    // multi-thousand-card deck
    deckPhraseMembership = buildPhraseMembership(data.phrases);
    deckCharacterVariants = buildCharacterVariants(data.cards);

    // Register the non-empty lists as search sources. Character ids are offset past the full phrase
    // count (a constant, independent of the active filter) so the two lists' DOM ids never collide.
    // Empty lists can never match a search, so their header and section are removed once here instead
    deckSearchSources = [];
    if (data.phrases.length === 0)
    {
        $("deck-phrases-header").remove();
        phrasesContainer.remove();
    }
    else
        deckSearchSources.push({
            items: data.phrases,
            normalized: data.phrases.map(normaliseDeckSearchFields),
            container: phrasesContainer,
            header: $("deck-phrases-header"),
            count: $("deck-phrases-count"),
            domOffset: 0
        });

    if (data.cards.length === 0)
    {
        $("deck-characters-header").remove();
        cardsContainer.remove();
    }
    else
        deckSearchSources.push({
            items: data.cards,
            normalized: data.cards.map(normaliseDeckSearchFields),
            container: cardsContainer,
            header: $("deck-characters-header"),
            count: $("deck-characters-count"),
            domOffset: data.phrases.length
        });

    // The initial render is an empty-query filter (matches everything), which fills deckLists and
    // builds the blocks row-aligned to the current column count. Keep them aligned across resizes
    applyDeckSearch("", false);
    setupDeckResizeHandler();

    // Filter the deck live as the user types. wireSearchInput debounces so fast typing doesn't thrash
    // the virtualized rebuild
    wireSearchInput("deck-search", (value) => applyDeckSearch(value, true));
}

// Render the deck as soon as the profile is loaded — the card shells don't need the character
// database, which loads separately (writers wait on charDataReady, see createCardWriterObserver)
window.profileReady.then(() => deckmain());