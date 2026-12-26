'use strict';

const MARKETPLACE_CDN = "{{ site.Params.marketplace_cdn_url }}";
const MARKETPLACE_URL = "{{ site.Params.marketplace_url }}";

/**
 * Fetches and parses a deck/metadata file from the public deck repository.
 * @param { string } file - Path of the file within the marketplace repository
 * @param { function(number): void } [onProgress] - Optional callback receiving a 0..1 download
 *        fraction. When supplied (the blocking import flow) the body is streamed so the loading bar
 *        can advance as bytes arrive; without it the response is read in one go.
 * @returns { Promise<Object|undefined> } - The parsed JSON, or undefined when the fetch failed
 */
async function loadMarketplaceData(file, onProgress)
{
    let response = await fetch(`${MARKETPLACE_CDN}/${file}`)
    if (response.status !== 200)
    {
        console.warn(`Bad response from the public deck repository, the deck file may be missing or the CDN may be unavailable. Response code: ${response.status}`);
        return;
    }

    // Stream the body when a progress callback is supplied so the import loading bar can track the
    // download. Content-Length is absent for some responses, and for a compressed one it is the
    // compressed size while the stream yields decompressed bytes, which ran the bar to 100% early.
    // Content-Encoding tells us when that is the case — if the CDN exposes it to us; otherwise the
    // byte count overtaking the total gives it away. Either way the bar goes back to indeterminate:
    // onProgress(null)
    if (onProgress && response.body)
    {
        const encoding = response.headers.get("Content-Encoding");
        const bCompressed = encoding !== null && encoding !== "" && encoding !== "identity";
        let total = bCompressed ? 0 : (Number(response.headers.get("Content-Length")) || 0);
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        for (;;)
        {
            const { done, value } = await reader.read();
            if (done)
                break;
            chunks.push(value);
            received += value.length;
            if (total > 0 && received > total)
            {
                total = 0;
                onProgress(null);
            }
            else if (total > 0)
                onProgress(received / total);
        }
        return JSON.parse(await new Blob(chunks).text());
    }

    return await response.json();
}

/**
 * Builds and shows the blocking, blurred modal used while a deck is being imported. Reuses the shared
 * loading-modal component (.char-load-* in char-loading.css) so it matches the character-database
 * download overlay. The bar starts indeterminate and switches to a real percentage once the download
 * reports measurable progress.
 * @returns { HTMLElement } - The overlay element (pass it to updateImportOverlay/hideImportOverlay)
 */
function showImportOverlay()
{
    const overlay = document.createElement("div");
    overlay.className = "char-load-overlay";

    const box = addElement("div", "", "", "char-load-box", "", overlay);
    addElement("h2", lc.deck_import_title, "", "char-load-title", "", box);
    addElement("p", lc.deck_import_subtitle, "", "char-load-subtitle", "", box);

    const bar = addElement("div", "", "", "char-load-bar", "", box);
    overlay.fill = addElement("div", "", "", "char-load-bar-fill indeterminate", "", bar);

    document.body.appendChild(overlay);
    return overlay;
}

/**
 * Advances the import overlay's progress bar.
 * @param { HTMLElement } overlay - The overlay returned by showImportOverlay
 * @param { number|null } fraction - Progress in the range 0..1, or null when the size turned out to
 *        be unknown after all (the bar goes back to indeterminate)
 */
function updateImportOverlay(overlay, fraction)
{
    if (fraction === null)
    {
        overlay.fill.classList.add("indeterminate");
        overlay.fill.style.removeProperty("width");
        return;
    }
    overlay.fill.classList.remove("indeterminate");
    overlay.fill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
}

/**
 * Removes the import overlay.
 * @param { HTMLElement } overlay - The overlay returned by showImportOverlay
 */
function hideImportOverlay(overlay)
{
    overlay.remove();
}

// Icon paths for the marketplace card's secondary actions. Kept as raw path data and built through
// createElementNS rather than innerHTML so the SVG namespace is correct
const MARKETPLACE_ICONS = {
    source: ["m7.2 6.5-3.7 3.7 3.7 3.7", "M12.8 6.5l3.7 3.7-3.7 3.7"],
    download: ["M10 3.5v9", "M6.3 9.2 10 12.9l3.7-3.7", "M4 16.5h12"]
};

/**
 * Turns a button into an icon-only control: draws the icon inside it and moves the label to the
 * accessible name and the tooltip. Used for the marketplace card's Source and Download actions,
 * which have to share a 258px card row with the primary Import button.
 * @param { HTMLElement } button - The button to decorate
 * @param { string[] } paths - SVG path "d" attributes to draw
 * @param { string } label - The visible-label text to move into aria-label/title
 */
function makeIconButton(button, paths, label)
{
    button.textContent = "";
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "icon icon-sm");

    for (const d of paths)
    {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        svg.appendChild(path);
    }

    button.appendChild(svg);
}

/**
 * Constructs a marketplace element from a deck's metadata entry in the marketplace map.
 * @param { number } val - Running index, used purely to give elements unique ids
 * @param { HTMLElement } deckContainer - Container HTML element for the card
 * @param { Object } deck - Deck metadata: { name, cards, phrases, preset_levels, location }
 * @param { string } type - Marketplace type, either "official" or "unofficial"
 * @param { string } language - Language the deck belongs to
 * @returns { HTMLElement } - The card element, so the caller can register it for searching
 */
function constructElement(val, deckContainer, deck, type, language)
{
    // The deck file lives at CDN/[official|unofficial]/language/[location] in the repository
    const path = `${type}/${language}/${deck.location}`;

    // Create card. The <h1> deck title inside a .card is load-bearing: the onboarding tutorial finds
    // the numbers deck by matching that heading's text (see scripts/components/tutorial/marketplace.js)
    let div = addElement("div", "", `marketplace-${type}-card-${val}`, "card marketplace-card", "", deckContainer);

    const head = addElement("div", "", "", "marketplace-card-head", "", div);
    addElement("h1", deck.name, "", "marketplace-card-title", "", head);
    if (deck.preset_levels)
        addElement("span", lc.pre_leveled_up, "", "chip chip-accent marketplace-card-badge", "", head);

    // The three "Label: value" paragraphs become metadata chips — they are attributes of the deck,
    // not prose, and as chips they fit on one line instead of three
    const meta = addElement("div", "", "", "marketplace-card-meta", "", div);
    addElement("span", (Number(deck.cards) === 1 ? lc.count_cards_one : lc.count_cards).replace("{count}", deck.cards), "", "chip", "", meta);
    addElement("span", (Number(deck.phrases) === 1 ? lc.count_phrases_one : lc.count_phrases).replace("{count}", deck.phrases), "", "chip", "", meta);

    addElement("hr", "", "", "hairline marketplace-card-rule", "", div);

    const actions = addElement("div", "", "", "marketplace-card-actions", "", div);

    // Import a deck from file
    // The deck's path is also stamped on each button as data-value: the onboarding tutorial finds the
    // numbers deck's import button by it (see scripts/components/tutorial/marketplace.js)
    runEventAfterAnimation(addElement("button", lc.deck_import, `import-button-${type}-${val}`, "card-button-edit marketplace-import", path, actions), "click", async function()
    {
        const deckPath = path;

        let bExecuted = confirm(lc.import_deck_confirm_text);
        if (bExecuted)
        {
            // Block the page behind the loading modal for the whole import so nothing else can be
            // touched while the deck downloads and is merged in
            const overlay = showImportOverlay();
            try
            {
                // If an element is created using addElement, arbitrary data is also assigned
                let content = await loadMarketplaceData(deckPath,
                    (fraction) => updateImportOverlay(overlay, fraction));
                if (content === undefined)
                {
                    hideImportOverlay(overlay);
                    alert(lc.deck_import_failed);
                    return;
                }

                // Download done; the remaining merge + IndexedDB write is the last sliver of the bar
                updateImportOverlay(overlay, 1);

                // Validates the deck and skips anything the user already has, so importing a deck a
                // second time neither duplicates it nor resets the progress made on it
                try
                {
                    mergeDeckIntoProfile(content);
                }
                catch (err)
                {
                    console.error("Error: the marketplace deck is malformed", err);
                    hideImportOverlay(overlay);
                    alert(lc.import_deck_invalid);
                    return;
                }

                // Wait for the write to commit before navigating, otherwise the imported deck may not
                // be persisted by the time the deck page loads. The overlay stays up through the
                // navigation so the page never becomes interactive mid-import
                try
                {
                    await saveProfileData(window.profileData);
                }
                catch (err)
                {
                    hideImportOverlay(overlay);
                    reportSaveFailure();
                    return;
                }
                location.href = window.pageUrl("deck");
            }
            catch (err)
            {
                // The download itself failed (offline, CDN unreachable)
                console.error("Error: deck import failed", err);
                hideImportOverlay(overlay);
                alert(lc.deck_import_failed);
            }
        }
    });

    // Stupid ahhhh whitespace adding code because web dev is stupid
    addTextNode(div, " ");

    const sourceButton = addElement("button", lc.deck_source, `source-button-${type}-${val}`, "card-button-edit card-button-ghost marketplace-secondary card-button-icon", path, actions);
    makeIconButton(sourceButton, MARKETPLACE_ICONS.source, lc.deck_source);
    // Straight from the click, not after the ripple: window.open needs the click's user activation,
    // which stricter browsers no longer grant to a handler deferred until a transition ends
    sourceButton.addEventListener("click", function()
    {
        window.open(`${MARKETPLACE_URL}/blob/master/${path}`);
    });

    // Download deck with this interesting code
    const downloadButton = addElement("button", lc.deck_download, `download-button-${type}-${val}`, "card-button-edit card-button-ghost marketplace-secondary card-button-icon", path, actions);
    makeIconButton(downloadButton, MARKETPLACE_ICONS.download, lc.deck_download);
    runEventAfterAnimation(downloadButton, "click", async function()
    {
        const deckPath = path;

        try
        {
            let content = await loadMarketplaceData(deckPath);
            if (content === undefined)
                return;

            // loadMarketplaceData returns the parsed object; downloadJSON serialises it back
            downloadJSON(deckPath.split("/").at(-1), content);
        }
        catch (err)
        {
            // Network failure fetching the deck: don't leave an unhandled rejection. The import
            // button reports failures via its overlay; the download button has no UI, so just log
            console.error("Error: deck download failed", err);
        }
    });

    return div;
}

/**
 * Creates an error text element
 * @param { HTMLElement } deckContainer - Container HTML element
 * @param { number|null } status - HTTP status code, or null when the request never got a response
 *        (offline / blocked CDN / DNS failure). A dash is shown in place of a status in that case.
 */
function createErrorElement(deckContainer, status)
{
    const text = lc.marketplace_load_error.replace("{status}", status == null ? "—" : status);
    addElement("h1", text, "", "error-text centered vcentered", "", deckContainer);
}

// Every rendered deck, registered so the search bar can filter cards by name. `name` is pre-lowercased
// for matching; `card` is the element to show/hide.
const searchableDecks = [];
// Each language section (header + spacer + grid + its cards), so a whole group can be hidden when none
// of its decks match the current query instead of leaving a lone header above an empty grid.
const languageGroups = [];

/**
 * Shows the decks whose names fuzzily match the query and hides the rest, then collapses any language
 * group left with no visible decks. Unlike the deck page, every marketplace card already lives in the
 * DOM, so filtering toggles display directly. The grids that still have visible decks then get the
 * shared results fade-in (animateSearchResults, card-search.js) — the same animation the deck uses.
 * @param { string } rawQuery - The raw value of the search box
 */
function applyDeckFilter(rawQuery)
{
    const query = normaliseSearchQuery(rawQuery);

    for (const deck of searchableDecks)
        deck.card.style.display = searchMatchesNormalized(query, [deck.name]) ? "" : "none";

    const visibleGrids = [];
    for (const group of languageGroups)
    {
        const visible = group.cards.some((d) => d.card.style.display !== "none");
        const display = visible ? "" : "none";
        group.header.style.display = display;
        group.spacer.style.display = display;
        group.grid.style.display = display;
        if (visible)
            visibleGrids.push(group.grid);
    }

    animateSearchResults(visibleGrids);
}

/**
 * Renders every language of a single marketplace type (official/unofficial). Each language gets its own
 * header followed by a grid of the decks belonging to it.
 * @param { HTMLElement } container - Container HTML element for this marketplace type
 * @param { Object[] } languages - Array of single-key objects, each mapping a language to its deck array
 * @param { string } type - Marketplace type, either "official" or "unofficial"
 */
function handleMarketplaceSection(container, languages, type)
{
    let val = 0;
    for (const entry of languages)
    {
        // Each entry maps one or more language names to their deck arrays. Iterate every key so a
        // language is never dropped, regardless of whether the map groups languages per object or
        // shares a single object between them
        for (const language of Object.keys(entry))
        {
            const header = addElement("p", language, "", "t-eyebrow marketplace-language", "", container);
            const spacer = addElement("hr", "", "", "hairline marketplace-language-rule", "", container);
            const grid = addElement("section", "", `deck-${type}-${val}`, "deck", "", container);

            const group = { header, spacer, grid, cards: [] };
            languageGroups.push(group);

            for (const deck of entry[language])
            {
                const card = constructElement(val++, grid, deck, type, language);
                const record = { name: normaliseSearchQuery(deck.name || ""), card };
                searchableDecks.push(record);
                group.cards.push(record);
            }
        }
    }
}

async function marketplaceMain()
{
    const officialContainer = $("marketplace-deck-container");
    const unofficialContainer = $("deck-community-master");

    // Everything the page needs is described by a single metadata map, so one fetch and one error
    // message cover the whole marketplace. A network failure (offline, blocked CDN, DNS) rejects the
    // fetch outright rather than returning a non-200 response, so guard both: without the try/catch
    // the rejection would abort the whole page init, leaving no error shown and the search box unwired.
    try
    {
        const response = await fetch(`${MARKETPLACE_CDN}/marketplace-map.json`);
        if (response.status !== 200)
        {
            createErrorElement(officialContainer, response.status);
        }
        else
        {
            const map = await response.json();
            if (map.official !== undefined)
                handleMarketplaceSection(officialContainer, map.official, "official");

            // Only surface the community section when there is at least one community deck to show
            if (map.unofficial !== undefined && map.unofficial.length > 0)
            {
                // Same shape as the "Official decks" head in marketplace.html, so the two top-level
                // sections match and each still outranks the language heads inside it
                const communityHead = addElement("div", "", "", "section-head marketplace-section-head", "", unofficialContainer);
                addElement("h2", lc.community_decks_header, "", "marketplace-section-title", "", communityHead);
                addElement("hr", "", "", "hairline section-head-rule", "", communityHead);
                handleMarketplaceSection(unofficialContainer, map.unofficial, "unofficial");
            }
        }
    }
    catch (err)
    {
        // Offline, blocked CDN, or a malformed metadata map: surface the same error card instead of
        // letting the rejection tear down the rest of the page setup below
        console.error("Error: could not load the marketplace", err);
        createErrorElement(officialContainer, null);
    }

    // A plain listener for the same user-activation reason as the Source button
    $("upload-deck-public").addEventListener("click", () => { window.open(MARKETPLACE_URL) });

    // Filter the rendered decks live as the user types in the search box
    wireSearchInput("marketplace-search", applyDeckFilter);
}

// Wait until index.js has loaded the profile data from IndexedDB before running the marketplace
window.storageReady.then(() => marketplaceMain());
